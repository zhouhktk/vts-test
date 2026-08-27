import { describe, it, expect } from 'vitest';
import { editorStore } from './store';
import { emptyProject } from '../core/types';

describe('editorStore', () => {
  it('importProject 重置工程并清空历史', () => {
    const p = emptyProject('导入');
    editorStore.getState().importProject(p);
    expect(editorStore.getState().project.name).toBe('导入');
    expect(editorStore.getState().undo()).toBe(false);
  });
  it('drag 提交走 base 编辑（无参数时），undo 可回退', () => {
    const p = emptyProject('t');
    p.meshes = [{
      id: 'm1', name: 'm', textureIndex: 0,
      vertices: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }],
      uvs: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }],
      indices: [0, 1, 2, 0, 2, 3], renderOrder: 0, opacity: 1,
    }];
    editorStore.getState().importProject(p);
    const s = editorStore.getState();
    s.beginDrag('m1', 0, { x: 0, y: 0 }, { x: 0, y: 0 });
    editorStore.getState().updateDrag({ x: 5, y: 5 });
    editorStore.getState().endDrag();
    expect(editorStore.getState().project.meshes[0]!.vertices[0]).toEqual({ x: 5, y: 5 });
    expect(editorStore.getState().undo()).toBe(true);
    expect(editorStore.getState().project.meshes[0]!.vertices[0]).toEqual({ x: 0, y: 0 });
  });
});
