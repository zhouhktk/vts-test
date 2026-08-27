import { zipSync, strToU8 } from 'fflate';
import { packShelf } from './atlas';
import { buildModel3Json } from './model3json';
import { writeMoc3 } from './moc3/writer';
import type { Moc3Doc, Moc3Drawable } from './moc3/doc';
import type { Project, Vec2 } from '../types';

export interface ExportLayerSource { meshId: string; name: string; canvas: HTMLCanvasElement }

/**
 * Project（PSD 坐标：y 向下、原点在画布左上）→ Moc3Doc（moc3 顶点 y 向上）。
 *
 * 坐标变换（实证结论，scripts/probe-axis.ts + probe-uvdir.ts + probe-winding.ts）：
 * - moc3 顶点 y 向上（眼在唇上方、y 大为上）→ 导出时 y 翻转；
 * - UV v=0 为贴图顶部（Cubism 渲染器直传、无翻转）→ UV 不翻转；
 * - 三角形绕向 CCW 为正面（gl.frontFace(CCW)）→ y 翻转恰好使 PSD 网格的
 *   行主序索引 (a,b,d / a,d,e) 变为 CCW，索引原样保留。
 *
 * 变换以全体网格基准顶点的联合包围盒中心为原点（VTS 自动取景，绝对位置无关）。
 * canvas 遵循 Hiyori 模式：宽高=包围盒像素尺寸、xOrigin/yOrigin=半宽高、
 * pixelsPerUnit=宽（官方编辑器"按画布宽高自动设置"，单位画布归一为 1×纵横比）。
 *
 * keyform 语义：moc3 存绝对顶点（非偏移），value 升序排列；
 * drawable.vertices/opacity 取首个 keyform（与 reader 约定一致，roundtrip 相等）。
 * 静态网格（无 keyform）写 1 个空元组 keyform（Hiyori 14 个静态网格同款）。
 *
 * @param uvTransform 贴图集重映射（导出时把图层局部 UV 映射到 atlas 归一化坐标）
 */
export function projectToMoc3Doc(
  p: Project,
  uvTransform?: (meshId: string, uv: Vec2) => Vec2,
): Moc3Doc {
  const paramIndex = new Map(p.parameters.map((x, i) => [x.id, i]));

  // 联合包围盒（基准顶点）
  const xs = p.meshes.flatMap((m) => m.vertices.map((v) => v.x));
  const ys = p.meshes.flatMap((m) => m.vertices.map((v) => v.y));
  const hasGeometry = xs.length > 0;
  const minX = hasGeometry ? Math.min(...xs) : 0;
  const maxX = hasGeometry ? Math.max(...xs) : 1;
  const minY = hasGeometry ? Math.min(...ys) : 0;
  const maxY = hasGeometry ? Math.max(...ys) : 1;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const width = Math.max(maxX - minX, 1);
  const height = Math.max(maxY - minY, 1);
  const toMoc3 = (v: Vec2): Vec2 => ({ x: v.x - cx, y: cy - v.y });

  // ArtMesh id：图层名净化 + 去重（PSD 图层名可重复/含空格）
  const usedIds = new Set<string>();
  const uniqueId = (name: string): string => {
    const base = name.replace(/\s+/g, '_') || 'ArtMesh';
    let id = base;
    for (let n = 2; usedIds.has(id); n++) id = `${base}_${n}`;
    usedIds.add(id);
    return id;
  };

  const drawables: Moc3Drawable[] = p.meshes.map((m) => {
    const forms = p.keyforms
      .filter((k) => k.meshId === m.id)
      .sort((a, b) => a.value - b.value);
    // M2 约束：单参数驱动（与 evaluateProject 一致；writer 的笛卡尔积绑定亦依赖此）
    const driven = new Set(forms.map((f) => f.parameterId));
    if (driven.size > 1) {
      throw new Error('M2 约束：网格只能被单个参数驱动（多参数组合属 M4+）');
    }
    for (const pid of driven) {
      if (!paramIndex.has(pid)) throw new Error(`keyform 引用了不存在的参数: ${pid}`);
    }
    const keyforms = forms.length === 0
      ? [{
          parameterIndexes: [] as number[],
          values: [] as number[],
          vertices: m.vertices.map(toMoc3),
          opacity: m.opacity,
        }]
      : forms.map((f) => ({
          parameterIndexes: [paramIndex.get(f.parameterId)!],
          values: [f.value],
          // 绝对顶点 = 基准 + 偏移（PSD 空间）→ 统一变换
          vertices: m.vertices.map((v, i) => toMoc3({
            x: v.x + (f.vertexOffsets[i]?.x ?? 0),
            y: v.y + (f.vertexOffsets[i]?.y ?? 0),
          })),
          opacity: f.opacity,
        }));
    const uvs = uvTransform
      ? m.uvs.map((uv) => uvTransform(m.id, uv))
      : m.uvs;
    return {
      id: uniqueId(m.name),
      textureIndex: m.textureIndex,
      renderOrder: m.renderOrder,
      opacity: keyforms[0]!.opacity,
      vertices: keyforms[0]!.vertices,
      uvs,
      indices: m.indices,
      keyforms,
    };
  });

  return {
    version: 3,
    canvas: {
      pixelsPerUnit: width,
      xOrigin: width / 2,
      yOrigin: height / 2,
      width,
      height,
    },
    parameters: p.parameters.map((x) => ({ id: x.id, min: x.min, max: x.max, default: x.default })),
    parts: [{ id: 'PartAll' }],
    drawables,
  };
}

/** 组装导出 zip（返回 Blob 供下载）。文件布局：`<模型名>/model.model3.json|moc3|texture_00.png`。 */
export async function exportProject(p: Project, layers: ExportLayerSource[]): Promise<Blob> {
  if (p.meshes.length === 0) throw new Error('没有可导出的网格');
  const layerByMesh = new Map(layers.map((l) => [l.meshId, l]));
  for (const m of p.meshes) {
    if (!layerByMesh.has(m.id)) throw new Error(`网格 "${m.name}" 缺少图层画布，无法导出`);
  }
  const name = p.name.replace(/\s+/g, '_') || 'model';

  // 1) 贴图集：图层 canvas 装箱 → 单张 PNG（顺序与 UV 重映射共用 pack 结果）
  const pack = packShelf(
    layers.map((l) => ({ w: l.canvas.width, h: l.canvas.height })),
    2048, 4,
  );
  const atlasCanvas = document.createElement('canvas');
  atlasCanvas.width = Math.max(1, pack.width);
  atlasCanvas.height = Math.max(1, pack.height);
  const ctx = atlasCanvas.getContext('2d')!;
  layers.forEach((l, i) => {
    const r = pack.placements.find((x) => x.index === i)!;
    ctx.drawImage(l.canvas, r.x, r.y);
  });

  // 2) 组装 moc3 语义模型（atlas UV 重映射在写出之前完成）
  const placementByMesh = new Map(
    layers.map((l, i) => [l.meshId, pack.placements.find((x) => x.index === i)!]),
  );
  const doc = projectToMoc3Doc(p, (meshId, uv) => {
    const r = placementByMesh.get(meshId)!;
    return {
      x: (r.x + uv.x * r.w) / atlasCanvas.width,
      y: (r.y + uv.y * r.h) / atlasCanvas.height,
    };
  });
  const moc3 = writeMoc3(doc);

  // 3) PNG 编码 + zip 组装
  const pngBlob = await new Promise<Blob>((res) => atlasCanvas.toBlob((b) => res(b!), 'image/png'));
  const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());
  const files: Record<string, Uint8Array> = {
    [`${name}/model.model3.json`]: strToU8(buildModel3Json(name)),
    [`${name}/${name}.moc3`]: moc3,
    [`${name}/texture_00.png`]: pngBytes,
  };
  return new Blob([zipSync(files)], { type: 'application/zip' });
}
