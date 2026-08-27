import { useCallback, useEffect, useState } from 'react';
import { Viewport, type MeshRenderSpec } from './app/Viewport';
import { LayersPanel } from './app/panels/LayersPanel';
import { ParametersPanel } from './app/panels/ParametersPanel';
import { editorStore, useEditor, dragFinalPos } from './app/store';
import { setLayerTexture, setLayerCanvas, getLayerCanvas } from './app/textures';
import { importPsd } from './core/psd/parse';
import { layersToProject, nodeToImportedLayer, type ImportedLayer } from './core/project/build';
import { evaluateProject } from './core/engine/evaluate';
import { exportProject } from './core/export/exporter';

export function App() {
  const project = useEditor((s) => s.project);
  const paramValues = useEditor((s) => s.paramValues);
  const selectedMeshId = useEditor((s) => s.selectedMeshId);
  const drag = useEditor((s) => s.drag);

  const onImportPsd = useCallback(async (file: File) => {
    try {
      const nodes = await importPsd(file);
      const pairs = nodes
        .map((n) => ({ n, layer: nodeToImportedLayer(n) }))
        .filter((x): x is { n: (typeof nodes)[number]; layer: ImportedLayer } => x.layer !== null);
      const p = layersToProject(file.name.replace(/\.psd$/i, ''), pairs.map((x) => x.layer));
      pairs.forEach(({ n }, i) => {
        setLayerTexture(p.meshes[i]!.id, n.canvas!); // 按导入顺序索引配对（图层名可重复）
        setLayerCanvas(p.meshes[i]!.id, n.canvas!);
      });
      editorStore.getState().importProject(p);
    } catch (e) {
      console.error('PSD 导入失败:', e);
    }
  }, []);

  const [exporting, setExporting] = useState(false);
  const onExport = useCallback(async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const layers = project.meshes.map((m) => ({ meshId: m.id, name: m.name, canvas: getLayerCanvas(m.id) }));
      const blob = await exportProject(project, layers);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${project.name.replace(/\s+/g, '_') || 'model'}.zip`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      console.error('导出失败:', e);
      alert(e instanceof Error ? e.message : String(e));
    } finally {
      setExporting(false);
    }
  }, [project, exporting]);

  const dragHandlers = {
    begin: (meshId: string, vi: number, origin: { x: number; y: number }, startWorld: { x: number; y: number }) =>
      editorStore.getState().beginDrag(meshId, vi, origin, startWorld),
    move: (world: { x: number; y: number }) => editorStore.getState().updateDrag(world),
    end: () => editorStore.getState().endDrag(),
  };

  const meshes: MeshRenderSpec[] = (() => {
    const evaluated = evaluateProject(project, paramValues); // 参数→形态
    const byId = new Map(evaluated.map((e) => [e.meshId, e]));
    return project.meshes
      .slice()
      .sort((a, b) => a.renderOrder - b.renderOrder)
      .map((m) => {
        const ev = byId.get(m.id)!;
        let vertices = ev.vertices;
        if (drag?.meshId === m.id) { // 拖拽预览覆盖
          const pos = dragFinalPos(drag);
          vertices = vertices.map((v, i) => (i === drag.vi ? pos : v));
        }
        return { mesh: m, vertices, opacity: ev.opacity, showWireframe: m.id === selectedMeshId };
      });
  })();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      if (e.code === 'KeyZ' && !e.shiftKey) { e.preventDefault(); editorStore.getState().undo(); }
      else if (e.code === 'KeyY' || (e.code === 'KeyZ' && e.shiftKey)) { e.preventDefault(); editorStore.getState().redo(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div style={{ display: 'flex', height: '100%' }}>
      <LayersPanel
        project={project}
        selectedMeshId={selectedMeshId}
        onSelect={(id) => editorStore.getState().selectMesh(id)}
        onImportPsd={onImportPsd}
      />
      <div style={{ flex: 1, position: 'relative' }}>
        <Viewport meshes={meshes} onVertexDrag={dragHandlers} />
        <button
          onClick={onExport}
          disabled={exporting || project.meshes.length === 0}
          style={{ position: 'absolute', top: 8, left: 8, padding: '4px 12px' }}
        >
          {exporting ? '导出中…' : '导出模型 (zip)'}
        </button>
      </div>
      <ParametersPanel
        project={project}
        paramValues={paramValues}
        onValueChange={(id, v) => editorStore.getState().setParamValue(id, v)}
        onAddParameter={(param) => editorStore.getState().addParameterAction(param)}
      />
    </div>
  );
}
