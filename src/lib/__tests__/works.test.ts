import { describe, it, expect } from 'vitest';
// Imported from `works-path` (pure helper) instead of `works` so the test
// doesn't load the `astro:content` virtual module at unit-test time.
import { parseWorkPathSegments } from '../works-path';

describe('parseWorkPathSegments', () => {
  it('parses zh main file under works dir', () => {
    const result = parseWorkPathSegments({
      filePath: 'src/content/works/2026-05-15_fujisan/content.md',
      id: '2026-05-15_fujisan/content',
    });
    expect(result).toEqual({
      dirname: '2026-05-15_fujisan',
      filename: 'content',
    });
  });

  it('parses ja translation file', () => {
    const result = parseWorkPathSegments({
      filePath: 'src/content/works/2026-05-15_fujisan/content.ja.md',
      id: '2026-05-15_fujisan/content.ja',
    });
    expect(result).toEqual({
      dirname: '2026-05-15_fujisan',
      filename: 'content.ja',
    });
  });

  it('returns null for unparseable path', () => {
    const result = parseWorkPathSegments({ filePath: undefined, id: 'broken' });
    expect(result).toBeNull();
  });
});
