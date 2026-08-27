import { Graphics, Mesh, MeshGeometry, Texture } from 'pixi.js';
import type { ArtMesh, Vec2 } from '../core/types';

function flat(v: Vec2[]): Float32Array {
  const out = new Float32Array(v.length * 2);
  v.forEach((p, i) => { out[i * 2] = p.x; out[i * 2 + 1] = p.y; });
  return out;
}

export function meshToDisplay(mesh: ArtMesh, texture: Texture, vertices: Vec2[], opacity: number): Mesh {
  const geometry = new MeshGeometry({
    positions: flat(vertices),
    uvs: flat(mesh.uvs),
    indices: new Uint32Array(mesh.indices),
  });
  const m = new Mesh({ geometry, texture });
  m.alpha = opacity;
  return m;
}

export function wireframeGraphics(vertices: Vec2[], indices: number[], color = 0x00e5ff): Graphics {
  const g = new Graphics();
  g.setStrokeStyle({ width: 1, color });
  for (let i = 0; i + 2 < indices.length; i += 3) {
    const [a, b, c] = [indices[i]!, indices[i + 1]!, indices[i + 2]!];
    g.moveTo(vertices[a]!.x, vertices[a]!.y)
      .lineTo(vertices[b]!.x, vertices[b]!.y)
      .lineTo(vertices[c]!.x, vertices[c]!.y)
      .lineTo(vertices[a]!.x, vertices[a]!.y);
  }
  g.stroke();
  return g;
}
