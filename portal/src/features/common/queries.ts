import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';

export interface ClassRow { id: string; grade: number; name: string; is_active: boolean }
export interface SubjectRow { id: string; name: string; is_active: boolean }
export interface CourseLite { id: string; title: string; code: string; mode: 'online' | 'offline'; status: string; fee_paise: number; class_id: string; subject_id: string | null }

const run = async <T,>(p: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T> => {
  const { data, error } = await p; if (error) throw new Error(error.message); return data as T;
};

export const useClasses = () => useQuery({ queryKey: ['classes'], queryFn: () => run<ClassRow[]>(supabase.from('academic_classes').select('*').order('grade')), staleTime: 300_000 });
export const useSubjects = () => useQuery({ queryKey: ['subjects'], queryFn: () => run<SubjectRow[]>(supabase.from('subjects').select('*').order('name')), staleTime: 300_000 });
export const useYears = () => useQuery({ queryKey: ['years'], queryFn: () => run<{ id: string; label: string; is_current: boolean }[]>(supabase.from('academic_years').select('id,label,is_current').order('label', { ascending: false })), staleTime: 300_000 });
export const useCoursesLite = () => useQuery({ queryKey: ['courses-lite'], queryFn: () => run<CourseLite[]>(supabase.from('courses').select('id,title,code,mode,status,fee_paise,class_id,subject_id').neq('status', 'archived').order('title')) });
export { run };
