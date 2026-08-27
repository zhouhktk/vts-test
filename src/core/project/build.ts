import { buildGridMesh } from '../mesh/gridMesh';
import { genId } from '../id';
import { emptyProject, type Project } from '../types';

export interface ImportedLayer {
  name: string;
  alpha: Uint8Array;  // 图层 canvas 的 alpha 通道
  width: number;
  height: number;
  left: number;       // PSD 中的位置
  top: number;
}

/** 图层列表 → 初始工程（无参数、无关键形）。 */
export function layersToProject(name: string, layers: ImportedLayer[]): Project {
  const p = emptyProject(name);
  p.meshes = layers.map((l, i) => {
    const mesh = buildGridMesh(l.alpha, l.width, l.height, {
      x: l.left, y: l.top, w: l.width, h: l.height,
    });
    return {
      id: genId('mesh'),
      name: l.name,
      textureIndex: 0,
      vertices: mesh.vertices,
      uvs: mesh.uvs,
      indices: mesh.indices,
      renderOrder: i,
      opacity: 1,
    };
  });
  return p;
}

/** 浏览器侧：PsdNodeInfo（含 canvas）→ ImportedLayer。 */
export function nodeToImportedLayer(node: {
  name: string; left: number; top: number; width: number; height: number;
  canvas: HTMLCanvasElement | null;
}): ImportedLayer | null {
  if (!node.canvas || node.width === 0 || node.height === 0) return null;
  const data = node.canvas.getContext('2d')!.getImageData(0, 0, node.width, node.height).data;
  const alpha = new Uint8Array(node.width * node.height);
  for (let i = 0; i < alpha.length; i++) alpha[i] = data[i * 4 + 3]!;
  return { name: node.name, alpha, width: node.width, height: node.height, left: node.left, top: node.top };
}
