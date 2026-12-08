import { expect, it } from 'vitest';
import { buildPath, safeName, validateFile } from './upload';

it('accepts only allowed types within the size limit', () => {
  expect(validateFile({ name: 'a.pdf', size: 1000, type: 'application/pdf' })).toBeNull();
  expect(validateFile({ name: 'a.exe', size: 1000, type: 'application/pdf' })).not.toBeNull();     // extension mismatch
  expect(validateFile({ name: 'a.pdf', size: 1000, type: 'text/html' })).not.toBeNull();
  expect(validateFile({ name: 'a.pdf', size: 26 * 1024 * 1024, type: 'application/pdf' })).not.toBeNull();
  expect(validateFile({ name: 'a.pdf', size: 0, type: 'application/pdf' })).not.toBeNull();
});
it('sanitises names and always prefixes the course folder', () => {
  expect(safeName('../../etc/passwd')).not.toContain('/');
  expect(safeName('Chapter 1 – Light (notes).pdf')).toBe('Chapter-1-Light-notes.pdf');
  expect(buildPath('11111111-1111-1111-1111-111111111111', 'x.pdf').startsWith('11111111-1111-1111-1111-111111111111/')).toBe(true);
});
