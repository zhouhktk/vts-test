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
    const c = new Camera();
    c.x = 200; c.y = 100; // 光标 (200,100) 下是世界原点（模拟图片居中场景）
    c.zoomAt(200, 100, 2); // 放大 2 倍
    expect(c.scale).toBe(2);
    const w = c.screenToWorld(200, 100);
    expect(w.x).toBeCloseTo(0); // 缩放后光标下仍是世界原点
    expect(w.y).toBeCloseTo(0);
  });
});
