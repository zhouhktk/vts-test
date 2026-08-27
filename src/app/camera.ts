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
