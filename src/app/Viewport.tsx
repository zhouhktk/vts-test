import { useEffect, useRef } from 'react';
import { Application, Assets, Container, Sprite, Texture } from 'pixi.js';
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
    pendingUrl: string | null; // app.init 未完成时暂存待加载图片
  }>({ app: null, world: null, camera: new Camera(), sprite: null, pendingUrl: null });

  const setSprite = (tex: Texture | null) => {
    const s = stateRef.current;
    if (!s.world) return;
    if (s.sprite) { s.sprite.destroy(); s.sprite = null; }
    if (tex) {
      const sp = new Sprite(tex);
      sp.anchor.set(0.5);
      s.world.addChild(sp);
      s.sprite = sp;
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
      if (s.pendingUrl !== null) {
        const url = s.pendingUrl; s.pendingUrl = null;
        void Assets.load<Texture>(url).then((tex) => { if (!disposed) setSprite(tex); });
      }
    });

    let panning = false;
    let last = { x: 0, y: 0 };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      s.camera.zoomAt(e.offsetX, e.offsetY, e.deltaY < 0 ? 1.1 : 0.9);
      if (s.world) s.camera.apply(s.world);
    };
    const isPanKey = () => host.dataset.pan === '1'; // 空格按住
    const onPointerDown = (e: PointerEvent) => {
      if (!s.app) return; // app.init 未完成（canvas 尚未创建）
      if (e.button === 1 || (e.button === 0 && isPanKey())) { panning = true; last = { x: e.clientX, y: e.clientY }; app.canvas.setPointerCapture(e.pointerId); }
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!panning) return;
      s.camera.x += e.clientX - last.x; s.camera.y += e.clientY - last.y;
      last = { x: e.clientX, y: e.clientY };
      if (s.world) s.camera.apply(s.world);
    };
    const onPointerUp = () => { panning = false; };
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
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    return () => {
      disposed = true;
      host.removeEventListener('wheel', onWheel);
      host.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      if (s.app) app.destroy(true, { children: true }); // init 未完成时由 .then 的 disposed 分支销毁
      s.app = null; s.world = null; s.sprite = null;
    };
  }, []);

  useEffect(() => {
    const s = stateRef.current;
    if (!s.world) { s.pendingUrl = imageUrl; return; } // app.init 未完成：暂存，init 完成后加载
    if (imageUrl === null) { setSprite(null); return; }
    let cancelled = false;
    void Assets.load<Texture>(imageUrl).then((tex) => { if (!cancelled) setSprite(tex); });
    return () => { cancelled = true; };
  }, [imageUrl]);

  return <div ref={hostRef} style={{ position: 'absolute', inset: 0, touchAction: 'none' }} />;
}
