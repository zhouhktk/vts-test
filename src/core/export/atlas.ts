export interface PackedRect { index: number; x: number; y: number; w: number; h: number }
export interface PackResult { placements: PackedRect[]; width: number; height: number }

/**
 * 简单货架装箱：高度降序，行满换行。纯函数。
 * padding 为相邻图块间距（防线性采样渗色），placements 不含 padding（真实图块尺寸）。
 */
export function packShelf(sizes: Array<{ w: number; h: number }>, maxWidth: number, padding = 2): PackResult {
  const order = sizes.map((s, index) => ({ ...s, index }))
    .sort((a, b) => b.h - a.h);
  const placements: PackedRect[] = [];
  let x = 0; let y = 0; let rowH = 0;
  for (const s of order) {
    const w = s.w + padding; const h = s.h + padding;
    if (s.w > maxWidth) throw new Error(`图层宽 ${s.w} 超过贴图集宽度 ${maxWidth}`);
    if (x + w > maxWidth) { x = 0; y += rowH; rowH = 0; }
    placements.push({ index: s.index, x, y, w: s.w, h: s.h });
    x += w;
    rowH = Math.max(rowH, h);
  }
  const width = Math.min(maxWidth, Math.max(...placements.map((p) => p.x + p.w), 0));
  const height = y + rowH;
  return { placements, width, height };
}
