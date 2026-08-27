import type { Rect, Vec2 } from '../types';

export interface GridMeshResult { vertices: Vec2[]; uvs: Vec2[]; indices: number[] }

/**
 * 规则网格 + alpha 中心采样裁剪。
 * alpha 为图层 canvas 的 alpha 通道（尺寸 maskWidth×maskHeight），
 * rect 为该图层在模型空间（PSD 坐标）的包围盒。
 * 局限：格子中心采样，边缘最多损失 cell/2 像素（M1 可接受）。
 */
export function buildGridMesh(
  alpha: Uint8Array,
  maskWidth: number,
  maskHeight: number,
  rect: Rect,
  cell = 16,
  threshold = 8,
): GridMeshResult {
  const cols = Math.max(2, Math.ceil(rect.w / cell) + 1);
  const rows = Math.max(2, Math.ceil(rect.h / cell) + 1);
  const vx = (c: number) => rect.x + (rect.w * c) / (cols - 1);
  const vy = (r: number) => rect.y + (rect.h * r) / (rows - 1);

  // 1) 规则顶点网格
  const grid: number[][] = [];
  const vertices: Vec2[] = [];
  for (let r = 0; r < rows; r++) {
    grid[r] = [];
    for (let c = 0; c < cols; c++) {
      grid[r]![c] = vertices.length;
      vertices.push({ x: vx(c), y: vy(r) });
    }
  }

  // 2) 格子中心 alpha 采样，可见则输出 2 个三角形
  const indices: number[] = [];
  const used = new Set<number>();
  const mark = (i: number) => used.add(i);
  for (let r = 0; r + 1 < rows; r++) {
    for (let c = 0; c + 1 < cols; c++) {
      const px = Math.min(maskWidth - 1, Math.round((c + 0.5) * (maskWidth / (cols - 1)) - 0.5));
      const py = Math.min(maskHeight - 1, Math.round((r + 0.5) * (maskHeight / (rows - 1)) - 0.5));
      if (alpha[py * maskWidth + px]! < threshold) continue;
      const a = grid[r]![c]!, b = grid[r]![c + 1]!, d = grid[r + 1]![c + 1]!, e = grid[r + 1]![c]!;
      indices.push(a, b, d, a, d, e);
      [a, b, d, e].forEach(mark);
    }
  }

  // 3) 剔除未引用顶点并压缩
  const remap = new Map<number, number>();
  const finalVertices: Vec2[] = [];
  vertices.forEach((v, i) => {
    if (used.has(i)) { remap.set(i, finalVertices.length); finalVertices.push(v); }
  });
  const finalIndices = indices.map((i) => remap.get(i)!);

  // 4) UV = 相对 rect 归一化（左上原点，y 向下，与贴图一致）
  const uvs = finalVertices.map((v) => ({
    x: rect.w === 0 ? 0 : (v.x - rect.x) / rect.w,
    y: rect.h === 0 ? 0 : (v.y - rect.y) / rect.h,
  }));

  return { vertices: finalVertices, uvs, indices: finalIndices };
}
