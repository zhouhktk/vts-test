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

  it('零位移点击不入历史', () => {
    const p = emptyProject('t');
    p.meshes = [{ id: 'm1', name: 'm', textureIndex: 0, vertices: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }], uvs: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }], indices: [0, 1, 2, 0, 2, 3], renderOrder: 0, opacity: 1 }];
    editorStore.getState().importProject(p);
    editorStore.getState().beginDrag('m1', 0, { x: 0, y: 0 }, { x: 3, y: 4 });
    editorStore.getState().updateDrag({ x: 3, y: 4 }); // 无位移
    editorStore.getState().endDrag();
    expect(editorStore.getState().undo()).toBe(false);
  });

  it('paramValues 缺失条目视为默认（T9 动态加参不误判）', () => {
    const p = emptyProject('t');
    p.parameters = [{ id: 'A', name: 'a', min: 0, max: 1, default: 0 }];
    p.meshes = [{ id: 'm1', name: 'm', textureIndex: 0, vertices: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }], uvs: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }], indices: [0, 1, 2, 0, 2, 3], renderOrder: 0, opacity: 1 }];
    editorStore.getState().importProject(p);
    // 模拟 T9：工程新增参数 B，paramValues 尚无 B 的条目
    editorStore.setState({ project: { ...p, parameters: [...p.parameters, { id: 'B', name: 'b', min: 0, max: 1, default: 0 }] } });
    editorStore.getState().setParamValue('A', 1);
    editorStore.getState().beginDrag('m1', 0, { x: 0, y: 0 }, { x: 0, y: 0 });
    editorStore.getState().updateDrag({ x: 2, y: 0 });
    expect(() => editorStore.getState().endDrag()).not.toThrow();
    const k = editorStore.getState().project.keyforms;
    expect(k).toHaveLength(1);
    expect(k[0]!.parameterId).toBe('A');
    expect(k[0]!.value).toBe(1);
    expect(k[0]!.vertexOffsets[0]).toEqual({ x: 2, y: 0 });
  });

  it('addParameterAction 播种 paramValues 且重复 id 抛错', () => {
    editorStore.getState().importProject(emptyProject('t'));
    editorStore.getState().addParameterAction({ id: 'P1', name: 'p1', min: 0, max: 1, default: 1 });
    const s = editorStore.getState();
    expect(s.project.parameters.map((x) => x.id)).toEqual(['P1']);
    expect(s.paramValues['P1']).toBe(1);
    expect(() => editorStore.getState().addParameterAction({ id: 'P1', name: 'dup', min: 0, max: 1, default: 1 })).toThrow();
  });

  it('keyform 提交对齐当前顶点数（短 offsets 扩展）', () => {
    const p = emptyProject('t');
    p.parameters = [{ id: 'A', name: 'a', min: 0, max: 1, default: 0 }];
    const mesh = { id: 'm1', name: 'm', textureIndex: 0, vertices: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }], uvs: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }], indices: [0, 1, 2, 0, 2, 3], renderOrder: 0, opacity: 1 };
    p.meshes = [mesh];
    editorStore.getState().importProject(p);
    // 既有 keyform 只有 2 个 offsets（模拟 addVertex 后不同步），编辑 vi=3
    editorStore.setState({
      project: { ...p, keyforms: [{ meshId: 'm1', parameterId: 'A', value: 1, vertexOffsets: [{ x: 0, y: 0 }, { x: 1, y: 0 }], opacity: 1 }] },
    });
    editorStore.getState().setParamValue('A', 1);
    editorStore.getState().beginDrag('m1', 3, { x: 0, y: 10 }, { x: 0, y: 0 });
    editorStore.getState().updateDrag({ x: 5, y: 0 });
    editorStore.getState().endDrag();
    const k = editorStore.getState().project.keyforms;
    expect(k).toHaveLength(1);
    expect(k[0]!.vertexOffsets).toHaveLength(4);
    expect(k[0]!.vertexOffsets[3]).toEqual({ x: 5, y: 0 }); // finalPos(5,10) - vertex(0,10)
    expect(k[0]!.vertexOffsets[1]).toEqual({ x: 1, y: 0 }); // 既有 offset 保留
  });

  it('网格已被其它参数驱动时拒绝录制第二参数（M2 提交端约束）', () => {
    const p = emptyProject('t');
    p.parameters = [
      { id: 'P', name: 'p', min: 0, max: 1, default: 0 },
      { id: 'Q', name: 'q', min: 0, max: 1, default: 0 },
    ];
    p.meshes = [{ id: 'm1', name: 'm', textureIndex: 0, vertices: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }], uvs: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }], indices: [0, 1, 2, 0, 2, 3], renderOrder: 0, opacity: 1 }];
    p.keyforms = [{ meshId: 'm1', parameterId: 'P', value: 1, vertexOffsets: [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }], opacity: 1 }];
    editorStore.getState().importProject(p);
    editorStore.getState().setParamValue('Q', 1); // Q 非默认（P 保持默认）
    editorStore.getState().beginDrag('m1', 0, { x: 0, y: 0 }, { x: 0, y: 0 });
    editorStore.getState().updateDrag({ x: 3, y: 0 });
    expect(() => editorStore.getState().endDrag()).toThrow(/M2/);
    expect(editorStore.getState().drag).toBeNull(); // 抛错路径已清拖拽态
  });
});
