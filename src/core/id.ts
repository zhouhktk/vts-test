let counter = 0;
export function genId(prefix: string): string {
  counter += 1;
  return `${prefix}-${counter.toString(36)}`;
}
