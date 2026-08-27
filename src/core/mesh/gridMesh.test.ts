import { describe, it, expect } from 'vitest';
import { buildGridMesh } from './gridMesh';

describe('buildGridMesh', () => {
  const rect = { x: 0, y: 0, w: 16, h: 16 };
  it('全不透明的 4x4 mask、cell=16 → 单格子 2 三角形 4 顶点', () => {
    const alpha = new Uint8Array(16).fill(255);
    const r = buildGridMesh(alpha, 4, 4, rect, 16);
    expect(r.vertices).toHaveLength(4);
    expect(r.indices).toHaveLength(6); // 2 个三角形
    expect(r.uvs[0]).toEqual({ x: 0, y: 0 });
    expect(r.uvs[3]).toEqual({ x: 1, y: 1 }); // 行主序：r0c0,r0c1,r1c0,r1c1
  });
  it('全透明 → 无三角形且顶点被剔除', () => {
    const alpha = new Uint8Array(16).fill(0);
    const r = buildGridMesh(alpha, 4, 4, rect, 16);
    expect(r.indices).toHaveLength(0);
    expect(r.vertices).toHaveLength(0);
  });
  it('左半透明右半不透明（cell=8 → 2 列格子）→ 仅右侧保留', () => {
    // mask 4x4：col 0,1 透明；col 2,3 不透明
    const alpha = new Uint8Array(16);
    for (let y = 0; y < 4; y++) for (let x = 2; x < 4; x++) alpha[y * 4 + x] = 255;
    const r = buildGridMesh(alpha, 4, 4, rect, 8);
    // 顶点 x 坐标只应 >= 8
    expect(r.vertices.every((v) => v.x >= 8)).toBe(true);
    expect(r.indices.length).toBeGreaterThan(0);
  });
});
