import { describe, it, expect } from 'vitest';
import { flattenPsdTree, type PsdNodeInfo } from './parse';

function node(name: string, extra: Partial<PsdNodeInfo> = {}): PsdNodeInfo {
  return { name, left: 0, top: 0, width: 0, height: 0, canvas: null, hidden: false, ...extra };
}

describe('flattenPsdTree', () => {
  it('深度优先展开并保持数组顺序（先底后顶）', () => {
    const tree = [node('底'), node('组', { children: [node('A'), node('B')] }), node('顶')];
    expect(flattenPsdTree(tree).map((n) => n.name)).toEqual(['底', 'A', 'B', '顶']);
  });
  it('hidden 节点整体跳过', () => {
    const tree = [node('a'), node('b', { hidden: true }), node('c')];
    expect(flattenPsdTree(tree).map((n) => n.name)).toEqual(['a', 'c']);
  });
  it('hidden 组连带其子节点整体跳过', () => {
    const tree = [node('a'), node('g', { hidden: true, children: [node('x'), node('y')] }), node('b')];
    expect(flattenPsdTree(tree).map((n) => n.name)).toEqual(['a', 'b']);
  });
  it('空组（children: []）不入输出', () => {
    const tree = [node('a'), node('空组', { children: [] }), node('b')];
    expect(flattenPsdTree(tree).map((n) => n.name)).toEqual(['a', 'b']);
  });
});
