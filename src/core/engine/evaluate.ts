import type { Project } from '../types';

export function allAtDefault(project: Project, values: Record<string, number>): boolean {
  return project.parameters.every((p) => (values[p.id] ?? p.default) === p.default);
}

export function evaluateProject(_project: Project, _values: Record<string, number>): never {
  throw new Error('T10 实现');
}
