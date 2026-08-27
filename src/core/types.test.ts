import { describe, it, expect } from 'vitest';
import { genId } from './id';
import type { Project } from './types';
import { emptyProject } from './types';

describe('types', () => {
  it('emptyProject 生成空工程', () => {
    const p: Project = emptyProject('测试');
    expect(p.name).toBe('测试');
    expect(p.parameters).toEqual([]);
    expect(p.meshes).toEqual([]);
    expect(p.keyforms).toEqual([]);
  });
  it('genId 前缀递增且唯一', () => {
    const a = genId('mesh');
    const b = genId('mesh');
    expect(a).toMatch(/^mesh-/);
    expect(a).not.toBe(b);
  });
});
