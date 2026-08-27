import type { Parameter, Project } from '../types';

export interface ParameterPatch { name?: string; min?: number; max?: number; default?: number }

function assertValid(id: string, min: number, max: number, def: number): void {
  if (!id) throw new Error('参数 id 不能为空');
  if (!(min <= max)) throw new Error('min 必须小于等于 max');
  if (!(min <= def && def <= max)) throw new Error('default 必须在 [min, max] 内');
}

export function addParameter(p: Project, param: Parameter): Project {
  assertValid(param.id, param.min, param.max, param.default);
  if (p.parameters.some((x) => x.id === param.id)) throw new Error(`参数 id 重复: ${param.id}`);
  return { ...p, parameters: [...p.parameters, param] };
}

export function updateParameter(p: Project, id: string, patch: ParameterPatch): Project {
  const old = p.parameters.find((x) => x.id === id);
  if (!old) throw new Error(`参数不存在: ${id}`);
  const next = { ...old, ...patch };
  assertValid(id, next.min, next.max, next.default);
  return { ...p, parameters: p.parameters.map((x) => (x.id === id ? next : x)) };
}

export function removeParameter(p: Project, id: string): Project {
  return {
    ...p,
    parameters: p.parameters.filter((x) => x.id !== id),
    keyforms: p.keyforms.filter((k) => k.parameterId !== id),
  };
}
