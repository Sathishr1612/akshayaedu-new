import { describe, expect, it } from 'vitest';
import { homeFor, managementNav, visibleNav } from './navigation';

const labels = (role: Parameters<typeof visibleNav>[1], perms: Parameters<typeof visibleNav>[2] = []) =>
  visibleNav(managementNav, role, perms).map((i) => i.label);

describe('role based navigation', () => {
  it('routes roles to the right portal', () => {
    expect(homeFor('student')).toBe('/student');
    for (const r of ['admin', 'teacher', 'staff'] as const) expect(homeFor(r)).toBe('/management');
  });
  it('admin sees everything on the spec list', () => {
    const l = labels('admin');
    for (const x of ['Students', 'Faculty', 'Courses', 'Payments', 'Settings', 'Reports', 'Admission Enquiries']) expect(l).toContain(x);
  });
  it('teacher never sees finance, settings, faculty or enquiries', () => {
    const l = labels('teacher');
    for (const x of ['Payments', 'Settings', 'Faculty', 'Admission Enquiries', 'Reports']) expect(l).not.toContain(x);
    expect(l).toContain('Upload Materials');
  });
  it('staff see only what their permissions allow', () => {
    expect(labels('staff')).toEqual(['Overview', 'My Profile']);
    expect(labels('staff', ['enquiries.manage'])).toContain('Admission Enquiries');
    expect(labels('staff', ['enquiries.manage'])).not.toContain('Payments');
  });
});
