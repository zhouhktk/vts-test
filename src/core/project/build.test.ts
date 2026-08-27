import { describe, it, expect } from 'vitest';
import { layersToProject, type ImportedLayer } from './build';

function layer(name: string, w = 4, h = 4, value = 255): ImportedLayer {
  const alpha = new Uint8Array(w * h).fill(value);
  return { name, alpha, width: w, height: h, left: 10, top: 20 };
}

describe('layersToProject', () => {
  it('每层生成一个 ArtMesh，renderOrder 按数组序（先底后顶）', () => {
    const p = layersToProject('我的模型', [layer('底'), layer('顶')]);
    expect(p.name).toBe('我的模型');
    expect(p.meshes.map((m) => m.name)).toEqual(['底', '顶']);
    expect(p.meshes[0]!.renderOrder).toBe(0);
    expect(p.meshes[1]!.renderOrder).toBe(1);
    expect(p.meshes[0]!.textureIndex).toBe(0);
  });
  it('网格顶点位于图层包围盒内且 UV 归一化', () => {
    const p = layersToProject('t', [layer('a')]);
    const m = p.meshes[0]!;
    expect(m.vertices.every((v) => v.x >= 10 && v.x <= 14 && v.y >= 20 && v.y <= 24)).toBe(true);
    expect(m.uvs.every((uv) => uv.x >= 0 && uv.x <= 1 && uv.y >= 0 && uv.y <= 1)).toBe(true);
  });
  it('全透明图层仍生成 mesh（0 顶点 0 索引）', () => {
    const p = layersToProject('t', [layer('空', 4, 4, 0)]);
    expect(p.meshes).toHaveLength(1);
    expect(p.meshes[0]!.vertices).toHaveLength(0);
    expect(p.meshes[0]!.indices).toHaveLength(0);
  });
});
