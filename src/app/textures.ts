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
