import type { Project, Vec2 } from '../types';

export function upsertKeyform(
  project: Project, meshId: string, parameterId: string, value: number,
  vertexOffsets: Vec2[], opacity: number,
): Project {
  const rest = project.keyforms.filter(
    (k) => !(k.meshId === meshId && k.parameterId === parameterId && k.value === value),
  );
  return { ...project, keyforms: [...rest, { meshId, parameterId, value, vertexOffsets, opacity }] };
}
