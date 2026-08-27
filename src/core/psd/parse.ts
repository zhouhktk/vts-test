import { readPsd } from 'ag-psd';

/** 从 ag-psd 图层树中提取编辑器需要的字段。 */
export interface PsdNodeInfo {
  name: string;
  left: number;
  top: number;
  width: number;
  height: number;
  canvas: HTMLCanvasElement | null; // 组图层无 canvas
  hidden: boolean;
  children?: PsdNodeInfo[];
}

type AgLayer = {
  name?: string; left?: number; top?: number; right?: number; bottom?: number;
  hidden?: boolean; canvas?: HTMLCanvasElement | null; children?: AgLayer[];
};

function toInfo(layer: AgLayer): PsdNodeInfo {
  return {
    name: layer.name ?? '未命名图层',
    left: layer.left ?? 0,
    top: layer.top ?? 0,
    width: Math.max(0, (layer.right ?? 0) - (layer.left ?? 0)),
    height: Math.max(0, (layer.bottom ?? 0) - (layer.top ?? 0)),
    canvas: layer.canvas ?? null,
    hidden: layer.hidden ?? false,
    children: layer.children?.map(toInfo),
  };
}

/** 纯函数：深度优先展开，跳过 hidden 分支。顺序 = PSD 绘制顺序（先底后顶）。 */
export function flattenPsdTree(nodes: PsdNodeInfo[]): PsdNodeInfo[] {
  const out: PsdNodeInfo[] = [];
  const walk = (list: PsdNodeInfo[]): void => {
    for (const n of list) {
      if (n.hidden) continue;
      if (n.children?.length) walk(n.children);
      else out.push(n);
    }
  };
  walk(nodes);
  return out;
}

/** 浏览器侧：读 PSD 文件 → 可见图层列表（含像素 canvas）。 */
export async function importPsd(file: File): Promise<PsdNodeInfo[]> {
  const buffer = await file.arrayBuffer();
  const psd = readPsd(buffer, {
    skipCompositeImageData: true,
    skipThumbnail: true,
    skipLinkedFilesData: true,
  });
  return flattenPsdTree((psd.children ?? []).map(toInfo));
}
