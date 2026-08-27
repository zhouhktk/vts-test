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
