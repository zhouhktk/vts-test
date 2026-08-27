import { describe, it, expect } from 'vitest';
import { APP_NAME, APP_VERSION } from './appInfo';

describe('appInfo', () => {
  it('提供应用名与版本', () => {
    expect(APP_NAME).toBe('Live2D Web Editor');
    expect(APP_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });
});
