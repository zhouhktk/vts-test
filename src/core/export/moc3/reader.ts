import {
  MOC3_MAGIC,
  MOC3_VERSIONS,
  TABLE,
  TABLE_SLOTS,
  COUNT_FIELDS_BASE,
  COUNT_FIELDS_V402,
  OFF_COUNT_INFO,
  OFF_CANVAS_INFO,
  type CanvasInfo,
} from './spec';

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

/** 读整个字段指针表：TABLE_SLOTS 个小端 u32 指针（槽 i 位于 TABLE + i*4）。 */
export function readSectionTable(buf: Uint8Array): number[] {
  const dv = viewOf(buf);
  const table: number[] = [];
  for (let i = 0; i < TABLE_SLOTS; i++) table.push(dv.getUint32(TABLE + i * 4, true));
  return table;
}

/** 读 CountInfo 计数表：槽 OFF_COUNT_INFO 取基址，V4.02+ 读 32 项，否则 23 项。 */
export function readCountInfo(buf: Uint8Array, version: number): number[] {
  const dv = viewOf(buf);
  const base = dv.getUint32(OFF_COUNT_INFO, true);
  const fields = version >= 4 ? COUNT_FIELDS_V402 : COUNT_FIELDS_BASE;
  const counts: number[] = [];
  for (let i = 0; i < fields; i++) counts.push(dv.getUint32(base + i * 4, true));
  return counts;
}

/** 读 CanvasInfo：槽 OFF_CANVAS_INFO 取基址，读 5 个 f32 + 1 个 u8。 */
export function readCanvasInfo(buf: Uint8Array): CanvasInfo {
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
