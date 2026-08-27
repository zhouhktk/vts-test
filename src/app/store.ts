import { createStore } from 'zustand/vanilla';
import { useStore } from 'zustand';
import { HistoryStack } from '../core/history';
import { moveVertex } from '../core/mesh/meshOps';
import { evaluateProject, allAtDefault } from '../core/engine/evaluate';
import { upsertKeyform } from '../core/keyforms/keyformOps';
import { addParameter } from '../core/params/paramOps';
import { emptyProject, type Parameter, type Project, type Vec2 } from '../core/types';

export interface DragState {
  meshId: string;
  vi: number;
  origin: Vec2;     // 拖拽起点的顶点位置（含求值结果）
  startWorld: Vec2; // 拖拽起点的世界坐标
  world: Vec2;      // 当前世界坐标
}

/** 拖拽提交位置 = 起点 + 世界位移（store 提交与 App 实时 overlay 共用）。 */
export function dragFinalPos(drag: DragState): Vec2 {
  return { x: drag.origin.x + drag.world.x - drag.startWorld.x, y: drag.origin.y + drag.world.y - drag.startWorld.y };
}

export interface EditorState {
  project: Project;
  paramValues: Record<string, number>;
  selectedMeshId: string | null;
  drag: DragState | null;
  history: HistoryStack;
  importProject(p: Project): void;
  addParameterAction(param: Parameter): void;
  setParamValue(id: string, v: number): void;
  selectMesh(id: string | null): void;
  beginDrag(meshId: string, vi: number, origin: Vec2, startWorld: Vec2): void;
  updateDrag(world: Vec2): void;
  cancelDrag(): void;
  endDrag(): void;
  undo(): boolean;
  redo(): boolean;
}

export const editorStore = createStore<EditorState>((set, get) => ({
  project: emptyProject('未命名'),
  paramValues: {},
  selectedMeshId: null,
  drag: null,
  history: new HistoryStack(),

  importProject: (p) => set({
    project: p,
    paramValues: Object.fromEntries(p.parameters.map((x) => [x.id, x.default])),
    selectedMeshId: p.meshes[0]?.id ?? null,
    drag: null,
    history: new HistoryStack(),
  }),

  addParameterAction: (param) => set((s) => ({
    project: addParameter(s.project, param),
    paramValues: { ...s.paramValues, [param.id]: param.default },
  })),

  setParamValue: (id, v) => set((s) => ({ paramValues: { ...s.paramValues, [id]: v } })),
  selectMesh: (id) => set({ selectedMeshId: id }),

  beginDrag: (meshId, vi, origin, startWorld) => set({ drag: { meshId, vi, origin, startWorld, world: startWorld } }),
  updateDrag: (world) => set((s) => (s.drag ? { drag: { ...s.drag, world } } : {})),
  cancelDrag: () => set({ drag: null }),

  endDrag: () => {
    const { drag, project, paramValues } = get();
    if (!drag) return;
    const finalPos = dragFinalPos(drag);
    const delta = { x: finalPos.x - drag.origin.x, y: finalPos.y - drag.origin.y };
    if (delta.x === 0 && delta.y === 0) { set({ drag: null }); return; } // 点击无位移：不入历史
    try {
      let after: Project;
      if (allAtDefault(project, paramValues)) {
        // 无参数/全默认：编辑基准形态
        after = moveVertex(project, drag.meshId, drag.vi, delta);
      } else {
        // 存在非默认参数：把当前形态记录为该参数当前值的关键形（M2 规则）
        after = commitAsKeyform(project, paramValues, drag.meshId, drag.vi, finalPos);
      }
      get().history.push({ label: '移动顶点', before: project, after });
      set({ project: after });
    } finally {
      set({ drag: null }); // 异常路径也必须清拖拽态
    }
  },

  undo: () => {
    const e = get().history.undo();
    if (!e) return false;
    set({ project: e.before, drag: null });
    return true;
  },
  redo: () => {
    const e = get().history.redo();
    if (!e) return false;
    set({ project: e.after, drag: null });
    return true;
  },
}));

/** M2 规则：唯一非默认参数驱动；在既有 keyform 基础上覆盖单顶点。 */
function commitAsKeyform(
  project: Project,
  paramValues: Record<string, number>,
  meshId: string,
  vi: number,
  finalPos: Vec2,
): Project {
  const driven = project.parameters.filter((p) => (paramValues[p.id] ?? p.default) !== p.default);
  if (driven.length !== 1) {
    throw new Error('M2 约束：同时只允许一个非默认参数（多参数组合属 M4+）');
  }
  const param = driven[0]!;
  const otherDriver = project.keyforms.find((k) => k.meshId === meshId && k.parameterId !== param.id);
  if (otherDriver) {
    throw new Error(`M2 约束：网格已被参数 ${otherDriver.parameterId} 驱动，不能再用参数 ${param.id} 录制关键形`);
  }
  const mesh = project.meshes.find((m) => m.id === meshId)!;
  const existing = project.keyforms.find(
    (k) => k.meshId === meshId && k.parameterId === param.id && k.value === paramValues[param.id]!,
  );
  const base = mesh.vertices.map((_, i) => existing?.vertexOffsets[i] ?? { x: 0, y: 0 });
  const offsets = base.map((o, i) => (i === vi ? {
    x: finalPos.x - mesh.vertices[vi]!.x, y: finalPos.y - mesh.vertices[vi]!.y,
  } : o));
  return upsertKeyform(project, meshId, param.id, paramValues[param.id]!, offsets, 1);
}

// React 绑定
export function useEditor<T>(selector: (s: EditorState) => T): T {
  return useStore(editorStore, selector);
}

// 消除未用告警（T10 前引用占位）
void evaluateProject;
