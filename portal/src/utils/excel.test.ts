import { expect, it } from 'vitest';
import { safeCell } from './excel';

it('neutralises formula injection but keeps normal values', () => {
  for (const bad of ['=SUM(A1)', '+1+1', '-2+3', '@cmd', '\tx', '\rx']) expect(String(safeCell(bad))).toBe(`'${bad}`);
  expect(safeCell('Asha')).toBe('Asha'); expect(safeCell(5)).toBe(5); expect(safeCell(null)).toBeNull();
});
