import { describe, it, expect } from 'vitest';
import { evaluateProject, allAtDefault, projectDefaults } from './evaluate';
import type { Project } from '../types';

function buildProject(): Project {
  return {
    name: 't',
    parameters: [{ id: 'P', name: 'p', min: 0, max: 1, default: 1 }],
    meshes: [{
      id: 'm', name: 'm', textureIndex: 0,
      vertices: [{ x: 0, y: 0 }, { x: 10, y: 0 }],
      uvs: [{ x: 0, y: 0 }, { x: 1, y: 0 }],
      indices: [0, 1, 0], renderOrder: 0, opacity: 1,
    }],
    keyforms: [
      { meshId: 'm', parameterId: 'P', value: 1, vertexOffsets: [{ x: 0, y: 0 }, { x: 0, y: 0 }], opacity: 1 },
      { meshId: 'm', parameterId: 'P', value: 0, vertexOffsets: [{ x: 0, y: -5 }, { x: 0, y: -5 }], opacity: 0.2 },
    ],
  };
}

describe('evaluateProject', () => {
  it('命中关键点 0 → 用 keyform@0', () => {
    const r = evaluateProject(buildProject(), { P: 0 });
    expect(r[0]!.vertices[0]).toEqual({ x: 0, y: -5 });
    expect(r[0]!.opacity).toBeCloseTo(0.2);
  });
  it('两关键点之间线性插值', () => {
    const r = evaluateProject(buildProject(), { P: 0.5 });
    expect(r[0]!.vertices[0]).toEqual({ x: 0, y: -2.5 });
    expect(r[0]!.opacity).toBeCloseTo(0.6);
  });
  it('无 keyform 的网格返回基准形态', () => {
    const p = buildProject();
    p.keyforms = [];
    const r = evaluateProject(p, { P: 0.3 });
    expect(r[0]!.vertices[0]).toEqual({ x: 0, y: 0 });
  });
  it('参数缺省时取 default', () => {
    const r = evaluateProject(buildProject(), {});
    expect(r[0]!.vertices[0]).toEqual({ x: 0, y: 0 });
  });
  it('网格被多个参数驱动时抛错（M2 约束）', () => {
    const p = buildProject();
    p.parameters.push({ id: 'Q', name: 'q', min: 0, max: 1, default: 0 });
    p.keyforms.push({ meshId: 'm', parameterId: 'Q', value: 0, vertexOffsets: [{ x: 1, y: 1 }, { x: 1, y: 1 }], opacity: 1 });
    expect(() => evaluateProject(p, { P: 0.5, Q: 0.5 })).toThrow(/M2/);
  });
});

describe('allAtDefault / projectDefaults', () => {
  it('projectDefaults 输出默认值表', () => {
    expect(projectDefaults(buildProject())).toEqual({ P: 1 });
  });
  it('allAtDefault 判定', () => {
    const p = buildProject();
    expect(allAtDefault(p, { P: 1 })).toBe(true);
    expect(allAtDefault(p, { P: 0.5 })).toBe(false);
    expect(allAtDefault(p, {})).toBe(true); // 缺省=default
  });
});
