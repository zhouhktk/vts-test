import { describe, it, expect } from 'vitest';
import { projectToMoc3Doc } from './exporter';
import { writeMoc3 } from './moc3/writer';
import { readMoc3 } from './moc3/reader';
import { emptyProject, type Project } from '../types';

/** 2×2 图层，PSD 坐标（y 向下，原点左上）。 */
function quadMesh(id: string, x: number, y: number, w = 10, h = 10) {
  return {
    id, name: id, textureIndex: 0,
    vertices: [
      { x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h },
    ],
    uvs: [
      { x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 },
    ],
    indices: [0, 1, 2, 0, 2, 3],
    renderOrder: 0, opacity: 1,
  };
}

function makeProject(): Project {
  const p = emptyProject('测试模型');
  p.parameters = [{ id: 'ParamEyeLOpen', name: '左眼', min: 0, max: 1, default: 1 }];
  p.meshes = [quadMesh('m1', 0, 0)];
  p.keyforms = [{
    meshId: 'm1', parameterId: 'ParamEyeLOpen', value: 0,
    // 顶点整体下移 2（PSD y 向下 = 模型向下）
    vertexOffsets: [
      { x: 0, y: 2 }, { x: 0, y: 2 }, { x: 0, y: 2 }, { x: 0, y: 2 },
    ],
    opacity: 0.5,
  }];
  return p;
}

describe('projectToMoc3Doc 坐标变换（实证：moc3 顶点 y 向上）', () => {
  it('顶点以包围盒中心为原点、y 翻转（PSD y-down → moc3 y-up）', () => {
    const p = makeProject();
    p.keyforms = []; // 静态网格：顶点即基准形态
    const doc = projectToMoc3Doc(p);
    // PSD 包围盒 10×10，中心 (5,5)。PSD (0,0)=左上 → moc3 (-5, +5)
    expect(doc.drawables[0]!.vertices).toEqual([
      { x: -5, y: 5 }, { x: 5, y: 5 }, { x: 5, y: -5 }, { x: -5, y: -5 },
    ]);
  });

  it('canvas 遵循 Hiyori 模式：宽高=包围盒，origin=半宽高，ppu=宽', () => {
    const p = makeProject();
    p.keyforms = [];
    const doc = projectToMoc3Doc(p);
    expect(doc.canvas).toEqual({
      pixelsPerUnit: 10, xOrigin: 5, yOrigin: 5, width: 10, height: 10,
    });
  });

  it('keyform 绝对顶点 = 基准 + 偏移（PSD 空间）再统一变换；单参数元组', () => {
    const doc = projectToMoc3Doc(makeProject());
    const p = makeProject();
    p.keyforms.push({
      meshId: 'm1', parameterId: 'ParamEyeLOpen', value: 1,
      vertexOffsets: [
        { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 },
      ],
      opacity: 1,
    });
    const doc2 = projectToMoc3Doc(p);
    // 两 keyform（value 0/1），value 升序：首个 = 0（含偏移）
    expect(doc2.drawables[0]!.keyforms).toHaveLength(2);
    expect(doc2.drawables[0]!.keyforms.map((k) => k.values)).toEqual([[0], [1]]);
    expect(doc2.drawables[0]!.keyforms.map((k) => k.parameterIndexes)).toEqual([[0], [0]]);
    // value=0 的 keyform：绝对顶点 = 基准 (0,0)+偏移(0,2) → 变换后 (-5, 5-2)=(-5,3)
    expect(doc2.drawables[0]!.keyforms[0]!.vertices[0]).toEqual({ x: -5, y: 3 });
    expect(doc2.drawables[0]!.keyforms[0]!.opacity).toBeCloseTo(0.5);
    // drawable.vertices/opacity 与 reader 语义一致：取首个（value 最小）keyform
    expect(doc.drawables[0]!.vertices[0]).toEqual({ x: -5, y: 3 });
    expect(doc.drawables[0]!.opacity).toBeCloseTo(0.5);
  });

  it('静态网格：恰 1 个 keyform、空参数元组、顶点=基准、opacity=mesh.opacity', () => {
    const p = makeProject();
    p.keyforms = [];
    const doc = projectToMoc3Doc(p);
    const d = doc.drawables[0]!;
    expect(d.keyforms).toHaveLength(1);
    expect(d.keyforms[0]!.parameterIndexes).toEqual([]);
    expect(d.keyforms[0]!.values).toEqual([]);
    expect(d.keyforms[0]!.vertices).toEqual(d.vertices);
    expect(d.keyforms[0]!.opacity).toBe(1);
  });

  it('uvTransform 回调应用到所有 uv（atlas 重映射入口）', () => {
    const doc = projectToMoc3Doc(makeProject(), (_meshId, uv) => ({ x: uv.x * 0.5, y: uv.y * 0.5 }));
    expect(doc.drawables[0]!.uvs).toEqual([
      { x: 0, y: 0 }, { x: 0.5, y: 0 }, { x: 0.5, y: 0.5 }, { x: 0, y: 0.5 },
    ]);
  });

  it('网格被多个参数驱动时抛错（M2 约束）', () => {
    const p = makeProject();
    p.parameters.push({ id: 'Q', name: 'q', min: 0, max: 1, default: 0 });
    p.keyforms.push({
      meshId: 'm1', parameterId: 'Q', value: 0,
      vertexOffsets: [
        { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 },
      ],
      opacity: 1,
    });
    expect(() => projectToMoc3Doc(p)).toThrow(/M2/);
  });

  it('keyform 引用不存在的参数时抛错', () => {
    const p = makeProject();
    p.keyforms[0]!.parameterId = 'Nope';
    expect(() => projectToMoc3Doc(p)).toThrow(/Nope/);
  });

  it('重名图层生成唯一 ArtMesh id', () => {
    const p = makeProject();
    p.meshes = [quadMesh('eye left', 0, 0), quadMesh('eye  left', 0, 20)];
    const doc = projectToMoc3Doc(p);
    expect(doc.drawables.map((d) => d.id)).toEqual(['eye_left', 'eye_left_2']);
  });

  it('包围盒跨多网格联合计算（含 keyform 偏移仅按基准算画布）', () => {
    const p = makeProject();
    p.meshes = [quadMesh('a', 0, 0), quadMesh('b', 100, 200)];
    p.keyforms = [];
    const doc = projectToMoc3Doc(p);
    // 联合包围盒 (0,0)-(110,210)：宽 110 高 210，中心 (55,105)
    expect(doc.canvas.width).toBe(110);
    expect(doc.canvas.height).toBe(210);
    expect(doc.drawables[0]!.vertices[0]).toEqual({ x: -55, y: 105 });
    expect(doc.drawables[1]!.vertices[0]).toEqual({ x: 45, y: -95 }); // 105-200
  });
});

describe('projectToMoc3Doc → writeMoc3 → readMoc3 roundtrip', () => {
  it('带参数模型全链路语义一致', () => {
    const p = makeProject();
    p.keyforms.push({
      meshId: 'm1', parameterId: 'ParamEyeLOpen', value: 1,
      vertexOffsets: [
        { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 },
      ],
      opacity: 1,
    });
    const doc = projectToMoc3Doc(p);
    const bytes = writeMoc3(doc);
    const back = readMoc3(bytes);
    expect(back.version).toBe(3);
    expect(back.parameters).toEqual(doc.parameters);
    expect(back.canvas).toEqual(doc.canvas);
    expect(back.drawables).toEqual(doc.drawables);
  });

  it('纯静态模型（无参数）也能写出并读回', () => {
    const p = makeProject();
    p.parameters = [];
    p.keyforms = [];
    const doc = projectToMoc3Doc(p);
    const back = readMoc3(writeMoc3(doc));
    expect(back.parameters).toEqual([]);
    expect(back.drawables).toEqual(doc.drawables);
  });
});
