// DEMO ONLY: TypeScript mirror of the SQL grading / performance functions (see supabase/migrations/…_functions.sql).
import { DB, Row, resultsVisible } from './engine';

export const thresholds = (db: DB) => {
  const t = db.settings.find((s) => s.key === 'performance_thresholds')?.value ?? { weak_below: 40, average_below: 70 };
  const minq = Number(db.settings.find((s) => s.key === 'min_questions_for_classification')?.value ?? 5);
  return { weak: Number(t.weak_below), avg: Number(t.average_below), minq };
};

export function gradeAttempt(db: DB, attemptId: string) {
  const a = db.test_attempts.find((x) => x.id === attemptId)!; if (a.status !== 'in_progress') return;
  const t = db.tests.find((x) => x.id === a.test_id)!;
  const tqs = db.test_questions.filter((x) => x.test_id === a.test_id);
  let score = 0, ok = 0, bad = 0;
  for (const ans of db.test_answers.filter((x) => x.attempt_id === attemptId)) {
    const tq = tqs.find((x) => x.question_id === ans.question_id); const key = db.question_answer_keys.find((k) => k.question_id === ans.question_id);
    if (!tq || !key) continue;
    if (!ans.selected_option_id) { ans.is_correct = false; ans.marks_awarded = 0; continue; }
    if (ans.selected_option_id === key.correct_option_id) { ans.is_correct = true; ans.marks_awarded = Number(tq.marks); ok++; }
    else { ans.is_correct = false; ans.marks_awarded = -Math.round(Number(t.negative_marking) * Number(tq.marks) * 100) / 100; bad++; }
    score += ans.marks_awarded;
  }
  const total = tqs.reduce((s, x) => s + Number(x.marks), 0);
  Object.assign(a, { status: 'submitted', submitted_at: new Date(Math.min(Date.now(), new Date(a.expires_at).getTime())).toISOString(), score: Math.round(score * 100) / 100, total_marks: total, correct_count: ok, wrong_count: bad, unattempted_count: tqs.length - ok - bad });
}
export function finalizeExpired(db: DB, student?: string) {
  for (const a of db.test_attempts) if (a.status === 'in_progress' && new Date(a.expires_at).getTime() + 5000 < Date.now() && (!student || a.student_id === student)) gradeAttempt(db, a.id);
}

/** Accuracy per subject / chapter / topic. onlyVisible = student view (published results only). */
export function perf(db: DB, student: string, onlyVisible: boolean, allow: (t: Row) => boolean = () => true): Row[] {
  const th = thresholds(db); const m = new Map<string, Row>();
  const bump = (lvl: string, subject_id: string, chapter_id: string | null, topic_id: string | null, ok: boolean) => {
    const k = `${lvl}|${chapter_id}|${topic_id}|${subject_id}`; const r = m.get(k) ?? { lvl, subject_id, chapter_id, topic_id, total: 0, correct: 0 };
    r.total++; if (ok) r.correct++; m.set(k, r);
  };
  for (const a of db.test_attempts.filter((x) => x.student_id === student && x.status === 'submitted')) {
    const t = db.tests.find((x) => x.id === a.test_id)!;
    if (onlyVisible ? !resultsVisible(t) : !allow(t)) continue;
    for (const tq of db.test_questions.filter((x) => x.test_id === t.id)) {
      const q = db.questions.find((x) => x.id === tq.question_id)!; const ans = db.test_answers.find((x) => x.attempt_id === a.id && x.question_id === q.id); const ok = !!ans?.is_correct;
      bump('subject', q.subject_id, null, null, ok);
      if (q.chapter_id) bump('chapter', q.subject_id, q.chapter_id, null, ok);
      if (q.topic_id) bump('topic', q.subject_id, q.chapter_id, q.topic_id, ok);
    }
  }
  return [...m.values()].map((r) => { const acc = Math.round((1000 * r.correct) / r.total) / 10; return { ...r, accuracy: acc, band: r.total < th.minq ? 'insufficient_data' : acc < th.weak ? 'weak' : acc < th.avg ? 'average' : 'strong' }; });
}

/** Improvement only across comparable tests (same key + total marks + negative marking), >= 2 attempts. */
export function improvement(db: DB, student: string, onlyVisible: boolean, allow: (t: Row) => boolean = () => true): Row[] {
  const g = new Map<string, Row[]>();
  for (const a of db.test_attempts.filter((x) => x.student_id === student && x.status === 'submitted')) {
    const t = db.tests.find((x) => x.id === a.test_id)!; if (!t.comparison_key) continue;
    if (onlyVisible ? !resultsVisible(t) : !allow(t)) continue;
    const k = `${t.comparison_key}|${a.total_marks}|${t.negative_marking}`; g.set(k, [...(g.get(k) ?? []), { ...a, pct: (100 * a.score) / a.total_marks, key: t.comparison_key }]);
  }
  return [...g.values()].map((list) => { list.sort((x, y) => x.started_at.localeCompare(y.started_at)); const f = list[0].pct, l = list[list.length - 1].pct;
    return { comparison_key: list[0].key, total_marks: list[0].total_marks, attempts: list.length, first_pct: Math.round(f * 10) / 10, latest_pct: Math.round(l * 10) / 10, delta: list.length >= 2 ? Math.round((l - f) * 10) / 10 : null, comparable: list.length >= 2 }; });
}
