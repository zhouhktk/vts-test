import { describe, it, expect } from 'vitest';
import { addParameter, updateParameter, removeParameter } from './paramOps';
import { emptyProject, type Project } from '../types';

describe('paramOps', () => {
  it('addParameter 校验 id 唯一/区间合法/default 在区间内', () => {
    let p = emptyProject('t');
    p = addParameter(p, { id: 'ParamEyeLOpen', name: '左眼开闭', min: 0, max: 1, default: 1 });
    expect(p.parameters).toHaveLength(1);
    expect(() => addParameter(p, { id: 'ParamEyeLOpen', name: 'x', min: 0, max: 1, default: 1 })).toThrow();
    expect(() => addParameter(p, { id: 'Bad', name: 'x', min: 1, max: 0, default: 0 })).toThrow();
    expect(() => addParameter(p, { id: 'Bad2', name: 'x', min: 0, max: 1, default: 2 })).toThrow();
    expect(() => addParameter(p, { id: '', name: 'x', min: 0, max: 1, default: 0 })).toThrow();
  });

  it('updateParameter 对合并后的值重校验约束', () => {
    let p = emptyProject('t');
    p = addParameter(p, { id: 'A', name: 'a', min: 0, max: 10, default: 5 });
    p = updateParameter(p, 'A', { min: 2 });
    expect(p.parameters[0]!.min).toBe(2);
    expect(p.parameters[0]!.default).toBe(5);
    expect(() => updateParameter(p, 'A', { min: 9 })).toThrow(); // min:9 → default 5 落到新区间 [9,10] 之外
  });

  it('removeParameter 级联删除相关 keyforms', () => {
    let p: Project = emptyProject('t');
    p = addParameter(p, { id: 'A', name: 'a', min: 0, max: 1, default: 0 });
    p = { ...p, meshes: [{ id: 'm', name: 'm', textureIndex: 0, vertices: [], uvs: [], indices: [], renderOrder: 0, opacity: 1 }] };
    p = { ...p, keyforms: [{ meshId: 'm', parameterId: 'A', value: 1, vertexOffsets: [], opacity: 1 }] };
    p = removeParameter(p, 'A');
    expect(p.parameters).toHaveLength(0);
    expect(p.keyforms).toHaveLength(0);
  });
});
