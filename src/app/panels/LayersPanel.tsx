import type { Project } from '../../core/types';

export function LayersPanel(props: {
  project: Project;
  selectedMeshId: string | null;
  onSelect: (id: string) => void;
  onImportPsd: (file: File) => void;
}) {
  const meshes = [...props.project.meshes].sort((a, b) => b.renderOrder - a.renderOrder); // 顶→底显示
  return (
    <aside className="panel panel-left">
      <div className="panel-header">
        <div className="panel-title"><b>图层</b>LAYERS</div>
        <span className="panel-count">{meshes.length}</span>
      </div>
      <div className="panel-body">
        <label className="import-zone">
          <input
            type="file"
            accept=".psd"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) props.onImportPsd(f); e.target.value = ''; }}
          />
          <span className="import-icon">▣</span>
          <span>导入 PSD</span>
          <span className="import-hint">图层将自动生成网格</span>
        </label>
        {meshes.length === 0 ? (
          <div className="empty-state">还没有图层<br />导入 PSD 开始编辑</div>
        ) : (
          <ul className="layer-list">
            {meshes.map((m, i) => (
              <li
                key={m.id}
                className={`layer-item${m.id === props.selectedMeshId ? ' selected' : ''}`}
                onClick={() => props.onSelect(m.id)}
              >
                <span className="layer-order">{String(i + 1).padStart(2, '0')}</span>
                <span className="layer-name">{m.name}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </aside>
  );
}
