/** 终验：嘴唇（红像素）模型 y 应在眼睛（深像素）之下 → 确认 y 向上。 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';
import { readMoc3 } from '../src/core/export/moc3/reader';

const FIXTURE = fileURLToPath(new URL('../test/fixtures/sample.moc3', import.meta.url));
const doc = readMoc3(new Uint8Array(readFileSync(FIXTURE)));

function decodePng(path: string): { w: number; h: number; rgba: Uint8Array } {
  const buf = readFileSync(path);
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let pos = 8;
  let w = 0; let h = 0; let bitDepth = 0; let colorType = 0;
  const idat: Uint8Array[] = [];
  let palette: Uint8Array | null = null; let trns: Uint8Array | null = null;
  while (pos < buf.length) {
    const len = dv.getUint32(pos); pos += 4;
    const type = buf.subarray(pos, pos + 4).toString('ascii'); pos += 4;
    const data = buf.subarray(pos, pos + len); pos += len + 4;
    if (type === 'IHDR') { w = dv.getUint32(pos - len - 4); h = dv.getUint32(pos - len); bitDepth = data[8]!; colorType = data[9]!; }
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'PLTE') palette = data;
    else if (type === 'tRNS') trns = data;
    else if (type === 'IEND') break;
  }
  if (bitDepth !== 8) throw new Error(`bitDepth=${bitDepth} 未支持`);
  const channels = colorType === 6 ? 4 : colorType === 2 ? 3 : colorType === 3 ? 1 : colorType === 0 ? 1 : 2;
  const raw = inflateSync(Buffer.concat(idat));
  const bpp = channels;
  const stride = w * bpp;
  const rgba = new Uint8Array(w * h * 4);
  const prev = new Uint8Array(stride);
  const cur = new Uint8Array(stride);
  let rp = 0;
  for (let y = 0; y < h; y++) {
    const filter = raw[rp++]!;
    cur.set(raw.subarray(rp, rp + stride)); rp += stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? cur[x - bpp]! : 0;
      const b = prev[x]!;
      const c = x >= bpp ? prev[x - bpp]! : 0;
      let v = cur[x]!;
      if (filter === 1) v = (v + a) & 0xff;
      else if (filter === 2) v = (v + b) & 0xff;
      else if (filter === 3) v = (v + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) {
        const p = a + b - c; const pa = Math.abs(p - a); const pb = Math.abs(p - b); const pc = Math.abs(p - c);
        v = (v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 0xff;
      }
      cur[x] = v;
    }
    for (let x = 0; x < w; x++) {
      let r = 0; let g = 0; let bl = 0; let al = 255;
      if (colorType === 6) { r = cur[x * 4]!; g = cur[x * 4 + 1]!; bl = cur[x * 4 + 2]!; al = cur[x * 4 + 3]!; }
      else if (colorType === 2) { r = cur[x * 3]!; g = cur[x * 3 + 1]!; bl = cur[x * 3 + 2]!; }
      else if (colorType === 0) { r = g = bl = cur[x]!; }
      else if (colorType === 4) { r = g = bl = cur[x * 2]!; al = cur[x * 2 + 1]!; }
      else if (colorType === 3) {
        const idx = cur[x]!;
        r = palette![idx * 3]!; g = palette![idx * 3 + 1]!; bl = palette![idx * 3 + 2]!;
        al = trns && idx < trns!.length ? trns![idx]! : 255;
      }
      const o = (y * w + x) * 4;
      rgba[o] = r; rgba[o + 1] = g; rgba[o + 2] = bl; rgba[o + 3] = al;
    }
    prev.set(cur);
  }
  return { w, h, rgba };
}

const texs = [decodePng('test/fixtures/texture_00.png'), decodePng('test/fixtures/texture_01.png')];

// 采样深色（眼线/瞳）与红唇色像素
const dark: Array<{ tex: number; u: number; v: number }> = [];
const red: Array<{ tex: number; u: number; v: number }> = [];
for (let t = 0; t < 2; t++) {
  const { w, h, rgba } = texs[t]!;
  const step = 2;
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const o = (y * w + x) * 4;
      const r = rgba[o]!; const g = rgba[o + 1]!; const b = rgba[o + 2]!; const a = rgba[o + 3]!;
      if (a < 200) continue;
      if (r < 60 && g < 60 && b < 60) dark.push({ tex: t, u: x / w, v: y / h });
      else if (r > 140 && r - g > 45 && r - b > 45 && g < 120) red.push({ tex: t, u: x / w, v: y / h });
    }
  }
}
console.log(`深色像素=${dark.length}，红唇色像素=${red.length}`);

// 通过 UV 三角形插值出模型坐标（对每个像素求其模型位置）
function modelPos(tex: number, u: number, v: number): { x: number; y: number } | null {
  for (const mesh of doc.drawables) {
    if (mesh.textureIndex !== tex) continue;
    for (let i = 0; i + 2 < mesh.indices.length; i += 3) {
      const ia = mesh.indices[i]!; const ib = mesh.indices[i + 1]!; const ic = mesh.indices[i + 2]!;
      const a = mesh.uvs[ia]!; const b = mesh.uvs[ib]!; const c = mesh.uvs[ic]!;
      const d1 = (u - b.x) * (a.y - b.y) - (a.x - b.x) * (v - b.y);
      const d2 = (u - c.x) * (b.y - c.y) - (b.x - c.x) * (v - c.y);
      const d3 = (u - a.x) * (c.y - a.y) - (c.x - a.x) * (v - a.y);
      const neg = d1 < 0 || d2 < 0 || d3 < 0;
      const pos = d1 > 0 || d2 > 0 || d3 > 0;
      if (neg && pos) continue;
      // 重心坐标插值模型位置
      const area = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
      if (Math.abs(area) < 1e-12) continue;
      const va = mesh.vertices[ia]!; const vb = mesh.vertices[ib]!; const vc = mesh.vertices[ic]!;
      // 直接线性解：v = va + s*(vb-va) + t*(vc-va)
      const e1 = { x: b.x - a.x, y: b.y - a.y };
      const e2 = { x: c.x - a.x, y: c.y - a.y };
      const det = e1.x * e2.y - e1.y * e2.x;
      if (Math.abs(det) < 1e-12) continue;
      const s = ((u - a.x) * e2.y - (v - a.y) * e2.x) / det;
      const t2 = ((v - a.y) * e1.x - (u - a.x) * e1.y) / det;
      return {
        x: va.x + s * (vb.x - va.x) + t2 * (vc.x - va.x),
        y: va.y + s * (vb.y - va.y) + t2 * (vc.y - va.y),
      };
    }
  }
  return null;
}

const darkPos = dark.map((p) => modelPos(p.tex, p.u, p.v)).filter((p): p is { x: number; y: number } => p !== null);
const redPos = red.map((p) => modelPos(p.tex, p.u, p.v)).filter((p): p is { x: number; y: number } => p !== null);
const avgY = (ps: Array<{ x: number; y: number }>) => ps.reduce((s, p) => s + p.y, 0) / ps.length;
console.log(`眼/深色: n=${darkPos.length} 均值y=${avgY(darkPos).toFixed(1)}`);
console.log(`唇/红色: n=${redPos.length} 均值y=${avgY(redPos).toFixed(1)}`);

// 按网格分组：只看根坐标网格（坐标量级大），避免变形器局部坐标污染
function meshOf(tex: number, u: number, v: number): string | null {
  for (const mesh of doc.drawables) {
    if (mesh.textureIndex !== tex) continue;
    for (let i = 0; i + 2 < mesh.indices.length; i += 3) {
      const a = mesh.uvs[mesh.indices[i]!]!;
      const b = mesh.uvs[mesh.indices[i + 1]!]!;
      const c = mesh.uvs[mesh.indices[i + 2]!]!;
      const d1 = (u - b.x) * (a.y - b.y) - (a.x - b.x) * (v - b.y);
      const d2 = (u - c.x) * (b.y - c.y) - (b.x - c.x) * (v - c.y);
      const d3 = (u - a.x) * (c.y - a.y) - (c.x - a.x) * (v - a.y);
      if ((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0)) continue;
      return mesh.id;
    }
  }
  return null;
}
const byMesh = new Map<string, { dark: number; red: number; vy: number; scale: number }>();
const record = (samples: Array<{ tex: number; u: number; v: number }>, key: 'dark' | 'red') => {
  for (const p of samples) {
    const id = meshOf(p.tex, p.u, p.v);
    if (!id) continue;
    const mesh = doc.drawables.find((d) => d.id === id)!;
    const e = byMesh.get(id) ?? {
      dark: 0, red: 0,
      vy: mesh.vertices.reduce((s, v) => s + v.y, 0) / mesh.vertices.length,
      scale: Math.max(...mesh.vertices.map((v) => Math.abs(v.y) + Math.abs(v.x))),
    };
    e[key]++;
    byMesh.set(id, e);
  }
};
record(dark, 'dark');
record(red, 'red');
const rootRows = [...byMesh.entries()]
  .filter(([, e]) => e.scale > 200)
  .sort((a, b) => b[1].dark + b[1].red - (a[1].dark + a[1].red));
console.log('根坐标网格中的深色/红色像素分布:');
for (const [id, e] of rootRows) {
  if (e.dark + e.red < 20) continue;
  console.log(`  ${id}: dark=${e.dark} red=${e.red} 平均vy=${e.vy.toFixed(0)}`);
}
