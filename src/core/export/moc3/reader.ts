import {
  MOC3_MAGIC,
  MOC3_VERSIONS,
  TABLE,
  TABLE_SLOTS,
  RUNTIME_DATA_START,
  COUNT_FIELDS_BASE,
  COUNT_FIELDS_V402,
  ID_SIZE,
  OFF_COUNT_INFO,
  OFF_CANVAS_INFO,
  OFF_PARTS,
  OFF_PARAMETERS,
  OFF_ART_MESHES,
  OFF_ART_MESH_KEYFORMS,
  OFF_KEYFORM_POSITIONS,
  OFF_PARAMETER_BINDING_INDICES,
  OFF_KEYFORM_BINDINGS,
  OFF_PARAMETER_BINDINGS,
  OFF_KEYS,
  OFF_UVS,
  OFF_VERTEX_INDICES,
  COUNT_PARTS,
  COUNT_PARAMETERS,
  COUNT_ART_MESHES,
  COUNT_PARAMETER_BINDINGS,
  PART_IDS_OFF,
  PARAM_IDS_OFF,
  PARAM_MAX_VALUES_OFF,
  PARAM_MIN_VALUES_OFF,
  PARAM_DEFAULT_VALUES_OFF,
  PARAM_BINDING_SOURCES_STARTS_OFF,
  PARAM_BINDING_SOURCES_COUNTS_OFF,
  MESH_IDS_OFF,
  MESH_KF_BINDING_SOURCES_OFF,
  MESH_KF_SOURCES_STARTS_OFF,
  MESH_KF_SOURCES_COUNTS_OFF,
  MESH_TEXTURE_NUMS_OFF,
  MESH_VERTEX_COUNTS_OFF,
  MESH_UV_SOURCES_STARTS_OFF,
  MESH_VERTEX_INDEX_SOURCES_STARTS_OFF,
  MESH_VERTEX_INDEX_SOURCES_COUNTS_OFF,
  AMK_OPACITIES_OFF,
  AMK_DRAW_ORDERS_OFF,
  AMK_POSITION_SOURCES_STARTS_OFF,
  KB_PBI_SOURCES_STARTS_OFF,
  KB_PBI_SOURCES_COUNTS_OFF,
  PB_KEYS_SOURCES_STARTS_OFF,
  PB_KEYS_SOURCES_COUNTS_OFF,
  type CanvasInfo,
} from './spec';
import type { Vec2 } from '../../types';
import type { Moc3Doc, Moc3Parameter, Moc3Part, Moc3Drawable } from './doc';

export interface Moc3Header {
  magic: string;
  version: number;
  versionName: string;
  isBigEndian: boolean;
}

function viewOf(buf: Uint8Array): DataView {
  return new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
}

/** 读 64 字节头部：校验 magic、版本字节与端序标志（仅支持小端，大端抛错）。 */
export function readHeader(buf: Uint8Array): Moc3Header {
  if (buf.length < 6) throw new Error(`moc3 头部不足 6 字节（实际 ${buf.length}）`);
  const magic = String.fromCharCode(buf[0]!, buf[1]!, buf[2]!, buf[3]!);
  if (magic !== MOC3_MAGIC) throw new Error(`非法 moc3 magic: "${magic}"`);
  const version = buf[4]!;
  const versionName = MOC3_VERSIONS[version];
  if (versionName === undefined) throw new Error(`未知 moc3 版本字节: ${version}`);
  const isBigEndian = buf[5]! !== 0;
  if (isBigEndian) throw new Error('大端 moc3 文件不支持');
  return { magic, version, versionName, isBigEndian: false };
}

/** 指针表区整体长度防护：三个读表函数（SectionTable/CountInfo/CanvasInfo）共享。 */
function ensureTableSize(buf: Uint8Array): void {
  if (buf.length < RUNTIME_DATA_START) throw new Error('moc3 数据不足：无法读取字段指针表');
}

/** 读整个字段指针表：TABLE_SLOTS 个小端 u32 指针（槽 i 位于 TABLE + i*4）。 */
export function readSectionTable(buf: Uint8Array): number[] {
  ensureTableSize(buf);
  const dv = viewOf(buf);
  const table: number[] = [];
  for (let i = 0; i < TABLE_SLOTS; i++) table.push(dv.getUint32(TABLE + i * 4, true));
  return table;
}

/** 读 CountInfo 计数表：槽 OFF_COUNT_INFO 取基址，V4.02+ 读 32 项，否则 23 项。 */
export function readCountInfo(buf: Uint8Array, version: number): number[] {
  ensureTableSize(buf);
  const dv = viewOf(buf);
  const base = dv.getUint32(OFF_COUNT_INFO, true);
  const fields = version >= 4 ? COUNT_FIELDS_V402 : COUNT_FIELDS_BASE;
  const counts: number[] = [];
  for (let i = 0; i < fields; i++) counts.push(dv.getUint32(base + i * 4, true));
  return counts;
}

/** 读 CanvasInfo：槽 OFF_CANVAS_INFO 取基址，读 5 个 f32 + 1 个 u8。 */
export function readCanvasInfo(buf: Uint8Array): CanvasInfo {
  ensureTableSize(buf);
  const dv = viewOf(buf);
  const base = dv.getUint32(OFF_CANVAS_INFO, true);
  return {
    pixelsPerUnit: dv.getFloat32(base, true),
    xOrigin: dv.getFloat32(base + 4, true),
    yOrigin: dv.getFloat32(base + 8, true),
    width: dv.getFloat32(base + 12, true),
    height: dv.getFloat32(base + 16, true),
    flags: dv.getUint8(base + 20),
  };
}

/** 读 Id 数组：base 指向 count 个 64 字节 NUL 填充内联数组，取 NUL 前字节按 UTF-8 解码。 */
function readIds(buf: Uint8Array, base: number, count: number): string[] {
  const decoder = new TextDecoder();
  const ids: string[] = [];
  for (let i = 0; i < count; i++) {
    const off = base + i * ID_SIZE;
    let end = off;
    while (end < off + ID_SIZE && buf[end] !== 0) end++;
    ids.push(decoder.decode(buf.subarray(off, end)));
  }
  return ids;
}

/**
 * 读整个 moc3 为语义视图（Moc3Doc）。
 *
 * 结构：头部 + 指针表（每槽一个 u32 指针，指向平行数组）+ CountInfo 计数。
 * Keyform 关联层级（实证，与 moc3-rs puppet 读取端一致）：
 * mesh i 的 keyform_binding_sources_indices[i] → keyform_bindings[k] =
 * {pbi_start, pbi_count} → parameter_binding_indices[pbi_start..+pbi_count] =
 * 参数绑定索引列表（其所属参数由各参数的 binding_sources 区间反查）→ 每个绑定 =
 * {keys_start, keys_count} 键区间。mesh 的关键形数量 = 各绑定参数键数之积（笛卡尔
 * 积；0 绑定的静态网格恰 1 个）。keyform 索引编码为混合进制：第 0 个绑定参数最快
 * 变化（依据：moc3-rs puppet do_interpolate 的 base_index 累加式 + Hiyori 全 134
 * 网格乘积校验零不符）。
 */
export function readMoc3(buf: Uint8Array): Moc3Doc {
  const header = readHeader(buf);
  const table = readSectionTable(buf);
  const counts = readCountInfo(buf, header.version);
  const canvas = readCanvasInfo(buf);
  const dv = viewOf(buf);
  /** 字段槽字节偏移（节基址 + 字段偏移）→ 该槽指针值（指向数组数据）。 */
  const slot = (off: number): number => table[(off - TABLE) / 4]!;

  // ----- 参数表 -----
  const paramCount = counts[COUNT_PARAMETERS]!;
  const paramIds = readIds(buf, slot(OFF_PARAMETERS + PARAM_IDS_OFF), paramCount);
  const paramMax = slot(OFF_PARAMETERS + PARAM_MAX_VALUES_OFF);
  const paramMin = slot(OFF_PARAMETERS + PARAM_MIN_VALUES_OFF);
  const paramDef = slot(OFF_PARAMETERS + PARAM_DEFAULT_VALUES_OFF);
  const paramBindStarts = slot(OFF_PARAMETERS + PARAM_BINDING_SOURCES_STARTS_OFF);
  const paramBindCounts = slot(OFF_PARAMETERS + PARAM_BINDING_SOURCES_COUNTS_OFF);
  const parameters: Moc3Parameter[] = [];
  for (let i = 0; i < paramCount; i++) {
    parameters.push({
      id: paramIds[i]!,
      min: dv.getFloat32(paramMin + i * 4, true),
      max: dv.getFloat32(paramMax + i * 4, true),
      default: dv.getFloat32(paramDef + i * 4, true),
    });
  }

  // ----- 部件表 -----
  const partCount = counts[COUNT_PARTS]!;
  const partIds = readIds(buf, slot(OFF_PARTS + PART_IDS_OFF), partCount);
  const parts: Moc3Part[] = partIds.map((id) => ({ id }));

  // ----- 绑定链公共数据 -----
  // 参数绑定 → 参数索引（由各参数的 binding_sources 区间反查；实证：区间恰好铺满
  // [0, parameter_bindings)，Hiyori 70 参数覆盖 72 绑定）
  const pbCount = counts[COUNT_PARAMETER_BINDINGS]!;
  const bindingToParam = new Uint32Array(pbCount);
  for (let p = 0; p < paramCount; p++) {
    const start = dv.getUint32(paramBindStarts + p * 4, true);
    const count = dv.getUint32(paramBindCounts + p * 4, true);
    for (let a = start; a < start + count; a++) bindingToParam[a] = p;
  }
  const pbiBase = slot(OFF_PARAMETER_BINDING_INDICES); // 参数绑定索引扁平表
  const kbStarts = slot(OFF_KEYFORM_BINDINGS + KB_PBI_SOURCES_STARTS_OFF);
  const kbCounts = slot(OFF_KEYFORM_BINDINGS + KB_PBI_SOURCES_COUNTS_OFF);
  const pbKeysStarts = slot(OFF_PARAMETER_BINDINGS + PB_KEYS_SOURCES_STARTS_OFF);
  const pbKeysCounts = slot(OFF_PARAMETER_BINDINGS + PB_KEYS_SOURCES_COUNTS_OFF);
  const keysBase = slot(OFF_KEYS); // f32 键值扁平表

  // ----- keyform 顶点公共数据（positions 与 warp 变形器 keyform 共享同一数组）-----
  const amkOpac = slot(OFF_ART_MESH_KEYFORMS + AMK_OPACITIES_OFF);
  const amkDraw = slot(OFF_ART_MESH_KEYFORMS + AMK_DRAW_ORDERS_OFF);
  const amkPosStarts = slot(OFF_ART_MESH_KEYFORMS + AMK_POSITION_SOURCES_STARTS_OFF);
  const posBase = slot(OFF_KEYFORM_POSITIONS); // Vec2 数组（counts[COUNT_KEYFORM_POSITIONS]/2 个）
  const uvBase = slot(OFF_UVS); // Vec2 数组（counts[COUNT_UVS]/2 个）
  const viBase = slot(OFF_VERTEX_INDICES); // u16 数组

  // ----- 网格（drawable）-----
  const meshCount = counts[COUNT_ART_MESHES]!;
  const meshIds = readIds(buf, slot(OFF_ART_MESHES + MESH_IDS_OFF), meshCount);
  const meshKfBindings = slot(OFF_ART_MESHES + MESH_KF_BINDING_SOURCES_OFF);
  const meshKfStarts = slot(OFF_ART_MESHES + MESH_KF_SOURCES_STARTS_OFF);
  const meshKfCounts = slot(OFF_ART_MESHES + MESH_KF_SOURCES_COUNTS_OFF);
  const meshTextures = slot(OFF_ART_MESHES + MESH_TEXTURE_NUMS_OFF);
  const meshVertexCounts = slot(OFF_ART_MESHES + MESH_VERTEX_COUNTS_OFF);
  const meshUvStarts = slot(OFF_ART_MESHES + MESH_UV_SOURCES_STARTS_OFF);
  const meshIdxStarts = slot(OFF_ART_MESHES + MESH_VERTEX_INDEX_SOURCES_STARTS_OFF);
  const meshIdxCounts = slot(OFF_ART_MESHES + MESH_VERTEX_INDEX_SOURCES_COUNTS_OFF);

  const drawables: Moc3Drawable[] = [];
  for (let i = 0; i < meshCount; i++) {
    const vertexCount = dv.getUint32(meshVertexCounts + i * 4, true);
    const kfStart = dv.getUint32(meshKfStarts + i * 4, true);
    const kfCount = dv.getUint32(meshKfCounts + i * 4, true);

    // UV：starts 以 f32 为单位（除以 2 得 Vec2 索引），长度 = vertex_count
    const uvStart = dv.getUint32(meshUvStarts + i * 4, true) / 2;
    const uvs: Vec2[] = [];
    for (let v = 0; v < vertexCount; v++) {
      uvs.push({
        x: dv.getFloat32(uvBase + (uvStart + v) * 8, true),
        y: dv.getFloat32(uvBase + (uvStart + v) * 8 + 4, true),
      });
    }

    // 三角形索引：starts 为 u16 数组索引
    const idxStart = dv.getUint32(meshIdxStarts + i * 4, true);
    const idxCount = dv.getUint32(meshIdxCounts + i * 4, true);
    const indices: number[] = [];
    for (let k = 0; k < idxCount; k++) indices.push(dv.getUint16(viBase + (idxStart + k) * 2, true));

    // keyform 绑定链 → (参数索引, 键区间) 列表（顺序即参数元组顺序）
    const binding = dv.getUint32(meshKfBindings + i * 4, true);
    const pbiStart = dv.getUint32(kbStarts + binding * 4, true);
    const pbiCount = dv.getUint32(kbCounts + binding * 4, true);
    const bindings: Array<{ param: number; keyStart: number; keyCount: number }> = [];
    for (let a = pbiStart; a < pbiStart + pbiCount; a++) {
      const pb = dv.getUint32(pbiBase + a * 4, true);
      bindings.push({
        param: bindingToParam[pb]!,
        keyStart: dv.getUint32(pbKeysStarts + pb * 4, true),
        keyCount: dv.getUint32(pbKeysCounts + pb * 4, true),
      });
    }

    // keyform 笛卡尔积分解：第 j 个 keyform 的键元组按混合进制取位（第 0 个绑定
    // 最快变化）。顶点块按 64 字节对齐填充，读取按 starts + vertex_count 切片即可。
    const keyforms: Moc3Drawable['keyforms'] = [];
    for (let j = 0; j < kfCount; j++) {
      const parameterIndexes: number[] = [];
      const values: number[] = [];
      let rest = j;
      for (const b of bindings) {
        parameterIndexes.push(b.param);
        // keyCount=0（空 keys 区间）按 1 个固定位处理（k=0、不推进混合进制）。
        // 实证 Hiyori 无此形态（每绑定至少 1 key），仅为防 NaN 传播的防御分支。
        if (b.keyCount > 0) {
          const k = rest % b.keyCount;
          rest = Math.floor(rest / b.keyCount);
          values.push(dv.getFloat32(keysBase + (b.keyStart + k) * 4, true));
        } else {
          values.push(dv.getFloat32(keysBase + b.keyStart * 4, true));
        }
      }
      const kf = kfStart + j;
      const posStart = dv.getUint32(amkPosStarts + kf * 4, true) / 2;
      const vertices: Vec2[] = [];
      for (let v = 0; v < vertexCount; v++) {
        vertices.push({
          x: dv.getFloat32(posBase + (posStart + v) * 8, true),
          y: dv.getFloat32(posBase + (posStart + v) * 8 + 4, true),
        });
      }
      keyforms.push({ parameterIndexes, values, vertices, opacity: dv.getFloat32(amkOpac + kf * 4, true) });
    }

    // 基准形态取首个 keyform（Hiyori 实测无 0-keyform 网格；0 时退化为空顶点）
    const base = keyforms[0];
    drawables.push({
      id: meshIds[i]!,
      textureIndex: dv.getUint32(meshTextures + i * 4, true),
      renderOrder: base ? dv.getFloat32(amkDraw + kfStart * 4, true) : 0,
      opacity: base ? base.opacity : 1,
      vertices: base ? base.vertices : [],
      uvs,
      indices,
      keyforms,
    });
  }

  return {
    version: header.version,
    canvas: {
      pixelsPerUnit: canvas.pixelsPerUnit,
      xOrigin: canvas.xOrigin,
      yOrigin: canvas.yOrigin,
      width: canvas.width,
      height: canvas.height,
    },
    parameters,
    parts,
    drawables,
  };
}
