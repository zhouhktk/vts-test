import type { EvaluatedMesh, Project, Vec2 } from '../types';
import { blendKeyformOffsets, pickBoundingPair } from './interpolate';

export function projectDefaults(project: Project): Record<string, number> {
  return Object.fromEntries(project.parameters.map((p) => [p.id, p.default]));
}

export function allAtDefault(project: Project, values: Record<string, number>): boolean {
  return project.parameters.every((p) => (values[p.id] ?? p.default) === p.default);
}

/**
 * 求值引擎（纯函数）：参数值 → 每个网格的顶点与不透明度。
 * M2 约束：每个网格至多被一个参数驱动（多参数组合属 M4）。
 * 该函数同时服务视口实时渲染与 moc3 导出烘焙，保证所见即所得。
 */
export function evaluateProject(project: Project, values: Record<string, number>): EvaluatedMesh[] {
  const byMesh = new Map<string, typeof project.keyforms>();
  for (const k of project.keyforms) {
    const list = byMesh.get(k.meshId) ?? [];
    list.push(k);
    byMesh.set(k.meshId, list);
  }
  return project.meshes.map((mesh) => {
    const forms = byMesh.get(mesh.id) ?? [];
    const drivenParams = new Set(forms.map((k) => k.parameterId));
    if (drivenParams.size > 1) {
      throw new Error('M2 约束：网格只能被单个参数驱动（多参数组合属 M4+）');
    }
    if (forms.length === 0) {
      return { meshId: mesh.id, vertices: mesh.vertices, opacity: mesh.opacity };
    }
    const parameterId = forms[0]!.parameterId;
    const param = project.parameters.find((p) => p.id === parameterId);
    if (!param) throw new Error(`keyform 引用了不存在的参数: ${parameterId}`);
    const v = values[parameterId] ?? param.default;
    const clamped = Math.min(param.max, Math.max(param.min, v));
    const pair = pickBoundingPair(forms, clamped);
    const lo = pair.lo!;
    const blended = blendKeyformOffsets(lo, pair.hi, pair.t);
    const vertices: Vec2[] = mesh.vertices.map((base, i) => ({
      x: base.x + (blended.vertexOffsets[i]?.x ?? 0),
      y: base.y + (blended.vertexOffsets[i]?.y ?? 0),
    }));
    return { meshId: mesh.id, vertices, opacity: blended.opacity };
  });
}
