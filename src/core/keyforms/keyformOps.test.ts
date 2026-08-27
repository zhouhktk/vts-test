import { describe, it, expect } from 'vitest';
import { upsertKeyform } from './keyformOps';
import { emptyProject } from '../types';

describe('upsertKeyform', () => {
  it('同 (mesh,param,value) 覆盖，否则追加', () => {
    let p = emptyProject('t');
    p = upsertKeyform(p, 'm', 'P', 1, [{ x: 1, y: 1 }], 1);
    expect(p.keyforms).toHaveLength(1);
    p = upsertKeyform(p, 'm', 'P', 1, [{ x: 2, y: 2 }], 0.5);
    expect(p.keyforms).toHaveLength(1);
    expect(p.keyforms[0]!.vertexOffsets[0]).toEqual({ x: 2, y: 2 });
    expect(p.keyforms[0]!.opacity).toBe(0.5);
    p = upsertKeyform(p, 'm', 'P', 0, [{ x: 0, y: 0 }], 1);
    expect(p.keyforms).toHaveLength(2);
  });
});
