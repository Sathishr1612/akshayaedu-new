import { expect, it } from 'vitest';
import { validatePassword } from './password';

it('rejects weak passwords and accepts a strong one', () => {
  expect(validatePassword('short1')).not.toBeNull();
  expect(validatePassword('longlonglong')).not.toBeNull();
  expect(validatePassword('1234567890')).not.toBeNull();
  expect(validatePassword('Akshaya2026ok')).toBeNull();
});
