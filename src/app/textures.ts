import { Texture } from 'pixi.js';

/** meshId → 贴图缓存。导入 PSD 时写入；默认返回白色 1x1。 */
const cache = new Map<string, Texture>();

/** meshId → 图层源画布缓存。导出贴图集时读取（与贴图缓存同生命周期）。 */
const canvasCache = new Map<string, HTMLCanvasElement>();

export function setLayerTexture(meshId: string, source: TexImageSource): void {
  const old = cache.get(meshId);
  if (old && old !== Texture.WHITE) old.destroy(true);
  cache.set(meshId, Texture.from(source));
}

export function setLayerCanvas(meshId: string, canvas: HTMLCanvasElement): void {
  canvasCache.set(meshId, canvas);
}

export function getLayerCanvas(meshId: string): HTMLCanvasElement {
  const c = canvasCache.get(meshId);
  if (!c) throw new Error(`图层 "${meshId}" 缺少源画布（请重新导入 PSD）`);
  return c;
}

export function getTexture(meshId: string): Texture {
  return cache.get(meshId) ?? Texture.WHITE;
}

export function clearTextures(): void {
  cache.clear();
  canvasCache.clear();
}
