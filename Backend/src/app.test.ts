import { describe, expect, it } from 'vitest';
import { app } from './app.js';

describe('foundation API', () => {
  it('serves liveness health', async () => {
    expect(
      app._router.stack.some((layer) => layer.route?.path === '/health'),
    ).toBe(true);
  });

  it('returns a consistent not found response', async () => {
    expect(
      app._router.stack.some(
        (layer) => layer.handle.name === 'notFoundHandler',
      ),
    ).toBe(true);
  });
});
