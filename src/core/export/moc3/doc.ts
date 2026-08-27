import type { Vec2 } from '../../types';

/** moc3 的语义视图（编辑器↔二进制的中间层）。M3 仅覆盖无变形器子集。 */
export interface Moc3Doc {
  /** 版本字节原始值（1-4，对应 3.00/3.03/4.00/4.02，见 spec.MOC3_VERSIONS）。 */
  version: number;
  /** 画布元信息。取舍：flags（原始 u8 标志位）不建模——Hiyori 实测 flags=0，且 M3
   * 语义层无消费者；roundtrip 时 writer 固定写 0。 */
  canvas: { pixelsPerUnit: number; xOrigin: number; yOrigin: number; width: number; height: number };
  parameters: Moc3Parameter[];
  parts: Moc3Part[];
  drawables: Moc3Drawable[];
}

export interface Moc3Parameter { id: string; min: number; max: number; default: number }

/**
 * 实证校正 1：V4.00 格式 parts 无静态 opacity 字段（part keyform 仅存 draw_orders），
 * 故不建模 opacity。
 */
export interface Moc3Part { id: string }

export interface Moc3Drawable {
  id: string;
  textureIndex: number;
  /**
   * 取首个 keyform 的 draw_order（基准形态）。取舍：moc3 的 draw_order 是逐 keyform
   * 存储（可随参数变化），M3 子集只保留基准值；Hiyori 实测各 mesh 的 draw_order 恒定
   * （如 ArtMesh93 三个 keyform 均为 500），损失可忽略。
   */
  renderOrder: number;
  /** 取首个 keyform 的 opacity（基准形态），取舍同 renderOrder。 */
  opacity: number;
  /**
   * 基准形态（首个 keyform）顶点，为文件原始存储值：根网格（无父变形器）为画布像素
   * 量级坐标（可为负/越界），绑父变形器的网格为变形器局部坐标（Hiyori 实测多为
   * [0,1] 量级）。M3 不含变形器语义，不做空间换算（×pixelsPerUnit 可得像素）。
   */
  vertices: Vec2[];
  uvs: Vec2[];
  /** 三角形索引（每 3 个一组，值域 [0, vertices.length)）。 */
  indices: number[];
  /**
   * 实证校正 2：keyform 为多参数笛卡尔积（Hiyori 多数 mesh 绑 1-3 个参数），故用键
   * 元组而非单参数。第 j 个 keyform 对应元组：第 0 个绑定参数最快变化（与 moc3-rs
   * puppet do_interpolate 的 base_index 编码一致）；不绑参数的静态网格恰有 1 个
   * keyform 且元组为空（空笛卡尔积）。
   */
  keyforms: Array<{
    /** 绑定参数在 Moc3Doc.parameters 中的索引列表（顺序 = keyform 绑定的参数绑定顺序）。 */
    parameterIndexes: number[];
    /** 与 parameterIndexes 一一对应的键值元组。 */
    values: number[];
    vertices: Vec2[];
    opacity: number;
  }>;
}
