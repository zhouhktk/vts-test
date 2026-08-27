import type { Project } from './types';

export interface HistoryEntry {
  label: string;
  before: Project;
  after: Project;
}

/** 快照式命令栈：每条 = (before, after) 工程快照对。语义即 Command 模式（快照粒度）。 */
export class HistoryStack {
  private entries: HistoryEntry[] = [];
  private redoEntries: HistoryEntry[] = [];

  push(e: HistoryEntry): void {
    this.entries.push(e);
    if (this.entries.length > 100) this.entries.shift();
    this.redoEntries = [];
  }

  undo(): HistoryEntry | null {
    const e = this.entries.pop() ?? null;
    if (e) this.redoEntries.push(e);
    return e;
  }

  redo(): HistoryEntry | null {
    const e = this.redoEntries.pop() ?? null;
    if (e) this.entries.push(e);
    return e;
  }

  clear(): void { this.entries = []; this.redoEntries = []; }
}
