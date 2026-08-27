import { describe, it, expect } from 'vitest';
import { HistoryStack } from './history';
import { emptyProject } from './types';

describe('HistoryStack', () => {
  it('push/undo/redo 序列', () => {
    const h = new HistoryStack();
    const a = emptyProject('a');
    const b = emptyProject('b');
    const c = emptyProject('c');
    h.push({ label: 'a→b', before: a, after: b });
    h.push({ label: 'b→c', before: b, after: c });
    expect(h.undo()).toEqual({ label: 'b→c', before: b, after: c });
    expect(h.undo()).toEqual({ label: 'a→b', before: a, after: b });
    expect(h.undo()).toBeNull();
    expect(h.redo()).toEqual({ label: 'a→b', before: a, after: b });
    expect(h.redo()).toEqual({ label: 'b→c', before: b, after: c });
    expect(h.redo()).toBeNull();
  });
  it('新操作清空 redo 栈，且上限 100 条', () => {
    const h = new HistoryStack();
    h.push({ label: 'x', before: emptyProject('1'), after: emptyProject('2') });
    h.undo();
    h.push({ label: 'y', before: emptyProject('2'), after: emptyProject('3') });
    expect(h.redo()).toBeNull();
    for (let i = 0; i < 120; i++) {
      h.push({ label: `${i}`, before: emptyProject('a'), after: emptyProject('b') });
    }
    let n = 0;
    while (h.undo() !== null) n++;
    expect(n).toBe(100);
  });
});
