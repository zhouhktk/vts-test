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
    <aside className="panel panel-right">
      <div className="panel-header">
        <div className="panel-title"><b>参数</b>PARAMETERS</div>
        <span className="panel-count">{props.project.parameters.length}</span>
      </div>
      <div className="panel-body">
        {props.project.parameters.length === 0 ? (
          <div className="empty-state">暂无参数<br />添加参数以驱动网格形变</div>
        ) : (
          props.project.parameters.map((param) => {
            const value = props.paramValues[param.id] ?? param.default;
            const span = param.max - param.min;
            const fill = span !== 0 ? ((value - param.min) / span) * 100 : 0;
            const dirty = value !== param.default;
            return (
              <div key={param.id} className="param-item">
                <div className="param-row">
                  <span className="param-name" title={param.id}>{param.name || param.id}</span>
                  <span className={`param-value${dirty ? ' dirty' : ''}`}>{value.toFixed(2)}</span>
                  <button
                    className="btn btn-mini"
                    onClick={() => props.onValueChange(param.id, param.default)}
                    title="恢复默认值"
                  >
                    ↺
                  </button>
                </div>
                <input
                  type="range"
                  min={param.min} max={param.max} step={0.01} value={value}
                  onChange={(e) => props.onValueChange(param.id, Number(e.target.value))}
                  style={{ '--fill': `${fill}%` } as React.CSSProperties}
                />
              </div>
            );
          })
        )}

        <div className="form-section">
          <div className="form-title">新增参数</div>
          <div className="field-grid">
            <div className="field-label">ID</div>
            <input
              type="text"
              placeholder="如 ParamEyeLOpen"
              value={form.id}
              onChange={(e) => setForm({ ...form, id: e.target.value })}
            />
            <div className="field-label">显示名</div>
            <input
              type="text"
              placeholder="留空则使用 ID"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
            <div className="field-label">MIN / MAX / DEFAULT</div>
            <div className="field-row">
              <input
                type="number" value={form.min}
                onChange={(e) => setForm({ ...form, min: Number(e.target.value) })}
                title="最小值"
              />
              <input
                type="number" value={form.max}
                onChange={(e) => setForm({ ...form, max: Number(e.target.value) })}
                title="最大值"
              />
              <input
                type="number" value={form.default}
                onChange={(e) => setForm({ ...form, default: Number(e.target.value) })}
                title="默认值"
              />
            </div>
          </div>
          <button className="btn btn-primary btn-block" onClick={add}>＋ 添加参数</button>
          {error && <div className="form-error">{error}</div>}
        </div>
      </div>
    </aside>
  );
}
