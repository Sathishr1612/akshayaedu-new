import { expect, it } from 'vitest';
import { clockSkew, fmtClock, improvementText, secondsLeft } from './rules';

it('countdown follows the server clock, not the device clock', () => {
  const client = 1_000_000;
  const skew = clockSkew(new Date(client + 60_000).toISOString(), client);   // device is 60 s behind the server
  expect(skew).toBe(60_000);
  expect(secondsLeft(new Date(client + 360_000).toISOString(), skew, client)).toBe(300);
  expect(secondsLeft(new Date(client - 1000).toISOString(), 0, client)).toBe(0);
  expect(fmtClock(65)).toBe('01:05');
});
it('never claims improvement without comparable attempts', () => {
  expect(improvementText({ comparable: false, delta: null, attempts: 1 })).toMatch(/Only 1 attempt/);
  expect(improvementText({ comparable: true, delta: 12.5, attempts: 2 })).toMatch(/Up 12.5/);
  expect(improvementText({ comparable: true, delta: -5, attempts: 2 })).toMatch(/Down 5/);
});
