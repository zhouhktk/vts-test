import type { Keyform, Vec2 } from '../types';

export interface BoundingPair {
  lo: Keyform | null;
  hi: Keyform | null;
  t: number;
}

/** 在升序 keyform 列表中定位 v 的相邻对（含夹紧与精确命中）。 */
export function pickBoundingPair(forms: Keyform[], v: number): BoundingPair {
  if (forms.length === 0) return { lo: null, hi: null, t: 0 };
  const sorted = [...forms].sort((a, b) => a.value - b.value);
  if (v <= sorted[0]!.value) return { lo: sorted[0]!, hi: null, t: 0 };
  if (v >= sorted[sorted.length - 1]!.value) return { lo: sorted[sorted.length - 1]!, hi: null, t: 0 };
  for (let i = 0; i + 1 < sorted.length; i++) {
    const lo = sorted[i]!, hi = sorted[i + 1]!;
    if (v >= lo.value && v <= hi.value) {
      const span = hi.value - lo.value;
      return { lo, hi, t: span === 0 ? 0 : (v - lo.value) / span };
    }
  }
  return { lo: sorted[sorted.length - 1]!, hi: null, t: 0 };
}

export interface BlendedForm { vertexOffsets: Vec2[]; opacity: number }

/** 相邻两个 keyform 的线性混合（M2 采用线性；M3 若 VTS 对照发现曲线差异，在此切换）。 */
export function blendKeyformOffsets(
  lo: { vertexOffsets: Vec2[]; opacity: number },
  hi: { vertexOffsets: Vec2[]; opacity: number } | null,
  t: number,
): BlendedForm {
  if (!hi || t <= 0) return { vertexOffsets: lo.vertexOffsets.map((o) => ({ ...o })), opacity: lo.opacity };
  const lerp = (a: number, b: number) => a + (b - a) * t;
  return {
    vertexOffsets: lo.vertexOffsets.map((o, i) => ({ x: lerp(o.x, hi.vertexOffsets[i]?.x ?? o.x), y: lerp(o.y, hi.vertexOffsets[i]?.y ?? o.y) })),
    opacity: lerp(lo.opacity, hi.opacity),
  };
}
