/**
 * moc3 二进制格式常量（reader/writer 共用的唯一格式地面真相）。
 *
 * 实证结论（2026-08-27，Hiyori fixture 逐字节验证 + MahouTechnologies/moc3-rs src/data.rs 交叉确认）：
 * - moc3 无任何 CRC/校验和（moc3-rs 全文无 crc/checksum，fixture 文件尾为零填充）。
 *   writer 不得写入任何 trailer。
 * - 头部 64 字节：0x00-0x03 = "MOC3"；字节 4 = 版本；字节 5 = 端序标志（0=小端，非 0 大端不支持）。
 * - 0x40 起为"字段指针表"（每槽 4 字节小端 u32，指向文件内数组数据），不是 (offset,count) 对。
 * - 各节字段指针组基址 +0 的槽是 Rust 结构里的 `data` 内联占位（运行时忽略），真实指针在基址 +4 起。
 * - Id 为 64 字节 NUL 填充内联数组（无字符串偏移表）。
 *
 * 参考：https://github.com/MahouTechnologies/moc3-rs（src/data.rs）
 */

export const MOC3_MAGIC = 'MOC3';
export const HEADER_SIZE = 64;
/** 字段指针表起始（紧跟 64 字节头部）。 */
export const TABLE = 64;
/** 指针表物理槽位数（按 v5 预留）。 */
export const TABLE_SLOTS = 160;
/** 指针表之后的运行时数据起始：TABLE + TABLE_SLOTS * 4。 */
export const RUNTIME_DATA_START = 704;
/** 头部 + 指针表 + 运行时数据的保留字节数。 */
export const HEADER_RESERVE = 1984;
export const MIN_FILE_SIZE = 4096;

/** 版本字节 → 版本名。 */
export const MOC3_VERSIONS: Record<number, string> = {
  1: '3.00',
  2: '3.03',
  3: '4.00',
  4: '4.02',
};

/** CountInfo 计数表字段数（V4.00 及以下）。 */
export const COUNT_FIELDS_BASE = 23;
/** CountInfo 计数表字段数（V4.02 追加 blend shape 系列）。 */
export const COUNT_FIELDS_V402 = 32;
/** Id 字段字节数（NUL 填充内联数组）。 */
export const ID_SIZE = 64;

// ----- 指针表槽位（byte 偏移，槽 i 位于 TABLE + i*4） -----
export const OFF_COUNT_INFO = 64;
export const OFF_CANVAS_INFO = 68;
export const OFF_PARTS = 72;
export const OFF_DEFORMERS = 104;
export const OFF_WARP_DEFORMERS = 140;
export const OFF_ROTATION_DEFORMERS = 164;
export const OFF_ART_MESHES = 180;
export const OFF_PARAMETERS = 260;
export const OFF_PART_KEYFORMS = 296;
export const OFF_WARP_DEFORMER_KEYFORMS = 300;
export const OFF_ROTATION_DEFORMER_KEYFORMS = 308;
export const OFF_ART_MESH_KEYFORMS = 336;
export const OFF_KEYFORM_POSITIONS = 348;
export const OFF_PARAMETER_BINDING_INDICES = 352;
export const OFF_KEYFORM_BINDINGS = 356;
export const OFF_PARAMETER_BINDINGS = 364;
export const OFF_KEYS = 372;
export const OFF_UVS = 376;
export const OFF_VERTEX_INDICES = 380;
export const OFF_ART_MESH_MASKS = 384;
export const OFF_DRAW_ORDER_GROUPS = 388;
export const OFF_DRAW_ORDER_GROUP_OBJECTS = 408;
export const OFF_GLUES = 420;
export const OFF_GLUE_INFOS = 456;
export const OFF_GLUE_KEYFORMS = 464;
// v3.03+
export const OFF_WARP_DEFORMER_KEYFORMS_V303 = 468;
// v4.02+
export const OFF_PARAMETER_EXTENSIONS = 472;
export const OFF_WARP_DEFORMER_KEYFORMS_V402 = 484;
export const OFF_ROTATION_DEFORMER_KEYFORMS_V402 = 488;
export const OFF_ART_MESH_KEYFORMS_V402 = 492;
export const OFF_KEYFORM_MULTIPLY_COLORS = 496;
export const OFF_KEYFORM_SCREEN_COLORS = 508;
export const OFF_PARAMETERS_V402 = 520;
export const OFF_BLEND_SHAPE_PARAMETER_BINDINGS = 532;
export const OFF_BLEND_SHAPE_KEYFORM_BINDINGS = 544;
export const OFF_BLEND_SHAPE_WARP_DEFORMERS = 564;
export const OFF_BLEND_SHAPE_ART_MESHES = 576;
export const OFF_BLEND_SHAPE_CONSTRAINT_INDICES = 588;
export const OFF_BLEND_SHAPE_CONSTRAINTS = 592;
export const OFF_BLEND_SHAPE_CONSTRAINT_VALUES = 604;

// ----- CountInfo 计数索引（0..22 基础，23..31 为 V4.02 追加） -----
export const COUNT_PARTS = 0;
export const COUNT_DEFORMERS = 1;
export const COUNT_WARP_DEFORMERS = 2;
export const COUNT_ROTATION_DEFORMERS = 3;
export const COUNT_ART_MESHES = 4;
export const COUNT_PARAMETERS = 5;
export const COUNT_PART_KEYFORMS = 6;
export const COUNT_WARP_DEFORMER_KEYFORMS = 7;
export const COUNT_ROTATION_DEFORMER_KEYFORMS = 8;
export const COUNT_ART_MESH_KEYFORMS = 9;
export const COUNT_KEYFORM_POSITIONS = 10;
export const COUNT_PARAMETER_BINDING_INDICES = 11;
export const COUNT_KEYFORM_BINDINGS = 12;
export const COUNT_PARAMETER_BINDINGS = 13;
export const COUNT_KEYS = 14;
export const COUNT_UVS = 15;
export const COUNT_VERTEX_INDICES = 16;
export const COUNT_ART_MESH_MASKS = 17;
export const COUNT_DRAW_ORDER_GROUPS = 18;
export const COUNT_DRAW_ORDER_GROUP_OBJECTS = 19;
export const COUNT_GLUES = 20;
export const COUNT_GLUE_INFOS = 21;
export const COUNT_GLUE_KEYFORMS = 22;

/** CountInfo 各索引的语义名（与 COUNT_* 常量一一对应，供诊断输出用）。 */
export const COUNT_NAMES: readonly string[] = [
  'parts',
  'deformers',
  'warp_deformers',
  'rotation_deformers',
  'art_meshes',
  'parameters',
  'part_keyforms',
  'warp_deformer_keyforms',
  'rotation_deformer_keyforms',
  'art_mesh_keyforms',
  'keyform_positions',
  'parameter_binding_indices',
  'keyform_bindings',
  'parameter_bindings',
  'keys',
  'uvs',
  'vertex_indices',
  'art_mesh_masks',
  'draw_order_groups',
  'draw_order_group_objects',
  'glues',
  'glue_infos',
  'glue_keyforms',
  // V4.02 追加（索引 23..31）
  'keyform_multiply_colors',
  'keyform_screen_colors',
  'blend_shape_parameter_bindings',
  'blend_shape_keyform_bindings',
  'blend_shape_warp_deformers',
  'blend_shape_art_meshes',
  'blend_shape_constraint_indices',
  'blend_shape_constraints',
  'blend_shape_constraint_values',
];

/** 画布元信息块（槽 OFF_CANVAS_INFO 指向）。 */
export interface CanvasInfo {
  pixelsPerUnit: number;
  xOrigin: number;
  yOrigin: number;
  width: number;
  height: number;
  flags: number;
}
