/**
 * moc3 结构探测脚本：打印头部、CountInfo、CanvasInfo 与非零指针槽。
 * 用法：npm run inspect:moc3 -- [路径]（默认 test/fixtures/sample.moc3）
 */
import { readFileSync } from 'node:fs';
import { readHeader, readSectionTable, readCountInfo, readCanvasInfo } from '../src/core/export/moc3/reader';
import { TABLE, COUNT_NAMES, COUNT_FIELDS_BASE, COUNT_FIELDS_V402 } from '../src/core/export/moc3/spec';

const path = process.argv[2] ?? 'test/fixtures/sample.moc3';
const buf = new Uint8Array(readFileSync(path));

console.log(`文件: ${path}`);
console.log(`大小: ${buf.length} (0x${buf.length.toString(16).toUpperCase()})`);

const header = readHeader(buf);
console.log(`magic: ${header.magic}  版本: ${header.version} (${header.versionName})  端序: ${header.isBigEndian ? 'big' : 'little'}`);

const counts = readCountInfo(buf, header.version);
console.log(`\nCountInfo（${counts.length} 项，基础 ${COUNT_FIELDS_BASE} / V4.02 ${COUNT_FIELDS_V402}）:`);
counts.forEach((c, i) => console.log(`  [${String(i).padStart(2)}] ${COUNT_NAMES[i] ?? '?'}: ${c}`));

const canvas = readCanvasInfo(buf);
console.log('\nCanvasInfo:');
console.log(`  pixelsPerUnit=${canvas.pixelsPerUnit}  xOrigin=${canvas.xOrigin}  yOrigin=${canvas.yOrigin}`);
console.log(`  width=${canvas.width}  height=${canvas.height}  flags=${canvas.flags}`);

const table = readSectionTable(buf);
const nonzero = table.map((v, i) => ({ slot: i, v })).filter((e) => e.v !== 0);
console.log(`\n非零指针槽（${nonzero.length} 个）:`);
for (const e of nonzero) {
  const off = TABLE + e.slot * 4;
  console.log(`  槽 ${String(e.slot).padStart(3)} (0x${off.toString(16).toUpperCase().padStart(3, '0')}) = 0x${e.v.toString(16).toUpperCase()} (${e.v})`);
}
