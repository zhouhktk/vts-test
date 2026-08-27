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

  const vertexCount = project.meshes.reduce((n, m) => n + m.vertices.length, 0);
  const selectedMesh = project.meshes.find((m) => m.id === selectedMeshId) ?? null;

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
    <div className="app">
      <header className="app-header">
        <div className="wordmark">
          <span className="wordmark-mark" />
          <span className="wordmark-text">L<em>2</em>D STUDIO</span>
        </div>
        <div className={`project-chip${project.meshes.length > 0 ? ' has-content' : ''}`}>
          <span className="dot" />
          <span>{project.name || '未命名模型'}</span>
        </div>
        <div className="header-spacer" />
        <button
          className="btn btn-icon"
          title="撤销 (Ctrl+Z)"
          onClick={() => editorStore.getState().undo()}
        >
          ↶
        </button>
        <button
          className="btn btn-icon"
          title="重做 (Ctrl+Shift+Z)"
          onClick={() => editorStore.getState().redo()}
        >
          ↷
        </button>
        <button
          className="btn btn-primary"
          onClick={onExport}
          disabled={exporting || project.meshes.length === 0}
        >
          {exporting ? '导出中…' : '↓ 导出模型'}
        </button>
      </header>

      <div className="app-main">
        <LayersPanel
          project={project}
          selectedMeshId={selectedMeshId}
          onSelect={(id) => editorStore.getState().selectMesh(id)}
          onImportPsd={onImportPsd}
        />
        <div style={{ flex: 1, position: 'relative', minWidth: 0 }}>
          <Viewport meshes={meshes} onVertexDrag={dragHandlers} />
          {project.meshes.length === 0 && (
            <div className="viewport-empty">
              <span className="big">导入 PSD 开始创作</span>
              <span className="sub">从左侧面板选择 .psd 文件</span>
            </div>
          )}
        </div>
        <ParametersPanel
          project={project}
          paramValues={paramValues}
          onValueChange={(id, v) => editorStore.getState().setParamValue(id, v)}
          onAddParameter={(param) => editorStore.getState().addParameterAction(param)}
        />
      </div>

      <footer className="status-bar">
        <span className="status-item">网格 <b>{project.meshes.length}</b></span>
        <span className="status-item">顶点 <b>{vertexCount}</b></span>
        <span className="status-item">参数 <b>{project.parameters.length}</b></span>
        {selectedMesh && <span className="status-item">选中 <b>{selectedMesh.name}</b></span>}
        <span className="spacer" />
        <span className="status-item">
          <kbd>Space</kbd> 平移 · <kbd>滚轮</kbd> 缩放 · <kbd>Ctrl+Z</kbd> 撤销
        </span>
      </footer>
    </div>
  );
}
