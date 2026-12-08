-- Akshaya Education: public catalogue views, private storage, reference data (part 5 of 5)

-- ---------------------------------------------------------------- public catalogue
-- The public website never touches base tables. These views (owner-executed) expose ONLY
-- approved columns of PUBLISHED courses: no drafts, no student data, no material files.
create view public.public_course_catalog with (security_invoker = false) as
select
  c.id, c.code, c.slug, c.title, c.description, c.thumbnail_path,
  ac.grade, ac.name as class_name, s.name as subject_name, c.board, c.mode,
  c.fee_paise, c.duration_text, c.starts_on, c.ends_on, c.schedule_summary, c.venue,
  c.enrollment_opens_on, c.enrollment_closes_on,
  ((c.enrollment_opens_on is null or c.enrollment_opens_on <= (now() at time zone 'Asia/Kolkata')::date)
   and (c.enrollment_closes_on is null or c.enrollment_closes_on >= (now() at time zone 'Asia/Kolkata')::date)) as enrollment_open,
  case when c.max_seats is null then null
       else greatest(c.max_seats - (select count(*) from public.enrollments e
                                    where e.course_id = c.id and e.status in ('pending','active')), 0)::int end as seats_left
from public.courses c
join public.academic_classes ac on ac.id = c.class_id
left join public.subjects s on s.id = c.subject_id
where c.status = 'published';

create view public.public_course_batches with (security_invoker = false) as
select b.id, b.course_id, b.name, b.timings
from public.batches b join public.courses c on c.id = b.course_id
where b.is_active and c.status = 'published';

create view public.public_course_syllabus with (security_invoker = false) as
select ch.course_id, ch.id as chapter_id, ch.title, ch.position,
       coalesce((select jsonb_agg(t.title order by t.position) from public.topics t where t.chapter_id = ch.id), '[]'::jsonb) as topics
from public.chapters ch join public.courses c on c.id = ch.course_id
where c.status = 'published';

create view public.public_course_faculty with (security_invoker = false) as
select distinct c.id as course_id, p.full_name, tp.bio
from public.courses c
join public.teacher_assignments ta
  on ta.course_id = c.id or (ta.course_id is null and ta.subject_id = c.subject_id and ta.class_id = c.class_id)
join public.teacher_profiles tp on tp.user_id = ta.teacher_id
join public.profiles p on p.id = tp.user_id
where c.status = 'published' and tp.show_publicly and tp.archived_at is null and p.is_active;

grant select on public.public_course_catalog, public.public_course_batches,
                public.public_course_syllabus, public.public_course_faculty to anon, authenticated;

-- teacher names for signed-in students (course cards, class lists); no contact details
create view public.teacher_directory with (security_invoker = false) as
select tp.user_id, p.full_name, tp.faculty_code
from public.teacher_profiles tp join public.profiles p on p.id = tp.user_id
where p.is_active and tp.archived_at is null and public.auth_role() is not null;
grant select on public.teacher_directory to authenticated;

-- ---------------------------------------------------------------- storage (Supabase only)
do $storage$
begin
  if to_regclass('storage.objects') is null then
    raise notice 'storage schema not found; skipping bucket setup';
    return;
  end if;

  -- Private bucket for study materials: 25 MB cap, PDF/DOCX/JPG/PNG only.
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('course-materials', 'course-materials', false, 26214400,
          array['application/pdf',
                'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                'image/jpeg', 'image/png'])
  on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
                                 allowed_mime_types = excluded.allowed_mime_types;

  -- Public bucket for course thumbnails (public marketing images only): 2 MB cap.
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('course-thumbnails', 'course-thumbnails', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
  on conflict (id) do update set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
end
$storage$;

-- Object path convention for materials:  <course_id>/<random>-<sanitised-file-name>
-- Authorisation is derived from the first path segment (the course).
do $policies$
begin
  if to_regclass('storage.objects') is null then return; end if;

  execute $p$create policy "materials read" on storage.objects for select to authenticated using (
    bucket_id = 'course-materials' and (
      public.is_admin()
      or public.teaches_course(public.try_uuid((storage.foldername(name))[1]))
      or exists (select 1 from public.study_materials m
                 where m.storage_path = storage.objects.name and m.status = 'published' and public.is_enrolled(m.course_id))
    ))$p$;

  execute $p$create policy "materials upload" on storage.objects for insert to authenticated with check (
    bucket_id = 'course-materials'
    and public.can_manage_course(public.try_uuid((storage.foldername(name))[1])))$p$;

  execute $p$create policy "materials update" on storage.objects for update to authenticated
    using (bucket_id = 'course-materials' and public.can_manage_course(public.try_uuid((storage.foldername(name))[1])))
    with check (bucket_id = 'course-materials' and public.can_manage_course(public.try_uuid((storage.foldername(name))[1])))$p$;

  execute $p$create policy "materials delete" on storage.objects for delete to authenticated using (
    bucket_id = 'course-materials' and public.can_manage_course(public.try_uuid((storage.foldername(name))[1])))$p$;

  execute $p$create policy "thumbnails admin write" on storage.objects for all to authenticated
    using (bucket_id = 'course-thumbnails' and public.is_admin())
    with check (bucket_id = 'course-thumbnails' and public.is_admin())$p$;
end
$policies$;

-- ---------------------------------------------------------------- reference data
insert into public.permissions (code, description) values
  ('students.read',      'View student records'),
  ('students.write',     'Register and update student records'),
  ('enquiries.manage',   'View and manage admission enquiries'),
  ('enrollments.manage', 'Create enrollments, change enrollment status'),
  ('payments.read',      'View payment records'),
  ('payments.record',    'Record offline payments and approve offline enrollments'),
  ('attendance.mark',    'Mark and view attendance for all courses'),
  ('schedules.read',     'View all class schedules'),
  ('schedules.write',    'Create and edit class schedules'),
  ('reports.view',       'View reports')
on conflict do nothing;

insert into public.academic_classes (grade, name) values
  (6,'Class 6'),(7,'Class 7'),(8,'Class 8'),(9,'Class 9'),(10,'Class 10'),
  (11,'Class 11 (PU-I)'),(12,'Class 12 (PU-II)')
on conflict (grade) do nothing;

insert into public.subjects (name) values
  ('Mathematics'),('Physics'),('Chemistry'),('Biology'),('English'),('Hindi'),('Computer Science'),('Sanskrit')
on conflict do nothing;

insert into public.academic_years (label, starts_on, ends_on, is_current)
values ('2026-27', '2026-06-01', '2027-03-31', true)
on conflict (label) do nothing;

insert into public.settings (key, value, is_public) values
  ('institute',  '{"name":"Akshaya Educational Foundation","email":"contact@akshayaedu.com","phone":"+919620100322","timezone":"Asia/Kolkata"}', true),
  ('whatsapp_number', '"919620100322"', true),
  ('performance_thresholds', '{"weak_below":40,"average_below":70}', false),
  ('min_questions_for_classification', '5', false),
  ('upload_limits', '{"max_file_mb":25,"allowed":["pdf","docx","jpg","png"]}', false)
on conflict (key) do nothing;
