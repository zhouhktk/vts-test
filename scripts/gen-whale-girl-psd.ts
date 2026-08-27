/**
 * 生成 DeepSeek 鲸鱼娘测试 PSD（512×512，9 图层）。
 * 纯 Node 运行（无 canvas 依赖）：内置微型软件光栅化器（椭圆/旋转椭圆/多边形，
 * 3×3 超采样抗锯齿 + 软边渐隐），逐图层输出 RGBA imageData 后经 ag-psd 写 PSD。
 *
 * 用法：npx tsx scripts/gen-whale-girl-psd.ts [输出路径]
 * 默认输出 test/fixtures/whale-girl.psd
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { zlibSync } from 'fflate';
import { writePsd, readPsd, initializeCanvas } from 'ag-psd';

const W = 512;
const H = 512;

// ---------- 微型光栅化 ----------

interface RGBA { r: number; g: number; b: number; a?: number }
interface EllipseShape { kind: 'ellipse'; cx: number; cy: number; rx: number; ry: number; rot?: number; color: RGBA; soft?: number }
interface PolyShape { kind: 'poly'; pts: Array<[number, number]>; color: RGBA }
type Shape = EllipseShape | PolyShape;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** 旋转椭圆：世界坐标 → 局部坐标（未除以半径） */
function ellipseLocal(s: EllipseShape, x: number, y: number): [number, number] {
  const rot = ((s.rot ?? 0) * Math.PI) / 180;
  const dx = x - s.cx;
  const dy = y - s.cy;
  return [dx * Math.cos(rot) + dy * Math.sin(rot), -dx * Math.sin(rot) + dy * Math.cos(rot)];
}
/** 软边椭圆覆盖度：中心 1 → 边缘 0，soft 控制羽化宽度 */
function softCoverage(s: EllipseShape, x: number, y: number): number {
  const [lx, ly] = ellipseLocal(s, x, y);
  const d = Math.sqrt((lx / s.rx) ** 2 + (ly / s.ry) ** 2);
  return clamp01((1 - d) / (s.soft ?? 0.55));
}
/** 偶奇规则多边形内测 */
function polyInside(pts: Array<[number, number]>, x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i]!;
    const [xj, yj] = pts[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function shapeBbox(s: Shape): [number, number, number, number] {
  if (s.kind === 'poly') {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const [x, y] of s.pts) {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
    return [minX, minY, maxX, maxY];
  }
  if (s.rot) {
    const rot = (s.rot * Math.PI) / 180;
    const ex = Math.abs(s.rx * Math.cos(rot)) + Math.abs(s.ry * Math.sin(rot));
    const ey = Math.abs(s.rx * Math.sin(rot)) + Math.abs(s.ry * Math.cos(rot));
    return [s.cx - ex, s.cy - ey, s.cx + ex, s.cy + ey];
  }
  return [s.cx - s.rx, s.cy - s.ry, s.cx + s.rx, s.cy + s.ry];
}

const SUB = [0.2, 0.5, 0.8]; // 3×3 超采样

interface LayerImage { data: Uint8ClampedArray; w: number; h: number; left: number; top: number }

/** 渲染一个图层：shapes 依序 src-over 合成到包围盒缓冲。 */
function renderLayer(shapes: Shape[]): LayerImage {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const s of shapes) {
    const [x0, y0, x1, y1] = shapeBbox(s);
    if (x0 < minX) minX = x0; if (y0 < minY) minY = y0;
    if (x1 > maxX) maxX = x1; if (y1 > maxY) maxY = y1;
  }
  const left = Math.max(0, Math.floor(minX) - 1);
  const top = Math.max(0, Math.floor(minY) - 1);
  const right = Math.min(W - 1, Math.ceil(maxX) + 1);
  const bottom = Math.min(H - 1, Math.ceil(maxY) + 1);
  const w = right - left + 1;
  const h = bottom - top + 1;
  const buf = new Float64Array(w * h * 4); // 直 alpha 浮点累积

  for (const s of shapes) {
    const [bx0, by0, bx1, by1] = shapeBbox(s);
    const px0 = Math.max(0, Math.floor(bx0) - 1 - left);
    const px1 = Math.min(w - 1, Math.ceil(bx1) + 1 - left);
    const py0 = Math.max(0, Math.floor(by0) - 1 - top);
    const py1 = Math.min(h - 1, Math.ceil(by1) + 1 - top);
    const { color } = s;
    const baseA = color.a ?? 1;
    for (let py = py0; py <= py1; py++) {
      for (let px = px0; px <= px1; px++) {
        // 覆盖度 = 9 个子采样的均值（软边形状为渐变覆盖）
        let cov = 0;
        for (const ox of SUB) {
          for (const oy of SUB) {
            const wx = left + px + ox;
            const wy = top + py + oy;
            if (s.kind === 'ellipse' && s.soft) cov += softCoverage(s, wx, wy) / 9;
            else if (s.kind === 'ellipse') {
              const [lx, ly] = ellipseLocal(s, wx, wy);
              if ((lx * lx) / (s.rx * s.rx) + (ly * ly) / (s.ry * s.ry) <= 1) cov += 1 / 9;
            } else if (polyInside(s.pts, wx, wy)) cov += 1 / 9;
          }
        }
        if (cov <= 0) continue;
        const o = (py * w + px) * 4;
        const a = cov * baseA;
        const ia = 1 - a;
        const dstA = buf[o + 3]!;
        const outA = a + dstA * ia;
        if (outA > 0) {
          buf[o] = (color.r * a + buf[o]! * dstA * ia) / outA;
          buf[o + 1] = (color.g * a + buf[o + 1]! * dstA * ia) / outA;
          buf[o + 2] = (color.b * a + buf[o + 2]! * dstA * ia) / outA;
          buf[o + 3] = outA;
        }
      }
    }
  }

  // RGB 为 0..255 浮点；alpha 为 0..1 归一值 → 转换时 ×255
  const data = new Uint8ClampedArray(w * h * 4);
  for (let p = 0; p < w * h; p++) {
    data[p * 4] = buf[p * 4]!;
    data[p * 4 + 1] = buf[p * 4 + 1]!;
    data[p * 4 + 2] = buf[p * 4 + 2]!;
    data[p * 4 + 3] = buf[p * 4 + 3]! * 255;
  }
  return { data, w, h, left, top };
}

// ---------- 鲸鱼娘造型（DeepSeek 蓝 #4D6BFE） ----------

const C = {
  ds: { r: 0x4d, g: 0x6b, b: 0xfe },            // DeepSeek 品牌蓝（鲸尾/裙边）
  hairMain: { r: 0x3a, g: 0x5b, b: 0xec },      // 主发色
  hairDark: { r: 0x26, g: 0x37, b: 0x9c },      // 后发深色
  hairLight: { r: 0x7c, g: 0x94, b: 0xff },     // 呆毛亮色
  skin: { r: 0xff, g: 0xe3, b: 0xd5 },
  dress: { r: 0xf5, g: 0xf8, b: 0xff },
  eye: { r: 0x20, g: 0x2c, b: 0x78 },
  white: { r: 0xff, g: 0xff, b: 0xff, a: 0.95 },
  blush: { r: 0xff, g: 0x8f, b: 0x8f, a: 0.35 },
  mouth: { r: 0xe0, g: 0x52, b: 0x6d },
};

const el = (cx: number, cy: number, rx: number, ry: number, color: RGBA, rot?: number, soft?: number): EllipseShape =>
  ({ kind: 'ellipse', cx, cy, rx, ry, rot, color, soft });
const po = (pts: Array<[number, number]>, color: RGBA): PolyShape => ({ kind: 'poly', pts, color });

/** 底 → 顶（PSD children 顺序 = 绘制顺序） */
const layerDefs: Array<{ name: string; shapes: Shape[] }> = [
  {
    name: 'whale_tail', // 鲸鱼尾：头顶两侧翘出的双叶尾
    shapes: [
      el(138, 150, 60, 27, C.ds, -28),
      el(374, 150, 60, 27, C.ds, 28),
    ],
  },
  {
    name: 'hair_back', // 后发：深蓝大圆 + 两侧垂发
    shapes: [
      el(256, 224, 122, 124, C.hairDark),
      el(170, 300, 28, 110, C.hairDark, -6),
      el(342, 300, 28, 110, C.hairDark, 6),
    ],
  },
  {
    name: 'body', // 白裙 + DeepSeek 蓝裙边/领结
    shapes: [
      po([[204, 324], [308, 324], [344, 380], [352, 455], [348, 468], [164, 468], [160, 455], [168, 380]], C.dress),
      po([[160, 448], [352, 448], [348, 468], [164, 468]], C.ds), // 裙摆色带
      el(256, 338, 30, 10, C.ds), // 领结
    ],
  },
  {
    name: 'face',
    shapes: [el(256, 232, 98, 96, C.skin)],
  },
  {
    name: 'blush', // 软边腮红
    shapes: [
      el(196, 282, 20, 12, C.blush, 0, 0.5),
      el(316, 282, 20, 12, C.blush, 0, 0.5),
    ],
  },
  {
    name: 'eyes', // 深蓝大眼 + 双高光
    shapes: [
      el(216, 256, 15, 21, C.eye),
      el(296, 256, 15, 21, C.eye),
      el(210, 248, 5.5, 7.5, C.white),
      el(290, 248, 5.5, 7.5, C.white),
      el(221, 266, 2.5, 3, C.white),
      el(301, 266, 2.5, 3, C.white),
    ],
  },
  {
    name: 'mouth',
    shapes: [el(256, 304, 11, 7.5, C.mouth)],
  },
  {
    name: 'hair_front', // 刘海：上缘弧 + 下缘锯齿
    shapes: [
      po([
        [142, 238], [148, 178], [174, 140], [214, 118], [256, 112], [298, 118], [338, 140], [364, 178], [370, 238],
        [352, 224], [334, 262], [312, 224], [288, 260], [264, 222], [240, 256], [216, 222], [192, 258], [170, 224], [150, 242],
      ], C.hairMain),
    ],
  },
  {
    name: 'ahoge', // 鲸鳍呆毛（双尖）
    shapes: [
      po([[244, 112], [250, 60], [276, 106]], C.hairLight),
      po([[262, 110], [300, 78], [282, 112]], C.hairLight),
    ],
  },
];

// ---------- 组装 PSD ----------

const asImageData = (w: number, h: number, data: Uint8ClampedArray) =>
  ({ width: w, height: h, data }) as unknown as ImageData;

const layers = layerDefs.map(({ name, shapes }) => {
  const img = renderLayer(shapes);
  return { name, ...img };
});

// 合成预览（PSD composite 图）：全图层 src-over 到 512×512
const comp = new Float64Array(W * H * 4);
for (const l of layers) {
  for (let y = 0; y < l.h; y++) {
    for (let x = 0; x < l.w; x++) {
      const so = (y * l.w + x) * 4;
      const a = l.data[so + 3]! / 255;
      if (a <= 0) continue;
      const doff = ((l.top + y) * W + l.left + x) * 4;
      const ia = 1 - a;
      const dstA = comp[doff + 3]!;
      const outA = a + dstA * ia;
      comp[doff] = (l.data[so]! * a + comp[doff]! * dstA * ia) / outA;
      comp[doff + 1] = (l.data[so + 1]! * a + comp[doff + 1]! * dstA * ia) / outA;
      comp[doff + 2] = (l.data[so + 2]! * a + comp[doff + 2]! * dstA * ia) / outA;
      comp[doff + 3] = outA;
    }
  }
}
const compData = new Uint8ClampedArray(W * H * 4);
for (let p = 0; p < W * H; p++) {
  compData[p * 4] = comp[p * 4]!;
  compData[p * 4 + 1] = comp[p * 4 + 1]!;
  compData[p * 4 + 2] = comp[p * 4 + 2]!;
  compData[p * 4 + 3] = comp[p * 4 + 3]! * 255; // alpha 0..1 → 0..255
}

const out = process.argv[2] ?? path.resolve(fileURLToPath(new URL('.', import.meta.url)), '../test/fixtures/whale-girl.psd');
fs.mkdirSync(path.dirname(out), { recursive: true });

/** 最小 PNG 编码器（RGBA8888，fflate zlibSync 提供 IDAT 压缩）。 */
function writePng(file: string, w: number, h: number, rgba: Uint8ClampedArray): void {
  const crcTable = new Uint32Array(256).map((_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc32 = (buf: Uint8Array): number => {
    let c = 0xffffffff;
    for (const b of buf) c = crcTable[(c ^ b)! & 0xff]! ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Uint8Array): Buffer => {
    const head = Buffer.alloc(4);
    head.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'ascii'), Buffer.from(data)]);
    const tail = Buffer.alloc(4);
    tail.writeUInt32BE(crc32(body));
    return Buffer.concat([head, body, tail]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc(h * (w * 4 + 1));
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0; // filter: none
    Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1);
  }
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlibSync(raw, { level: 9 })),
    chunk('IEND', new Uint8Array()),
  ]);
  fs.writeFileSync(file, png);
}
writePng(path.join(path.dirname(out), 'whale-girl-preview.png'), W, H, compData);

const psd = {
  width: W,
  height: H,
  children: layers.map((l) => ({
    name: l.name,
    left: l.left,
    top: l.top,
    imageData: asImageData(l.w, l.h, l.data),
  })),
  imageData: asImageData(W, H, compData),
} as Parameters<typeof writePsd>[0];

fs.writeFileSync(out, Buffer.from(writePsd(psd, { generateThumbnail: false }) as ArrayBuffer));
console.log(`已写入 ${out}（${layers.length} 图层）`);

// ---------- 读回验证 ----------

// Node 无 DOM canvas：注入纯数据 createImageData 工厂（读回像素用，不涉及 canvas API）
initializeCanvas(
  () => { throw new Error('canvas unsupported'); },
  (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }) as unknown as ImageData,
);

const raw = fs.readFileSync(out);
const readBack = readPsd(new Uint8Array(raw).buffer, {
  useImageData: true, // Node 无 canvas：保留 imageData 而非转 canvas
  skipCompositeImageData: true,
  skipThumbnail: true,
  skipLinkedFilesData: true,
}) as { children?: Array<{ name?: string; imageData?: ImageData }> };

let ok = true;
for (const l of readBack.children ?? []) {
  const d = l.imageData;
  let opaque = 0;
  if (d) for (let i = 3; i < d.data.length; i += 4) if (d.data[i]! > 0) opaque++;
  const pass = !!d && opaque > 0;
  ok &&= pass;
  console.log(`  ${pass ? '✓' : '✗'} ${l.name ?? '?'}: ${d ? `${d.width}×${d.height}, ${opaque} 有效像素` : '无 imageData'}`);
}
if (!ok) { console.error('读回验证失败'); process.exit(1); }
console.log('读回验证通过');
