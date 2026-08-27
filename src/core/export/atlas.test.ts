import { describe, it, expect } from 'vitest';
import { packShelf } from './atlas';

describe('packShelf', () => {
  it('按高度降序的货架装箱', () => {
    const r = packShelf([
      { w: 100, h: 50 }, { w: 60, h: 80 }, { w: 200, h: 30 },
    ], 256, 2);
    expect(r.width).toBeLessThanOrEqual(256);
    expect(r.height).toBeGreaterThan(0);
    expect(r.placements).toHaveLength(3);
    // 无重叠
    const [a, b, c] = r.placements;
    const overlap = (p: typeof a, q: typeof b) =>
      p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h;
    expect(overlap(a!, b!)).toBe(false);
    expect(overlap(a!, c!)).toBe(false);
    expect(overlap(b!, c!)).toBe(false);
  });

  it('placement 的 index 回指原始输入序号', () => {
    const r = packShelf([{ w: 10, h: 30 }, { w: 10, h: 10 }], 100, 0);
    // 高度降序：第一个输入（h=30）仍是 placements 中 y=0 行首；index 与输入对齐
    const byIndex = new Map(r.placements.map((p) => [p.index, p]));
    expect(byIndex.get(0)!.w).toBe(10);
    expect(byIndex.get(1)!.h).toBe(10);
    expect([...byIndex.keys()].sort()).toEqual([0, 1]);
  });

  it('行满换行：同一行的 x 递增且不越 maxWidth', () => {
    const r = packShelf([
      { w: 90, h: 50 }, { w: 90, h: 50 }, { w: 90, h: 50 },
    ], 200, 0);
    const row0 = r.placements.filter((p) => p.y === 0);
    const row1 = r.placements.filter((p) => p.y > 0);
    expect(row0).toHaveLength(2); // 90+90 ≤ 200，第三个换行
    expect(row1).toHaveLength(1);
    for (const p of r.placements) expect(p.x + p.w).toBeLessThanOrEqual(200);
  });

  it('超宽输入抛错', () => {
    expect(() => packShelf([{ w: 300, h: 10 }], 256, 0)).toThrow();
  });

  it('空输入返回零尺寸', () => {
    const r = packShelf([], 256, 2);
    expect(r.placements).toHaveLength(0);
    expect(r.width).toBe(0);
    expect(r.height).toBe(0);
  });
});
