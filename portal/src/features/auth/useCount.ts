import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';

type CountableTable = 'academic_classes' | 'subjects' | 'courses' | 'batches' | 'teacher_profiles' | 'enrollments' | 'study_materials';

/** Row count visible to the signed-in user (Row Level Security decides what that is). */
export function useCount(table: CountableTable, filter?: [string, string | boolean]) {
  return useQuery({
    queryKey: ['count', table, filter],
    queryFn: async () => {
      let q = supabase.from(table).select('*', { count: 'exact', head: true });
      if (filter) q = q.eq(filter[0], filter[1]);
      const { count, error } = await q;
      if (error) throw error;
      return count ?? 0;
    },
    staleTime: 60_000,
  });
}
