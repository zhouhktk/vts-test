import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readMoc3 } from './reader';

const FIXTURE = fileURLToPath(new URL('../../../../test/fixtures/sample.moc3', import.meta.url));
const hasFixture = () => existsSync(FIXTURE);

describe.skipIf(!hasFixture())('readMoc3 golden（Hiyori）', () => {
  const doc = hasFixture() ? readMoc3(new Uint8Array(readFileSync(FIXTURE))) : null;

  it('版本与画布黄金值', () => {
    expect(doc!.version).toBe(3); // 版本字节原始值：3 = 4.00
    expect(doc!.canvas.pixelsPerUnit).toBe(2976);
    expect(doc!.canvas.xOrigin).toBe(1488);
    expect(doc!.canvas.yOrigin).toBe(2087.5);
    expect(doc!.canvas.width).toBe(2976);
    expect(doc!.canvas.height).toBe(4175);
  });

  it('参数表：70 个，含 ParamAngleX 且 min/max/default 合理', () => {
    expect(doc!.parameters.length).toBe(70);
    const ids = doc!.parameters.map((p) => p.id);
    expect(ids).toContain('ParamAngleX');
    expect(ids).toContain('ParamEyeLOpen'); // model3.json Groups 交叉验证
    expect(ids).toContain('ParamMouthOpenY');
    // 黄金值（fixture 实测锁定）
    const ax = doc!.parameters.find((p) => p.id === 'ParamAngleX')!;
    expect(ax.min).toBe(-30);
    expect(ax.max).toBe(30);
    expect(ax.default).toBe(0);
    const eye = doc!.parameters.find((p) => p.id === 'ParamEyeLOpen')!;
    expect(eye.min).toBe(0);
    expect(eye.max).toBeCloseTo(1.2, 5); // f32 存储：1.2000000476837158
    expect(eye.default).toBe(1);
    // 全参数通用合理性
    for (const p of doc!.parameters) {
      expect(p.min).toBeLessThan(p.max);
      expect(p.default).toBeGreaterThanOrEqual(p.min);
      expect(p.default).toBeLessThanOrEqual(p.max);
    }
  });

  it('部件表：24 个，id 非空', () => {
    expect(doc!.parts.length).toBe(24);
    expect(doc!.parts.every((p) => p.id.length > 0)).toBe(true);
    expect(doc!.parts[0]!.id).toBe('PartCore');
  });

  it('drawable：134 个，顶点/UV/索引规模自洽', () => {
    expect(doc!.drawables.length).toBe(134);
    for (const d of doc!.drawables) {
      expect(d.vertices.length).toBe(d.uvs.length);
      expect(d.vertices.length).toBeGreaterThan(2);
      expect(d.indices.every((i) => i < d.vertices.length)).toBe(true);
      expect(d.indices.length % 3).toBe(0);
      expect(d.textureIndex).toBeLessThan(2); // model3.json: 2 张纹理
    }
  });

  it('首个 mesh 黄金值（ArtMesh93，单参数线性绑定）', () => {
    const m = doc!.drawables[0]!;
    expect(m.id).toBe('ArtMesh93');
    expect(m.textureIndex).toBe(1);
    expect(m.vertices).toHaveLength(26);
    expect(m.uvs).toHaveLength(26);
    expect(m.indices).toHaveLength(96);
    expect(m.renderOrder).toBe(500); // 首个 keyform 的 draw_order
    expect(m.opacity).toBe(1);
    // 绑 ParamRibbon（参数索引 39），3 个 keyform 线性对应 keys [-1, 0, 1]
    expect(m.keyforms).toHaveLength(3);
    expect(m.keyforms.map((k) => k.parameterIndexes)).toEqual([[39], [39], [39]]);
    expect(m.keyforms.map((k) => k.values[0])).toEqual([-1, 0, 1]);
    for (const k of m.keyforms) expect(k.vertices).toHaveLength(26);
  });

  it('关键形：总数 1242；绑定参数数分布实测（0×14、1×54、2×38、3×28）', () => {
    const total = doc!.drawables.reduce((s, d) => s + d.keyforms.length, 0);
    expect(total).toBe(1242);
    expect(doc!.drawables.some((d) => d.keyforms.length > 0)).toBe(true);
    // 实证修正：Hiyori 有 14 个网格不绑定任何参数（静态网格，空笛卡尔积 = 1 个
    // keyform、参数元组为空），故不断言 parameterIndexes 非空；其余网格绑 1-3 个参数。
    // 依据：moc3-rs puppet do_interpolate 的 base_index 编码（空积=1）+ fixture 直方图实测。
    const hist = new Map<number, number>();
    for (const d of doc!.drawables) {
      const n = d.keyforms[0] ? d.keyforms[0].parameterIndexes.length : 0;
      hist.set(n, (hist.get(n) ?? 0) + 1);
    }
    expect(hist.get(0)).toBe(14);
    expect(hist.get(1)).toBe(54);
    expect(hist.get(2)).toBe(38);
    expect(hist.get(3)).toBe(28);
    // keyform 参数索引与键值均有效（静态网格 0 绑定，元组为空，跳过值域检查）
    for (const d of doc!.drawables) {
      for (const k of d.keyforms) {
        expect(k.values.length).toBe(k.parameterIndexes.length);
        for (let j = 0; j < k.parameterIndexes.length; j++) {
          const p = doc!.parameters[k.parameterIndexes[j]!]!;
          expect(k.values[j]).toBeGreaterThanOrEqual(p.min - 1e-6);
          expect(k.values[j]).toBeLessThanOrEqual(p.max + 1e-6);
        }
        expect(k.vertices.length).toBe(d.vertices.length);
      }
    }
  });

  it('多参数笛卡尔积顺序黄金值（ArtMesh99：2 参数 × 3 键 = 9 keyform）', () => {
    // 锁定混合进制分解顺序：第 0 个绑定参数（ParamBustY）最快变化。
    // 依据：moc3-rs puppet do_interpolate 的 base_index 累加式（lower_0*1 +
    // lower_1*L0 + ...）+ 本 fixture 实测元组序列，供 T14 writer round-trip 对齐。
    const m = doc!.drawables.find((d) => d.id === 'ArtMesh99')!;
    expect(m).toBeDefined();
    expect(m.keyforms).toHaveLength(9);
    const bustY = doc!.parameters.findIndex((p) => p.id === 'ParamBustY');
    const bodyAngleX = doc!.parameters.findIndex((p) => p.id === 'ParamBodyAngleX');
    expect(m.keyforms[0]!.parameterIndexes).toEqual([bustY, bodyAngleX]);
    expect(m.keyforms.map((k) => k.values)).toEqual([
      [-1, -10], [0, -10], [1, -10],
      [-1, 0], [0, 0], [1, 0],
      [-1, 10], [0, 10], [1, 10],
    ]);
  });

  it('顶点坐标在画布范围内（合理界）', () => {
    // 实证：根网格坐标为像素量级（首形态全体顶点 x∈[-137,158]、y∈[-946,105]，可为负/
    // 越界），绑父变形器的网格存局部小坐标（M3 子集不含变形器语义），故只做有限性检查。
    for (const d of doc!.drawables) {
      for (const v of d.vertices) {
        expect(Number.isFinite(v.x)).toBe(true);
        expect(Number.isFinite(v.y)).toBe(true);
      }
    }
  });
});
