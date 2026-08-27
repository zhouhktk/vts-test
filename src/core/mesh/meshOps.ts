import earcut from 'earcut';
import type { ArtMesh, Project, Vec2 } from '../types';

/** 不可变：移动网格顶点（delta 为增量）。 */
export function moveVertex(project: Project, meshId: string, vertexIndex: number, delta: Vec2): Project {
  return {
    ...project,
    meshes: project.meshes.map((m) => {
      if (m.id !== meshId) return m;
      const vertices = m.vertices.map((v, i) =>
        i === vertexIndex ? { x: v.x + delta.x, y: v.y + delta.y } : v,
      );
      return { ...m, vertices };
    }),
  };
}

export function nearestVertex(
  _mesh: ArtMesh,
  vertices: Vec2[],
  p: Vec2,
  maxDist: number,
): { index: number; dist: number } | null {
  let best: { index: number; dist: number } | null = null;
  vertices.forEach((v, i) => {
    const d = Math.hypot(v.x - p.x, v.y - p.y);
    if (d <= maxDist && (best === null || d < best.dist)) best = { index: i, dist: d };
  });
  return best;
}

function bbox(mesh: ArtMesh) {
  const xs = mesh.vertices.map((v) => v.x);
  const ys = mesh.vertices.map((v) => v.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  return { minX, maxX, minY, maxY };
}

function retriangulate(vertices: Vec2[]): number[] {
  const flat: number[] = [];
  vertices.forEach((v) => { flat.push(v.x, v.y); });
  return earcut(flat); // 单环近似：凸形/近似凸网格成立，复杂拓扑留 M4+
}

/** 删除顶点 → earcut 重三角化（简化拓扑：整包单环）。 */
export function deleteVertex(mesh: ArtMesh, vertexIndex: number): ArtMesh {
  const vertices = mesh.vertices.filter((_, i) => i !== vertexIndex);
  const uvs = mesh.uvs.filter((_, i) => i !== vertexIndex);
  return { ...mesh, vertices, uvs, indices: retriangulate(vertices) };
}

/** 追加顶点（近似 UV = 包围盒归一化）→ earcut 重三角化。 */
export function addVertex(mesh: ArtMesh, p: Vec2): ArtMesh {
  const b = bbox(mesh);
  const uv = {
    x: clamp01(b.minX, b.maxX, p.x),
    y: clamp01(b.minY, b.maxY, p.y),
  };
  const vertices = [...mesh.vertices, p];
  const uvs = [...mesh.uvs, uv];
  return { ...mesh, vertices, uvs, indices: retriangulate(vertices) };
}

function clamp01(min: number, max: number, v: number): number {
  return max === min ? 0 : Math.min(1, Math.max(0, (v - min) / (max - min)));
}
