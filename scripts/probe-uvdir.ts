/** 探测：单网格内 uv.v 与 vertex.y 的相关性（v=0 顶部 ↔ y 大 则负相关）。 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readMoc3 } from '../src/core/export/moc3/reader';

const FIXTURE = fileURLToPath(new URL('../test/fixtures/sample.moc3', import.meta.url));
const doc = readMoc3(new Uint8Array(readFileSync(FIXTURE)));

// 仅根网格（像素量级坐标），逐网格算 uv.v 与 vertex.y 的相关系数
let neg = 0; let pos = 0; let weak = 0;
for (const d of doc.drawables) {
  if (!d.vertices.some((v) => Math.abs(v.y) > 200 || Math.abs(v.x) > 200)) continue;
  const n = d.vertices.length;
  const vs = d.uvs.map((u) => u.y);
  const ys = d.vertices.map((v) => v.y);
  const mv = vs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let cov = 0; let vv = 0; let yy = 0;
  for (let i = 0; i < n; i++) {
    cov += (vs[i]! - mv) * (ys[i]! - my);
    vv += (vs[i]! - mv) ** 2;
    yy += (ys[i]! - my) ** 2;
  }
  if (vv < 1e-9 || yy < 1e-9) { weak++; continue; }
  const r = cov / Math.sqrt(vv * yy);
  if (r < -0.5) neg++;
  else if (r > 0.5) pos++;
  else weak++;
}
console.log(`根网格数: ${neg + pos + weak}，uv.v 与 vertex.y 强负相关: ${neg}，强正相关: ${pos}，弱: ${weak}`);
console.log(neg > pos * 3
  ? '结论: v=0（贴图顶）↔ y 大（模型上方）→ UV v 保持图像语义（v=0=顶），顶点 y 向上'
  : '结论: v=0 ↔ y 小 → 需要 v 翻转');
