import {
  HEADER_RESERVE,
  MIN_FILE_SIZE,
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
  PART_IDS_OFF,
  PART_KF_BINDING_SOURCES_OFF,
  PART_KF_SOURCES_STARTS_OFF,
  PART_KF_SOURCES_COUNTS_OFF,
  PART_IS_VISIBLE_OFF,
  PART_IS_ENABLED_OFF,
  PART_PARENT_PART_OFF,
  PARAM_IDS_OFF,
  PARAM_MAX_VALUES_OFF,
  PARAM_MIN_VALUES_OFF,
  PARAM_DEFAULT_VALUES_OFF,
  PARAM_IS_REPEAT_OFF,
  PARAM_DECIMAL_PLACES_OFF,
  PARAM_BINDING_SOURCES_STARTS_OFF,
  PARAM_BINDING_SOURCES_COUNTS_OFF,
  MESH_IDS_OFF,
  MESH_KF_BINDING_SOURCES_OFF,
  MESH_KF_SOURCES_STARTS_OFF,
  MESH_KF_SOURCES_COUNTS_OFF,
  MESH_IS_VISIBLE_OFF,
  MESH_IS_ENABLED_OFF,
  MESH_PARENT_PART_OFF,
  MESH_PARENT_DEFORMER_OFF,
  MESH_TEXTURE_NUMS_OFF,
  MESH_FLAGS_OFF,
  MESH_VERTEX_COUNTS_OFF,
  MESH_UV_SOURCES_STARTS_OFF,
  MESH_VERTEX_INDEX_SOURCES_STARTS_OFF,
  MESH_VERTEX_INDEX_SOURCES_COUNTS_OFF,
  MESH_MASK_SOURCES_STARTS_OFF,
  MESH_MASK_SOURCES_COUNTS_OFF,
  AMK_OPACITIES_OFF,
  AMK_DRAW_ORDERS_OFF,
  AMK_POSITION_SOURCES_STARTS_OFF,
  KB_PBI_SOURCES_STARTS_OFF,
  KB_PBI_SOURCES_COUNTS_OFF,
  PB_KEYS_SOURCES_STARTS_OFF,
  PB_KEYS_SOURCES_COUNTS_OFF,
} from './spec';
import type { Moc3Doc } from './doc';
import type { Vec2 } from '../../types';

/**
 * moc3 V4.00 最小子集序列化器（Moc3Doc → 二进制）。
 *
 * 布局算法照抄 MahouTechnologies/moc3-rs 的 write_moc3（V4.00 截止）：
 * - 初始 buffer = HEADER_RESERVE(1984) 零字节，节自 1984 起写入；各节（含空节）
 *   先 pad 到 64 字节对齐再回填指针槽（put_ptr 语义）。
 * - 头部 64 字节：magic "MOC3"、字节 4 版本（3=V4.00）、字节 5 端序 0。
 * - 只填槽 64..=468（table_end(V3.03+)=472），槽 ≥472 保持 0。
 * - 无 CRC/无 trailer：文件尾即最后一节数据（pad 到 64 对齐、至少 MIN_FILE_SIZE）。
 *
 * 绑定表构建（reader 混合进制分解的逆操作）：
 * - 每 part 1 个 keyform binding（pbi_count=0 → 恒 1 个 part keyform）；
 * - 每 mesh 1 个 keyform binding：绑定参数按 kf.parameterIndexes 顺序各建 1 个
 *   parameter binding，其 keys = keyform.values 第 m 位按首现序去重的值列表；
 *   第 0 个绑定参数最快变化（与 reader 的混合进制分解互逆）。
 */

/** 节对齐（照 moc3-rs write_moc3 的 SECTION_ALIGN）。 */
const SECTION_ALIGN = 64;
/** 三角形索引存储为 u16。 */
const VERTEX_INDEX_MAX = 0xffff;

const encoder = new TextEncoder();

/** 小端二进制写入器：可增长缓冲 + 槽位回填。 */
class BinWriter {
  private buf: Uint8Array;
  /** 4 字节 scratch（u16/u32/f32 编码共用），内容写入后经 scratchBytes 拷出。 */
  private readonly scratchDv = new DataView(new ArrayBuffer(4));
  private readonly scratchBytes = new Uint8Array(this.scratchDv.buffer);
  pos = 0;

  constructor(size: number) {
    this.buf = new Uint8Array(size);
  }

  private ensure(n: number): void {
    if (this.pos + n <= this.buf.length) return;
    let cap = this.buf.length * 2;
    while (cap < this.pos + n) cap *= 2;
    const next = new Uint8Array(cap);
    next.set(this.buf);
    this.buf = next;
  }

  u8(v: number): void {
    this.ensure(1);
    this.buf[this.pos++] = v & 0xff;
  }

  u16(v: number): void {
    this.ensure(2);
    this.scratchDv.setUint16(0, v, true);
    this.buf[this.pos] = this.scratchBytes[0]!;
    this.buf[this.pos + 1] = this.scratchBytes[1]!;
    this.pos += 2;
  }

  u32(v: number): void {
    this.ensure(4);
    this.scratchDv.setUint32(0, v, true);
    this.buf.set(this.scratchBytes, this.pos);
    this.pos += 4;
  }

  f32(v: number): void {
    this.ensure(4);
    this.scratchDv.setFloat32(0, v, true);
    this.buf.set(this.scratchBytes, this.pos);
    this.pos += 4;
  }

  bytes(b: Uint8Array): void {
    this.ensure(b.length);
    this.buf.set(b, this.pos);
    this.pos += b.length;
  }

  zeros(n: number): void {
    this.ensure(n);
    this.buf.fill(0, this.pos, this.pos + n);
    this.pos += n;
  }

  /** pad 到节对齐边界（新节起始规则，照 moc3-rs pad_to_align）。 */
  align64(): void {
    const pad = (SECTION_ALIGN - (this.pos % SECTION_ALIGN)) % SECTION_ALIGN;
    if (pad > 0) this.zeros(pad);
  }

  /** 回填文件偏移 at 处的 4 字节小端指针（写入已完成区域）。 */
  patchU32(at: number, v: number): void {
    this.scratchDv.setUint32(0, v, true);
    this.buf.set(this.scratchBytes, at);
  }

  result(): Uint8Array {
    return this.buf.slice(0, this.pos);
  }
}

/** 先 pad 到 64 对齐，再把指针表槽 tableOff 回填为当前末尾（put_ptr 语义）。 */
function putPtr(w: BinWriter, tableOff: number): void {
  w.align64();
  w.patchU32(tableOff, w.pos);
}

/** 对 base+offs 的每个槽依次 put_ptr（空节数组/仅指针的节，照 write.rs 空数组处理）。 */
function putPtrs(w: BinWriter, base: number, offs: readonly number[]): void {
  for (const off of offs) putPtr(w, base + off);
}

function putU32s(w: BinWriter, tableOff: number, items: readonly number[]): void {
  putPtr(w, tableOff);
  for (const v of items) w.u32(v);
}

function putU16s(w: BinWriter, tableOff: number, items: readonly number[]): void {
  putPtr(w, tableOff);
  for (const v of items) w.u16(v);
}

function putF32s(w: BinWriter, tableOff: number, items: readonly number[]): void {
  putPtr(w, tableOff);
  for (const v of items) w.f32(v);
}

function putVec2s(w: BinWriter, tableOff: number, items: readonly Vec2[]): void {
  putPtr(w, tableOff);
  for (const v of items) {
    w.f32(v.x);
    w.f32(v.y);
  }
}

/** Id 节：count 个 64 字节 NUL 填充的 UTF-8 内联数组。 */
function putIds(w: BinWriter, tableOff: number, ids: readonly string[]): void {
  putPtr(w, tableOff);
  for (const id of ids) {
    const b = encoder.encode(id);
    if (b.length > ID_SIZE) throw new Error(`Id "${id}" 超过 ${ID_SIZE} 字节上限（实际 ${b.length}）`);
    w.bytes(b);
    w.zeros(ID_SIZE - b.length);
  }
}

/** 运行时指针数组：count 个 64 位槽，零填充（运行时数据，写端恒零）。 */
function putRuntimePtrArray(w: BinWriter, tableOff: number, count: number): void {
  putPtr(w, tableOff);
  w.zeros(count * 8);
}

const seq = (n: number): number[] => Array.from({ length: n }, (_, i) => i);
const repeat = (n: number, v: number): number[] => Array.from({ length: n }, () => v);

/** 写 Moc3Doc 为 V4.00（版本字节 3）小端 moc3 二进制。仅支持 V4.00。 */
export function writeMoc3(doc: Moc3Doc): Uint8Array {
  if (doc.version !== 3) {
    throw new Error(`writeMoc3 仅支持 V4.00 (version=3)，实际 version=${doc.version}`);
  }
  const params = doc.parameters;
  const parts = doc.parts;
  const meshes = doc.drawables;

  // ===== 输入校验 + 绑定表构建（对 reader 混合进制分解的逆操作）=====
  for (const mesh of meshes) {
    const kf0 = mesh.keyforms[0];
    for (const kf of mesh.keyforms) {
      for (const pi of kf.parameterIndexes) {
        if (pi < 0 || pi >= params.length) {
          throw new Error(`网格 "${mesh.id}" 的 keyform 引用不存在的参数索引 ${pi}（共 ${params.length} 个参数）`);
        }
      }
      if (kf.values.length !== kf.parameterIndexes.length) {
        throw new Error(`网格 "${mesh.id}" 的 keyform values 数（${kf.values.length}）与 parameterIndexes 数（${kf.parameterIndexes.length}）不一致`);
      }
      if (kf.vertices.length !== mesh.vertices.length) {
        throw new Error(`网格 "${mesh.id}" 的 keyform 顶点数（${kf.vertices.length}）与 mesh 顶点数（${mesh.vertices.length}）不匹配`);
      }
      if (kf0 && (kf.parameterIndexes.length !== kf0.parameterIndexes.length ||
        kf.parameterIndexes.some((v, i) => v !== kf0.parameterIndexes[i]))) {
        throw new Error(`网格 "${mesh.id}" 内 keyform 的 parameterIndexes 不一致`);
      }
    }
    for (const idx of mesh.indices) {
      if (idx < 0 || idx >= mesh.vertices.length) {
        throw new Error(`网格 "${mesh.id}" 的三角形索引 ${idx} 越界（顶点数 ${mesh.vertices.length}）`);
      }
      if (idx > VERTEX_INDEX_MAX) {
        throw new Error(`网格 "${mesh.id}" 的三角形索引 ${idx} 超过 u16 上限 ${VERTEX_INDEX_MAX}`);
      }
    }
  }

  // 每参数的 parameter binding 需求数（每绑定该参数的 mesh 各 1 个；按参数分组
  // 连续分配 pb 索引，使 Parameters 的 binding_sources 恒为连续区间）
  const paramPbNeed = new Uint32Array(params.length);
  for (const mesh of meshes) {
    const kf0 = mesh.keyforms[0];
    if (!kf0) continue;
    for (const pi of kf0.parameterIndexes) paramPbNeed[pi]!++;
  }
  const paramPbStart = new Uint32Array(params.length);
  let pbTotal = 0;
  for (let p = 0; p < params.length; p++) {
    paramPbStart[p] = pbTotal;
    pbTotal += paramPbNeed[p]!;
  }
  const paramPbAssigned = new Uint32Array(params.length);

  // 绑定链扁平表（全局）
  const pbKeysStarts: number[] = new Array(pbTotal).fill(0);
  const pbKeysCounts: number[] = new Array(pbTotal).fill(0);
  const keysFlat: number[] = [];
  const kbPbiStarts: number[] = [];
  const kbPbiCounts: number[] = [];
  const pbiFlat: number[] = [];

  // parts 的 keyform bindings（前 parts.length 个）：pbi_count=0 → 每部件恒 1 个
  // part keyform（空笛卡尔积）
  const partKbIndex = seq(parts.length);
  for (let i = 0; i < parts.length; i++) {
    kbPbiStarts.push(pbiFlat.length);
    kbPbiCounts.push(0);
  }

  // mesh 的 keyform bindings（parts 之后顺序编号）
  const artMeshKbIndex: number[] = [];
  for (const mesh of meshes) {
    const kf0 = mesh.keyforms[0];
    artMeshKbIndex.push(kbPbiStarts.length);
    if (!kf0 || kf0.parameterIndexes.length === 0) {
      // 静态网格：空绑定（pbi_count=0，笛卡尔积=1）
      kbPbiStarts.push(pbiFlat.length);
      kbPbiCounts.push(0);
      continue;
    }
    const paramList = kf0.parameterIndexes;
    const pbiStart = pbiFlat.length;
    const Ls: number[] = [];
    const meshPbIndexes: number[] = [];
    let prod = 1;
    for (let m = 0; m < paramList.length; m++) {
      // keys = keyform.values 第 m 位按首现序去重（该位在混合进制序中以 0..L-1 出现）
      const seen: number[] = [];
      const seenSet = new Set<number>();
      for (const kf of mesh.keyforms) {
        const v = kf.values[m]!;
        if (!seenSet.has(v)) {
          seenSet.add(v);
          seen.push(v);
        }
      }
      const L = seen.length;
      const pbIndex = paramPbStart[paramList[m]!]! + paramPbAssigned[paramList[m]!]!;
      paramPbAssigned[paramList[m]!]!++;
      pbKeysStarts[pbIndex] = keysFlat.length;
      pbKeysCounts[pbIndex] = L;
      keysFlat.push(...seen);
      pbiFlat.push(pbIndex);
      meshPbIndexes.push(pbIndex);
      Ls.push(L);
      prod *= L;
    }
    kbPbiStarts.push(pbiStart);
    kbPbiCounts.push(paramList.length);
    // keyform 数必须是各参数键数的笛卡尔积
    if (mesh.keyforms.length !== prod) {
      throw new Error(`网格 "${mesh.id}" 的 keyform 数（${mesh.keyforms.length}）≠ 绑定参数键数笛卡尔积（${prod}）`);
    }
    // 逐 keyform 校验混合进制还原：写入的 keys 顺序须能还原出与 doc 相同的元组
    for (let j = 0; j < mesh.keyforms.length; j++) {
      const tuple = mesh.keyforms[j]!.values;
      let rest = j;
      for (let m = 0; m < paramList.length; m++) {
        const L = Ls[m]!;
        const k = rest % L;
        rest = Math.floor(rest / L);
        const pbIndex = meshPbIndexes[m]!;
        if (tuple[m] !== keysFlat[pbKeysStarts[pbIndex]! + k]) {
          throw new Error(`网格 "${mesh.id}" 的 keyform values 不符合混合进制（第 0 个参数最快变化）排列，无法无损写出`);
        }
      }
    }
  }

  // keyform / 顶点 / UV / 索引扁平数据
  const positions: Vec2[] = [];
  const amkOpacities: number[] = [];
  const amkDrawOrders: number[] = [];
  const amkPosStarts: number[] = []; // f32 单位（Vec2 索引 ×2）
  const uvs: Vec2[] = [];
  const vertexIndices: number[] = [];
  const meshKfStarts: number[] = [];
  const meshKfCounts: number[] = [];
  const meshVertexCounts: number[] = [];
  const meshTextures: number[] = [];
  const meshUvStarts: number[] = []; // f32 单位
  const meshViStarts: number[] = []; // u16 数组索引
  const meshViCounts: number[] = [];
  for (const mesh of meshes) {
    meshKfStarts.push(amkOpacities.length);
    meshKfCounts.push(mesh.keyforms.length);
    for (const kf of mesh.keyforms) {
      amkOpacities.push(kf.opacity);
      amkDrawOrders.push(mesh.renderOrder);
      amkPosStarts.push(positions.length * 2);
      for (const v of kf.vertices) positions.push(v);
    }
    meshVertexCounts.push(mesh.vertices.length);
    meshTextures.push(mesh.textureIndex);
    meshUvStarts.push(uvs.length * 2);
    for (const v of mesh.uvs) uvs.push(v);
    meshViStarts.push(vertexIndices.length);
    meshViCounts.push(mesh.indices.length);
    for (const idx of mesh.indices) vertexIndices.push(idx);
  }
  const totalKeyforms = amkOpacities.length;

  // ===== 序列化（顺序与槽序照 moc3-rs write_moc3，V4.00 截止）=====
  const w = new BinWriter(HEADER_RESERVE + 64 * 1024);
  // 头部 64 字节（其余保持零）：magic + 版本 + 端序，随后零填充到 HEADER_RESERVE
  w.bytes(encoder.encode('MOC3'));
  w.u8(doc.version);
  w.u8(0); // 小端
  w.zeros(HEADER_RESERVE - 6);

  // CountInfo：23 个 u32（顺序 = COUNT_* 索引 0..22）
  putU32s(w, OFF_COUNT_INFO, [
    parts.length, // COUNT_PARTS
    0, // COUNT_DEFORMERS
    0, // COUNT_WARP_DEFORMERS
    0, // COUNT_ROTATION_DEFORMERS
    meshes.length, // COUNT_ART_MESHES
    params.length, // COUNT_PARAMETERS
    parts.length, // COUNT_PART_KEYFORMS（每 part 1 个）
    0, // COUNT_WARP_DEFORMER_KEYFORMS
    0, // COUNT_ROTATION_DEFORMER_KEYFORMS
    totalKeyforms, // COUNT_ART_MESH_KEYFORMS
    positions.length * 2, // COUNT_KEYFORM_POSITIONS（f32 单位）
    pbiFlat.length, // COUNT_PARAMETER_BINDING_INDICES
    kbPbiStarts.length, // COUNT_KEYFORM_BINDINGS（parts + meshes）
    pbTotal, // COUNT_PARAMETER_BINDINGS
    keysFlat.length, // COUNT_KEYS
    uvs.length * 2, // COUNT_UVS（f32 单位）
    vertexIndices.length, // COUNT_VERTEX_INDICES
    0, // COUNT_ART_MESH_MASKS
    meshes.length > 0 ? 1 : 0, // COUNT_DRAW_ORDER_GROUPS（单组含全部 mesh）
    meshes.length, // COUNT_DRAW_ORDER_GROUP_OBJECTS
    0, // COUNT_GLUES
    0, // COUNT_GLUE_INFOS
    0, // COUNT_GLUE_KEYFORMS
  ]);

  // CanvasInfo：5×f32 + 1×u8（flags 不建模，固定 0，见 doc.ts 取舍注释）
  putPtr(w, OFF_CANVAS_INFO);
  w.f32(doc.canvas.pixelsPerUnit);
  w.f32(doc.canvas.xOrigin);
  w.f32(doc.canvas.yOrigin);
  w.f32(doc.canvas.width);
  w.f32(doc.canvas.height);
  w.u8(0);

  // ----- parts：运行时指针数组 + 7 字段（keyform 区间每 part 1 个）-----
  putRuntimePtrArray(w, OFF_PARTS, parts.length);
  putIds(w, OFF_PARTS + PART_IDS_OFF, parts.map((p) => p.id));
  putU32s(w, OFF_PARTS + PART_KF_BINDING_SOURCES_OFF, partKbIndex);
  putU32s(w, OFF_PARTS + PART_KF_SOURCES_STARTS_OFF, seq(parts.length));
  putU32s(w, OFF_PARTS + PART_KF_SOURCES_COUNTS_OFF, repeat(parts.length, 1));
  putU32s(w, OFF_PARTS + PART_IS_VISIBLE_OFF, repeat(parts.length, 1));
  putU32s(w, OFF_PARTS + PART_IS_ENABLED_OFF, repeat(parts.length, 1));
  putU32s(w, OFF_PARTS + PART_PARENT_PART_OFF, repeat(parts.length, -1));

  // ----- deformers / warp / rotation：空节（槽仍 put_ptr 指向对齐位置）-----
  // 槽序照 write.rs（+0 为运行时指针数组槽，字段自 +4 起）
  putPtrs(w, OFF_DEFORMERS, [0, 4, 8, 12, 16, 20, 24, 28, 32]);
  putPtrs(w, OFF_WARP_DEFORMERS, [0, 4, 8, 12, 16, 20]);
  putPtrs(w, OFF_ROTATION_DEFORMERS, [0, 4, 8, 12]);

  // ----- art meshes：4 个运行时指针数组（+0/+4/+8/+12）+ 15 字段 -----
  for (const k of [0, 4, 8, 12]) putRuntimePtrArray(w, OFF_ART_MESHES + k, meshes.length);
  putIds(w, OFF_ART_MESHES + MESH_IDS_OFF, meshes.map((m) => m.id));
  putU32s(w, OFF_ART_MESHES + MESH_KF_BINDING_SOURCES_OFF, artMeshKbIndex);
  putU32s(w, OFF_ART_MESHES + MESH_KF_SOURCES_STARTS_OFF, meshKfStarts);
  putU32s(w, OFF_ART_MESHES + MESH_KF_SOURCES_COUNTS_OFF, meshKfCounts);
  putU32s(w, OFF_ART_MESHES + MESH_IS_VISIBLE_OFF, repeat(meshes.length, 1));
  putU32s(w, OFF_ART_MESHES + MESH_IS_ENABLED_OFF, repeat(meshes.length, 1));
  putU32s(w, OFF_ART_MESHES + MESH_PARENT_PART_OFF, repeat(meshes.length, -1));
  putU32s(w, OFF_ART_MESHES + MESH_PARENT_DEFORMER_OFF, repeat(meshes.length, -1));
  putU32s(w, OFF_ART_MESHES + MESH_TEXTURE_NUMS_OFF, meshTextures);
  putPtr(w, OFF_ART_MESHES + MESH_FLAGS_OFF);
  // bit0=加算混合 bit1=乘算混合 bit2=双面渲染。实证（probe-winding.ts）Hiyori 全部网格 flags=4：
  // 双面渲染规避 y 翻转后绕向判定差异导致的背面剔除（VTS 默认开启背面剔除）。
  for (let i = 0; i < meshes.length; i++) w.u8(4);
  putU32s(w, OFF_ART_MESHES + MESH_VERTEX_COUNTS_OFF, meshVertexCounts);
  putU32s(w, OFF_ART_MESHES + MESH_UV_SOURCES_STARTS_OFF, meshUvStarts);
  putU32s(w, OFF_ART_MESHES + MESH_VERTEX_INDEX_SOURCES_STARTS_OFF, meshViStarts);
  putU32s(w, OFF_ART_MESHES + MESH_VERTEX_INDEX_SOURCES_COUNTS_OFF, meshViCounts);
  putU32s(w, OFF_ART_MESHES + MESH_MASK_SOURCES_STARTS_OFF, repeat(meshes.length, 0));
  putU32s(w, OFF_ART_MESHES + MESH_MASK_SOURCES_COUNTS_OFF, repeat(meshes.length, 0));

  // ----- parameters：运行时指针数组 + 8 字段 -----
  putRuntimePtrArray(w, OFF_PARAMETERS, params.length);
  putIds(w, OFF_PARAMETERS + PARAM_IDS_OFF, params.map((p) => p.id));
  putF32s(w, OFF_PARAMETERS + PARAM_MAX_VALUES_OFF, params.map((p) => p.max));
  putF32s(w, OFF_PARAMETERS + PARAM_MIN_VALUES_OFF, params.map((p) => p.min));
  putF32s(w, OFF_PARAMETERS + PARAM_DEFAULT_VALUES_OFF, params.map((p) => p.default));
  putU32s(w, OFF_PARAMETERS + PARAM_IS_REPEAT_OFF, repeat(params.length, 0));
  putU32s(w, OFF_PARAMETERS + PARAM_DECIMAL_PLACES_OFF, repeat(params.length, 0));
  putU32s(w, OFF_PARAMETERS + PARAM_BINDING_SOURCES_STARTS_OFF, Array.from(paramPbStart));
  putU32s(w, OFF_PARAMETERS + PARAM_BINDING_SOURCES_COUNTS_OFF, Array.from(paramPbNeed));

  // ----- part keyforms（draw_orders，每 part 1 个 0.0）-----
  putF32s(w, OFF_PART_KEYFORMS, repeat(parts.length, 0));

  // ----- warp/rotation deformer keyforms：空节 -----
  putPtrs(w, OFF_WARP_DEFORMER_KEYFORMS, [0, 4]);
  putPtrs(w, OFF_ROTATION_DEFORMER_KEYFORMS, [0, 4, 8, 12, 16, 20, 24]);

  // ----- art mesh keyforms：3 字段（draw_orders 恒为 renderOrder）-----
  putF32s(w, OFF_ART_MESH_KEYFORMS + AMK_OPACITIES_OFF, amkOpacities);
  putF32s(w, OFF_ART_MESH_KEYFORMS + AMK_DRAW_ORDERS_OFF, amkDrawOrders);
  putU32s(w, OFF_ART_MESH_KEYFORMS + AMK_POSITION_SOURCES_STARTS_OFF, amkPosStarts);

  // ----- 扁平数据 -----
  putVec2s(w, OFF_KEYFORM_POSITIONS, positions);
  putU32s(w, OFF_PARAMETER_BINDING_INDICES, pbiFlat);
  putU32s(w, OFF_KEYFORM_BINDINGS + KB_PBI_SOURCES_STARTS_OFF, kbPbiStarts);
  putU32s(w, OFF_KEYFORM_BINDINGS + KB_PBI_SOURCES_COUNTS_OFF, kbPbiCounts);
  putU32s(w, OFF_PARAMETER_BINDINGS + PB_KEYS_SOURCES_STARTS_OFF, pbKeysStarts);
  putU32s(w, OFF_PARAMETER_BINDINGS + PB_KEYS_SOURCES_COUNTS_OFF, pbKeysCounts);
  putF32s(w, OFF_KEYS, keysFlat);
  putVec2s(w, OFF_UVS, uvs);
  putU16s(w, OFF_VERTEX_INDICES, vertexIndices);
  putPtrs(w, OFF_ART_MESH_MASKS, [0]); // 空节

  // ----- draw order groups：单组含全部 art mesh（VTS 动态排序所需）-----
  if (meshes.length > 0) {
    const orders = meshes.map((m) => m.renderOrder);
    const maxOrder = Math.round(Math.max(...orders));
    const minOrder = Math.round(Math.min(...orders));
    putU32s(w, OFF_DRAW_ORDER_GROUPS, [0]); // object_sources_starts
    putU32s(w, OFF_DRAW_ORDER_GROUPS + 4, [meshes.length]); // object_sources_counts
    putU32s(w, OFF_DRAW_ORDER_GROUPS + 8, [meshes.length]); // object_sources_total_counts
    putU32s(w, OFF_DRAW_ORDER_GROUPS + 12, [maxOrder]); // maximum_draw_orders
    putU32s(w, OFF_DRAW_ORDER_GROUPS + 16, [minOrder]); // minimum_draw_orders
    putU32s(w, OFF_DRAW_ORDER_GROUP_OBJECTS, repeat(meshes.length, 0)); // types=art mesh
    putU32s(w, OFF_DRAW_ORDER_GROUP_OBJECTS + 4, seq(meshes.length)); // indices
    putU32s(w, OFF_DRAW_ORDER_GROUP_OBJECTS + 8, seq(meshes.length)); // self_indices
  } else {
    putPtrs(w, OFF_DRAW_ORDER_GROUPS, [0, 4, 8, 12, 16]);
    putPtrs(w, OFF_DRAW_ORDER_GROUP_OBJECTS, [0, 4, 8]);
  }

  // ----- glues：空节 -----
  putPtrs(w, OFF_GLUES, [0, 4, 8, 12, 16, 20, 24, 28, 32]);
  putPtrs(w, OFF_GLUE_INFOS, [0, 4]);
  putPtrs(w, OFF_GLUE_KEYFORMS, [0]);

  // ----- v3.03+ 的 wdk_v303（槽 468）：空节；到此为止，槽 ≥472 保持 0 -----
  putPtrs(w, OFF_WARP_DEFORMER_KEYFORMS_V303, [0]);

  // 尾部：pad 到节对齐 + 最小文件尺寸，并多补一块对齐零（空节指针可指向 pad 前
  // 末尾，须保证所有非零指针严格小于文件长度；fixture 原文件尾部亦为零填充）
  w.align64();
  w.zeros(Math.max(MIN_FILE_SIZE - w.pos, SECTION_ALIGN));
  return w.result();
}
