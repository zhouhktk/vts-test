/**
 * 生成 VTube Studio 可读的 model3.json 清单（最小结构）。
 * 结构对照 Hiyori 样本：仅 Version/FileReferences/Groups/HitAreas；
 * 不写空 Physics/DisplayInfo 引用，避免宿主尝试加载空路径。
 */
export function buildModel3Json(modelName: string): string {
  return JSON.stringify({
    Version: 3,
    FileReferences: {
      Moc: `${modelName}.moc3`,
      Textures: ['texture_00.png'],
    },
    Groups: [],
    HitAreas: [],
  }, null, 2);
}
