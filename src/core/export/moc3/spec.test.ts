import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  MOC3_MAGIC,
  HEADER_SIZE,
  TABLE,
  TABLE_SLOTS,
  RUNTIME_DATA_START,
  HEADER_RESERVE,
  MIN_FILE_SIZE,
  MOC3_VERSIONS,
  COUNT_FIELDS_BASE,
  COUNT_FIELDS_V402,
  ID_SIZE,
  OFF_COUNT_INFO,
  OFF_CANVAS_INFO,
  OFF_PARTS,
  OFF_DEFORMERS,
  OFF_WARP_DEFORMERS,
  OFF_ROTATION_DEFORMERS,
  OFF_ART_MESHES,
  OFF_PARAMETERS,
  OFF_PART_KEYFORMS,
  OFF_WARP_DEFORMER_KEYFORMS,
  OFF_ROTATION_DEFORMER_KEYFORMS,
  OFF_ART_MESH_KEYFORMS,
  OFF_KEYFORM_POSITIONS,
  OFF_PARAMETER_BINDING_INDICES,
  OFF_KEYFORM_BINDINGS,
  OFF_PARAMETER_BINDINGS,
  OFF_KEYS,
  OFF_UVS,
  OFF_VERTEX_INDICES,
  OFF_ART_MESH_MASKS,
  OFF_DRAW_ORDER_GROUPS,
  OFF_DRAW_ORDER_GROUP_OBJECTS,
  OFF_GLUES,
  OFF_GLUE_INFOS,
  OFF_GLUE_KEYFORMS,
  OFF_WARP_DEFORMER_KEYFORMS_V303,
  OFF_PARAMETER_EXTENSIONS,
  OFF_WARP_DEFORMER_KEYFORMS_V402,
  OFF_ROTATION_DEFORMER_KEYFORMS_V402,
  OFF_ART_MESH_KEYFORMS_V402,
  OFF_KEYFORM_MULTIPLY_COLORS,
  OFF_KEYFORM_SCREEN_COLORS,
  OFF_PARAMETERS_V402,
  OFF_BLEND_SHAPE_PARAMETER_BINDINGS,
  OFF_BLEND_SHAPE_KEYFORM_BINDINGS,
  OFF_BLEND_SHAPE_WARP_DEFORMERS,
  OFF_BLEND_SHAPE_ART_MESHES,
  OFF_BLEND_SHAPE_CONSTRAINT_INDICES,
  OFF_BLEND_SHAPE_CONSTRAINTS,
  OFF_BLEND_SHAPE_CONSTRAINT_VALUES,
  COUNT_NAMES,
  COUNT_PARTS,
  COUNT_DEFORMERS,
  COUNT_WARP_DEFORMERS,
  COUNT_ROTATION_DEFORMERS,
  COUNT_ART_MESHES,
  COUNT_PARAMETERS,
  COUNT_PART_KEYFORMS,
  COUNT_WARP_DEFORMER_KEYFORMS,
  COUNT_ROTATION_DEFORMER_KEYFORMS,
  COUNT_ART_MESH_KEYFORMS,
  COUNT_KEYFORM_POSITIONS,
  COUNT_PARAMETER_BINDING_INDICES,
  COUNT_KEYFORM_BINDINGS,
  COUNT_PARAMETER_BINDINGS,
  COUNT_KEYS,
  COUNT_UVS,
  COUNT_VERTEX_INDICES,
  COUNT_ART_MESH_MASKS,
  COUNT_DRAW_ORDER_GROUPS,
  COUNT_DRAW_ORDER_GROUP_OBJECTS,
  COUNT_GLUES,
  COUNT_GLUE_INFOS,
  COUNT_GLUE_KEYFORMS,
  PART_IDS_OFF,
  PART_PARENT_PART_OFF,
  PARAM_IDS_OFF,
  PARAM_BINDING_SOURCES_STARTS_OFF,
  PARAM_BINDING_SOURCES_COUNTS_OFF,
  MESH_IDS_OFF,
  MESH_VERTEX_COUNTS_OFF,
  MESH_VERTEX_INDEX_SOURCES_STARTS_OFF,
  MESH_VERTEX_INDEX_SOURCES_COUNTS_OFF,
  AMK_OPACITIES_OFF,
  AMK_POSITION_SOURCES_STARTS_OFF,
  KB_PBI_SOURCES_STARTS_OFF,
  PB_KEYS_SOURCES_COUNTS_OFF,
} from './spec';
import { readHeader, readSectionTable, readCountInfo, readCanvasInfo } from './reader';

const FIXTURE = fileURLToPath(new URL('../../../../test/fixtures/sample.moc3', import.meta.url));
const hasFixture = () => existsSync(FIXTURE);
const loadFixture = () => new Uint8Array(readFileSync(FIXTURE));

describe('moc3 spec 常量（与 moc3-rs src/data.rs 对齐）', () => {
  it('头部与指针表布局', () => {
    expect(MOC3_MAGIC).toBe('MOC3');
    expect(HEADER_SIZE).toBe(64);
    expect(TABLE).toBe(64);
    expect(TABLE_SLOTS).toBe(160);
    expect(RUNTIME_DATA_START).toBe(704);
    expect(HEADER_RESERVE).toBe(1984);
    expect(MIN_FILE_SIZE).toBe(4096);
    expect(ID_SIZE).toBe(64);
  });

  it('版本字节 → 版本名映射', () => {
    expect(MOC3_VERSIONS).toEqual({ 1: '3.00', 2: '3.03', 3: '4.00', 4: '4.02' });
  });

  it('CountInfo 字段数：基础 23 项，V4.02 追加至 32 项', () => {
    expect(COUNT_FIELDS_BASE).toBe(23);
    expect(COUNT_FIELDS_V402).toBe(32);
  });

  it('CountInfo 计数索引语义 0..22 顺序', () => {
    expect(COUNT_PARTS).toBe(0);
    expect(COUNT_DEFORMERS).toBe(1);
    expect(COUNT_WARP_DEFORMERS).toBe(2);
    expect(COUNT_ROTATION_DEFORMERS).toBe(3);
    expect(COUNT_ART_MESHES).toBe(4);
    expect(COUNT_PARAMETERS).toBe(5);
    expect(COUNT_PART_KEYFORMS).toBe(6);
    expect(COUNT_WARP_DEFORMER_KEYFORMS).toBe(7);
    expect(COUNT_ROTATION_DEFORMER_KEYFORMS).toBe(8);
    expect(COUNT_ART_MESH_KEYFORMS).toBe(9);
    expect(COUNT_KEYFORM_POSITIONS).toBe(10);
    expect(COUNT_PARAMETER_BINDING_INDICES).toBe(11);
    expect(COUNT_KEYFORM_BINDINGS).toBe(12);
    expect(COUNT_PARAMETER_BINDINGS).toBe(13);
    expect(COUNT_KEYS).toBe(14);
    expect(COUNT_UVS).toBe(15);
    expect(COUNT_VERTEX_INDICES).toBe(16);
    expect(COUNT_ART_MESH_MASKS).toBe(17);
    expect(COUNT_DRAW_ORDER_GROUPS).toBe(18);
    expect(COUNT_DRAW_ORDER_GROUP_OBJECTS).toBe(19);
    expect(COUNT_GLUES).toBe(20);
    expect(COUNT_GLUE_INFOS).toBe(21);
    expect(COUNT_GLUE_KEYFORMS).toBe(22);
    expect(COUNT_NAMES).toHaveLength(COUNT_FIELDS_V402);
    // 对齐抽查：COUNT_NAMES 与 COUNT_* 索引一一对应
    expect(COUNT_NAMES[COUNT_PARAMETERS]).toBe('parameters');
    expect(COUNT_NAMES[COUNT_ART_MESH_KEYFORMS]).toBe('art_mesh_keyforms');
    expect(COUNT_NAMES[COUNT_KEYS]).toBe('keys');
  });

  it('各节字段内偏移（相对节基址槽的槽位位移）', () => {
    // Parts（基址 OFF_PARTS=72）
    expect(PART_IDS_OFF).toBe(4);
    expect(PART_PARENT_PART_OFF).toBe(28);
    // Parameters（基址 OFF_PARAMETERS=260）
    expect(PARAM_IDS_OFF).toBe(4);
    expect(PARAM_BINDING_SOURCES_STARTS_OFF).toBe(28);
    expect(PARAM_BINDING_SOURCES_COUNTS_OFF).toBe(32);
    // ArtMeshes（基址 OFF_ART_MESHES=180；+0..+12 为运行时内联区，字段自 +16 起）
    expect(MESH_IDS_OFF).toBe(16);
    expect(MESH_VERTEX_COUNTS_OFF).toBe(56);
    expect(MESH_VERTEX_INDEX_SOURCES_STARTS_OFF).toBe(64);
    expect(MESH_VERTEX_INDEX_SOURCES_COUNTS_OFF).toBe(68);
    // ArtMeshKeyforms（基址 OFF_ART_MESH_KEYFORMS=336）
    expect(AMK_OPACITIES_OFF).toBe(0);
    expect(AMK_POSITION_SOURCES_STARTS_OFF).toBe(8);
    // KeyformBindings（基址 OFF_KEYFORM_BINDINGS=356）
    expect(KB_PBI_SOURCES_STARTS_OFF).toBe(0);
    // ParameterBindings（基址 OFF_PARAMETER_BINDINGS=364）
    expect(PB_KEYS_SOURCES_COUNTS_OFF).toBe(4);
  });

  it('指针表槽位偏移（0x40 起的字段指针表）', () => {
    expect(OFF_COUNT_INFO).toBe(64);
    expect(OFF_CANVAS_INFO).toBe(68);
    expect(OFF_PARTS).toBe(72);
    expect(OFF_DEFORMERS).toBe(104);
    expect(OFF_WARP_DEFORMERS).toBe(140);
    expect(OFF_ROTATION_DEFORMERS).toBe(164);
    expect(OFF_ART_MESHES).toBe(180);
    expect(OFF_PARAMETERS).toBe(260);
    expect(OFF_PART_KEYFORMS).toBe(296);
    expect(OFF_WARP_DEFORMER_KEYFORMS).toBe(300);
    expect(OFF_ROTATION_DEFORMER_KEYFORMS).toBe(308);
    expect(OFF_ART_MESH_KEYFORMS).toBe(336);
    expect(OFF_KEYFORM_POSITIONS).toBe(348);
    expect(OFF_PARAMETER_BINDING_INDICES).toBe(352);
    expect(OFF_KEYFORM_BINDINGS).toBe(356);
    expect(OFF_PARAMETER_BINDINGS).toBe(364);
    expect(OFF_KEYS).toBe(372);
    expect(OFF_UVS).toBe(376);
    expect(OFF_VERTEX_INDICES).toBe(380);
    expect(OFF_ART_MESH_MASKS).toBe(384);
    expect(OFF_DRAW_ORDER_GROUPS).toBe(388);
    expect(OFF_DRAW_ORDER_GROUP_OBJECTS).toBe(408);
    expect(OFF_GLUES).toBe(420);
    expect(OFF_GLUE_INFOS).toBe(456);
    expect(OFF_GLUE_KEYFORMS).toBe(464);
    expect(OFF_WARP_DEFORMER_KEYFORMS_V303).toBe(468);
    expect(OFF_PARAMETER_EXTENSIONS).toBe(472);
    expect(OFF_WARP_DEFORMER_KEYFORMS_V402).toBe(484);
    expect(OFF_ROTATION_DEFORMER_KEYFORMS_V402).toBe(488);
    expect(OFF_ART_MESH_KEYFORMS_V402).toBe(492);
    expect(OFF_KEYFORM_MULTIPLY_COLORS).toBe(496);
    expect(OFF_KEYFORM_SCREEN_COLORS).toBe(508);
    expect(OFF_PARAMETERS_V402).toBe(520);
    expect(OFF_BLEND_SHAPE_PARAMETER_BINDINGS).toBe(532);
    expect(OFF_BLEND_SHAPE_KEYFORM_BINDINGS).toBe(544);
    expect(OFF_BLEND_SHAPE_WARP_DEFORMERS).toBe(564);
    expect(OFF_BLEND_SHAPE_ART_MESHES).toBe(576);
    expect(OFF_BLEND_SHAPE_CONSTRAINT_INDICES).toBe(588);
    expect(OFF_BLEND_SHAPE_CONSTRAINTS).toBe(592);
    expect(OFF_BLEND_SHAPE_CONSTRAINT_VALUES).toBe(604);
  });
});

/** 构造 64 字节合成头部（其余槽位为零）。 */
function makeHeader(magic: string, version: number, endian: number): Uint8Array {
  const buf = new Uint8Array(HEADER_SIZE);
  for (let i = 0; i < 4; i++) buf[i] = magic.charCodeAt(i);
  buf[4] = version;
  buf[5] = endian;
  return buf;
}

describe('readHeader（合成 buffer）', () => {
  it('合法头部：小端 V4.00', () => {
    const h = readHeader(makeHeader('MOC3', 3, 0));
    expect(h.magic).toBe('MOC3');
    expect(h.version).toBe(3);
    expect(h.versionName).toBe('4.00');
    expect(h.isBigEndian).toBe(false);
  });

  it('非法 magic 抛错', () => {
    expect(() => readHeader(makeHeader('XOC3', 3, 0))).toThrow(/magic/i);
  });

  it('未知版本字节抛错', () => {
    expect(() => readHeader(makeHeader('MOC3', 99, 0))).toThrow(/版本/);
  });

  it('大端标志非 0 抛错', () => {
    expect(() => readHeader(makeHeader('MOC3', 3, 1))).toThrow(/大端/);
  });

  it('buffer 过小抛错', () => {
    expect(() => readHeader(new Uint8Array(4))).toThrow(/不足/);
  });
});

describe('readCountInfo / readSectionTable（合成 buffer）', () => {
  it('V4.02 读 32 项、V4.00 读 23 项', () => {
    const buf = new Uint8Array(MIN_FILE_SIZE);
    const dv = new DataView(buf.buffer);
    const base = RUNTIME_DATA_START;
    dv.setUint32(OFF_COUNT_INFO, base, true);
    for (let i = 0; i < COUNT_FIELDS_V402; i++) dv.setUint32(base + i * 4, i + 1, true);
    expect(readCountInfo(buf, 4)).toHaveLength(32);
    expect(readCountInfo(buf, 4)![31]).toBe(32);
    expect(readCountInfo(buf, 3)).toHaveLength(23);
    expect(readCountInfo(buf, 3)![22]).toBe(23);
  });

  it('readSectionTable 返回 160 槽小端 u32', () => {
    const buf = new Uint8Array(RUNTIME_DATA_START + 16);
    const dv = new DataView(buf.buffer);
    dv.setUint32(TABLE, 0x12345678, true);
    dv.setUint32(TABLE + 4, 0x0A0B0C0D, true);
    const t = readSectionTable(buf);
    expect(t).toHaveLength(160);
    expect(t[0]).toBe(0x12345678);
    expect(t[1]).toBe(0x0A0B0C0D);
    expect(t[2]).toBe(0);
  });

  it('指针表区不足时抛错（三个读表函数共享防护）', () => {
    const small = new Uint8Array(RUNTIME_DATA_START - 1);
    expect(() => readSectionTable(small)).toThrow(/不足/);
    expect(() => readCountInfo(small, 3)).toThrow(/不足/);
    expect(() => readCanvasInfo(small)).toThrow(/不足/);
  });
});

describe('moc3 fixture（Hiyori，V4.00，443648 字节）', () => {
  it.skipIf(!hasFixture())('readHeader 黄金值', () => {
    const h = readHeader(loadFixture());
    expect(h.magic).toBe('MOC3');
    expect(h.version).toBe(3);
    expect(h.versionName).toBe('4.00');
    expect(h.isBigEndian).toBe(false);
  });

  it.skipIf(!hasFixture())('readCountInfo 23 项黄金值', () => {
    const counts = readCountInfo(loadFixture(), 3);
    expect(counts).toHaveLength(23);
    expect(counts).toEqual([
      24, 104, 50, 54, 134, 70, 24, 271, 151, 1242, 80400, 90, 75, 72, 212, 5644, 10278, 8, 1,
      134, 26, 470, 26,
    ]);
    expect(counts[COUNT_PARAMETERS]).toBe(70);
    expect(counts[COUNT_ART_MESHES]).toBe(134);
  });

  it.skipIf(!hasFixture())('readCanvasInfo 黄金值', () => {
    const c = readCanvasInfo(loadFixture());
    expect(c.pixelsPerUnit).toBe(2976);
    expect(c.xOrigin).toBe(1488);
    expect(c.yOrigin).toBe(2087.5);
    expect(c.width).toBe(2976);
    expect(c.height).toBe(4175);
    expect(c.flags).toBe(0);
  });

  it.skipIf(!hasFixture())('readSectionTable：前几槽黄金值、V4.02 区全零、非零指针在文件内', () => {
    const buf = loadFixture();
    const t = readSectionTable(buf);
    expect(t).toHaveLength(160);
    // 指针表前几槽（黄金值）
    expect(t[0]).toBe(0x7c0);
    expect(t[1]).toBe(0x840);
    expect(t[2]).toBe(0x880);
    // V4.02 区全零：V4.00 无 v4.02 字段。起点为 OFF_PARAMETER_EXTENSIONS=472（0x1D8），
    // 即槽 102 起全零（偏移 468 是 OFF_WARP_DEFORMER_KEYFORMS_V303，v3.03 字段在 V4.00
    // 中有效非零=0x6C400，实测全零区从 0x1D8 起与黄金值一致）。
    const v402FirstSlot = (OFF_PARAMETER_EXTENSIONS - TABLE) / 4;
    for (let i = v402FirstSlot; i < TABLE_SLOTS; i++) expect(t[i]).toBe(0);
    // 所有非零指针都指向文件内部
    for (const p of t) if (p !== 0) expect(p).toBeLessThan(buf.length);
  });
});
