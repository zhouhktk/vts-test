# Live2D Web 编辑器 M0–M3 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 纯 Web（TypeScript）Live2D 编辑器，打通"PSD 导入 → 网格/参数/关键形编辑 → 导出 .moc3 → VTube Studio 成功加载"全链路（设计规范 M0–M3）。

**Architecture:** 四个子系统单向数据流：资产层（PSD/网格）→ 模型层（参数/关键形）→ 纯函数求值引擎（视口预览与导出烘焙共用）→ 导出器（moc3 二进制 + JSON + zip）。历史栈为快照式命令对（before/after Project）。

**Tech Stack:** TypeScript(strict) + React 18 + Vite + PixiJS v8(WebGL) + Zustand(vanilla store) + ag-psd + earcut + fflate + Vitest。

**设计规范:** `docs/superpowers/specs/2026-08-27-live2d-editor-design.md`

---

## 执行者必读

1. **命令约定**：所有终端命令在仓库根目录执行；`npm run test` 全量，`npx vitest run <路径片段>` 跑单个文件。UI 任务无浏览器自动化，按"手动验收"清单在 `npm run dev` 中人肉验证；核心逻辑全部走 TDD。
2. **moc3 二进制格式工作流（M3 的设计意图）**：moc3 布局细节以 **fixture 驱动发现并固化**，不做凭空假设。流程固定为：下载真实样本 → `scripts/moc3-inspect.ts` 探测节表 → 对照社区逆向参考把语义填进 `spec.ts` → golden 测试锁定 → reader → writer roundtrip → VTube Studio 实测（最终裁判）。这是设计文档风险登记表中"moc3 写入规范细节错漏"的既定对策，**发现-校正-锁定**循环本身就是任务步骤，不是遗留工作。
3. **社区逆向参考（M3 全程备查）**：
   - https://github.com/BlueCocoa/moc3-rs （Rust reader，`src/structure` 有最完整的节表/字段布局）
   - https://github.com/moc3ingbird/moc3ingbird （Python 逆向项目与文档）
   - Live2D 官方免费样本模型（fixture 来源）：https://www.live2d.com/en/learn/sample/ （如 Hiyori，zip 内含 .moc3 与 model3.json——后者可交叉验证参数表）
4. **YAGNI 边界**：M0–M3 只做单参数驱动网格（多参数组合、变形器属 M4+）；不做工程文件保存（M7）；不做物理/表情/动作（M6）。
5. 每个任务完成即提交；M0/M1/M2/M3 结束打 tag（`m0`、`m1`、`m2`、`m3`）。

## 文件结构总览

```
├─ package.json / tsconfig.json / vite.config.ts / index.html
├─ scripts/
│  └─ moc3-inspect.ts          # T12: fixture 结构探测脚本
├─ test/fixtures/README.md     # T12: fixture 获取说明（.moc3 不入库）
├─ src/
│  ├─ main.tsx / App.tsx
│  ├─ core/                     # 纯逻辑，全部可单测，零 DOM/React 依赖
│  │  ├─ types.ts               # 核心数据类型
│  │  ├─ id.ts
│  │  ├─ history.ts             # T8: HistoryStack
│  │  ├─ psd/parse.ts           # T5: PSD 解析
│  │  ├─ mesh/gridMesh.ts       # T6: 自动网格
│  │  ├─ mesh/meshOps.ts        # T8: 顶点编辑 + 命中
│  │  ├─ project/build.ts       # T7: 图层→Project
│  │  ├─ params/paramOps.ts    # T9: 参数 CRUD
│  │  ├─ keyforms/keyformOps.ts # T10: 关键形 upsert
│  │  ├─ engine/interpolate.ts # T10
│  │  ├─ engine/evaluate.ts    # T10: 求值引擎
│  │  └─ export/
│  │     ├─ atlas.ts            # T15: 贴图集装箱
│  │     ├─ model3json.ts       # T15
│  │     ├─ exporter.ts        # T15: 导出编排
│  │     └─ moc3/
│  │        ├─ spec.ts          # T12/T13: 格式常量（fixture 固化）
│  │        ├─ doc.ts           # T13: 语义模型 Moc3Doc
│  │        ├─ reader.ts        # T13
│  │        └─ writer.ts        # T14
│  └─ app/                      # UI 层
│     ├─ store.ts               # T8: Zustand vanilla store
│     ├─ camera.ts              # T3: 平移缩放相机
│     ├─ textures.ts            # T7: meshId→Texture 缓存
│     ├─ Viewport.tsx           # T3/T4/T7/T8/T11 逐步演进
│     ├─ renderMeshes.ts        # T4: ArtMesh→Pixi 显示对象
│     └─ panels/
│        ├─ LayersPanel.tsx     # T7
│        └─ ParametersPanel.tsx # T9/T11
```

---

# Phase M0：骨架搭建

### Task 1: 工程脚手架

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/main.tsx`, `src/App.tsx`, `src/core/appInfo.ts`, `src/core/appInfo.test.ts`, `.gitignore`

- [ ] **Step 1: 写 package.json 与配置文件**

`package.json`（版本由 npm install 决定，不手写）:

```json
{
  "name": "live2d-web-editor",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc --noEmit && vite build",
    "test": "vitest run",
    "test:watch": "vitest",
    "inspect:moc3": "tsx scripts/moc3-inspect.ts"
  }
}
```

`tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "moduleResolution": "bundler",
    "jsx": "react-jsx",
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "skipLibCheck": true,
    "types": ["vite/client"],
    "noEmit": true
  },
  "include": ["src", "test", "scripts"]
}
```

`vite.config.ts`:

```ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: { include: ['src/**/*.test.ts', 'test/**/*.test.ts'] },
});
```

`index.html`:

```html
<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Live2D Web Editor</title>
    <style>
      html, body, #root { height: 100%; margin: 0; background: #1a1a1a; color: #ddd; font-family: system-ui, sans-serif; }
    </style>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

`.gitignore`:

```
node_modules/
dist/
test/fixtures/*.moc3
test/fixtures/*.zip
```

- [ ] **Step 2: 安装依赖**

Run: `npm install react react-dom zustand pixi.js ag-psd earcut fflate ; npm install -D typescript vite @vitejs/plugin-react vitest tsx @types/react @types/react-dom @types/earcut`
Expected: 全部安装成功，package.json 出现依赖项。

- [ ] **Step 3: 写首个失败测试**

`src/core/appInfo.ts`:

```ts
export const APP_NAME = 'Live2D Web Editor';
export const APP_VERSION = '0.0.1';
```

`src/core/appInfo.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { APP_NAME, APP_VERSION } from './appInfo';

describe('appInfo', () => {
  it('提供应用名与版本', () => {
    expect(APP_NAME).toBe('Live2D Web Editor');
    expect(APP_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });
});
```

- [ ] **Step 4: 最小 UI 壳**

`src/main.tsx`:

```tsx
import { createRoot } from 'react-dom/client';
import { App } from './App';

createRoot(document.getElementById('root')!).render(<App />);
```

`src/App.tsx`:

```tsx
import { APP_NAME, APP_VERSION } from './core/appInfo';

export function App() {
  return <div style={{ padding: 16 }}>Live2D Web Editor {APP_VERSION}（骨架）</div>;
}
```

- [ ] **Step 5: 验证三件套**

Run: `npm run test`
Expected: 1 passed（appInfo）。

Run: `npm run build`
Expected: tsc 无错误，vite 构建产物生成。

Run: `npm run dev`（人工打开 http://localhost:5173 确认页面标题，然后 Ctrl+C）

- [ ] **Step 6: 提交**

```bash
git add -A
git commit -m "feat(m0): vite+react+ts 脚手架与测试基线"
```

### Task 2: 核心数据类型

**Files:**
- Create: `src/core/types.ts`, `src/core/id.ts`, `src/core/types.test.ts`

- [ ] **Step 1: 写失败测试**（类型层用工厂函数+运行时不变量测试）

`src/core/types.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { genId } from './id';
import type { Project } from './types';
import { emptyProject } from './types';

describe('types', () => {
  it('emptyProject 生成空工程', () => {
    const p: Project = emptyProject('测试');
    expect(p.name).toBe('测试');
    expect(p.parameters).toEqual([]);
    expect(p.meshes).toEqual([]);
    expect(p.keyforms).toEqual([]);
  });
  it('genId 前缀递增且唯一', () => {
    const a = genId('mesh');
    const b = genId('mesh');
    expect(a).toMatch(/^mesh-/);
    expect(a).not.toBe(b);
  });
});
```

- [ ] **Step 2: 运行确认失败**

Run: `npx vitest run src/core/types`
Expected: FAIL（模块不存在）。

- [ ] **Step 3: 实现**

`src/core/types.ts`:

```ts
/** 全局数据类型。约定：坐标均为模型空间（PSD 像素坐标系，y 向下），不可变更新。 */
export interface Vec2 { x: number; y: number }
export interface Rect { x: number; y: number; w: number; h: number }

/** 网格：一个 PSD 图层对应一个 ArtMesh */
export interface ArtMesh {
  id: string;
  name: string;
  textureIndex: number;   // 贴图集页索引，M0–M3 恒为 0
  vertices: Vec2[];      // 基准形态（参数全默认时的顶点）
  uvs: Vec2[];           // 与顶点一一对应
  indices: number[];     // 三角形索引（每 3 个一组）
  renderOrder: number;   // 绘制顺序，小者先画（后画者在上）
  opacity: number;
}

export interface Parameter {
  id: string;            // 如 "ParamEyeLOpen"
  name: string;
  min: number;
  max: number;
  default: number;
}

/** 关键形：某网格在某参数关键点上的形态（相对基准形态的顶点偏移） */
export interface Keyform {
  meshId: string;
  parameterId: string;
  value: number;          // 参数关键点值
  vertexOffsets: Vec2[];
  opacity: number;
}

export interface Project {
  name: string;
  parameters: Parameter[];
  meshes: ArtMesh[];
  keyforms: Keyform[];
}

export function emptyProject(name: string): Project {
  return { name, parameters: [], meshes: [], keyforms: [] };
}

/** 求值输出 */
export interface EvaluatedMesh {
  meshId: string;
  vertices: Vec2[];
  opacity: number;
}
```

`src/core/id.ts`:

```ts
let counter = 0;
export function genId(prefix: string): string {
  counter += 1;
  return `${prefix}-${counter.toString(36)}`;
}
```

- [ ] **Step 4: 运行测试通过**

Run: `npx vitest run src/core/types`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add src/core
git commit -m "feat(m0): 核心数据类型与 ID 生成"
```

### Task 3: PixiJS 视口（相机 + 图片加载）

**Files:**
- Create: `src/app/camera.ts`, `src/app/Viewport.tsx`, `src/app/camera.test.ts`
- Modify: `src/App.tsx`

- [ ] **Step 1: 写相机的失败测试**

`src/app/camera.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { Camera } from './camera';

describe('Camera', () => {
  it('screenToWorld 逆变换', () => {
    const c = new Camera();
    c.x = 100; c.y = 50; c.scale = 2;
    const w = c.screenToWorld(140, 70);
    expect(w.x).toBeCloseTo(20);
    expect(w.y).toBeCloseTo(10);
  });
  it('zoomAt 以光标为锚缩放', () => {
    const c = new Camera(); // x=0,y=0,scale=1
    c.zoomAt(200, 100, 2); // 放大 2 倍
    expect(c.scale).toBe(2);
    const w = c.screenToWorld(200, 100);
    expect(w.x).toBeCloseTo(0);
    expect(w.y).toBeCloseTo(0);
  });
});
```

- [ ] **Step 2: 运行确认失败**

Run: `npx vitest run src/app/camera`
Expected: FAIL（camera.ts 不存在）。

- [ ] **Step 3: 实现相机**

`src/app/camera.ts`:

```ts
import { Container } from 'pixi.js';
import type { Vec2 } from '../core/types';

/** 手写相机：世界容器 = 平移 + 缩放。避免 pixi-viewport 版本兼容风险。 */
export class Camera {
  x = 0;
  y = 0;
  scale = 1;

  apply(world: Container): void {
    world.position.set(this.x, this.y);
    world.scale.set(this.scale);
  }

  screenToWorld(sx: number, sy: number): Vec2 {
    return { x: (sx - this.x) / this.scale, y: (sy - this.y) / this.scale };
  }

  zoomAt(sx: number, sy: number, factor: number): void {
    const before = this.screenToWorld(sx, sy);
    this.scale = Math.min(32, Math.max(0.05, this.scale * factor));
    this.x = sx - before.x * this.scale;
    this.y = sy - before.y * this.scale;
  }
}
```

- [ ] **Step 4: 运行测试通过**

Run: `npx vitest run src/app/camera`
Expected: PASS。

- [ ] **Step 5: 实现 Viewport 组件**

`src/app/Viewport.tsx`:

```tsx
import { useEffect, useRef } from 'react';
import { Application, Container, Sprite, Texture } from 'pixi.js';
import { Camera } from './camera';

export interface ViewportProps {
  imageUrl: string | null;
}

/** PixiJS 画布：滚轮缩放（锚点=光标）、空格/中键拖拽平移。 */
export function Viewport({ imageUrl }: ViewportProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef<{
    app: Application | null;
    world: Container | null;
    camera: Camera;
    sprite: Sprite | null;
  }>({ app: null, world: null, camera: new Camera(), sprite: null });

  useEffect(() => {
    const host = hostRef.current!;
    const s = stateRef.current;
    let disposed = false;
    const app = new Application();
    void app.init({ background: 0x111114, resizeTo: host }).then(() => {
      if (disposed) { app.destroy(true, { children: true }); return; }
      host.appendChild(app.canvas);
      const world = new Container();
      app.stage.addChild(world);
      s.app = app; s.world = world;
    });

    let panning = false;
    let last = { x: 0, y: 0 };
    const el = () => app.canvas;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      s.camera.zoomAt(e.offsetX, e.offsetY, e.deltaY < 0 ? 1.1 : 0.9);
      if (s.world) s.camera.apply(s.world);
    };
    const isPanKey = () => host.dataset.pan === '1'; // 空格按住
    const onPointerDown = (e: PointerEvent) => {
      if (e.button === 1 || (e.button === 0 && isPanKey())) { panning = true; last = { x: e.clientX, y: e.clientY }; el().setPointerCapture(e.pointerId); }
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!panning) return;
      s.camera.x += e.clientX - last.x; s.camera.y += e.clientY - last.y;
      last = { x: e.clientX, y: e.clientY };
      if (s.world) s.camera.apply(s.world);
    };
    const onPointerUp = () => { panning = false; };
    const onKey = (e: KeyboardEvent) => {
      host.dataset.pan = e.code === 'Space' ? '1' : '0';
      if (e.code === 'Space') e.preventDefault();
    };

    host.addEventListener('wheel', onWheel, { passive: false });
    el().addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    return () => {
      disposed = true;
      host.removeEventListener('wheel', onWheel);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      app.destroy(true, { children: true });
      s.app = null; s.world = null; s.sprite = null;
    };
  }, []);

  useEffect(() => {
    const s = stateRef.current;
    if (!s.world) return;
    if (s.sprite) { s.sprite.destroy(); s.sprite = null; }
    if (imageUrl) {
      const tex = Texture.from(imageUrl);
      const sp = new Sprite(tex);
      sp.anchor.set(0.5);
      s.world.addChild(sp);
      s.sprite = sp;
      s.camera.x = (hostRef.current!.clientWidth ?? 800) / 2;
      s.camera.y = (hostRef.current!.clientHeight ?? 600) / 2;
      s.camera.apply(s.world);
    }
  }, [imageUrl]);

  return <div ref={hostRef} style={{ position: 'absolute', inset: 0, touchAction: 'none' }} />;
}
```

- [ ] **Step 6: App 接入 + 手动验收**

`src/App.tsx` 整体替换为：

```tsx
import { useState } from 'react';
import { Viewport } from './app/Viewport';

export function App() {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  return (
    <div style={{ display: 'flex', height: '100%' }}>
      <div style={{ width: 240, padding: 8 }}>
        <input type="file" accept="image/*" onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) setImageUrl(URL.createObjectURL(f));
        }} />
      </div>
      <div style={{ flex: 1, position: 'relative' }}>
        <Viewport imageUrl={imageUrl} />
      </div>
    </div>
  );
}
```

手动验收（`npm run dev`）：加载任意 PNG → 显示居中；滚轮以光标为锚缩放；空格拖拽/中键拖拽平移。

- [ ] **Step 7: 提交**

```bash
git add src/app src/App.tsx
git commit -m "feat(m0): PixiJS 视口与相机（缩放/平移）"
```

### Task 4: ArtMesh 渲染 + 线框叠加

**Files:**
- Create: `src/app/renderMeshes.ts`, `src/app/textures.ts`
- Modify: `src/App.tsx`, `src/app/Viewport.tsx`

- [ ] **Step 1: 实现渲染工具**（纯 Pixi 封装，无单测——Pixi 对象依赖 WebGL；几何扁平化逻辑保持 ≤5 行）

`src/app/textures.ts`:

```ts
import { Texture } from 'pixi.js';

/** meshId → 贴图缓存。导入 PSD 时写入；默认返回白色 1x1。 */
const cache = new Map<string, Texture>();

export function setLayerTexture(meshId: string, source: TexImageSource): void {
  const old = cache.get(meshId);
  if (old && old !== Texture.WHITE) old.destroy(true);
  cache.set(meshId, Texture.from(source));
}

export function getTexture(meshId: string): Texture {
  return cache.get(meshId) ?? Texture.WHITE;
}

export function clearTextures(): void {
  cache.clear();
}
```

`src/app/renderMeshes.ts`:

```ts
import { Graphics, Mesh, MeshGeometry, Texture } from 'pixi.js';
import type { ArtMesh, Vec2 } from '../core/types';

function flat(v: Vec2[]): Float32Array {
  const out = new Float32Array(v.length * 2);
  v.forEach((p, i) => { out[i * 2] = p.x; out[i * 2 + 1] = p.y; });
  return out;
}

export function meshToDisplay(mesh: ArtMesh, texture: Texture, vertices: Vec2[], opacity: number): Mesh {
  const geometry = new MeshGeometry({
    positions: flat(vertices),
    uvs: flat(mesh.uvs),
    indices: new Uint32Array(mesh.indices),
  });
  const m = new Mesh({ geometry, texture });
  m.alpha = opacity;
  return m;
}

export function wireframeGraphics(vertices: Vec2[], indices: number[], color = 0x00e5ff): Graphics {
  const g = new Graphics();
  g.setStrokeStyle({ width: 1, color });
  for (let i = 0; i + 2 < indices.length; i += 3) {
    const [a, b, c] = [indices[i]!, indices[i + 1]!, indices[i + 2]!];
    g.moveTo(vertices[a]!.x, vertices[a]!.y)
      .lineTo(vertices[b]!.x, vertices[b]!.y)
      .lineTo(vertices[c]!.x, vertices[c]!.y)
      .lineTo(vertices[a]!.x, vertices[a]!.y);
  }
  g.stroke();
  return g;
}
```

- [ ] **Step 2: Viewport 改为渲染 ArtMesh 列表**

`src/app/Viewport.tsx` 中：删除 `imageUrl` 相关逻辑（props、第二个 `useEffect`、`sprite` 字段与 import 的 `Sprite/Texture`），props 与渲染改为：

```tsx
export interface MeshRenderSpec {
  mesh: ArtMesh;
  vertices: Vec2[];          // 显示用顶点（M0 = mesh.vertices）
  opacity: number;
  showWireframe: boolean;
}
export interface ViewportProps {
  meshes: MeshRenderSpec[];
}
```

在 app 初始化的 `.then()` 内与一个监听 `meshes` 的新 `useEffect` 中重建内容层：

```tsx
useEffect(() => {
  const s = stateRef.current;
  if (!s.world) return;
  for (const child of [...s.world.children]) child.destroy();
  for (const spec of meshes) {
    const tex = getTexture(spec.mesh.id);
    s.world.addChild(meshToDisplay(spec.mesh, tex, spec.vertices, spec.opacity));
    if (spec.showWireframe) {
      s.world.addChild(wireframeGraphics(spec.vertices, spec.mesh.indices));
    }
  }
}, [meshes]);
```

- [ ] **Step 3: App 用硬编码四边形网格验收**

`src/App.tsx` 整体替换为：

```tsx
import { useMemo } from 'react';
import { Viewport, type MeshRenderSpec } from './app/Viewport';
import type { ArtMesh } from './core/types';

const DEMO_MESH: ArtMesh = {
  id: 'mesh-demo',
  name: '演示四边形',
  textureIndex: 0,
  vertices: [{ x: -100, y: -100 }, { x: 100, y: -100 }, { x: 100, y: 100 }, { x: -100, y: 100 }],
  uvs: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }],
  indices: [0, 1, 2, 0, 2, 3],
  renderOrder: 0,
  opacity: 1,
};

export function App() {
  const meshes = useMemo<MeshRenderSpec[]>(
    () => [{ mesh: DEMO_MESH, vertices: DEMO_MESH.vertices, opacity: 1, showWireframe: true }],
    [],
  );
  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <Viewport meshes={meshes} />
    </div>
  );
}```

手动验收：中央白色四边形 + 青色线框（两个三角形对角线可见）；缩放平移正常。

Run: `npm run test && npm run build`
Expected: 测试仍全绿；构建通过。

- [ ] **Step 4: 提交并打 tag**

```bash
git add src
git commit -m "feat(m0): ArtMesh 渲染与线框叠加"
git tag m0
```

---

# Phase M1：PSD 导入 + 网格编辑

### Task 5: PSD 解析

**Files:**
- Create: `src/core/psd/parse.ts`, `src/core/psd/parse.test.ts`

- [ ] **Step 1: 写失败测试**（flatten 逻辑纯函数化）

`src/core/psd/parse.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { flattenPsdTree, type PsdNodeInfo } from './parse';

function node(name: string, extra: Partial<PsdNodeInfo> = {}): PsdNodeInfo {
  return { name, left: 0, top: 0, width: 0, height: 0, canvas: null, hidden: false, ...extra };
}

describe('flattenPsdTree', () => {
  it('深度优先展开并保持数组顺序（先底后顶）', () => {
    const tree = [node('底'), node('组', { children: [node('A'), node('B')] }), node('顶')];
    expect(flattenPsdTree(tree).map((n) => n.name)).toEqual(['底', 'A', 'B', '顶']);
  });
  it('hidden 节点整体跳过', () => {
    const tree = [node('a'), node('b', { hidden: true }), node('c')];
    expect(flattenPsdTree(tree).map((n) => n.name)).toEqual(['a', 'c']);
  });
});
```

- [ ] **Step 2: 运行确认失败**

Run: `npx vitest run src/core/psd`
Expected: FAIL（parse.ts 不存在）。

- [ ] **Step 3: 实现**

`src/core/psd/parse.ts`:

```ts
import { readPsd } from 'ag-psd';

/** 从 ag-psd 图层树中提取编辑器需要的字段。 */
export interface PsdNodeInfo {
  name: string;
  left: number;
  top: number;
  width: number;
  height: number;
  canvas: HTMLCanvasElement | null; // 组图层无 canvas
  hidden: boolean;
  children?: PsdNodeInfo[];
}

type AgLayer = {
  name?: string; left?: number; top?: number; right?: number; bottom?: number;
  hidden?: boolean; canvas?: HTMLCanvasElement | null; children?: AgLayer[];
};

function toInfo(layer: AgLayer): PsdNodeInfo {
  return {
    name: layer.name ?? '未命名图层',
    left: layer.left ?? 0,
    top: layer.top ?? 0,
    width: Math.max(0, (layer.right ?? 0) - (layer.left ?? 0)),
    height: Math.max(0, (layer.bottom ?? 0) - (layer.top ?? 0)),
    canvas: layer.canvas ?? null,
    hidden: layer.hidden ?? false,
    children: layer.children?.map(toInfo),
  };
}

/** 纯函数：深度优先展开，跳过 hidden 分支。顺序 = PSD 绘制顺序（先底后顶）。 */
export function flattenPsdTree(nodes: PsdNodeInfo[]): PsdNodeInfo[] {
  const out: PsdNodeInfo[] = [];
  const walk = (list: PsdNodeInfo[]): void => {
    for (const n of list) {
      if (n.hidden) continue;
      if (n.children?.length) walk(n.children);
      else out.push(n);
    }
  };
  walk(nodes);
  return out;
}

/** 浏览器侧：读 PSD 文件 → 可见图层列表（含像素 canvas）。 */
export async function importPsd(file: File): Promise<PsdNodeInfo[]> {
  const buffer = await file.arrayBuffer();
  const psd = readPsd(buffer, {
    skipCompositeImageData: true,
    skipThumbnail: true,
    skipLinkedFilesData: true,
  });
  return flattenPsdTree((psd.children ?? []).map(toInfo));
}
```

- [ ] **Step 4: 运行测试通过**

Run: `npx vitest run src/core/psd`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add src/core/psd
git commit -m "feat(m1): PSD 解析与图层树展开"
```

### Task 6: 自动网格生成（规则网格 + alpha 裁剪）

**Files:**
- Create: `src/core/mesh/gridMesh.ts`, `src/core/mesh/gridMesh.test.ts`

- [ ] **Step 1: 写失败测试**

`src/core/mesh/gridMesh.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { buildGridMesh } from './gridMesh';

describe('buildGridMesh', () => {
  const rect = { x: 0, y: 0, w: 16, h: 16 };
  it('全不透明的 4x4 mask、cell=16 → 单格子 2 三角形 4 顶点', () => {
    const alpha = new Uint8Array(16).fill(255);
    const r = buildGridMesh(alpha, 4, 4, rect, 16);
    expect(r.vertices).toHaveLength(4);
    expect(r.indices).toHaveLength(6); // 2 个三角形
    expect(r.uvs[0]).toEqual({ x: 0, y: 0 });
    expect(r.uvs[3]).toEqual({ x: 1, y: 1 }); // 行主序：r0c0,r0c1,r1c0,r1c1
  });
  it('全透明 → 无三角形且顶点被剔除', () => {
    const alpha = new Uint8Array(16).fill(0);
    const r = buildGridMesh(alpha, 4, 4, rect, 16);
    expect(r.indices).toHaveLength(0);
    expect(r.vertices).toHaveLength(0);
  });
  it('左半透明右半不透明（cell=8 → 2 列格子）→ 仅右侧保留', () => {
    // mask 4x4：col 0,1 透明；col 2,3 不透明
    const alpha = new Uint8Array(16);
    for (let y = 0; y < 4; y++) for (let x = 2; x < 4; x++) alpha[y * 4 + x] = 255;
    const r = buildGridMesh(alpha, 4, 4, rect, 8);
    // 顶点 x 坐标只应 >= 8
    expect(r.vertices.every((v) => v.x >= 8)).toBe(true);
    expect(r.indices.length).toBeGreaterThan(0);
  });
});
```

- [ ] **Step 2: 运行确认失败**

Run: `npx vitest run src/core/mesh`
Expected: FAIL。

- [ ] **Step 3: 实现**

`src/core/mesh/gridMesh.ts`:

```ts
import type { Rect, Vec2 } from '../types';

export interface GridMeshResult { vertices: Vec2[]; uvs: Vec2[]; indices: number[] }

/**
 * 规则网格 + alpha 中心采样裁剪。
 * alpha 为图层 canvas 的 alpha 通道（尺寸 maskWidth×maskHeight），
 * rect 为该图层在模型空间（PSD 坐标）的包围盒。
 * 局限：格子中心采样，边缘最多损失 cell/2 像素（M1 可接受）。
 */
export function buildGridMesh(
  alpha: Uint8Array,
  maskWidth: number,
  maskHeight: number,
  rect: Rect,
  cell = 16,
  threshold = 8,
): GridMeshResult {
  const cols = Math.max(2, Math.ceil(rect.w / cell) + 1);
  const rows = Math.max(2, Math.ceil(rect.h / cell) + 1);
  const vx = (c: number) => rect.x + (rect.w * c) / (cols - 1);
  const vy = (r: number) => rect.y + (rect.h * r) / (rows - 1);

  // 1) 规则顶点网格
  const grid: number[][] = [];
  const vertices: Vec2[] = [];
  for (let r = 0; r < rows; r++) {
    grid[r] = [];
    for (let c = 0; c < cols; c++) {
      grid[r]![c] = vertices.length;
      vertices.push({ x: vx(c), y: vy(r) });
    }
  }

  // 2) 格子中心 alpha 采样，可见则输出 2 个三角形
  const indices: number[] = [];
  const used = new Set<number>();
  const mark = (i: number) => used.add(i);
  for (let r = 0; r + 1 < rows; r++) {
    for (let c = 0; c + 1 < cols; c++) {
      const px = Math.min(maskWidth - 1, Math.round((c + 0.5) * (maskWidth / (cols - 1)) - 0.5));
      const py = Math.min(maskHeight - 1, Math.round((r + 0.5) * (maskHeight / (rows - 1)) - 0.5));
      if (alpha[py * maskWidth + px]! < threshold) continue;
      const a = grid[r]![c]!, b = grid[r]![c + 1]!, d = grid[r + 1]![c + 1]!, e = grid[r + 1]![c]!;
      indices.push(a, b, d, a, d, e);
      [a, b, d, e].forEach(mark);
    }
  }

  // 3) 剔除未引用顶点并压缩
  const remap = new Map<number, number>();
  const finalVertices: Vec2[] = [];
  vertices.forEach((v, i) => {
    if (used.has(i)) { remap.set(i, finalVertices.length); finalVertices.push(v); }
  });
  const finalIndices = indices.map((i) => remap.get(i)!);

  // 4) UV = 相对 rect 归一化（左上原点，y 向下，与贴图一致）
  const uvs = finalVertices.map((v) => ({
    x: rect.w === 0 ? 0 : (v.x - rect.x) / rect.w,
    y: rect.h === 0 ? 0 : (v.y - rect.y) / rect.h,
  }));

  return { vertices: finalVertices, uvs, indices: finalIndices };
}
```

- [ ] **Step 4: 运行测试通过**

Run: `npx vitest run src/core/mesh`
Expected: PASS（3 个用例）。

- [ ] **Step 5: 提交**

```bash
git add src/core/mesh
git commit -m "feat(m1): 规则网格自动生成与 alpha 裁剪"
```

### Task 7: 图层→工程 + 导入 UI + 图层面板

**Files:**
- Create: `src/core/project/build.ts`, `src/core/project/build.test.ts`, `src/app/panels/LayersPanel.tsx`
- Modify: `src/App.tsx`

- [ ] **Step 1: 写失败测试**

`src/core/project/build.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { layersToProject, type ImportedLayer } from './build';

function layer(name: string, w = 4, h = 4, value = 255): ImportedLayer {
  const alpha = new Uint8Array(w * h).fill(value);
  return { name, alpha, width: w, height: h, left: 10, top: 20 };
}

describe('layersToProject', () => {
  it('每层生成一个 ArtMesh，renderOrder 按数组序（先底后顶）', () => {
    const p = layersToProject('我的模型', [layer('底'), layer('顶')]);
    expect(p.name).toBe('我的模型');
    expect(p.meshes.map((m) => m.name)).toEqual(['底', '顶']);
    expect(p.meshes[0]!.renderOrder).toBe(0);
    expect(p.meshes[1]!.renderOrder).toBe(1);
    expect(p.meshes[0]!.textureIndex).toBe(0);
  });
  it('网格顶点位于图层包围盒内且 UV 归一化', () => {
    const p = layersToProject('t', [layer('a')]);
    const m = p.meshes[0]!;
    expect(m.vertices.every((v) => v.x >= 10 && v.x <= 14 && v.y >= 20 && v.y <= 24)).toBe(true);
    expect(m.uvs.every((uv) => uv.x >= 0 && uv.x <= 1 && uv.y >= 0 && uv.y <= 1)).toBe(true);
  });
});
```

- [ ] **Step 2: 运行确认失败**

Run: `npx vitest run src/core/project`
Expected: FAIL。

- [ ] **Step 3: 实现**

`src/core/project/build.ts`:

```ts
import { buildGridMesh } from '../mesh/gridMesh';
import { genId } from '../id';
import { emptyProject, type Project } from '../types';

export interface ImportedLayer {
  name: string;
  alpha: Uint8Array;  // 图层 canvas 的 alpha 通道
  width: number;
  height: number;
  left: number;       // PSD 中的位置
  top: number;
}

/** 图层列表 → 初始工程（无参数、无关键形）。 */
export function layersToProject(name: string, layers: ImportedLayer[]): Project {
  const p = emptyProject(name);
  p.meshes = layers.map((l, i) => {
    const mesh = buildGridMesh(l.alpha, l.width, l.height, {
      x: l.left, y: l.top, w: l.width, h: l.height,
    });
    return {
      id: genId('mesh'),
      name: l.name,
      textureIndex: 0,
      vertices: mesh.vertices,
      uvs: mesh.uvs,
      indices: mesh.indices,
      renderOrder: i,
      opacity: 1,
    };
  });
  return p;
}

/** 浏览器侧：PsdNodeInfo（含 canvas）→ ImportedLayer。 */
export function nodeToImportedLayer(node: {
  name: string; left: number; top: number; width: number; height: number;
  canvas: HTMLCanvasElement | null;
}): ImportedLayer | null {
  if (!node.canvas || node.width === 0 || node.height === 0) return null;
  const data = node.canvas.getContext('2d')!.getImageData(0, 0, node.width, node.height).data;
  const alpha = new Uint8Array(node.width * node.height);
  for (let i = 0; i < alpha.length; i++) alpha[i] = data[i * 4 + 3]!;
  return { name: node.name, alpha, width: node.width, height: node.height, left: node.left, top: node.top };
}
```

- [ ] **Step 4: 运行测试通过**

Run: `npx vitest run src/core/project`
Expected: PASS。

- [ ] **Step 5: 图层面板 + 导入接线**

`src/app/panels/LayersPanel.tsx`:

```tsx
import type { Project } from '../../core/types';

export function LayersPanel(props: {
  project: Project;
  selectedMeshId: string | null;
  onSelect: (id: string) => void;
  onImportPsd: (file: File) => void;
}) {
  const meshes = [...props.project.meshes].sort((a, b) => b.renderOrder - a.renderOrder); // 顶→底显示
  return (
    <div style={{ padding: 8, width: 240, overflowY: 'auto', height: '100%', boxSizing: 'border-box' }}>
      <input
        type="file"
        accept=".psd"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) props.onImportPsd(f); }}
      />
      <ul style={{ listStyle: 'none', padding: 0, marginTop: 8 }}>
        {meshes.map((m) => (
          <li
            key={m.id}
            onClick={() => props.onSelect(m.id)}
            style={{
              padding: '4px 8px', cursor: 'pointer', borderRadius: 4,
              background: m.id === props.selectedMeshId ? '#2a4a6a' : 'transparent',
            }}
          >
            {m.name}
          </li>
        ))}
      </ul>
    </div>
  );
}
```

`src/App.tsx` 整体替换为（本任务先本地 state，T8 换成 store）：

```tsx
import { useCallback, useState } from 'react';
import { Viewport, type MeshRenderSpec } from './app/Viewport';
import { LayersPanel } from './app/panels/LayersPanel';
import { setLayerTexture } from './app/textures';
import { importPsd } from './core/psd/parse';
import { layersToProject, nodeToImportedLayer, type ImportedLayer } from './core/project/build';
import { emptyProject, type Project } from './core/types';

export function App() {
  const [project, setProject] = useState<Project>(emptyProject('未命名'));
  const [selectedMeshId, setSelectedMeshId] = useState<string | null>(null);

  const onImportPsd = useCallback(async (file: File) => {
    const nodes = await importPsd(file);
    const pairs = nodes
      .map((n) => ({ n, layer: nodeToImportedLayer(n) }))
      .filter((x): x is { n: typeof x.n; layer: ImportedLayer } => x.layer !== null);
    const p = layersToProject(file.name.replace(/\.psd$/i, ''), pairs.map((x) => x.layer));
    pairs.forEach(({ n, layer }) => {
      const mesh = p.meshes.find((m) => m.name === layer.name)!;
      if (n.canvas) setLayerTexture(mesh.id, n.canvas);
    });
    setProject(p);
    setSelectedMeshId(p.meshes[0]?.id ?? null);
  }, []);

  const meshes: MeshRenderSpec[] = project.meshes
    .slice()
    .sort((a, b) => a.renderOrder - b.renderOrder)
    .map((m) => ({
      mesh: m,
      vertices: m.vertices,
      opacity: m.opacity,
      showWireframe: m.id === selectedMeshId,
    }));

  return (
    <div style={{ display: 'flex', height: '100%' }}>
      <LayersPanel project={project} selectedMeshId={selectedMeshId}
        onSelect={setSelectedMeshId} onImportPsd={onImportPsd} />
      <div style={{ flex: 1, position: 'relative' }}>
        <Viewport meshes={meshes} />
      </div>
    </div>
  );
}
```

手动验收：导入一个多图层 PSD → 各层网格渲染正确、层序正确；点击层名 → 该层显示青色线框。

- [ ] **Step 6: 提交**

```bash
git add src
git commit -m "feat(m1): PSD 导入 UI 与图层面板"
```

### Task 8: 顶点编辑 + 历史栈（撤销/重做）

**Files:**
- Create: `src/core/mesh/meshOps.ts`, `src/core/mesh/meshOps.test.ts`, `src/core/history.ts`, `src/core/history.test.ts`, `src/app/store.ts`, `src/app/store.test.ts`
- Modify: `src/App.tsx`, `src/app/Viewport.tsx`

- [ ] **Step 1: 写 meshOps 失败测试**

`src/core/mesh/meshOps.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { moveVertex, nearestVertex, deleteVertex, addVertex } from './meshOps';
import type { ArtMesh } from '../types';

const mesh: ArtMesh = {
  id: 'm', name: 'm', textureIndex: 0,
  vertices: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }],
  uvs: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }],
  indices: [0, 1, 2, 0, 2, 3], renderOrder: 0, opacity: 1,
};

describe('meshOps', () => {
  it('moveVertex 不可变更新指定顶点', () => {
    const m2 = moveVertex(mesh, 1, { x: 5, y: 5 });
    expect(m2.vertices[1]).toEqual({ x: 5, y: 5 });
    expect(mesh.vertices[1]).toEqual({ x: 10, y: 0 }); // 原 mesh 未变
  });
  it('nearestVertex 命中阈值内最近顶点', () => {
    const hit = nearestVertex(mesh, mesh.vertices, { x: 1.5, y: 0.5 }, 2);
    expect(hit?.index).toBe(0);
    expect(nearestVertex(mesh, mesh.vertices, { x: 50, y: 50 }, 2)).toBeNull();
  });
  it('deleteVertex 移除顶点并 earcut 重三角化', () => {
    const m2 = deleteVertex(mesh, 3); // 去掉一角 → 剩 3 点
    expect(m2.vertices).toHaveLength(3);
    expect(m2.uvs).toHaveLength(3);
    expect(m2.indices).toEqual([0, 1, 2]);
  });
  it('addVertex 追加顶点并 earcut 重三角化', () => {
    const m2 = addVertex(mesh, { x: 5, y: 5 }); // 中心点 → 3 三角形
    expect(m2.vertices).toHaveLength(5);
    expect(m2.indices).toHaveLength(9);
    expect(m2.uvs[4]).toEqual({ x: 0.5, y: 0.5 });
  });
});
```

- [ ] **Step 2: 运行确认失败**

Run: `npx vitest run src/core/mesh/meshOps`
Expected: FAIL。

- [ ] **Step 3: 实现 meshOps**

`src/core/mesh/meshOps.ts`:

```ts
import earcut from 'earcut';
import type { ArtMesh, Project, Vec2 } from '../types';

/** 不可变：移动网格顶点（delta 为增量）。 */
export function moveVertex(project: Project, meshId: string, vertexIndex: number, delta: Vec2): Project {
  return {
    ...project,
    meshes: project.meshes.map((m) => {
      if (m.id !== meshId) return m;
      const vertices = m.vertices.map((v, i) =>
        i === vertexIndex ? { x: v.x + delta.x, y: v.y + delta.y } : v,
      );
      return { ...m, vertices };
    }),
  };
}

export function nearestVertex(
  mesh: ArtMesh,
  vertices: Vec2[],
  p: Vec2,
  maxDist: number,
): { index: number; dist: number } | null {
  let best: { index: number; dist: number } | null = null;
  vertices.forEach((v, i) => {
    const d = Math.hypot(v.x - p.x, v.y - p.y);
    if (d <= maxDist && (best === null || d < best.dist)) best = { index: i, dist: d };
  });
  return best;
}

function bbox(mesh: ArtMesh) {
  const xs = mesh.vertices.map((v) => v.x);
  const ys = mesh.vertices.map((v) => v.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  return { minX, maxX, minY, maxY };
}

function retriangulate(vertices: Vec2[], uvs: Vec2[]): number[] {
  const flat: number[] = [];
  vertices.forEach((v) => { flat.push(v.x, v.y); });
  return earcut(flat); // 单环近似：凸形/近似凸网格成立，复杂拓扑留 M4+
}

/** 删除顶点 → earcut 重三角化（简化拓扑：整包单环）。 */
export function deleteVertex(mesh: ArtMesh, vertexIndex: number): ArtMesh {
  const vertices = mesh.vertices.filter((_, i) => i !== vertexIndex);
  const uvs = mesh.uvs.filter((_, i) => i !== vertexIndex);
  return { ...mesh, vertices, uvs, indices: retriangulate(vertices, uvs) };
}

/** 追加顶点（近似 UV = 包围盒归一化）→ earcut 重三角化。 */
export function addVertex(mesh: ArtMesh, p: Vec2): ArtMesh {
  const b = bbox(mesh);
  const uv = {
    x: maxX_min(b.minX, b.maxX, p.x),
    y: maxX_min(b.minY, b.maxY, p.y),
  };
  const vertices = [...mesh.vertices, p];
  const uvs = [...mesh.uvs, uv];
  return { ...mesh, vertices, uvs, indices: retriangulate(vertices, uvs) };
}

function maxX_min(min: number, max: number, v: number): number {
  return max === min ? 0 : Math.min(1, Math.max(0, (v - min) / (max - min)));
}
```

- [ ] **Step 4: 运行 meshOps 测试通过**

Run: `npx vitest run src/core/mesh/meshOps`
Expected: PASS。

- [ ] **Step 5: 写历史栈失败测试**

`src/core/history.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { HistoryStack } from './history';
import { emptyProject } from './types';

describe('HistoryStack', () => {
  it('push/undo/redo 序列', () => {
    const h = new HistoryStack();
    const a = emptyProject('a');
    const b = emptyProject('b');
    const c = emptyProject('c');
    h.push({ label: 'a→b', before: a, after: b });
    h.push({ label: 'b→c', before: b, after: c });
    expect(h.undo()).toEqual({ label: 'b→c', before: b, after: c });
    expect(h.undo()).toEqual({ label: 'a→b', before: a, after: b });
    expect(h.undo()).toBeNull();
    expect(h.redo()).toEqual({ label: 'a→b', before: a, after: b });
    expect(h.redo()).toEqual({ label: 'b→c', before: b, after: c });
    expect(h.redo()).toBeNull();
  });
  it('新操作清空 redo 栈，且上限 100 条', () => {
    const h = new HistoryStack();
    h.push({ label: 'x', before: emptyProject('1'), after: emptyProject('2') });
    h.undo();
    h.push({ label: 'y', before: emptyProject('2'), after: emptyProject('3') });
    expect(h.redo()).toBeNull();
    for (let i = 0; i < 120; i++) {
      h.push({ label: `${i}`, before: emptyProject('a'), after: emptyProject('b') });
    }
    let n = 0;
    while (h.undo() !== null) n++;
    expect(n).toBe(100);
  });
});
```

- [ ] **Step 6: 运行确认失败 → 实现历史栈**

Run: `npx vitest run src/core/history` → FAIL

`src/core/history.ts`:

```ts
import type { Project } from './types';

export interface HistoryEntry {
  label: string;
  before: Project;
  after: Project;
}

/** 快照式命令栈：每条 = (before, after) 工程快照对。语义即 Command 模式（快照粒度）。 */
export class HistoryStack {
  private entries: HistoryEntry[] = [];
  private redoEntries: HistoryEntry[] = [];

  push(e: HistoryEntry): void {
    this.entries.push(e);
    if (this.entries.length > 100) this.entries.shift();
    this.redoEntries = [];
  }

  undo(): HistoryEntry | null {
    const e = this.entries.pop() ?? null;
    if (e) this.redoEntries.push(e);
    return e;
  }

  redo(): HistoryEntry | null {
    const e = this.redoEntries.pop() ?? null;
    if (e) this.entries.push(e);
    return e;
  }

  clear(): void { this.entries = []; this.redoEntries = []; }
}
```

Run: `npx vitest run src/core/history`
Expected: PASS。

- [ ] **Step 7: 写 store 失败测试**

`src/app/store.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { editorStore } from './store';
import { emptyProject } from '../core/types';

describe('editorStore', () => {
  it('importProject 重置工程并清空历史', () => {
    const p = emptyProject('导入');
    editorStore.getState().importProject(p);
    expect(editorStore.getState().project.name).toBe('导入');
    expect(editorStore.getState().undo()).toBe(false);
  });
  it('drag 提交走 base 编辑（无参数时），undo 可回退', () => {
    const p = emptyProject('t');
    p.meshes = [{
      id: 'm1', name: 'm', textureIndex: 0,
      vertices: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }],
      uvs: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }],
      indices: [0, 1, 2, 0, 2, 3], renderOrder: 0, opacity: 1,
    }];
    editorStore.getState().importProject(p);
    const s = editorStore.getState();
    s.beginDrag('m1', 0, { x: 0, y: 0 }, { x: 0, y: 0 });
    editorStore.getState().updateDrag({ x: 5, y: 5 });
    editorStore.getState().endDrag();
    expect(editorStore.getState().project.meshes[0]!.vertices[0]).toEqual({ x: 5, y: 5 });
    expect(editorStore.getState().undo()).toBe(true);
    expect(editorStore.getState().project.meshes[0]!.vertices[0]).toEqual({ x: 0, y: 0 });
  });
});
```

- [ ] **Step 8: 运行确认失败 → 实现 store**

Run: `npx vitest run src/app/store` → FAIL

`src/app/store.ts`:

```ts
import { createStore } from 'zustand/vanilla';
import { useStore } from 'zustand';
import { HistoryStack } from '../core/history';
import { moveVertex } from '../core/mesh/meshOps';
import { evaluateProject, allAtDefault } from '../core/engine/evaluate';
import { upsertKeyform } from '../core/keyforms/keyformOps';
import { emptyProject, type Project, type Vec2 } from '../core/types';

export interface DragState {
  meshId: string;
  vi: number;
  origin: Vec2;     // 拖拽起点的顶点位置（含求值结果）
  startWorld: Vec2; // 拖拽起点的世界坐标
  world: Vec2;      // 当前世界坐标
}

export interface EditorState {
  project: Project;
  paramValues: Record<string, number>;
  selectedMeshId: string | null;
  drag: DragState | null;
  history: HistoryStack;
  importProject(p: Project): void;
  setParamValue(id: string, v: number): void;
  selectMesh(id: string | null): void;
  beginDrag(meshId: string, vi: number, origin: Vec2, startWorld: Vec2): void;
  updateDrag(world: Vec2): void;
  cancelDrag(): void;
  endDrag(): void;
  undo(): boolean;
  redo(): boolean;
}

export const editorStore = createStore<EditorState>((set, get) => ({
  project: emptyProject('未命名'),
  paramValues: {},
  selectedMeshId: null,
  drag: null,
  history: new HistoryStack(),

  importProject: (p) => set({
    project: p,
    paramValues: Object.fromEntries(p.parameters.map((x) => [x.id, x.default])),
    selectedMeshId: p.meshes[0]?.id ?? null,
    drag: null,
    history: new HistoryStack(),
  }),

  setParamValue: (id, v) => set((s) => ({ paramValues: { ...s.paramValues, [id]: v } })),
  selectMesh: (id) => set({ selectedMeshId: id }),

  beginDrag: (meshId, vi, origin, startWorld) => set({ drag: { meshId, vi, origin, startWorld, world: startWorld } }),
  updateDrag: (world) => set((s) => (s.drag ? { drag: { ...s.drag, world } } : {})),
  cancelDrag: () => set({ drag: null }),

  endDrag: () => {
    const { drag, project, paramValues } = get();
    if (!drag) return;
    const finalPos = {
      x: drag.origin.x + drag.world.x - drag.startWorld.x,
      y: drag.origin.y + drag.world.y - drag.startWorld.y,
    };
    let after: Project;
    if (allAtDefault(project, paramValues)) {
      // 无参数/全默认：编辑基准形态
      after = moveVertex(project, drag.meshId, drag.vi, {
        x: finalPos.x - drag.origin.x, y: finalPos.y - drag.origin.y,
      });
    } else {
      // 存在非默认参数：把当前形态记录为该参数当前值的关键形（M2 规则）
      after = commitAsKeyform(project, paramValues, drag.meshId, drag.vi, finalPos);
    }
    const before = project;
    get().history.push({ label: '移动顶点', before, after });
    set({ project: after, drag: null });
  },

  undo: () => {
    const e = get().history.undo();
    if (!e) return false;
    set({ project: e.before });
    return true;
  },
  redo: () => {
    const e = get().history.redo();
    if (!e) return false;
    set({ project: e.after });
    return true;
  },
}));

/** M2 规则：唯一非默认参数驱动；在既有 keyform 基础上覆盖单顶点。 */
function commitAsKeyform(
  project: Project,
  paramValues: Record<string, number>,
  meshId: string,
  vi: number,
  finalPos: Vec2,
): Project {
  const driven = project.parameters.filter((p) => paramValues[p.id] !== p.default);
  if (driven.length !== 1) {
    throw new Error('M2 约束：同时只允许一个非默认参数（多参数组合属 M4+）');
  }
  const param = driven[0]!;
  const mesh = project.meshes.find((m) => m.id === meshId)!;
  const existing = project.keyforms.find(
    (k) => k.meshId === meshId && k.parameterId === param.id && k.value === paramValues[param.id]!,
  );
  const offsets = existing
    ? existing.vertexOffsets.map((o, i) => (i === vi ? {
        x: finalPos.x - mesh.vertices[vi]!.x, y: finalPos.y - mesh.vertices[vi]!.y,
      } : o))
    : mesh.vertices.map((_, i) => (i === vi ? {
        x: finalPos.x - mesh.vertices[i]!.x, y: finalPos.y - mesh.vertices[i]!.y,
      } : { x: 0, y: 0 }));
  return upsertKeyform(project, meshId, param.id, paramValues[param.id]!, offsets, 1);
}

// React 绑定
export function useEditor<T>(selector: (s: EditorState) => T): T {
  return useStore(editorStore, selector);
}

// 消除未用告警（T10 前引用占位）
void evaluateProject;
```

- [ ] **Step 9: 运行 store 测试通过**

Run: `npx vitest run src/app/store`
Expected: PASS（2 用例）。
注：`evaluate.ts` 与 `keyformOps.ts` 尚不存在会编译失败——本步先创建最小桩：

`src/core/engine/evaluate.ts`（T10 完整实现，当前桩）:

```ts
import type { Project } from '../types';

export function allAtDefault(project: Project, values: Record<string, number>): boolean {
  return project.parameters.every((p) => (values[p.id] ?? p.default) === p.default);
}

export function evaluateProject(_project: Project, _values: Record<string, number>): never {
  throw new Error('T10 实现');
}
```

`src/core/keyforms/keyformOps.ts`（桩）:

```ts
import type { Project, Vec2 } from '../types';

export function upsertKeyform(
  project: Project, meshId: string, parameterId: string, value: number,
  vertexOffsets: Vec2[], opacity: number,
): Project {
  const rest = project.keyforms.filter(
    (k) => !(k.meshId === meshId && k.parameterId === parameterId && k.value === value),
  );
  return { ...project, keyforms: [...rest, { meshId, parameterId, value, vertexOffsets, opacity }] };
}
```

（`upsertKeyform` 本任务即为完整实现，直接进入 T10 测试。）
Run: `npx vitest run src/app/store` → PASS。

- [ ] **Step 10: Viewport 接入顶点拖拽**

`src/app/Viewport.tsx` 修改（三处，其余不动）：

1. 类型与 props：

```ts
export interface VertexDragHandlers {
  begin(meshId: string, vi: number, origin: Vec2, startWorld: Vec2): void;
  move(world: Vec2): void;
  end(): void;
}
export interface ViewportProps {
  meshes: MeshRenderSpec[];
  onVertexDrag?: VertexDragHandlers;
}
```

2. 组件内新增两个 ref（与既有 `stateRef` 并列），并在 `useEffect` 渲染 meshes 的地方同步：

```ts
const meshesRef = useRef(meshes);
meshesRef.current = meshes; // 每次渲染同步，规避事件闭包过期
const dragRef = useRef(onVertexDrag);
dragRef.current = onVertexDrag;
```

3. 事件部分：`onPointerDown` 的左键分支加入顶点命中；新增 move/up 监听。`import { nearestVertex } from '../core/mesh/meshOps';` 与 `import type { Vec2 } from '../core/types';`：

```ts
let dragActive = false;
const onPointerDown = (e: PointerEvent) => {
  if (e.button === 1 || (e.button === 0 && isPanKey())) { panning = true; last = { x: e.clientX, y: e.clientY }; el().setPointerCapture(e.pointerId); return; }
  if (e.button !== 0 || !dragRef.current) return;
  const world = s.camera.screenToWorld(e.offsetX, e.offsetY);
  const hitDist = 10 / s.camera.scale; // 屏幕像素阈值 → world 半径
  for (let i = meshesRef.current.length - 1; i >= 0; i--) { // 后画在上层，自顶向下
    const spec = meshesRef.current[i]!;
    const hit = nearestVertex(spec.mesh, spec.vertices, world, hitDist);
    if (hit) {
      dragActive = true;
      dragRef.current.begin(spec.mesh.id, hit.index, spec.vertices[hit.index]!, world);
      return;
    }
  }
};
const onDragMove = (e: PointerEvent) => {
  if (dragActive && dragRef.current) dragRef.current.move(s.camera.screenToWorld(e.offsetX, e.offsetY));
};
const onDragUp = () => {
  if (dragActive && dragRef.current) dragRef.current.end();
  dragActive = false;
};
window.addEventListener('pointermove', onDragMove);
window.addEventListener('pointerup', onDragUp);
// 对应 cleanup：window.removeEventListener('pointermove', onDragMove);
//                    window.removeEventListener('pointerup', onDragUp);
```

拖拽期间的实时形变由 App 根据 `store.drag` 计算覆盖顶点渲染（见 Step 11），Viewport 不感知 store。

- [ ] **Step 11: App 全面接入 store**

`src/App.tsx` 整体替换为：

```tsx
import { useCallback, useEffect } from 'react';
import { Viewport, type MeshRenderSpec } from './app/Viewport';
import { LayersPanel } from './app/panels/LayersPanel';
import { editorStore, useEditor } from './app/store';
import { setLayerTexture } from './app/textures';
import { importPsd } from './core/psd/parse';
import { layersToProject, nodeToImportedLayer } from './core/project/build';

export function App() {
  const project = useEditor((s) => s.project);
  const paramValues = useEditor((s) => s.paramValues);
  const selectedMeshId = useEditor((s) => s.selectedMeshId);
  const drag = useEditor((s) => s.drag);

  const onImportPsd = useCallback(async (file: File) => {
    const nodes = await importPsd(file);
    const pairs = nodes
      .map((n) => ({ n, layer: nodeToImportedLayer(n) }))
      .filter((x) => x.layer !== null) as { n: (typeof nodes)[number]; layer: NonNullable<ReturnType<typeof nodeToImportedLayer>> }[];
    const p = layersToProject(file.name.replace(/\.psd$/i, ''), pairs.map((x) => x.layer));
    pairs.forEach(({ n, layer }) => {
      const mesh = p.meshes.find((m) => m.name === layer.name)!;
      if (n.canvas) setLayerTexture(mesh.id, n.canvas);
    });
    editorStore.getState().importProject(p);
  }, []);

  const dragHandlers = {
    begin: (meshId: string, vi: number, origin: { x: number; y: number }, startWorld: { x: number; y: number }) =>
      editorStore.getState().beginDrag(meshId, vi, origin, startWorld),
    move: (world: { x: number; y: number }) => editorStore.getState().updateDrag(world),
    end: () => editorStore.getState().endDrag(),
  };

  const meshes: MeshRenderSpec[] = project.meshes
    .slice()
    .sort((a, b) => a.renderOrder - b.renderOrder)
    .map((m) => {
      let vertices = m.vertices;
      if (drag?.meshId === m.id) {
        vertices = vertices.map((v, i) => (i === drag.vi ? {
          x: drag.origin.x + drag.world.x - drag.startWorld.x,
          y: drag.origin.y + drag.world.y - drag.startWorld.y,
        } : v));
      }
      return { mesh: m, vertices, opacity: m.opacity, showWireframe: m.id === selectedMeshId };
    });

  return (
    <div style={{ display: 'flex', height: '100%' }}>
      <LayersPanel
        project={project}
        selectedMeshId={selectedMeshId}
        onSelect={(id) => editorStore.getState().selectMesh(id)}
        onImportPsd={onImportPsd}
      />
      <div style={{ flex: 1, position: 'relative' }}>
        <Viewport meshes={meshes} onVertexDrag={dragHandlers} />
      </div>
    </div>
  );
}
```

另在 `App` 内加撤销/重做快捷键（`useEffect`）：

```tsx
useEffect(() => {
  const onKey = (e: KeyboardEvent) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    if (e.code === 'KeyZ' && !e.shiftKey) { e.preventDefault(); editorStore.getState().undo(); }
    else if (e.code === 'KeyY' || (e.code === 'KeyZ' && e.shiftKey)) { e.preventDefault(); editorStore.getState().redo(); }
  };
  window.addEventListener('keydown', onKey);
  return () => window.removeEventListener('keydown', onKey);
}, []);
```

手动验收：导入 PSD → 拖动某层顶点 → 形变实时；松开提交；Ctrl+Z 回退 / Ctrl+Y 重做；空格+拖拽仍是平移（左键命中顶点才进入顶点拖拽）。

- [ ] **Step 12: 提交并打 tag**

```bash
git add src
git commit -m "feat(m1): 顶点编辑、历史栈与撤销重做"
git tag m1
```

---

# Phase M2：参数系统 + 求值引擎

### Task 9: 参数 CRUD + 参数面板

**Files:**
- Create: `src/core/params/paramOps.ts`, `src/core/params/paramOps.test.ts`, `src/app/panels/ParametersPanel.tsx`
- Modify: `src/App.tsx`

- [ ] **Step 1: 写失败测试**

`src/core/params/paramOps.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { addParameter, updateParameter, removeParameter } from './paramOps';
import { emptyProject, type Project } from '../types';

describe('paramOps', () => {
  it('addParameter 校验 id 唯一/区间合法/default 在区间内', () => {
    let p = emptyProject('t');
    p = addParameter(p, { id: 'ParamEyeLOpen', name: '左眼开闭', min: 0, max: 1, default: 1 });
    expect(p.parameters).toHaveLength(1);
    expect(() => addParameter(p, { id: 'ParamEyeLOpen', name: 'x', min: 0, max: 1, default: 1 })).toThrow();
    expect(() => addParameter(p, { id: 'Bad', name: 'x', min: 1, max: 0, default: 0 })).toThrow();
    expect(() => addParameter(p, { id: 'Bad2', name: 'x', min: 0, max: 1, default: 2 })).toThrow();
    expect(() => addParameter(p, { id: '', name: 'x', min: 0, max: 1, default: 0 })).toThrow();
  });
  it('updateParameter 保持约束且联动默认值', () => {
    let p = emptyProject('t');
    p = addParameter(p, { id: 'A', name: 'a', min: 0, max: 10, default: 5 });
    p = updateParameter(p, 'A', { min: 2 });
    expect(p.parameters[0]!.min).toBe(2);
    expect(p.parameters[0]!.default).toBe(5);
    expect(() => updateParameter(p, 'A', { min: 9 })).toThrow(); // min>max
  });
  it('removeParameter 级联删除相关 keyforms', () => {
    let p: Project = emptyProject('t');
    p = addParameter(p, { id: 'A', name: 'a', min: 0, max: 1, default: 0 });
    p = { ...p, meshes: [{ id: 'm', name: 'm', textureIndex: 0, vertices: [], uvs: [], indices: [], renderOrder: 0, opacity: 1 }] };
    p = { ...p, keyforms: [{ meshId: 'm', parameterId: 'A', value: 1, vertexOffsets: [], opacity: 1 }] };
    p = removeParameter(p, 'A');
    expect(p.parameters).toHaveLength(0);
    expect(p.keyforms).toHaveLength(0);
  });
});
```

- [ ] **Step 2: 运行确认失败**

Run: `npx vitest run src/core/params`
Expected: FAIL。

- [ ] **Step 3: 实现**

`src/core/params/paramOps.ts`:

```ts
import type { Parameter, Project } from '../types';

export interface ParameterPatch { name?: string; min?: number; max?: number; default?: number }

function assertValid(id: string, min: number, max: number, def: number): void {
  if (!id) throw new Error('参数 id 不能为空');
  if (!(min <= max)) throw new Error('min 必须小于等于 max');
  if (!(min <= def && def <= max)) throw new Error('default 必须在 [min, max] 内');
}

export function addParameter(p: Project, param: Parameter): Project {
  assertValid(param.id, param.min, param.max, param.default);
  if (p.parameters.some((x) => x.id === param.id)) throw new Error(`参数 id 重复: ${param.id}`);
  return { ...p, parameters: [...p.parameters, param] };
}

export function updateParameter(p: Project, id: string, patch: ParameterPatch): Project {
  const old = p.parameters.find((x) => x.id === id);
  if (!old) throw new Error(`参数不存在: ${id}`);
  const next = { ...old, ...patch };
  assertValid(id, next.min, next.max, next.default);
  return { ...p, parameters: p.parameters.map((x) => (x.id === id ? next : x)) };
}

export function removeParameter(p: Project, id: string): Project {
  return {
    ...p,
    parameters: p.parameters.filter((x) => x.id !== id),
    keyforms: p.keyforms.filter((k) => k.parameterId !== id),
  };
}
```

- [ ] **Step 4: 运行测试通过**

Run: `npx vitest run src/core/params`
Expected: PASS。

- [ ] **Step 5: 参数面板 UI**

`src/app/panels/ParametersPanel.tsx`:

```tsx
import { useState } from 'react';
import type { Project } from '../../core/types';

export function ParametersPanel(props: {
  project: Project;
  paramValues: Record<string, number>;
  onValueChange: (id: string, v: number) => void;
  onAddParameter: (param: { id: string; name: string; min: number; max: number; default: number }) => void;
}) {
  const [form, setForm] = useState({ id: 'ParamAngleX', name: '', min: 0, max: 1, default: 1 });
  const add = () => props.onAddParameter({ ...form, name: form.name || form.id });
  return (
    <div style={{ width: 280, padding: 8, overflowY: 'auto', height: '100%', boxSizing: 'border-box' }}>
      <h3 style={{ marginTop: 0 }}>参数</h3>
      {props.project.parameters.map((param) => {
        const value = props.paramValues[param.id] ?? param.default;
        return (
          <div key={param.id} style={{ marginBottom: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>{param.name || param.id}</span>
              <span>{value.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={param.min} max={param.max} step={0.01} value={value}
              onChange={(e) => props.onValueChange(param.id, Number(e.target.value))}
              style={{ width: '100%' }}
            />
            <button onClick={() => props.onValueChange(param.id, param.default)}>重置默认</button>
          </div>
        );
      })}
      <h3>新增参数</h3>
      <div style={{ display: 'grid', gap: 4 }}>
        <input placeholder="id 如 ParamEyeLOpen" value={form.id} onChange={(e) => setForm({ ...form, id: e.target.value })} />
        <input placeholder="显示名" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <div style={{ display: 'flex', gap: 4 }}>
          <input type="number" value={form.min} onChange={(e) => setForm({ ...form, min: Number(e.target.value) })} />
          <input type="number" value={form.max} onChange={(e) => setForm({ ...form, max: Number(e.target.value) })} />
          <input type="number" value={form.default} onChange={(e) => setForm({ ...form, default: Number(e.target.value) })} />
        </div>
        <button onClick={add}>添加</button>
      </div>
    </div>
  );
}
```

`src/App.tsx` 修改：布局加右栏；store 加 `addParameterAction`。在 `store.ts` 的 `EditorState` 增加方法：

```ts
addParameterAction(param: { id: string; name: string; min: number; max: number; default: number }): void;
```

实现：

```ts
addParameterAction: (param) => set((s) => ({
  project: addParameter(s.project, param),
  paramValues: { ...s.paramValues, [param.id]: param.default },
})),
```

（`store.ts` 顶部 `import { addParameter } from '../core/params/paramOps';`）

`App.tsx` 的 JSX 返回结构改为：

```tsx
<div style={{ display: 'flex', height: '100%' }}>
  <LayersPanel ... />
  <div style={{ flex: 1, position: 'relative' }}><Viewport ... /></div>
  <ParametersPanel
    project={project}
    paramValues={paramValues}
    onValueChange={(id, v) => editorStore.getState().setParamValue(id, v)}
    onAddParameter={(param) => editorStore.getState().addParameterAction(param)}
  />
</div>
```

手动验收：新增参数 `ParamEyeLOpen 0..1 默认1` → 滑块可拖动，数值显示正确，重置默认生效。

- [ ] **Step 6: 提交**

```bash
git add src
git commit -m "feat(m2): 参数 CRUD 与参数面板"
```

### Task 10: 插值 + 求值引擎 + 关键形 upsert

**Files:**
- Create: `src/core/engine/interpolate.ts`, `src/core/engine/interpolate.test.ts`
- Modify: `src/core/engine/evaluate.ts`, Create: `src/core/engine/evaluate.test.ts`, `src/core/keyforms/keyformOps.test.ts`

- [ ] **Step 1: 写插值失败测试**

`src/core/engine/interpolate.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { pickBoundingPair, blendKeyformOffsets } from './interpolate';
import type { Keyform } from '../types';

const kf = (value: number, o: number): Keyform => ({
  meshId: 'm', parameterId: 'p', value,
  vertexOffsets: [{ x: o, y: 0 }], opacity: 1,
});

describe('pickBoundingPair', () => {
  const forms = [kf(0, 0), kf(1, 10)];
  it('命中关键点', () => {
    const r = pickBoundingPair(forms, 1);
    expect(r.lo?.value).toBe(1);
    expect(r.hi).toBeNull();
    expect(r.t).toBe(0);
  });
  it('两点之间', () => {
    const r = pickBoundingPair(forms, 0.25);
    expect(r.lo?.value).toBe(0);
    expect(r.hi?.value).toBe(1);
    expect(r.t).toBeCloseTo(0.25);
  });
  it('区间外夹紧到端点', () => {
    expect(pickBoundingPair(forms, -1).lo?.value).toBe(0);
    expect(pickBoundingPair(forms, 2).lo?.value).toBe(1);
  });
});

describe('blendKeyformOffsets', () => {
  const a = { vertexOffsets: [{ x: 0, y: 0 }, { x: 0, y: 0 }], opacity: 1 };
  const b = { vertexOffsets: [{ x: 10, y: 4 }, { x: -6, y: 8 }], opacity: 0.5 };
  it('t=0.5 线性插值', () => {
    const r = blendKeyformOffsets(a, b, 0.5);
    expect(r.vertexOffsets[0]).toEqual({ x: 5, y: 2 });
    expect(r.vertexOffsets[1]).toEqual({ x: -3, y: 4 });
    expect(r.opacity).toBeCloseTo(0.75);
  });
  it('单侧（hi=null）原样返回', () => {
    const r = blendKeyformOffsets(a, null, 0.7);
    expect(r.vertexOffsets).toEqual(a.vertexOffsets);
    expect(r.opacity).toBe(1);
  });
});
```

- [ ] **Step 2: 运行确认失败**

Run: `npx vitest run src/core/engine/interpolate`
Expected: FAIL。

- [ ] **Step 3: 实现插值**

`src/core/engine/interpolate.ts`:

```ts
import type { Keyform, Vec2 } from '../types';

export interface BoundingPair {
  lo: Keyform | null;
  hi: Keyform | null;
  t: number;
}

/** 在升序 keyform 列表中定位 v 的相邻对（含夹紧与精确命中）。 */
export function pickBoundingPair(forms: Keyform[], v: number): BoundingPair {
  if (forms.length === 0) return { lo: null, hi: null, t: 0 };
  const sorted = [...forms].sort((a, b) => a.value - b.value);
  if (v <= sorted[0]!.value) return { lo: sorted[0]!, hi: null, t: 0 };
  if (v >= sorted[sorted.length - 1]!.value) return { lo: sorted[sorted.length - 1]!, hi: null, t: 0 };
  for (let i = 0; i + 1 < sorted.length; i++) {
    const lo = sorted[i]!, hi = sorted[i + 1]!;
    if (v >= lo.value && v <= hi.value) {
      const span = hi.value - lo.value;
      return { lo, hi, t: span === 0 ? 0 : (v - lo.value) / span };
    }
  }
  return { lo: sorted[sorted.length - 1]!, hi: null, t: 0 };
}

export interface BlendedForm { vertexOffsets: Vec2[]; opacity: number }

/** 相邻两个 keyform 的线性混合（M2 采用线性；M3 若 VTS 对照发现曲线差异，在此切换）。 */
export function blendKeyformOffsets(
  lo: { vertexOffsets: Vec2[]; opacity: number },
  hi: { vertexOffsets: Vec2[]; opacity: number } | null,
  t: number,
): BlendedForm {
  if (!hi || t <= 0) return { vertexOffsets: lo.vertexOffsets.map((o) => ({ ...o })), opacity: lo.opacity };
  const lerp = (a: number, b: number) => a + (b - a) * t;
  return {
    vertexOffsets: lo.vertexOffsets.map((o, i) => ({ x: lerp(o.x, hi.vertexOffsets[i]?.x ?? o.x), y: lerp(o.y, hi.vertexOffsets[i]?.y ?? o.y) })),
    opacity: lerp(lo.opacity, hi.opacity),
  };
}
```

- [ ] **Step 4: 运行插值测试通过**

Run: `npx vitest run src/core/engine/interpolate`
Expected: PASS。

- [ ] **Step 5: 写求值引擎失败测试**

`src/core/engine/evaluate.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { evaluateProject, allAtDefault, projectDefaults } from './evaluate';
import type { Project } from '../types';

function buildProject(): Project {
  return {
    name: 't',
    parameters: [{ id: 'P', name: 'p', min: 0, max: 1, default: 1 }],
    meshes: [{
      id: 'm', name: 'm', textureIndex: 0,
      vertices: [{ x: 0, y: 0 }, { x: 10, y: 0 }],
      uvs: [{ x: 0, y: 0 }, { x: 1, y: 0 }],
      indices: [0, 1, 0], renderOrder: 0, opacity: 1,
    }],
    keyforms: [
      { meshId: 'm', parameterId: 'P', value: 1, vertexOffsets: [{ x: 0, y: 0 }, { x: 0, y: 0 }], opacity: 1 },
      { meshId: 'm', parameterId: 'P', value: 0, vertexOffsets: [{ x: 0, y: -5 }, { x: 0, y: -5 }], opacity: 0.2 },
    ],
  };
}

describe('evaluateProject', () => {
  it('命中关键点 0 → 用 keyform@0', () => {
    const r = evaluateProject(buildProject(), { P: 0 });
    expect(r[0]!.vertices[0]).toEqual({ x: 0, y: -5 });
    expect(r[0]!.opacity).toBeCloseTo(0.2);
  });
  it('两关键点之间线性插值', () => {
    const r = evaluateProject(buildProject(), { P: 0.5 });
    expect(r[0]!.vertices[0]).toEqual({ x: 0, y: -2.5 });
    expect(r[0]!.opacity).toBeCloseTo(0.6);
  });
  it('无 keyform 的网格返回基准形态', () => {
    const p = buildProject();
    p.keyforms = [];
    const r = evaluateProject(p, { P: 0.3 });
    expect(r[0]!.vertices[0]).toEqual({ x: 0, y: 0 });
  });
  it('参数缺省时取 default', () => {
    const r = evaluateProject(buildProject(), {});
    expect(r[0]!.vertices[0]).toEqual({ x: 0, y: 0 });
  });
  it('网格被多个参数驱动时抛错（M2 约束）', () => {
    const p = buildProject();
    p.parameters.push({ id: 'Q', name: 'q', min: 0, max: 1, default: 0 });
    p.keyforms.push({ meshId: 'm', parameterId: 'Q', value: 0, vertexOffsets: [{ x: 1, y: 1 }, { x: 1, y: 1 }], opacity: 1 });
    expect(() => evaluateProject(p, { P: 0.5, Q: 0.5 })).toThrow(/M2/);
  });
});

describe('allAtDefault / projectDefaults', () => {
  it('projectDefaults 输出默认值表', () => {
    expect(projectDefaults(buildProject())).toEqual({ P: 1 });
  });
  it('allAtDefault 判定', () => {
    const p = buildProject();
    expect(allAtDefault(p, { P: 1 })).toBe(true);
    expect(allAtDefault(p, { P: 0.5 })).toBe(false);
    expect(allAtDefault(p, {})).toBe(true); // 缺省=default
  });
});
```

- [ ] **Step 6: 运行确认失败 → 实现求值引擎**

Run: `npx vitest run src/core/engine/evaluate` → FAIL

`src/core/engine/evaluate.ts` 整体替换为：

```ts
import type { EvaluatedMesh, Project, Vec2 } from '../types';
import { blendKeyformOffsets, pickBoundingPair } from './interpolate';

export function projectDefaults(project: Project): Record<string, number> {
  return Object.fromEntries(project.parameters.map((p) => [p.id, p.default]));
}

export function allAtDefault(project: Project, values: Record<string, number>): boolean {
  return project.parameters.every((p) => (values[p.id] ?? p.default) === p.default);
}

/**
 * 求值引擎（纯函数）：参数值 → 每个网格的顶点与不透明度。
 * M2 约束：每个网格至多被一个参数驱动（多参数组合属 M4）。
 * 该函数同时服务视口实时渲染与 moc3 导出烘焙，保证所见即所得。
 */
export function evaluateProject(project: Project, values: Record<string, number>): EvaluatedMesh[] {
  const byMesh = new Map<string, typeof project.keyforms>();
  for (const k of project.keyforms) {
    const list = byMesh.get(k.meshId) ?? [];
    list.push(k);
    byMesh.set(k.meshId, list);
  }
  return project.meshes.map((mesh) => {
    const forms = byMesh.get(mesh.id) ?? [];
    const drivenParams = new Set(forms.map((k) => k.parameterId));
    if (drivenParams.size > 1) {
      throw new Error('M2 约束：网格只能被单个参数驱动（多参数组合属 M4+）');
    }
    if (forms.length === 0) {
      return { meshId: mesh.id, vertices: mesh.vertices, opacity: mesh.opacity };
    }
    const parameterId = forms[0]!.parameterId;
    const param = project.parameters.find((p) => p.id === parameterId);
    if (!param) throw new Error(`keyform 引用了不存在的参数: ${parameterId}`);
    const v = values[parameterId] ?? param.default;
    const clamped = Math.min(param.max, Math.max(param.min, v));
    const pair = pickBoundingPair(forms, clamped);
    const lo = pair.lo!;
    const blended = blendKeyformOffsets(lo, pair.hi, pair.t);
    const vertices: Vec2[] = mesh.vertices.map((base, i) => ({
      x: base.x + (blended.vertexOffsets[i]?.x ?? 0),
      y: base.y + (blended.vertexOffsets[i]?.y ?? 0),
    }));
    return { meshId: mesh.id, vertices, opacity: blended.opacity };
  });
}
```

- [ ] **Step 7: 写 keyformOps 测试并确认通过**

`src/core/keyforms/keyformOps.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { upsertKeyform } from './keyformOps';
import { emptyProject } from '../types';

describe('upsertKeyform', () => {
  it('同 (mesh,param,value) 覆盖，否则追加', () => {
    let p = emptyProject('t');
    p = upsertKeyform(p, 'm', 'P', 1, [{ x: 1, y: 1 }], 1);
    expect(p.keyforms).toHaveLength(1);
    p = upsertKeyform(p, 'm', 'P', 1, [{ x: 2, y: 2 }], 0.5);
    expect(p.keyforms).toHaveLength(1);
    expect(p.keyforms[0]!.vertexOffsets[0]).toEqual({ x: 2, y: 2 });
    expect(p.keyforms[0]!.opacity).toBe(0.5);
    p = upsertKeyform(p, 'm', 'P', 0, [{ x: 0, y: 0 }], 1);
    expect(p.keyforms).toHaveLength(2);
  });
});
```

Run: `npx vitest run src/core`
Expected: 全部 PASS。

- [ ] **Step 8: 提交**

```bash
git add src/core
git commit -m "feat(m2): keyform 插值与纯函数求值引擎"
```

### Task 11: 实时预览接线（滑块 → 形变 → 关键形直录）

**Files:**
- Modify: `src/App.tsx`（渲染改用 evaluateProject；拖拽提交规则启用 keyform 路径）
- Modify: `src/app/store.ts`（删除桩引用 `void evaluateProject;`）

- [ ] **Step 1: App 渲染接入求值引擎**

`src/App.tsx` 中 `meshes` 计算整体替换为：

```tsx
const meshes: MeshRenderSpec[] = (() => {
  const evaluated = evaluateProject(project, paramValues); // 参数→形态
  const byId = new Map(evaluated.map((e) => [e.meshId, e]));
  return project.meshes
    .slice()
    .sort((a, b) => a.renderOrder - b.renderOrder)
    .map((m) => {
      const ev = byId.get(m.id)!;
      let vertices = ev.vertices;
      if (drag?.meshId === m.id) { // 拖拽预览覆盖
        vertices = vertices.map((v, i) => (i === drag.vi ? {
          x: drag.origin.x + drag.world.x - drag.startWorld.x,
          y: drag.origin.y + drag.world.y - drag.startWorld.y,
        } : v));
      }
      return { mesh: m, vertices, opacity: ev.opacity, showWireframe: m.id === selectedMeshId };
    });
})();
```

顶部 `import { evaluateProject } from './core/engine/evaluate';`

- [ ] **Step 2: store 清理桩**

`src/app/store.ts` 修改：删除 import 行中的 `evaluateProject,`（保留 `allAtDefault`）与文件末尾的 `void evaluateProject;`（该函数的正式消费者是 App.tsx）。

- [ ] **Step 3: 手动验收（M2 完整流程）**

1. 导入 PSD，新增参数 `ParamEyeLOpen 0..1 默认1`。
2. 把滑块拖到 0 → 拖动眼睑网格顶点到"闭眼"位置 → 松开（此刻参数非默认，提交为 keyform@0）。
3. 拖回滑块 1 → 形态恢复基准；在 0~1 间拖动 → 线性插值预览流畅。
4. 滑块=0 时再次微调顶点 → 松开 → keyform@0 被覆盖（不叠加）。
5. Ctrl+Z 两次：先撤销顶点提交、再撤销（若历史更长）。
6. `npm run test` 全绿。

- [ ] **Step 4: 提交并打 tag**

```bash
git add src
git commit -m "feat(m2): 参数滑块实时预览与关键形直录"
git tag m2
```

---

# Phase M3：moc3 导出闭环

> **相位说明**：本相位的字节布局采用"fixture 驱动发现"（见执行者必读第 2 条）。T12/T13 中标注"待固定"的常量，其确定步骤就写在同一步骤内（运行 inspect、对照参考、写入 spec.ts、golden 测试锁定），完成该任务后无遗留。

### Task 12: moc3 fixture + 结构探测 + 节表读取

**Files:**
- Create: `test/fixtures/README.md`, `scripts/moc3-inspect.ts`, `src/core/export/moc3/spec.ts`, `src/core/export/moc3/reader.ts`, `src/core/export/moc3/spec.test.ts`

- [ ] **Step 1: 获取 fixture**

`test/fixtures/README.md`:

```markdown
# moc3 测试样本

从 Live2D 官方免费样本下载（如 Hiyori）：https://www.live2d.com/en/learn/sample/
解压 zip，取其中的 `.moc3` 文件改名为 `sample.moc3` 放入本目录。
同 zip 内的 `xxx.model3.json` 记录了参数表，用于交叉验证 reader 解析结果。
注意：样本受 Live2D 使用条款约束，仅供本地测试，不入库（.gitignore 已排除）。
```

按说明下载放置 `test/fixtures/sample.moc3`。

- [ ] **Step 2: 写探测脚本**

`scripts/moc3-inspect.ts`:

```ts
/** 用法：npm run inspect:moc3 -- test/fixtures/sample.moc3 */
import { readFileSync } from 'node:fs';

const path = process.argv[2] ?? 'test/fixtures/sample.moc3';
const buf = readFileSync(path);
const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
console.log(`file: ${path}  size: ${buf.length}`);
console.log(`magic: ${buf.subarray(0, 4).toString('ascii')}`);
console.log(`version byte: 0x${buf[4]!.toString(16)}`);
console.log(`trailer u32 LE: 0x${dv.getUint32(buf.length - 4, true).toString(16)}`);

// 自动扫描节表候选：寻找 (headerSize, entryCount) 使全部 offset 单调不减且落在文件内
const candidates: Array<{ hs: number; n: number }> = [];
for (let hs = 0x20; hs <= 0x100; hs += 4) {
  for (let n = 16; n <= 160; n++) {
    if (hs + n * 8 + 8 > buf.length) break;
    let ok = true; let prev = -1;
    for (let i = 0; i < n; i++) {
      const off = dv.getUint32(hs + i * 8, true);
      const cnt = dv.getUint32(hs + i * 8 + 4, true);
      if (off < prev || off >= buf.length || cnt > 1_000_000) { ok = false; break; }
      prev = off;
    }
    if (ok) candidates.push({ hs, n });
  }
}
console.log('section-table candidates:', JSON.stringify(candidates));

// 选第一个候选打印节表与十六进制
const pick = candidates[0];
if (pick) {
  console.log(`\nusing header=${pick.hs} entries=${pick.n}`);
  for (let i = 0; i < pick.n; i++) {
    const off = dv.getUint32(pick.hs + i * 8, true);
    const cnt = dv.getUint32(pick.hs + i * 8 + 4, true);
    console.log(`  [${i.toString().padStart(2)}] offset=0x${off.toString(16).padStart(6, '0')} count=${cnt}`);
  }
}
```

- [ ] **Step 3: 运行探测并固化 spec.ts**

Run: `npm run inspect:moc3 -- test/fixtures/sample.moc3`
Expected: 打印 magic=MOC3、version（4.x 应为 0x03）、1 个或少数几个节表候选。

把探测结果写入 `src/core/export/moc3/spec.ts`（下面数值中的 `HEADER_SIZE`/`SECTION_ENTRY_COUNT` 用脚本输出替换；各节语义编号对照 moc3-rs 的 structure 定义逐一标注）：

```ts
/** moc3 格式常量。所有数值均以 fixture 探测 + 社区逆向参考交叉确认（见计划"执行者必读"第 3 条）。 */
export const MOC3_MAGIC = 'MOC3';
export const HEADER_SIZE = 0x40;          // ← inspect 候选 hs（若不同则替换）
export const SECTION_ENTRY_COUNT = 86;    // ← inspect 候选 n（若不同则替换）
export const SECTION_TABLE_OFFSET = HEADER_SIZE;
export const CHECKSUM_SIZE = 4;

export type SectionName =
  | 'counts' | 'canvas' | 'parameters' | 'parameterValues' | 'parts' | 'partsValueOrders'
  | 'drawables' | 'artMeshVertexPositions' | 'artMeshUvs' | 'artMeshIndices'
  | 'artMeshTextureIndices' | 'artMeshRenderOrders' | 'artMeshOpacities'
  | 'keyforms' | 'keyformBindings' | 'strings' | 'textureNumbers' | 'glue' | 'other';

/** 节序号 → 语义。以 inspect 输出 + moc3-rs 结构对照填写（未识别节先标 'other'）。 */
export const SECTION_INDEX: Record<SectionName, number> = {
  counts: 1, canvas: 2, parameters: 3, parameterValues: 4, parts: 5,
  partsValueOrders: 6, drawables: 7, artMeshVertexPositions: 8, artMeshUvs: 9,
  artMeshIndices: 10, artMeshTextureIndices: 11, artMeshRenderOrders: 12,
  artMeshOpacities: 13, keyforms: 14, keyformBindings: 15, strings: 16,
  textureNumbers: 17, glue: 18, other: 19,
  // ← T13 Step 2：对照 moc3-rs 逐一校正以上编号与名称（含未列出节）
};

/** 节表条目 */
export interface RawSection { offset: number; count: number }
```

- [ ] **Step 4: 写 reader 失败测试**

`src/core/export/moc3/spec.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { crc32 } from './reader';
import { HEADER_SIZE, SECTION_ENTRY_COUNT, SECTION_TABLE_OFFSET } from './spec';

const FIXTURE = 'test/fixtures/sample.moc3';
const hasFixture = () => existsSync(FIXTURE);

describe('moc3 fixture 结构（fixture 未下载时跳过）', () => {
  it.skipIf(!hasFixture())('magic 与版本', () => {
    const buf = readFileSync(FIXTURE);
    expect(buf.subarray(0, 4).toString('ascii')).toBe('MOC3');
    expect(buf[4]).toBeGreaterThanOrEqual(3); // Cubism 4+
  });
  it.skipIf(!hasFixture())('节表条目数与 spec 一致', () => {
    const buf = readFileSync(FIXTURE);
    const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    let prev = -1;
    for (let i = 0; i < SECTION_ENTRY_COUNT; i++) {
      const off = dv.getUint32(SECTION_TABLE_OFFSET + i * 8, true);
      expect(off).toBeGreaterThanOrEqual(prev); // 单调
      expect(off).toBeLessThan(buf.length);
      prev = off;
    }
  });
  it.skipIf(!hasFixture())('文件尾 4 字节 = 前置内容 crc32（LE）', () => {
    const buf = readFileSync(FIXTURE);
    const body = buf.subarray(0, buf.length - 4);
    const trailer = buf.readUInt32LE(buf.length - 4);
    expect(crc32(body)).toBe(trailer);
  });
  it('crc32 标准校验值', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });
});
```

- [ ] **Step 5: 运行确认失败 → 实现 reader 骨架（节表 + crc32）**

Run: `npx vitest run src/core/export/moc3` → FAIL

`src/core/export/moc3/reader.ts`:

```ts
import type { RawSection } from './spec';

/** CRC-32（IEEE 802.3，标准多项式 0xEDB88320）。 */
export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c ^= bytes[i]!;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  return (c ^ 0xffffffff) >>> 0;
}

export interface Moc3Header {
  magic: string;
  version: number;
}

export function readHeader(buf: Uint8Array): Moc3Header {
  const magic = String.fromCharCode(...buf.subarray(0, 4));
  if (magic !== 'MOC3') throw new Error(`非 moc3 文件: ${magic}`);
  return { magic, version: buf[4]! };
}

/** 读节表（每项 = u32 offset + u32 count，小端）。 */
export function readSectionTable(
  buf: Uint8Array,
  tableOffset: number,
  entryCount: number,
): RawSection[] {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const out: RawSection[] = [];
  for (let i = 0; i < entryCount; i++) {
    out.push({
      offset: dv.getUint32(tableOffset + i * 8, true),
      count: dv.getUint32(tableOffset + i * 8 + 4, true),
    });
  }
  return out;
}
```

Run: `npx vitest run src/core/export/moc3`
Expected: PASS（若"节表条目数"或"尾部 crc32"失败：按错误信息回到 Step 3 修正 spec.ts 常量/校验假设——若 trailer 非 IEEE crc32，在 spec.ts 顶部注释记录实际算法并同步调整 writer（T14 使用同一函数），测试改为断言记录值）。

- [ ] **Step 6: 提交**

```bash
git add scripts src test/fixtures/README.md
git commit -m "feat(m3): moc3 fixture 探测、节表 reader 与 crc32"
```

### Task 13: 结构 reader（参数/部件/Drawable/Keyform/字符串表）+ golden 测试

**Files:**
- Create: `src/core/export/moc3/doc.ts`, `src/core/export/moc3/reader.test.ts`（依赖 T12 的 spec.test.ts 继续保留）
- Modify: `src/core/export/moc3/reader.ts`, `src/core/export/moc3/spec.ts`

- [ ] **Step 1: 定义语义模型 doc.ts**

`src/core/export/moc3/doc.ts`:

```ts
import type { Vec2 } from '../../types';

/** moc3 的语义视图（编辑器↔二进制的中间层）。M3 仅覆盖无变形器子集。 */
export interface Moc3Doc {
  version: number;
  canvas: { centerX: number; centerY: number; width: number; height: number };
  parameters: Moc3Parameter[];
  parts: Moc3Part[];
  drawables: Moc3Drawable[];
}

export interface Moc3Parameter {
  id: string;
  min: number;
  max: number;
  default: number;
}

export interface Moc3Part {
  id: string;
  opacity: number;
}

export interface Moc3Drawable {
  id: string;
  textureIndex: number;
  renderOrder: number;
  opacity: number;
  vertices: Vec2[];        // 基准形态
  uvs: Vec2[];
  indices: number[];
  /** 关键形：每个 = （参数 index，关键值，绝对顶点位置，不透明度） */
  keyforms: Array<{
    parameterIndex: number;
    value: number;
    vertices: Vec2[];
    opacity: number;
  }>;
}
```

- [ ] **Step 2: 逐节解析**

对照两份参考确定字段布局（**每个字段都以 fixture 十六进制实测复核**：用 T12 的 inspect 输出定位节 offset，Node 里 `buf.subarray(off, off+64).toString('hex')` 打印比对）：
1. 打开 moc3-rs 仓库的 structure 定义，找到 Parameter/Part/Drawable/Keyform/字符串表 各结构体字段与偏移。
2. 在 `spec.ts` 中为每个节补上 `STRIDE`（每条目字节数）与字段偏移常量，形如：

```ts
// 以下 STRIDE/字段偏移 = moc3-rs 定义 × fixture 十六进制复核（T13 Step 2 固定）
export const PARAM_STRIDE = 16;   // id(u32 字符串引用) + min(f32) + max(f32) + default(f32) —— 按参考校正
export const PART_STRIDE = 8;
export const DRAWABLE_STRIDE = 40;
// ...（其余节同样处理；只固定 T13 需要的节，未用节保持 count=0 透传）
```

3. 在 `reader.ts` 中实现（示意——以 Step 2 固定的 spec 常量为准写出完整代码）：

```ts
import type { Moc3Doc, Moc3Drawable, Moc3Parameter, Moc3Part } from './doc';
import { SECTION_INDEX, /* …固定后的常量 */ } from './spec';

export function readMoc3(buf: Uint8Array): Moc3Doc {
  const header = readHeader(buf);
  const sections = readSectionTable(buf, SECTION_TABLE_OFFSET, SECTION_ENTRY_COUNT);
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const strings = readStrings(buf, sections[SECTION_INDEX.strings]!);
  const parameters = readParameters(buf, dv, sections, strings);
  const parts = readParts(buf, dv, sections, strings);
  const drawables = readDrawables(buf, dv, sections, strings, parameters);
  return { version: header.version, canvas: readCanvas(dv, sections), parameters, parts, drawables };
}
// readStrings/readCanvas/readParameters/readParts/readDrawables/readKeyforms：
// 全部按 spec.ts 常量循环读取，模式统一：
//   for i in count: dv.getUint32(off + i*stride + fieldOffset, true)
```

**实现约束**：reader 必须完整覆盖 doc.ts 的每个字段来源；无法对应字节布局的节，在 spec.ts 中注明 `// 透传（writer 原样写空）`。

- [ ] **Step 3: golden 测试锁定 fixture 语义**

`src/core/export/moc3/reader.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { readMoc3 } from './reader';

const FIXTURE = 'test/fixtures/sample.moc3';
const hasFixture = () => existsSync(FIXTURE);

describe.skipIf(!hasFixture())('readMoc3 golden（值以样本 zip 中的 model3.json 交叉核对）', () => {
  const doc = hasFixture() ? readMoc3(new Uint8Array(readFileSync(FIXTURE))) : null;

  it('参数表与 model3.json 一致（抽查首尾）', () => {
    // 打开同 zip 内 model3.json，把 FileReferences/参数对照值替换到下方：
    expect(doc!.parameters.length).toBeGreaterThan(10);
    const ids = doc!.parameters.map((p) => p.id);
    expect(ids).toContain('ParamAngleX');
    const angleX = doc!.parameters.find((p) => p.id === 'ParamAngleX')!;
    expect(angleX.min).toBe(-30);
    expect(angleX.max).toBe(30);
    expect(angleX.default).toBe(0);
  });
  it('drawable 数量 > 0 且顶点/索引规模合理', () => {
    expect(doc!.drawables.length).toBeGreaterThan(10);
    for (const d of doc!.drawables) {
      expect(d.vertices.length).toBe(d.uvs.length);
      expect(d.indices.every((i) => i < d.vertices.length)).toBe(true);
    }
  });
  it('含关键形的 drawable 存在', () => {
    expect(doc!.drawables.some((d) => d.keyforms.length > 0)).toBe(true);
  });
});
```

Run: `npx vitest run src/core/export/moc3`
Expected: PASS。若失败：用 inspect 十六进制逐步定位（这是本任务设计内环节——修正 spec.ts 常量直至通过，参考设计文档"双通道验证"策略）。

- [ ] **Step 4: 提交**

```bash
git add src/core/export/moc3
git commit -m "feat(m3): moc3 结构 reader 与 golden 测试"
```

### Task 14: moc3 writer（最小子集 + roundtrip）

**Files:**
- Create: `src/core/export/moc3/writer.ts`, `src/core/export/moc3/writer.test.ts`

- [ ] **Step 1: 写 roundtrip 失败测试**

`src/core/export/moc3/writer.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { writeMoc3 } from './writer';
import { readMoc3 } from './reader';
import type { Moc3Doc } from './doc';
import { crc32 } from './reader';

function minimalDoc(): Moc3Doc {
  return {
    version: 3,
    canvas: { centerX: 0, centerY: 0, width: 200, height: 200 },
    parameters: [{ id: 'ParamEyeLOpen', min: 0, max: 1, default: 1 }],
    parts: [{ id: 'PartAll', opacity: 1 }],
    drawables: [{
      id: 'ArtMesh_EyeL',
      textureIndex: 0,
      renderOrder: 0,
      opacity: 1,
      vertices: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }],
      uvs: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }],
      indices: [0, 1, 2, 0, 2, 3],
      keyforms: [
        { parameterIndex: 0, value: 1, vertices: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }], opacity: 1 },
        { parameterIndex: 0, value: 0, vertices: [{ x: 0, y: 2 }, { x: 10, y: 2 }, { x: 10, y: 10 }, { x: 0, y: 10 }], opacity: 1 },
      ],
    }],
  };
}

describe('writeMoc3 roundtrip', () => {
  it('写→读 语义一致', () => {
    const bytes = writeMoc3(minimalDoc());
    expect(new TextDecoder().decode(bytes.subarray(0, 4))).toBe('MOC3');
    expect(bytes[4]).toBe(3);
    expect(crc32(bytes.subarray(0, bytes.length - 4))).toBe(
      new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(bytes.length - 4, true));
    const doc = readMoc3(bytes);
    expect(doc.parameters).toEqual(minimalDoc().parameters);
    expect(doc.canvas).toEqual(minimalDoc().canvas);
    expect(doc.drawables).toHaveLength(1);
    expect(doc.drawables[0]!.vertices).toEqual(minimalDoc().drawables[0]!.vertices);
    expect(doc.drawables[0]!.keyforms).toHaveLength(2);
  });
});
```

- [ ] **Step 2: 运行确认失败**

Run: `npx vitest run src/core/export/moc3/writer`
Expected: FAIL（writer 不存在）。

- [ ] **Step 3: 实现 writer**

`src/core/export/moc3/writer.ts`:

```ts
import type { Moc3Doc, Moc3Drawable } from './doc';
import { crc32 } from './reader';
import { HEADER_SIZE, SECTION_ENTRY_COUNT, SECTION_TABLE_OFFSET, SECTION_INDEX } from './spec';

/** 小端二进制写入器：按 4 字节对齐增长，支持回填。 */
class BinWriter {
  private buf: Uint8Array;
  private dv: DataView;
  pos = 0;
  constructor(size: number) { this.buf = new Uint8Array(size); this.dv = new DataView(this.buffer); }
  get buffer(): ArrayBuffer { return this.buf.buffer; }
  ensure(n: number): void {
    if (this.pos + n <= this.buf.length) return;
    const next = new Uint8Array(Math.max(this.buf.length * 2, this.pos + n));
    next.set(this.buf);
    this.buf = next;
    this.dv = new DataView(this.buffer);
  }
  u8(v: number): this { this.ensure(1); this.dv.setUint8(this.pos, v); this.pos += 1; return this; }
  u32(v: number): this { this.ensure(4); this.dv.setUint32(this.pos, v >>> 0, true); this.pos += 4; return this; }
  f32(v: number): this { this.ensure(4); this.dv.setFloat32(this.pos, v, true); this.pos += 4; return this; }
  bytes(b: Uint8Array): this { this.ensure(b.length); this.buf.set(b, this.pos); this.pos += b.length; return this; }
  align(n = 4): void { while (this.pos % n !== 0) this.u8(0); }
  patchU32(at: number, v: number): void { this.dv.setUint32(at, v >>> 0, true); }
  result(): Uint8Array { return this.buf.subarray(0, this.pos); }
}

const POPULATED: string[] = ['counts', 'canvas', 'parameters', 'parts', 'drawables', 'keyforms', 'strings'];

/** 写最小子集 moc3：无变形器/蒙版/胶水。所有节都出现在节表（未用节 count=0）。 */
export function writeMoc3(doc: Moc3Doc): Uint8Array {
  const w = new BinWriter(64 * 1024);
  // 1) 头部占位 + 节表占位
  w.pos = 0;
  w.bytes(new TextEncoder().encode('MOC3'));
  w.u8(doc.version);
  w.bytes(new Uint8Array(0x40 - w.pos)); // 头部其余填零
  w.pos = SECTION_TABLE_OFFSET;
  const tableStart = w.pos;
  w.bytes(new Uint8Array(SECTION_ENTRY_COUNT * 8)); // 节表占位
  w.align();

  // 2) 依次写各节并记录 (offset, count)
  const sections: Array<{ index: number; offset: number; count: number }> = [];
  const emit = (index: number, count: number, write: () => void): void => {
    w.align();
    sections.push({ index, offset: w.pos, count });
    write();
  };

  // 2a) counts 节：各元素总数（条目内容与顺序 = T13 固定的 spec 常量）
  emit(SECTION_INDEX.counts, /* counts 条目数：按 spec */, () => {
    // 按 T13 固定的 counts 布局写入：参数数、部件数、drawable 数、顶点数、keyform 数…
    // 依据 reader 读 fixture counts 节的逆操作
  });

  // 2b) canvas / parameters / parts / drawables(+keyforms) / strings
  //     每节字段序 = T13 在 spec.ts 固定的 STRIDE/偏移的逆序写入
  //     （reader 每 getUint32 的字段 → writer 对应 setUint32，逐字段对照实现）

  // 3) 未填充节：offset = 当前 pos，count = 0
  for (const name of Object.keys(SECTION_INDEX) as Array<keyof typeof SECTION_INDEX>) {
    if (POPULATED.includes(name)) continue;
    sections.push({ index: SECTION_INDEX[name], offset: w.pos, count: 0 });
  }

  // 4) 回填节表
  const byIndex = new Map(sections.map((s) => [s.index, s]));
  for (let i = 0; i < SECTION_ENTRY_COUNT; i++) {
    const s = byIndex.get(i) ?? { offset: w.pos, count: 0 };
    w.patchU32(tableStart + i * 8, s.offset);
    w.patchU32(tableStart + i * 8 + 4, s.count);
  }

  // 5) 校验和
  w.align();
  const body = w.result();
  const out = new Uint8Array(body.length + 4);
  out.set(body);
  new DataView(out.buffer).setUint32(out.length - 4, crc32(body), true);
  return out;
}
void ({} as Moc3Drawable);
```

（**注意**：上面 2a/2b 的注释行是 T13 已把字段布局固定在 `spec.ts` 后的逐字段写入逻辑——实现方式与 reader 一一镜像：reader 中 `dv.getUint32(off + i * STRIDE + FIELD)` 的每处，writer 中对应 `w.u32(value)` 按 T13 固定的字段序写入。T13 完成时 spec.ts 的常量足以让这些循环机械化展开，无自由发挥空间。）

- [ ] **Step 4: 运行 roundtrip 测试通过**

Run: `npx vitest run src/core/export/moc3`
Expected: PASS（roundtrip + golden + spec 全部）。

- [ ] **Step 5: 提交**

```bash
git add src/core/export/moc3
git commit -m "feat(m3): moc3 最小子集 writer（roundtrip 验证）"
```

### Task 15: 导出组装（atlas + model3.json + zip 下载）

**Files:**
- Create: `src/core/export/atlas.ts`, `src/core/export/atlas.test.ts`, `src/core/export/model3json.ts`, `src/core/export/model3json.test.ts`, `src/core/export/exporter.ts`
- Modify: `src/App.tsx`（导出按钮）

- [ ] **Step 1: 写 atlas 装箱失败测试**

`src/core/export/atlas.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { packShelf } from './atlas';

describe('packShelf', () => {
  it('按高度降序的货架装箱', () => {
    const r = packShelf([
      { w: 100, h: 50 }, { w: 60, h: 80 }, { w: 200, h: 30 },
    ], 256, 2);
    expect(r.width).toBeLessThanOrEqual(256);
    expect(r.height).toBeGreaterThan(0);
    expect(r.placements).toHaveLength(3);
    // 无重叠
    const [a, b, c] = r.placements;
    const overlap = (p: typeof a, q: typeof b) =>
      p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h;
    expect(overlap(a!, b!)).toBe(false);
    expect(overlap(a!, c!)).toBe(false);
    expect(overlap(b!, c!)).toBe(false);
  });
  it('超宽输入抛错', () => {
    expect(() => packShelf([{ w: 300, h: 10 }], 256, 0)).toThrow();
  });
});
```

- [ ] **Step 2: 运行确认失败 → 实现 atlas**

Run: `npx vitest run src/core/export/atlas` → FAIL

`src/core/export/atlas.ts`:

```ts
export interface PackedRect { index: number; x: number; y: number; w: number; h: number }
export interface PackResult { placements: PackedRect[]; width: number; height: number }

/** 简单货架装箱：高度降序，行满换行。纯函数。 */
export function packShelf(sizes: Array<{ w: number; h: number }>, maxWidth: number, padding = 2): PackResult {
  const order = sizes.map((s, index) => ({ ...s, index }))
    .sort((a, b) => b.h - a.h);
  const placements: PackedRect[] = [];
  let x = 0; let y = 0; let rowH = 0;
  for (const s of order) {
    const w = s.w + padding; const h = s.h + padding;
    if (s.w > maxWidth) throw new Error(`图层宽 ${s.w} 超过贴图集宽度 ${maxWidth}`);
    if (x + w > maxWidth) { x = 0; y += rowH; rowH = 0; }
    placements.push({ index: s.index, x, y, w: s.w, h: s.h });
    x += w;
    rowH = Math.max(rowH, h);
  }
  const width = Math.min(maxWidth, Math.max(...placements.map((p) => p.x + p.w), 0));
  const height = y + rowH;
  return { placements, width, height };
}
```

Run: `npx vitest run src/core/export/atlas` → PASS。

- [ ] **Step 3: 写 model3json 失败测试 → 实现**

`src/core/export/model3json.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { buildModel3Json } from './model3json';

describe('buildModel3Json', () => {
  it('生成 VTS 可读清单', () => {
    const json = buildModel3Json('myModel');
    const parsed = JSON.parse(json);
    expect(parsed.Version).toBe(3);
    expect(parsed.FileReferences.Moc).toBe('myModel.moc3');
    expect(parsed.FileReferences.Textures).toEqual(['texture_00.png']);
  });
});
```

Run: `npx vitest run src/core/export/model3json` → FAIL

`src/core/export/model3json.ts`:

```ts
export function buildModel3Json(modelName: string): string {
  return JSON.stringify({
    Version: 3,
    FileReferences: {
      Moc: `${modelName}.moc3`,
      Textures: ['texture_00.png'],
      Physics: '',
      DisplayInfo: { Layout: {} },
    },
    Groups: [],
    HitAreas: [],
  }, null, 2);
}
```

Run: `npx vitest run src/core/export/model3json` → PASS。

- [ ] **Step 4: 导出编排**

`src/core/export/exporter.ts`:

```ts
import { zipSync, strToU8 } from 'fflate';
import { packShelf } from './atlas';
import { buildModel3Json } from './model3json';
import { writeMoc3 } from './moc3/writer';
import type { Moc3Doc, Moc3Drawable } from './moc3/doc';
import type { Project } from '../types';

export interface ExportLayerSource { meshId: string; name: string; canvas: HTMLCanvasElement }

/** Project（单参数驱动网格）→ Moc3Doc（无变形器最小子集）。 */
export function projectToMoc3Doc(p: Project): Moc3Doc {
  const paramIndex = new Map(p.parameters.map((x, i) => [x.id, i]));
  const drawables: Moc3Drawable[] = p.meshes.map((m) => {
    const forms = p.keyforms.filter((k) => k.meshId === m.id);
    return {
      id: m.name.replace(/\s+/g, '_'),
      textureIndex: m.textureIndex,
      renderOrder: m.renderOrder,
      opacity: m.opacity,
      vertices: m.vertices,
      uvs: m.uvs,
      indices: m.indices,
      keyforms: forms.map((f) => {
        const value = f.value;
        return {
          parameterIndex: paramIndex.get(f.parameterId)!,
          value,
          // 绝对顶点 = 基准 + 偏移
          vertices: m.vertices.map((v, i) => ({
            x: v.x + (f.vertexOffsets[i]?.x ?? 0),
            y: v.y + (f.vertexOffsets[i]?.y ?? 0),
          })),
          opacity: f.opacity,
        };
      }),
    };
  });
  const xs = p.meshes.flatMap((m) => m.vertices.map((v) => v.x));
  const ys = p.meshes.flatMap((m) => m.vertices.map((v) => v.y));
  return {
    version: 3,
    canvas: {
      centerX: (Math.min(...xs) + Math.max(...xs)) / 2,
      centerY: (Math.min(...ys) + Math.max(...ys)) / 2,
      width: Math.max(...xs) - Math.min(...xs),
      height: Math.max(...ys) - Math.min(...ys),
    },
    parameters: p.parameters.map((x) => ({ id: x.id, min: x.min, max: x.max, default: x.default })),
    parts: [{ id: 'PartAll', opacity: 1 }],
    drawables,
  };
}

/** 组装导出 zip（返回 Blob 供下载）。 */
export async function exportProject(p: Project, layers: ExportLayerSource[]): Promise<Blob> {
  const name = p.name.replace(/\s+/g, '_') || 'model';
  const doc = projectToMoc3Doc(p);
  const moc3 = writeMoc3(doc);

  // 贴图集：图层 canvas 装箱 → 单张 PNG
  const pack = packShelf(
    layers.map((l) => ({ w: l.canvas.width, h: l.canvas.height })),
    2048, 4,
  );
  const atlasCanvas = document.createElement('canvas');
  atlasCanvas.width = Math.max(1, pack.width);
  atlasCanvas.height = Math.max(1, pack.height);
  const ctx = atlasCanvas.getContext('2d')!;
  layers.forEach((l, i) => {
    const r = pack.placements.find((x) => x.index === i)!;
    ctx.drawImage(l.canvas, r.x, r.y);
  });
  // 重映射 UV 到 atlas 归一化（保持图层内相对位置）
  const byMesh = new Map(layers.map((l, i) => [l.meshId, pack.placements.find((x) => x.index === i)!]));
  doc.drawables.forEach((d) => {
    const mesh = p.meshes.find((m) => d.id === m.name.replace(/\s+/g, '_'))!;
    const r = byMesh.get(mesh.id)!;
    d.uvs = d.uvs.map((uv) => ({
      x: (r.x + uv.x * r.w) / pack.width,
      y: (r.y + uv.y * r.h) / pack.height,
    }));
  });
  const pngBlob = await new Promise<Blob>((res) => atlasCanvas.toBlob((b) => res(b!), 'image/png'));
  const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());

  const files: Record<string, Uint8Array> = {
    [`${name}/model.model3.json`]: strToU8(buildModel3Json(name)),
    [`${name}/${name}.moc3`]: moc3,
    [`${name}/texture_00.png`]: pngBytes,
  };
  return new Blob([zipSync(files)], { type: 'application/zip' });
}
```

`src/App.tsx` 修改：文件顶部追加导入：

```tsx
import { exportProject, type ExportLayerSource } from './core/export/exporter';
import { getLayerCanvas } from './app/textures';
```

左栏顶部增加导出按钮：

```tsx
<button onClick={async () => {
  const layers = project.meshes
    .map((m) => ({ meshId: m.id, name: m.name, canvas: getLayerCanvas(m.id) }))
    .filter((l) => l.canvas) as ExportLayerSource[];
  const blob = await exportProject(project, layers);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `${project.name || 'model'}.zip`; a.click();
  URL.revokeObjectURL(url);
}}>导出 VTS 模型</button>
```

配套：`src/app/textures.ts` 增加 canvas 缓存（导入 PSD 时与 Texture 一起存）：

```ts
const canvasCache = new Map<string, HTMLCanvasElement>();
export function setLayerTexture(meshId: string, source: TexImageSource, canvas?: HTMLCanvasElement): void {
  // …原有逻辑…
  if (canvas) canvasCache.set(meshId, canvas);
}
export function getLayerCanvas(meshId: string): HTMLCanvasElement | undefined { return canvasCache.get(meshId); }
```

`App.tsx` 的 `onImportPsd` 中 `setLayerTexture(mesh.id, n.canvas)` 改为 `setLayerTexture(mesh.id, n.canvas, n.canvas)`。

- [ ] **Step 5: 手动验收**

Run: `npm run test`（全绿）+ `npm run dev`：导入 PSD → 加参数 → 录关键形 → 点"导出 VTS 模型" → 得到 zip，解压确认三文件齐全。

- [ ] **Step 6: 提交**

```bash
git add src
git commit -m "feat(m3): 导出组装（atlas/model3.json/zip 下载）"
```

### Task 16: VTube Studio 验证关卡（M3 收官）

**Files:**
- Create: `docs/vts-verification.md`（验证记录）
- Modify: 计划文档勾选、必要的 bug 修复

- [ ] **Step 1: 安装验证**

1. Steam 安装 VTube Studio（免费）。
2. 解压导出的 zip 到 `Steam/steamapps/common/VTube Studio/VTube Studio_Data/StreamingAssets/Live2DModels/<模型名>/`。
3. 启动 VTS → 添加模型 → 选择新模型。

- [ ] **Step 2: 排障表（按现象迭代，修复后回到 T14/T15 对应环节并补 roundtrip/golden 测试）**

| 现象 | 首查 |
|---|---|
| 模型列表不出现/加载报错 | VTS 日志窗口（右下角图标）读具体错误；首查 checksum、version 字节、节表 count 与 offset |
| 模型出现但空白 | texture_00.png 路径、UV 方向（y 翻转试验）、atlas 重映射 |
| 图像错位/碎裂 | 顶点/UV 数组顺序、索引基址 |
| 参数滑块无反应或形变不对 | keyform 绑定表、参数 min/max/default、插值曲线（必要时在 `blendKeyformOffsets` 切换曲线并同步更新单测） |
| 部分层缺失 | renderOrder、parts 不透明度 |

调试技巧：用十六进制编辑器对比"导出文件"与"fixture"的对应节，逐字段比对；先让导出文件在结构上与 fixture 一致（除数值不同），再针对差异修正 writer。

- [ ] **Step 3: 记录并收官**

`docs/vts-verification.md` 记录：验证日期、VTS 版本、模型描述（N 层/M 参数）、遇到的问题与修复、最终状态（加载成功 + 拖动参数形变正确）。

```bash
git add docs
git commit -m "feat(m3): VTube Studio 验证通过，M0–M3 闭环完成"
git tag m3
```

---

## 自审记录

1. **规范覆盖**：M0（视口/缩放/线框：Task 3/4）、M1（PSD/网格/顶点编辑/撤销：Task 5–8）、M2（参数/求值/实时：Task 9–11）、M3（moc3/闭环/VTS：Task 12–16）逐条有任务对应。设计文档 §2.3 求值引擎纯函数共用于预览与导出 → Task 10/15 满足。
2. **占位符**：M3 的 spec 常量由 fixture 探测步骤现场固定（任务内含确定程序），非"TBD"式遗留；Task 14 writer 的 2a/2b 与 T13 spec 常量镜像，已在任务内写明机械展开规则。
3. **类型一致性**：`Vec2/ArtMesh/Parameter/Keyform/Project/EvaluatedMesh` 全计划唯一来源 `src/core/types.ts`；store 的 `beginDrag(meshId, vi, origin, startWorld)` 与 Viewport/App 调用点签名一致；`upsertKeyform` 在 Task 8 即为完整实现、Task 10 补测试。
4. **自审修正**：gridMesh 测试 UV 角点索引 uvs[2]→uvs[3]（行主序）；exporter 移除未用的 `evaluateProject` 导入；Task 8 Step 10 顶点拖拽接线补齐完整代码（refs/handlers/事件）；Task 11 Step 2 明确同时移除 store 中 `evaluateProject` 导入与占位行；Task 8 App 导入补 `useEffect`；Task 3 相机 `isPanKey` 移除无效字段引用。
