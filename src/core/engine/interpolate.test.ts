import { describe, it, expect } from 'vitest';
import { pickBoundingPair, blendKeyformOffsets } from './interpolate';
import type { Keyform } from '../types';

const kf = (value: number, o: number): Keyform => ({
  meshId: 'm', parameterId: 'p', value,
  vertexOffsets: [{ x: o, y: 0 }], opacity: 1,
});

describe('pickBoundingPair', () => {
  const forms = [kf(0, 0), kf(1, 10)];
  it('命中关键点', () => {
    const r = pickBoundingPair(forms, 1);
    expect(r.lo?.value).toBe(1);
    expect(r.hi).toBeNull();
    expect(r.t).toBe(0);
  });
  it('两点之间', () => {
    const r = pickBoundingPair(forms, 0.25);
    expect(r.lo?.value).toBe(0);
    expect(r.hi?.value).toBe(1);
    expect(r.t).toBeCloseTo(0.25);
  });
  it('区间外夹紧到端点', () => {
    expect(pickBoundingPair(forms, -1).lo?.value).toBe(0);
    expect(pickBoundingPair(forms, 2).lo?.value).toBe(1);
  });
});

describe('blendKeyformOffsets', () => {
  const a = { vertexOffsets: [{ x: 0, y: 0 }, { x: 0, y: 0 }], opacity: 1 };
  const b = { vertexOffsets: [{ x: 10, y: 4 }, { x: -6, y: 8 }], opacity: 0.5 };
  it('t=0.5 线性插值', () => {
    const r = blendKeyformOffsets(a, b, 0.5);
    expect(r.vertexOffsets[0]).toEqual({ x: 5, y: 2 });
    expect(r.vertexOffsets[1]).toEqual({ x: -3, y: 4 });
    expect(r.opacity).toBeCloseTo(0.75);
  });
  it('单侧（hi=null）原样返回', () => {
    const r = blendKeyformOffsets(a, null, 0.7);
    expect(r.vertexOffsets).toEqual(a.vertexOffsets);
    expect(r.opacity).toBe(1);
  });
  it('hi 缺失 offsets 的顶点按 0 偏移插值', () => {
    const lo = { vertexOffsets: [{ x: 10, y: 10 }], opacity: 1 };
    const hi = { vertexOffsets: [], opacity: 1 };
    const r = blendKeyformOffsets(lo, hi, 0.5);
    expect(r.vertexOffsets[0]).toEqual({ x: 5, y: 5 }); // lerp(10, 0)
  });
});
