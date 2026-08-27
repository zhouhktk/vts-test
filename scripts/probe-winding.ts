/** 探测 Hiyori art mesh flags（double_sided/culling）与三角形绕向（y-up 顶点空间的 CCW/CW）。 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readMoc3 } from '../src/core/export/moc3/reader';
import { OFF_ART_MESHES, MESH_FLAGS_OFF } from '../src/core/export/moc3/spec';

const FIXTURE = fileURLToPath(new URL('../test/fixtures/sample.moc3', import.meta.url));
const buf = new Uint8Array(readFileSync(FIXTURE));
const doc = readMoc3(buf);

// 读 flags 数组：槽 OFF_ART_MESHES + MESH_FLAGS_OFF 指向 count 个 u8
const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
const flagsPtr = dv.getUint32(OFF_ART_MESHES + MESH_FLAGS_OFF, true);
const flagBytes = new Map<string, number>();
for (let i = 0; i < doc.drawables.length; i++) {
  const f = buf[flagsPtr + i]!;
  flagBytes.set(doc.drawables[i]!.id, f);
}
const hist = new Map<number, number>();
for (const f of flagBytes.values()) hist.set(f, (hist.get(f) ?? 0) + 1);
console.log('flags 字节分布:', [...hist.entries()].map(([f, n]) => `0b${f.toString(2).padStart(4, '0')}(${f})×${n}`).join(' '));
// 位含义（moc3-rs ArtMeshFlags）：bit0-1 blend_mode，bit2 double_sided，bit3 inverted

// 三角形绕向：在顶点空间（y-up）计算有向面积符号
let ccw = 0; let cw = 0; let degenerate = 0;
for (const d of doc.drawables) {
  for (let i = 0; i + 2 < d.indices.length; i += 3) {
    const a = d.vertices[d.indices[i]!]!;
    const b = d.vertices[d.indices[i + 1]!]!;
    const c = d.vertices[d.indices[i + 2]!]!;
    const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    if (Math.abs(cross) < 1e-9) degenerate++;
    else if (cross > 0) ccw++;
    else cw++;
  }
}
console.log(`三角形绕向（顶点空间）: CCW=${ccw} CW=${cw} 退化=${degenerate}`);

// 根网格的绕向单独统计（局部坐标网格可能不同）
let ccwR = 0; let cwR = 0;
for (const d of doc.drawables) {
  if (!d.vertices.some((v) => Math.abs(v.y) > 200 || Math.abs(v.x) > 200)) continue;
  for (let i = 0; i + 2 < d.indices.length; i += 3) {
    const a = d.vertices[d.indices[i]!]!;
    const b = d.vertices[d.indices[i + 1]!]!;
    const c = d.vertices[d.indices[i + 2]!]!;
    const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    if (Math.abs(cross) < 1e-9) continue;
    if (cross > 0) ccwR++; else cwR++;
  }
}
console.log(`根网格绕向: CCW=${ccwR} CW=${cwR}`);
