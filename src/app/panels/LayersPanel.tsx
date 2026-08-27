import type { Project } from '../../core/types';

export function LayersPanel(props: {
  project: Project;
  selectedMeshId: string | null;
  onSelect: (id: string) => void;
  onImportPsd: (file: File) => void;
}) {
  const meshes = [...props.project.meshes].sort((a, b) => b.renderOrder - a.renderOrder); // 顶→底显示
  return (
    <div style={{ padding: 8, width: 240, overflowY: 'auto', height: '100%', boxSizing: 'border-box' }}>
      <input
        type="file"
        accept=".psd"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) props.onImportPsd(f); e.target.value = ''; }}
      />
      <ul style={{ listStyle: 'none', padding: 0, marginTop: 8 }}>
        {meshes.map((m) => (
          <li
            key={m.id}
            onClick={() => props.onSelect(m.id)}
            style={{
              padding: '4px 8px', cursor: 'pointer', borderRadius: 4,
              background: m.id === props.selectedMeshId ? '#2a4a6a' : 'transparent',
            }}
          >
            {m.name}
          </li>
        ))}
      </ul>
    </div>
  );
}
