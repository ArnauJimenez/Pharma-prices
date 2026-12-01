import { describe, expect, it } from 'vitest';

import { normalizeRecordTitle } from '../recordValidation';

describe('normalizeRecordTitle', () => {
  it('trims whitespace around a title', () => {
    expect(normalizeRecordTitle('  Project note  ')).toBe('Project note');
  });

  it('rejects an empty title', () => {
    expect(() => normalizeRecordTitle('   ')).toThrow('A title is required.');
  });
});
