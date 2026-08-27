import { describe, it, expect } from 'vitest';
import { moveVertex, nearestVertex, deleteVertex, addVertex } from './meshOps';
import { emptyProject, type ArtMesh, type Project } from '../types';

const mesh: ArtMesh = {
  id: 'm', name: 'm', textureIndex: 0,
  vertices: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }],
  uvs: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }],
  indices: [0, 1, 2, 0, 2, 3], renderOrder: 0, opacity: 1,
};
const project: Project = { ...emptyProject('t'), meshes: [mesh] };

describe('meshOps', () => {
  it('moveVertex 不可变更新指定顶点（工程级，delta 语义）', () => {
    const p2 = moveVertex(project, 'm', 1, { x: -5, y: 5 });
    expect(p2.meshes[0]!.vertices[1]).toEqual({ x: 5, y: 5 });
    expect(mesh.vertices[1]).toEqual({ x: 10, y: 0 }); // 原 mesh 未变
    expect(p2).not.toBe(project);
  });
  it('nearestVertex 命中阈值内最近顶点', () => {
    const hit = nearestVertex(mesh, mesh.vertices, { x: 1.5, y: 0.5 }, 2);
    expect(hit?.index).toBe(0);
    expect(nearestVertex(mesh, mesh.vertices, { x: 50, y: 50 }, 2)).toBeNull();
  });
  it('deleteVertex 移除顶点并 earcut 重三角化', () => {
    const m2 = deleteVertex(mesh, 3); // 去掉一角 → 剩 3 点
    expect(m2.vertices).toHaveLength(3);
    expect(m2.uvs).toHaveLength(3);
    // earcut 起始顶点任意（实测输出 [1,2,0]，与 [0,1,2] 同三角形同绕向），断言语义：单三角形恰好覆盖剩余 3 顶点各一次
    expect(m2.indices).toHaveLength(3);
    expect([...m2.indices].sort((a, b) => a - b)).toEqual([0, 1, 2]);
  });
  it('addVertex 追加顶点并 earcut 重三角化', () => {
    const m2 = addVertex(mesh, { x: 5, y: 5 }); // 中心点 → 3 三角形
    expect(m2.vertices).toHaveLength(5);
    expect(m2.indices).toHaveLength(9);
    expect(m2.uvs[4]).toEqual({ x: 0.5, y: 0.5 });
  });
});
