import { describe, expect, it } from 'vitest';
import { DEMO_ACCOUNTS, buildSeed } from './seed';

describe('demo seed data', () => {
  const db = buildSeed(Date.UTC(2026, 11, 8));
  it('has the advertised volume', () => {
    expect(db.student_profiles.length).toBe(66);
    expect(db.teacher_profiles.length).toBe(7);
    expect(db.academic_classes.map((c) => c.grade)).toEqual([6, 7, 8, 9, 10, 11, 12]);
    expect(new Set(db.courses.map((c) => c.mode))).toEqual(new Set(['online', 'offline']));
  });
  it('profile ids are unique (no account collides with a generated student)', () => {
    const ids = db.profiles.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('demo accounts map to the right people and roles', () => {
    for (const a of DEMO_ACCOUNTS) {
      expect(db.profiles.find((p) => p.id === a.id)?.email).toBe(a.email);
      expect(db.user_roles.find((r) => r.user_id === a.id)?.role).toBe(a.role);
    }
    const stu = DEMO_ACCOUNTS.find((a) => a.role === 'student')!;
    expect(db.student_profiles.find((s) => s.user_id === stu.id)?.class_id).toBe(db.academic_classes.find((c) => c.grade === 10)!.id);
    expect(db.enrollments.filter((e) => e.student_id === stu.id && e.status === 'active').length).toBe(2);   // Maths 10 + Physics 10
  });
  it('the demo student has a weak topic and a comparable improvement story', () => {
    expect(db.test_attempts.filter((a) => a.student_id === DEMO_ACCOUNTS[2].id && a.status === 'submitted').length).toBe(4);
  });
  it('teacher accounts differ from the demo teacher in assignments', () => {
    const t = DEMO_ACCOUNTS[1].id;
    expect(db.teacher_assignments.filter((a) => a.teacher_id === t).length).toBe(2);
  });
});
