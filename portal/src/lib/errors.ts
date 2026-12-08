/** Turns Supabase/Postgres errors into short, safe messages (no SQL or stack details shown to users). */
export function friendlyError(e: unknown, fallback = 'Something went wrong. Please try again.'): string {
  const m = (e as { message?: string })?.message ?? '';
  if (/row-level security|permission denied/i.test(m)) return 'You do not have permission to do that.';
  if (/duplicate key/i.test(m)) return 'That already exists.';
  if (/no_overlap|conflicting key value violates exclusion/i.test(m)) return 'This teacher or batch already has a class at that time.';
  if (/meeting_url/i.test(m)) return 'Use a Google Meet link, like https://meet.google.com/abc-defg-hij';
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Cannot reach the server. Check your connection.';
  // our own RPC messages are deliberately user-readable
  if (m && m.length < 160 && !/relation|column|syntax|violates/i.test(m)) return m;
  return fallback;
}
