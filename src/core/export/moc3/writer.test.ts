import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { writeMoc3 } from './writer';
import { readMoc3, readSectionTable } from './reader';
import { MIN_FILE_SIZE } from './spec';
import type { Moc3Doc } from './doc';

const FIXTURE = fileURLToPath(new URL('../../../../test/fixtures/sample.moc3', import.meta.url));
const hasFixture = () => existsSync(FIXTURE);

const CANVAS = { pixelsPerUnit: 1000, xOrigin: 500, yOrigin: 500, width: 1000, height: 1000 };
const QUAD = [
  { x: 0, y: 0 },
  { x: 100, y: 0 },
  { x: 100, y: 100 },
  { x: 0, y: 100 },
];
const QUAD_UV = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];

/** 单参数 + 单部件 + 单网格（4 顶点 / 2 keyform）的最小模型。 */
function minimalDoc(): Moc3Doc {
  return {
    version: 3,
    canvas: CANVAS,
    parameters: [{ id: 'ParamEyeLOpen', min: 0, max: 1, default: 1 }],
    parts: [{ id: 'Part1' }],
    drawables: [
      {
        id: 'ArtMesh1',
        textureIndex: 0,
        renderOrder: 500,
        opacity: 1,
        vertices: QUAD,
        uvs: QUAD_UV,
        indices: [0, 1, 2, 0, 2, 3],
        keyforms: [
          { parameterIndexes: [0], values: [0], vertices: QUAD, opacity: 1 },
          { parameterIndexes: [0], values: [1], vertices: QUAD.map((v) => ({ x: v.x, y: v.y + 2 })), opacity: 0.5 },
        ],
      },
    ],
  };
}

/** 断言：文件头部字段 + 所有非零指针槽均落在文件长度内。 */
function assertLayout(bytes: Uint8Array): void {
  expect(bytes.length).toBeGreaterThanOrEqual(MIN_FILE_SIZE);
  expect(String.fromCharCode(bytes[0]!, bytes[1]!, bytes[2]!, bytes[3]!)).toBe('MOC3');
  expect(bytes[4]).toBe(3); // V4.00
  expect(bytes[5]).toBe(0); // 小端
  const table = readSectionTable(bytes);
  for (let i = 0; i < table.length; i++) {
    if (table[i] !== 0) expect(table[i]!).toBeLessThan(bytes.length);
  }
}

describe('writeMoc3 roundtrip', () => {
  it('minimalDoc：头部/指针表自洽 + 语义深相等', () => {
    const doc = minimalDoc();
    const bytes = writeMoc3(doc);
    assertLayout(bytes);
    const doc2 = readMoc3(bytes);
    expect(doc2.parameters).toEqual(doc.parameters);
    expect(doc2.canvas).toEqual(doc.canvas);
    expect(doc2.parts).toEqual(doc.parts);
    expect(doc2.drawables).toEqual(doc.drawables);
    // 关键形字段逐一锁定（深相等的失败信息不够定位时用）
    const d2 = doc2.drawables[0]!;
    expect(d2.id).toBe('ArtMesh1');
    expect(d2.vertices).toEqual(QUAD);
    expect(d2.uvs).toEqual(QUAD_UV);
    expect(d2.indices).toEqual([0, 1, 2, 0, 2, 3]);
    expect(d2.keyforms).toHaveLength(2);
    expect(d2.keyforms.map((k) => k.parameterIndexes)).toEqual([[0], [0]]);
    expect(d2.keyforms.map((k) => k.values[0])).toEqual([0, 1]);
    expect(d2.keyforms[1]!.vertices).toEqual(QUAD.map((v) => ({ x: v.x, y: v.y + 2 })));
    expect(d2.keyforms.map((k) => k.opacity)).toEqual([1, 0.5]);
  });

  it('静态 mesh（无参数绑定）：读回 1 个空元组 keyform', () => {
    const doc: Moc3Doc = {
      version: 3,
      canvas: CANVAS,
      parameters: [],
      parts: [],
      drawables: [
        {
          id: 'ArtMeshStatic',
          textureIndex: 0,
          renderOrder: 0,
          opacity: 1,
          vertices: QUAD,
          uvs: QUAD_UV,
          indices: [0, 1, 2, 0, 2, 3],
          keyforms: [{ parameterIndexes: [], values: [], vertices: QUAD, opacity: 1 }],
        },
      ],
    };
    const bytes = writeMoc3(doc);
    assertLayout(bytes);
    const doc2 = readMoc3(bytes);
    expect(doc2.drawables).toEqual(doc.drawables);
    expect(doc2.drawables[0]!.keyforms).toEqual([
      { parameterIndexes: [], values: [], vertices: QUAD, opacity: 1 },
    ]);
  });

  it('多参数（2×3 键 = 6 keyform）：values 元组顺序完全一致（锁定混合进制）', () => {
    const expectedTuples = [
      [0, 0], [1, 0],
      [0, 10], [1, 10],
      [0, 20], [1, 20],
    ];
    const keyforms = expectedTuples.map((values) => ({
      parameterIndexes: [0, 1],
      values,
      vertices: QUAD,
      opacity: 1,
    }));
    const doc: Moc3Doc = {
      version: 3,
      canvas: CANVAS,
      parameters: [
        { id: 'ParamA', min: 0, max: 1, default: 0 },
        { id: 'ParamB', min: 0, max: 20, default: 0 },
      ],
      parts: [],
      drawables: [
        { id: 'ArtMeshMulti', textureIndex: 0, renderOrder: 0, opacity: 1, vertices: QUAD, uvs: QUAD_UV, indices: [0, 1, 2, 0, 2, 3], keyforms },
      ],
    };
    const bytes = writeMoc3(doc);
    assertLayout(bytes);
    const doc2 = readMoc3(bytes);
    expect(doc2.drawables).toEqual(doc.drawables);
    expect(doc2.drawables[0]!.keyforms.map((k) => k.values)).toEqual(expectedTuples);
  });

  it.skipIf(!hasFixture())('Hiyori 全文件 roundtrip：doc2 == doc1（最强验证）', () => {
    const doc1 = readMoc3(new Uint8Array(readFileSync(FIXTURE)));
    const bytes = writeMoc3(doc1);
    assertLayout(bytes);
    const doc2 = readMoc3(bytes);
    expect(doc2).toEqual(doc1);
  });
});

describe('writeMoc3 输入校验', () => {
  it('version ≠ 3 抛错（仅支持写 V4.00）', () => {
    const doc = minimalDoc();
    doc.version = 4;
    expect(() => writeMoc3(doc)).toThrow('仅支持 V4.00');
  });

  it('keyform 引用不存在的参数抛错', () => {
    const doc = minimalDoc();
    doc.drawables[0]!.keyforms[0]!.parameterIndexes = [7];
    expect(() => writeMoc3(doc)).toThrow('不存在');
  });

  it('keyform 顶点数与 mesh 不匹配抛错', () => {
    const doc = minimalDoc();
    doc.drawables[0]!.keyforms[1]!.vertices = QUAD.slice(0, 2);
    expect(() => writeMoc3(doc)).toThrow('顶点');
  });

  it('values 数与 parameterIndexes 数不一致抛错', () => {
    const doc = minimalDoc();
    doc.drawables[0]!.keyforms[0]!.values = [0, 1];
    expect(() => writeMoc3(doc)).toThrow('values');
  });

  it('同一 mesh 内 keyform 的 parameterIndexes 不一致抛错', () => {
    const doc = minimalDoc();
    doc.drawables[0]!.keyforms[1]!.parameterIndexes = [];
    doc.drawables[0]!.keyforms[1]!.values = [];
    expect(() => writeMoc3(doc)).toThrow('parameterIndexes');
  });

  it('indices 越界抛错', () => {
    const doc = minimalDoc();
    doc.drawables[0]!.indices = [0, 1, 99];
    expect(() => writeMoc3(doc)).toThrow('越界');
  });
});
