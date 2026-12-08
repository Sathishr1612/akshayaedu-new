import { supabase } from '@/lib/supabase';
import { env, isDemo } from '@/lib/env';

export const MAX_BYTES = 25 * 1024 * 1024;
export const ALLOWED: Record<string, { kind: 'pdf' | 'docx' | 'image'; ext: string[] }> = {
  'application/pdf': { kind: 'pdf', ext: ['pdf'] },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': { kind: 'docx', ext: ['docx'] },
  'image/jpeg': { kind: 'image', ext: ['jpg', 'jpeg'] },
  'image/png': { kind: 'image', ext: ['png'] },
};

/** Returns an error message, or null if the file may be uploaded. */
export function validateFile(f: { name: string; size: number; type: string }): string | null {
  const rule = ALLOWED[f.type];
  const ext = f.name.split('.').pop()?.toLowerCase() ?? '';
  if (!rule || !rule.ext.includes(ext)) return 'Only PDF, DOCX, JPG and PNG files are allowed.';
  if (f.size <= 0) return 'The file is empty.';
  if (f.size > MAX_BYTES) return 'The file is larger than 25 MB.';
  return null;
}

/** Storage-safe file name: no path tricks, no odd characters. */
export const safeName = (name: string) =>
  name.normalize('NFKD').replace(/[^\w.\- ]+/g, '').trim().replace(/\s+/g, '-').replace(/\.{2,}/g, '.').slice(-80) || 'file';

export const buildPath = (courseId: string, name: string) => `${courseId}/${crypto.randomUUID()}-${safeName(name)}`;

/** Uploads to the PRIVATE bucket with progress events (supabase-js has none), using the user's own token. */
export async function uploadWithProgress(path: string, file: File, onProgress: (pct: number) => void): Promise<void> {
  if (isDemo) { await (supabase as any).__demoUpload(path, file, onProgress); return; }   // dev-server demo only (dead code in production)
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Please sign in again.');
  await new Promise<void>((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open('POST', `${env.supabaseUrl}/storage/v1/object/course-materials/${path.split('/').map(encodeURIComponent).join('/')}`);
    x.setRequestHeader('Authorization', `Bearer ${token}`);
    x.setRequestHeader('apikey', env.supabaseAnonKey);
    x.setRequestHeader('Content-Type', file.type);
    x.setRequestHeader('x-upsert', 'false');
    x.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    x.onload = () => (x.status >= 200 && x.status < 300 ? resolve() : reject(new Error(x.status === 403 || x.status === 401 ? 'You are not allowed to upload to this course.' : 'Upload failed.')));
    x.onerror = () => reject(new Error('Network error during upload.'));
    x.send(file);
  });
}

/** Short-lived (60 s) signed link; the storage policy decides whether the caller may get one. */
export async function signedUrl(path: string): Promise<string> {
  const { data, error } = await supabase.storage.from('course-materials').createSignedUrl(path, 60);
  if (error || !data) throw new Error('You do not have access to this file.');
  return data.signedUrl;
}
