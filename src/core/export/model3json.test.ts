import { describe, it, expect } from 'vitest';
import { buildModel3Json } from './model3json';

describe('buildModel3Json', () => {
  it('生成 VTS 可读清单', () => {
    const json = buildModel3Json('myModel');
    const parsed = JSON.parse(json);
    expect(parsed.Version).toBe(3);
    expect(parsed.FileReferences.Moc).toBe('myModel.moc3');
    expect(parsed.FileReferences.Textures).toEqual(['texture_00.png']);
    // FileReferences 只含 Moc 与 Textures（无 Physics 等空引用，避免宿主尝试加载空路径）
    expect(Object.keys(parsed.FileReferences).sort()).toEqual(['Moc', 'Textures']);
    expect(parsed.Groups).toEqual([]);
    expect(parsed.HitAreas).toEqual([]);
  });

  it('名称含空格时保持原样（文件名净化由调用方负责）', () => {
    const parsed = JSON.parse(buildModel3Json('my model'));
    expect(parsed.FileReferences.Moc).toBe('my model.moc3');
  });
});
