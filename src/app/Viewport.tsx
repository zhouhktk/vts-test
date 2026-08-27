import { useEffect, useRef } from 'react';
import { Application, Container } from 'pixi.js';
import { Camera } from './camera';
import { meshToDisplay, wireframeGraphics } from './renderMeshes';
import { getTexture } from './textures';
import { nearestVertex } from '../core/mesh/meshOps';
import type { ArtMesh, Vec2 } from '../core/types';

export interface MeshRenderSpec {
  mesh: ArtMesh;
  vertices: Vec2[];          // 显示用顶点（当前 = mesh.vertices）
  opacity: number;
  showWireframe: boolean;
}
export interface VertexDragHandlers {
  begin(meshId: string, vi: number, origin: Vec2, startWorld: Vec2): void;
  move(world: Vec2): void;
  end(): void;
}
export interface ViewportProps {
  meshes: MeshRenderSpec[];
  onVertexDrag?: VertexDragHandlers;
}

/** PixiJS 画布：滚轮缩放（锚点=光标）、空格/中键拖拽平移。 */
export function Viewport({ meshes, onVertexDrag }: ViewportProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef<{
    app: Application | null;
    world: Container | null;
    camera: Camera;
    centered: boolean;
    pendingMeshes: MeshRenderSpec[] | null; // app.init 未完成时暂存待渲染网格
  }>({ app: null, world: null, camera: new Camera(), centered: false, pendingMeshes: null });
  const meshesRef = useRef(meshes);
  meshesRef.current = meshes; // 每次渲染同步，规避事件闭包过期
  const dragRef = useRef(onVertexDrag);
  dragRef.current = onVertexDrag;

  const renderMeshes = (specs: MeshRenderSpec[]) => {
    const s = stateRef.current;
    if (!s.world) return;
    for (const child of [...s.world.children]) child.destroy();
    for (const spec of specs) {
      const tex = getTexture(spec.mesh.id);
      s.world.addChild(meshToDisplay(spec.mesh, tex, spec.vertices, spec.opacity));
      if (spec.showWireframe) {
        s.world.addChild(wireframeGraphics(spec.vertices, spec.mesh.indices));
      }
    }
    if (!s.centered && specs.length > 0) { // 首次出现内容：相机居中，此后保持用户视角
      s.centered = true;
      s.camera.x = (hostRef.current!.clientWidth ?? 800) / 2;
      s.camera.y = (hostRef.current!.clientHeight ?? 600) / 2;
      s.camera.apply(s.world);
    }
  };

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
      if (s.pendingMeshes) {
        const m = s.pendingMeshes; s.pendingMeshes = null;
        renderMeshes(m);
      }
    });

    let panning = false;
    let last = { x: 0, y: 0 };
    let dragActive = false;
    let dragPointerId = -1;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      s.camera.zoomAt(e.offsetX, e.offsetY, e.deltaY < 0 ? 1.1 : 0.9);
      if (s.world) s.camera.apply(s.world);
    };
    const isPanKey = () => host.dataset.pan === '1'; // 空格按住
    const onPointerDown = (e: PointerEvent) => {
      if (!s.app) return; // app.init 未完成（canvas 尚未创建）
      if (e.button === 1 || (e.button === 0 && isPanKey())) { panning = true; last = { x: e.clientX, y: e.clientY }; app.canvas.setPointerCapture(e.pointerId); return; }
      if (e.button !== 0 || !dragRef.current) return;
      const world = s.camera.screenToWorld(e.offsetX, e.offsetY);
      const hitDist = 10 / s.camera.scale; // 屏幕像素阈值 → world 半径
      for (let i = meshesRef.current.length - 1; i >= 0; i--) { // 后画在上层，自顶向下
        const spec = meshesRef.current[i]!;
        const hit = nearestVertex(spec.mesh, spec.vertices, world, hitDist);
        if (hit) {
          dragActive = true;
          dragPointerId = e.pointerId;
          app.canvas.setPointerCapture(e.pointerId); // 捕获：后续事件重定向至 canvas，offsetX/Y 保持画布相对
          dragRef.current.begin(spec.mesh.id, hit.index, spec.vertices[hit.index]!, world);
          return;
        }
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!panning) return;
      s.camera.x += e.clientX - last.x; s.camera.y += e.clientY - last.y;
      last = { x: e.clientX, y: e.clientY };
      if (s.world) s.camera.apply(s.world);
    };
    const onPointerUp = () => { panning = false; };
    const onDragMove = (e: PointerEvent) => {
      if (e.pointerId !== dragPointerId) return;
      if (dragActive && dragRef.current) dragRef.current.move(s.camera.screenToWorld(e.offsetX, e.offsetY));
    };
    const onDragUp = (e: PointerEvent) => {
      if (e.pointerId !== dragPointerId) return;
      if (dragActive && dragRef.current) dragRef.current.end();
      dragActive = false;
      dragPointerId = -1;
    };
    const onDragCancel = () => {
      if (dragActive && dragRef.current) dragRef.current.end();
      dragActive = false;
      dragPointerId = -1;
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      if (e.type === 'keydown') e.preventDefault();
      host.dataset.pan = e.type === 'keydown' ? '1' : '0';
    };

    host.addEventListener('wheel', onWheel, { passive: false });
    // 挂 host：canvas 在 app.init 完成后才存在，pointerdown 事件自 canvas 冒泡到 host
    host.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointermove', onDragMove);
    window.addEventListener('pointerup', onDragUp);
    window.addEventListener('pointercancel', onDragCancel);
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    return () => {
      disposed = true;
      host.removeEventListener('wheel', onWheel);
      host.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointermove', onDragMove);
      window.removeEventListener('pointerup', onDragUp);
      window.removeEventListener('pointercancel', onDragCancel);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      if (s.app) app.destroy(true, { children: true }); // init 未完成时由 .then 的 disposed 分支销毁
      s.app = null; s.world = null; s.pendingMeshes = null;
    };
  }, []);

  useEffect(() => {
    const s = stateRef.current;
    if (!s.world) { s.pendingMeshes = meshes; return; } // app.init 未完成：暂存
    renderMeshes(meshes);
  }, [meshes]);

  return <div ref={hostRef} style={{ position: 'absolute', inset: 0, touchAction: 'none' }} />;
}
