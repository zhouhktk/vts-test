import { useMemo } from 'react';
import { Viewport, type MeshRenderSpec } from './app/Viewport';
import type { ArtMesh } from './core/types';

const DEMO_MESH: ArtMesh = {
  id: 'mesh-demo',
  name: '演示四边形',
  textureIndex: 0,
  vertices: [{ x: -100, y: -100 }, { x: 100, y: -100 }, { x: 100, y: 100 }, { x: -100, y: 100 }],
  uvs: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }],
  indices: [0, 1, 2, 0, 2, 3],
  renderOrder: 0,
  opacity: 1,
};

export function App() {
  const meshes = useMemo<MeshRenderSpec[]>(
    () => [{ mesh: DEMO_MESH, vertices: DEMO_MESH.vertices, opacity: 1, showWireframe: true }],
    [],
  );
  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <Viewport meshes={meshes} />
    </div>
  );
}
