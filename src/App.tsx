import { useCallback, useState } from 'react';
import { Viewport, type MeshRenderSpec } from './app/Viewport';
import { LayersPanel } from './app/panels/LayersPanel';
import { setLayerTexture } from './app/textures';
import { importPsd, type PsdNodeInfo } from './core/psd/parse';
import { layersToProject, nodeToImportedLayer, type ImportedLayer } from './core/project/build';
import { emptyProject, type Project } from './core/types';

/** 导入后保留 node（含 canvas）与转换后的 layer 的配对。 */
interface ImportedPair {
  node: PsdNodeInfo;
  layer: ImportedLayer;
}

export function App() {
  const [project, setProject] = useState<Project>(emptyProject('未命名'));
  const [selectedMeshId, setSelectedMeshId] = useState<string | null>(null);

  const onImportPsd = useCallback(async (file: File) => {
    try {
      const nodes = await importPsd(file);
      const pairs = nodes
        .map((n): ImportedPair | null => {
          const layer = nodeToImportedLayer(n);
          return layer ? { node: n, layer } : null;
        })
        .filter((x): x is ImportedPair => x !== null);
      const p = layersToProject(file.name.replace(/\.psd$/i, ''), pairs.map((x) => x.layer));
      pairs.forEach(({ node }, i) => {
        setLayerTexture(p.meshes[i]!.id, node.canvas!);
      });
      setProject(p);
      setSelectedMeshId(p.meshes[0]?.id ?? null);
    } catch (e) {
      console.error('PSD 导入失败:', e);
    }
  }, []);

  const meshes: MeshRenderSpec[] = project.meshes
    .slice()
    .sort((a, b) => a.renderOrder - b.renderOrder)
    .map((m) => ({
      mesh: m,
      vertices: m.vertices,
      opacity: m.opacity,
      showWireframe: m.id === selectedMeshId,
    }));

  return (
    <div style={{ display: 'flex', height: '100%' }}>
      <LayersPanel project={project} selectedMeshId={selectedMeshId}
        onSelect={setSelectedMeshId} onImportPsd={onImportPsd} />
      <div style={{ flex: 1, position: 'relative' }}>
        <Viewport meshes={meshes} />
      </div>
    </div>
  );
}
