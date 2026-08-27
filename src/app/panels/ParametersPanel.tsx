import { useState } from 'react';
import type { Project, Parameter } from '../../core/types';

export function ParametersPanel(props: {
  project: Project;
  paramValues: Record<string, number>;
  onValueChange: (id: string, v: number) => void;
  onAddParameter: (param: Parameter) => void;
}) {
  const [form, setForm] = useState({ id: 'ParamAngleX', name: '', min: 0, max: 1, default: 1 });
  const [error, setError] = useState<string | null>(null);
  const add = () => {
    setError(null);
    try {
      props.onAddParameter({ ...form, name: form.name || form.id });
      setForm({ id: 'ParamAngleX', name: '', min: 0, max: 1, default: 1 }); // 成功后重置表单
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  return (
    <div style={{ width: 280, padding: 8, overflowY: 'auto', height: '100%', boxSizing: 'border-box' }}>
      <h3 style={{ marginTop: 0 }}>参数</h3>
      {props.project.parameters.map((param) => {
        const value = props.paramValues[param.id] ?? param.default;
        return (
          <div key={param.id} style={{ marginBottom: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>{param.name || param.id}</span>
              <span>{value.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={param.min} max={param.max} step={0.01} value={value}
              onChange={(e) => props.onValueChange(param.id, Number(e.target.value))}
              style={{ width: '100%' }}
            />
            <button onClick={() => props.onValueChange(param.id, param.default)}>重置默认</button>
          </div>
        );
      })}
      <h3>新增参数</h3>
      <div style={{ display: 'grid', gap: 4 }}>
        <input placeholder="id 如 ParamEyeLOpen" value={form.id} onChange={(e) => setForm({ ...form, id: e.target.value })} />
        <input placeholder="显示名" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <div style={{ display: 'flex', gap: 4 }}>
          <input type="number" value={form.min} onChange={(e) => setForm({ ...form, min: Number(e.target.value) })} />
          <input type="number" value={form.max} onChange={(e) => setForm({ ...form, max: Number(e.target.value) })} />
          <input type="number" value={form.default} onChange={(e) => setForm({ ...form, default: Number(e.target.value) })} />
        </div>
        <button onClick={add}>添加</button>
        {error && <div style={{ color: '#e57373', fontSize: 12 }}>{error}</div>}
      </div>
    </div>
  );
}
