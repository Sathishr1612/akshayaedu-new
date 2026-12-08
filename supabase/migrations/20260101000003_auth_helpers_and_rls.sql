-- Akshaya Education: authorization helpers, signup trigger, audit, Row Level Security (part 3 of 4)
--
-- Model
--   * One role per user (user_roles). Only SECURITY DEFINER functions / the service role write it.
--   * Teachers: access derived from teacher_assignments (course, or subject+class rule).
--   * Staff: explicit permission codes in user_permissions (default: none).
--   * Students: access derived from ACTIVE, unexpired enrollments.
--   * Every helper checks profiles.is_active, so a deactivated account loses all data access
--     immediately, even while its JWT is still valid.

-- ---------------------------------------------------------------- helpers
create function public.auth_role() returns public.app_role
language sql stable security definer set search_path = '' as $$
  select ur.role
  from public.user_roles ur join public.profiles p on p.id = ur.user_id
  where ur.user_id = auth.uid() and p.is_active
$$;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.auth_role() = 'admin', false)
$$;

create function public.is_management() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.auth_role() in ('admin','teacher','staff'), false)
$$;

-- admin: always; staff: only explicitly granted codes; others: false
create function public.has_perm(p_code text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case public.auth_role()
    when 'admin' then true
    when 'staff' then exists (
      select 1 from public.user_permissions up
      where up.user_id = auth.uid() and up.permission_code = p_code)
    else false end
$$;

create function public.teaches_course(p_course uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.auth_role() = 'teacher', false) and exists (
    select 1
    from public.teacher_assignments ta
    join public.courses c on c.id = p_course
    where ta.teacher_id = auth.uid()
      and (ta.course_id = c.id
           or (ta.course_id is null and ta.subject_id = c.subject_id and ta.class_id = c.class_id))
  )
$$;

create function public.can_manage_course(p_course uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_admin() or public.teaches_course(p_course)
$$;

create function public.teaches_subject(p_subject uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.auth_role() = 'teacher', false) and exists (
    select 1
    from public.teacher_assignments ta
    left join public.courses c on c.id = ta.course_id
    where ta.teacher_id = auth.uid()
      and (ta.subject_id = p_subject or c.subject_id = p_subject)
  )
$$;

create function public.is_enrolled(p_course uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.auth_role() = 'student', false) and exists (
    select 1 from public.enrollments e
    where e.student_id = auth.uid() and e.course_id = p_course
      and e.status = 'active'
      and (e.valid_until is null or e.valid_until > now())
  )
$$;

-- the caller's batch for a course (null if none / not enrolled)
create function public.my_batch(p_course uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select e.batch_id from public.enrollments e
  where e.student_id = auth.uid() and e.course_id = p_course and e.status = 'active'
$$;

create function public.teacher_sees_student(p_student uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.auth_role() = 'teacher', false) and exists (
    select 1 from public.enrollments e
    where e.student_id = p_student and public.teaches_course(e.course_id))
$$;

create function public.results_visible(p_test uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select t.results_published
        or t.results_visibility = 'immediate'
        or (t.results_visibility = 'after_close' and t.closes_at is not null and now() > t.closes_at)
    from public.tests t where t.id = p_test), false)
$$;

create function public.student_can_access_test(p_test uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.tests t
    where t.id = p_test and t.status = 'published' and t.delivery = 'online'
      and public.is_enrolled(t.course_id)
      and (t.batch_id is null or t.batch_id = public.my_batch(t.course_id))
      and (not t.is_targeted or exists (
            select 1 from public.test_assignments ta
            where ta.test_id = t.id and ta.student_id = auth.uid()))
  )
$$;

-- ---------------------------------------------------------------- signup trigger
-- Every new auth user becomes a *student*. The role is never read from user-supplied
-- metadata. Staff/teacher/admin roles are assigned afterwards by the invite-user Edge
-- Function (service role) or admin_set_user_role().
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_name text;
  v_grade int;
begin
  v_name := left(coalesce(nullif(trim(m->>'full_name'), ''), split_part(new.email, '@', 1)), 120);

  insert into public.profiles (id, email, full_name, phone)
  values (new.id, new.email, v_name,
          case when (m->>'phone') ~ '^[0-9+() -]{7,20}$' then m->>'phone' end);

  insert into public.user_roles (user_id, role) values (new.id, 'student');

  if (m->>'signup_source') = 'web' then
    if (m->>'guardian_consent') is distinct from 'true' then
      raise exception 'Parent/guardian consent is required to register' using errcode = 'check_violation';
    end if;
    v_grade := case when (m->>'grade') ~ '^[0-9]{1,2}$' then (m->>'grade')::int end;
    insert into public.student_profiles
      (user_id, student_code, class_id, academic_year_id, guardian_name, guardian_phone, guardian_consent_at, consent_version)
    values (
      new.id, '',
      (select id from public.academic_classes where grade = v_grade),
      (select id from public.academic_years where is_current),
      left(nullif(trim(m->>'guardian_name'), ''), 120),
      case when (m->>'guardian_phone') ~ '^[0-9+() -]{7,20}$' then m->>'guardian_phone' end,
      now(), 'v1');
  end if;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------- audit trigger
-- Records WHO changed WHAT (column names + status), never the personal values themselves.
create function public.audit_changes() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_new jsonb; v_old jsonb; v_changed text[]; v_id text; v_details jsonb;
begin
  if tg_op = 'DELETE' then
    v_old := to_jsonb(old); v_id := coalesce(v_old->>'id', v_old->>'user_id', v_old->>'key');
    v_details := '{}'::jsonb;
  else
    v_new := to_jsonb(new); v_id := coalesce(v_new->>'id', v_new->>'user_id', v_new->>'key');
    if tg_op = 'UPDATE' then
      v_old := to_jsonb(old);
      select coalesce(array_agg(k), '{}') into v_changed
        from jsonb_object_keys(v_new) k where v_new->k is distinct from v_old->k and k <> 'updated_at';
      if coalesce(array_length(v_changed, 1), 0) = 0 then return new; end if;
    end if;
    v_details := jsonb_strip_nulls(jsonb_build_object(
      'changed', v_changed, 'status', v_new->>'status', 'role', v_new->>'role',
      'is_active', v_new->>'is_active'));
  end if;
  insert into public.audit_logs (actor_id, action, entity, entity_id, details)
  values (auth.uid(), tg_op, tg_table_name, v_id, v_details);
  return coalesce(new, old);
end $$;

create trigger audit_courses      after insert or update or delete on public.courses      for each row execute function public.audit_changes();
create trigger audit_enrollments  after insert or update or delete on public.enrollments  for each row execute function public.audit_changes();
create trigger audit_payments     after insert or update or delete on public.payments     for each row execute function public.audit_changes();
create trigger audit_user_roles   after insert or update or delete on public.user_roles   for each row execute function public.audit_changes();
create trigger audit_profiles     after update or delete on public.profiles               for each row execute function public.audit_changes();
create trigger audit_materials    after insert or update or delete on public.study_materials for each row execute function public.audit_changes();
create trigger audit_tests        after insert or update or delete on public.tests        for each row execute function public.audit_changes();
create trigger audit_settings     after insert or update or delete on public.settings     for each row execute function public.audit_changes();
create trigger audit_assignments  after insert or update or delete on public.teacher_assignments for each row execute function public.audit_changes();
create trigger audit_user_perms   after insert or update or delete on public.user_permissions for each row execute function public.audit_changes();

-- ---------------------------------------------------------------- privileges (defence in depth)
-- Supabase grants ALL on new public tables to anon/authenticated by default; RLS is the gate.
-- We additionally strip privileges that no client should ever have.
revoke all on all tables in schema public from anon;

-- profiles: clients may only change harmless columns on their own row
revoke insert, update, delete on public.profiles from authenticated;
grant update (full_name, phone, avatar_path) on public.profiles to authenticated;

-- tables only ever written by SECURITY DEFINER functions / service role
revoke insert, update, delete on
  public.user_roles, public.payments, public.payment_events, public.enrollments,
  public.audit_logs, public.notifications, public.test_attempts, public.test_answers,
  public.question_answer_keys
from authenticated;
grant update (read_at) on public.notifications to authenticated;
revoke all on public.payment_events from authenticated;

-- students update only guardian contact details on their own row
-- (rows are created by the signup trigger / invite-user function; consent changes only via RPC)
revoke insert, update, delete on public.student_profiles from authenticated;
grant update (guardian_name, guardian_phone, class_id, academic_year_id, archived_at) on public.student_profiles to authenticated;
-- class/year/archive columns are further restricted to admin/staff by student_profiles_guard()

-- anon: only public catalogue views (created in migration 4) and the enquiry RPC.

-- ---------------------------------------------------------------- enable RLS everywhere
alter table public.profiles             enable row level security;
alter table public.user_roles           enable row level security;
alter table public.permissions          enable row level security;
alter table public.user_permissions     enable row level security;
alter table public.academic_years       enable row level security;
alter table public.academic_classes     enable row level security;
alter table public.subjects             enable row level security;
alter table public.student_profiles     enable row level security;
alter table public.teacher_profiles     enable row level security;
alter table public.courses              enable row level security;
alter table public.chapters             enable row level security;
alter table public.topics               enable row level security;
alter table public.batches              enable row level security;
alter table public.teacher_assignments  enable row level security;
alter table public.enrollments          enable row level security;
alter table public.payments             enable row level security;
alter table public.payment_events       enable row level security;
alter table public.study_materials      enable row level security;
alter table public.class_schedules      enable row level security;
alter table public.attendance           enable row level security;
alter table public.questions            enable row level security;
alter table public.question_options     enable row level security;
alter table public.question_answer_keys enable row level security;
alter table public.tests                enable row level security;
alter table public.test_questions       enable row level security;
alter table public.test_assignments     enable row level security;
alter table public.test_attempts        enable row level security;
alter table public.test_answers         enable row level security;
alter table public.offline_marks        enable row level security;
alter table public.revision_assignments enable row level security;
alter table public.enquiries            enable row level security;
alter table public.announcements        enable row level security;
alter table public.notifications        enable row level security;
alter table public.audit_logs           enable row level security;
alter table public.settings             enable row level security;

-- ---------------------------------------------------------------- policies
-- profiles ---------------------------------------------------------------
create policy profiles_select on public.profiles for select to authenticated using (
  id = auth.uid()
  or public.is_admin()
  or (public.has_perm('students.read') and exists (select 1 from public.user_roles r where r.user_id = profiles.id and r.role = 'student'))
  or public.teacher_sees_student(id)
);
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid() and public.auth_role() is not null)
  with check (id = auth.uid());
create policy profiles_update_admin on public.profiles for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy profiles_update_staff_students on public.profiles for update to authenticated
  using (public.has_perm('students.write') and exists (select 1 from public.user_roles r where r.user_id = profiles.id and r.role = 'student'))
  with check (public.has_perm('students.write'));

-- user_roles / permissions ------------------------------------------------
create policy user_roles_select on public.user_roles for select to authenticated using (
  user_id = auth.uid() or public.is_admin()
);
create policy permissions_select on public.permissions for select to authenticated using (true);
create policy user_permissions_select on public.user_permissions for select to authenticated using (
  user_id = auth.uid() or public.is_admin()
);
create policy user_permissions_admin_write on public.user_permissions for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- reference data: readable by any signed-in user, written by admin ---------
create policy academic_years_select   on public.academic_years   for select to authenticated using (true);
create policy academic_years_admin    on public.academic_years   for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy academic_classes_select on public.academic_classes for select to authenticated using (true);
create policy academic_classes_admin  on public.academic_classes for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy subjects_select         on public.subjects         for select to authenticated using (true);
create policy subjects_admin          on public.subjects         for all to authenticated using (public.is_admin()) with check (public.is_admin());
-- anon dropdown data for the public site
create policy academic_classes_anon   on public.academic_classes for select to anon using (is_active);
create policy subjects_anon           on public.subjects         for select to anon using (is_active);
grant select on public.academic_classes, public.subjects to anon;

-- student_profiles --------------------------------------------------------
create policy student_profiles_select on public.student_profiles for select to authenticated using (
  user_id = auth.uid() or public.is_admin() or public.has_perm('students.read')
  or public.teacher_sees_student(user_id)
);
create policy student_profiles_update_own on public.student_profiles for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy student_profiles_update_mgmt on public.student_profiles for update to authenticated
  using (public.is_admin() or public.has_perm('students.write'))
  with check (public.is_admin() or public.has_perm('students.write'));
-- NOTE: the own-row policy plus column grants would let a student change class_id. Prevent it:
create function public.student_profiles_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- applies to direct client writes only; SECURITY DEFINER RPCs run as the table owner
  if current_user = 'authenticated' and not (public.is_admin() or public.has_perm('students.write')) then
    if new.class_id is distinct from old.class_id
       or new.academic_year_id is distinct from old.academic_year_id
       or new.archived_at is distinct from old.archived_at
       or new.student_code is distinct from old.student_code
       or new.guardian_consent_at is distinct from old.guardian_consent_at then
      raise exception 'not allowed to change these fields' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
create trigger trg_student_profiles_guard before update on public.student_profiles
  for each row execute function public.student_profiles_guard();

-- teacher_profiles ----------------------------------------------------------
create policy teacher_profiles_select on public.teacher_profiles for select to authenticated using (
  user_id = auth.uid() or public.is_admin() or public.auth_role() = 'staff'
);
create policy teacher_profiles_admin on public.teacher_profiles for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- courses -------------------------------------------------------------------
-- Anonymous visitors do NOT read this table; they use the public_course_catalog view.
create policy courses_select on public.courses for select to authenticated using (
  public.is_admin()
  or public.auth_role() = 'staff'
  or public.teaches_course(id)
  or (public.auth_role() = 'student' and (status = 'published' or public.is_enrolled(id)))
);
create policy courses_admin_write on public.courses for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- chapters / topics ------------------------------------------------------------
create policy chapters_select on public.chapters for select to authenticated using (
  public.is_admin() or public.auth_role() = 'staff' or public.teaches_course(course_id)
  or public.is_enrolled(course_id)
);
create policy chapters_write on public.chapters for all to authenticated
  using (public.can_manage_course(course_id)) with check (public.can_manage_course(course_id));
create policy topics_select on public.topics for select to authenticated using (
  exists (select 1 from public.chapters c where c.id = topics.chapter_id
          and (public.is_admin() or public.auth_role() = 'staff' or public.teaches_course(c.course_id) or public.is_enrolled(c.course_id)))
);
create policy topics_write on public.topics for all to authenticated
  using (exists (select 1 from public.chapters c where c.id = topics.chapter_id and public.can_manage_course(c.course_id)))
  with check (exists (select 1 from public.chapters c where c.id = topics.chapter_id and public.can_manage_course(c.course_id)));

-- batches ------------------------------------------------------------------------
create policy batches_select on public.batches for select to authenticated using (is_active or public.is_management());
create policy batches_admin  on public.batches for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- teacher_assignments -------------------------------------------------------------
create policy teacher_assignments_select on public.teacher_assignments for select to authenticated using (
  teacher_id = auth.uid() or public.is_admin()
);
create policy teacher_assignments_admin on public.teacher_assignments for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- enrollments (read-only for clients; changes go through RPCs) ----------------------
create policy enrollments_select on public.enrollments for select to authenticated using (
  (student_id = auth.uid() and public.auth_role() is not null) or public.is_admin() or public.has_perm('enrollments.manage')
  or public.has_perm('students.read') or public.teaches_course(course_id)
);

-- payments (read-only for clients) ---------------------------------------------------
create policy payments_select on public.payments for select to authenticated using (
  (student_id = auth.uid() and public.auth_role() is not null) or public.is_admin() or public.has_perm('payments.read')
);
create policy payment_events_admin on public.payment_events for select to authenticated using (public.is_admin());
grant select on public.payment_events to authenticated;

-- study_materials ------------------------------------------------------------------------
create policy materials_select on public.study_materials for select to authenticated using (
  public.is_admin() or public.teaches_course(course_id)
  or (status = 'published' and public.is_enrolled(course_id))
);
create policy materials_insert on public.study_materials for insert to authenticated
  with check (uploaded_by = auth.uid() and public.can_manage_course(course_id));
create policy materials_update on public.study_materials for update to authenticated
  using (public.is_admin() or (uploaded_by = auth.uid() and public.teaches_course(course_id)))
  with check (public.can_manage_course(course_id));
create policy materials_delete on public.study_materials for delete to authenticated
  using (public.is_admin() or (uploaded_by = auth.uid() and public.teaches_course(course_id)));

-- class_schedules ----------------------------------------------------------------------------
create policy schedules_select on public.class_schedules for select to authenticated using (
  public.is_admin() or public.teaches_course(course_id) or public.has_perm('schedules.read')
  or public.has_perm('schedules.write') or public.has_perm('attendance.mark')
  or (public.is_enrolled(course_id) and (batch_id is null or batch_id = public.my_batch(course_id)))
);
create policy schedules_write on public.class_schedules for all to authenticated
  using (public.is_admin() or public.has_perm('schedules.write')
         or (public.teaches_course(course_id) and teacher_id = auth.uid()))
  with check (public.is_admin() or public.has_perm('schedules.write')
         or (public.teaches_course(course_id) and teacher_id = auth.uid()));

-- attendance ------------------------------------------------------------------------------------
create policy attendance_select on public.attendance for select to authenticated using (
  public.is_admin() or public.has_perm('attendance.mark')
  or exists (select 1 from public.enrollments e where e.id = attendance.enrollment_id
             and ((e.student_id = auth.uid() and public.auth_role() is not null) or public.teaches_course(e.course_id)))
);
create policy attendance_write on public.attendance for all to authenticated
  using (public.is_admin() or public.has_perm('attendance.mark')
         or exists (select 1 from public.class_schedules cs where cs.id = attendance.class_schedule_id and public.teaches_course(cs.course_id)))
  with check (marked_by = auth.uid() and (public.is_admin() or public.has_perm('attendance.mark')
         or exists (select 1 from public.class_schedules cs where cs.id = attendance.class_schedule_id and public.teaches_course(cs.course_id))));

-- question bank: management only. Students never read these tables directly; they are
-- served sanitised questions by the exam RPCs. -----------------------------------------------------
create policy questions_select on public.questions for select to authenticated using (
  public.is_admin() or (public.auth_role() = 'teacher' and (created_by = auth.uid() or public.teaches_subject(subject_id)))
);
create policy questions_insert on public.questions for insert to authenticated with check (
  created_by = auth.uid() and (public.is_admin() or public.teaches_subject(subject_id))
);
create policy questions_update on public.questions for update to authenticated
  using (public.is_admin() or (created_by = auth.uid() and public.teaches_subject(subject_id)))
  with check (public.is_admin() or (created_by = auth.uid() and public.teaches_subject(subject_id)));
create policy questions_delete on public.questions for delete to authenticated
  using (public.is_admin() or (created_by = auth.uid() and public.teaches_subject(subject_id)));

create policy question_options_all on public.question_options for all to authenticated
  using (exists (select 1 from public.questions q where q.id = question_options.question_id
        and (public.is_admin() or (q.created_by = auth.uid() and public.teaches_subject(q.subject_id)))))
  with check (exists (select 1 from public.questions q where q.id = question_options.question_id
        and (public.is_admin() or (q.created_by = auth.uid() and public.teaches_subject(q.subject_id)))));
create policy question_options_select_mgmt on public.question_options for select to authenticated
  using (exists (select 1 from public.questions q where q.id = question_options.question_id
        and (public.is_admin() or (public.auth_role() = 'teacher' and public.teaches_subject(q.subject_id)))));

-- answer keys: management only (re-grant write because they are created with the question)
grant insert, update, delete on public.question_answer_keys to authenticated;
create policy answer_keys_select on public.question_answer_keys for select to authenticated using (
  exists (select 1 from public.questions q where q.id = question_answer_keys.question_id
          and (public.is_admin() or (public.auth_role() = 'teacher' and public.teaches_subject(q.subject_id))))
);
create policy answer_keys_write on public.question_answer_keys for all to authenticated
  using (exists (select 1 from public.questions q where q.id = question_answer_keys.question_id
          and (public.is_admin() or (q.created_by = auth.uid() and public.teaches_subject(q.subject_id)))))
  with check (exists (select 1 from public.questions q where q.id = question_answer_keys.question_id
          and (public.is_admin() or (q.created_by = auth.uid() and public.teaches_subject(q.subject_id)))));

-- tests ---------------------------------------------------------------------------------------------------
create policy tests_select on public.tests for select to authenticated using (
  public.is_admin() or public.teaches_course(course_id) or public.student_can_access_test(id)
);
create policy tests_insert on public.tests for insert to authenticated
  with check (public.can_manage_course(course_id) and created_by = auth.uid());
create policy tests_update on public.tests for update to authenticated
  using (public.can_manage_course(course_id)) with check (public.can_manage_course(course_id));
create policy tests_delete on public.tests for delete to authenticated
  using (public.can_manage_course(course_id) and status = 'draft');
create policy test_questions_select on public.test_questions for select to authenticated using (
  exists (select 1 from public.tests t where t.id = test_questions.test_id and (public.is_admin() or public.teaches_course(t.course_id)))
);
create policy test_questions_write on public.test_questions for all to authenticated
  using (exists (select 1 from public.tests t where t.id = test_questions.test_id and public.can_manage_course(t.course_id)))
  with check (exists (select 1 from public.tests t where t.id = test_questions.test_id and public.can_manage_course(t.course_id)));
create policy test_assignments_select on public.test_assignments for select to authenticated using (
  (student_id = auth.uid() and public.auth_role() is not null)
  or exists (select 1 from public.tests t where t.id = test_assignments.test_id and public.can_manage_course(t.course_id))
);
create policy test_assignments_write on public.test_assignments for all to authenticated
  using (exists (select 1 from public.tests t where t.id = test_assignments.test_id and public.can_manage_course(t.course_id)))
  with check (exists (select 1 from public.tests t where t.id = test_assignments.test_id and public.can_manage_course(t.course_id)));

-- attempts & answers: management read only; students use RPCs (so scores/answers stay hidden until published)
create policy test_attempts_mgmt on public.test_attempts for select to authenticated using (
  exists (select 1 from public.tests t where t.id = test_attempts.test_id and public.can_manage_course(t.course_id))
);
create policy test_answers_mgmt on public.test_answers for select to authenticated using (
  exists (select 1 from public.test_attempts a join public.tests t on t.id = a.test_id
          where a.id = test_answers.attempt_id and public.can_manage_course(t.course_id))
);

create policy offline_marks_select on public.offline_marks for select to authenticated using (
  public.is_admin() or exists (select 1 from public.tests t where t.id = offline_marks.test_id and public.teaches_course(t.course_id))
  or (student_id = auth.uid() and public.auth_role() is not null and public.results_visible(test_id))
);
create policy offline_marks_write on public.offline_marks for all to authenticated
  using (exists (select 1 from public.tests t where t.id = offline_marks.test_id and public.can_manage_course(t.course_id)))
  with check (entered_by = auth.uid() and exists (select 1 from public.tests t where t.id = offline_marks.test_id and public.can_manage_course(t.course_id)));

create policy revision_select on public.revision_assignments for select to authenticated using (
  (student_id = auth.uid() and public.auth_role() is not null) or public.is_admin()
  or exists (select 1 from public.study_materials m where m.id = revision_assignments.material_id and public.teaches_course(m.course_id))
);
create policy revision_complete on public.revision_assignments for update to authenticated
  using (student_id = auth.uid()) with check (student_id = auth.uid());
revoke update on public.revision_assignments from authenticated;
grant update (completed_at) on public.revision_assignments to authenticated;

-- enquiries: staff/admin only. Public submissions go through submit_enquiry() ----------------------------------
create policy enquiries_mgmt on public.enquiries for all to authenticated
  using (public.has_perm('enquiries.manage')) with check (public.has_perm('enquiries.manage'));

-- announcements ---------------------------------------------------------------------------------------------------
create policy announcements_select on public.announcements for select to authenticated using (
  public.is_admin()
  or (course_id is not null and public.teaches_course(course_id))
  or (public.auth_role() = 'student' and published_at <= now() and (expires_at is null or expires_at > now())
      and (course_id is null or public.is_enrolled(course_id))
      and (batch_id is null or batch_id = public.my_batch(course_id)))
  or (public.auth_role() = 'staff')
);
create policy announcements_insert on public.announcements for insert to authenticated with check (
  created_by = auth.uid() and (public.is_admin() or (course_id is not null and public.teaches_course(course_id)))
);
create policy announcements_update on public.announcements for update to authenticated
  using (public.is_admin() or (created_by = auth.uid() and course_id is not null and public.teaches_course(course_id)))
  with check (public.is_admin() or (course_id is not null and public.teaches_course(course_id)));
create policy announcements_delete on public.announcements for delete to authenticated
  using (public.is_admin() or (created_by = auth.uid() and course_id is not null and public.teaches_course(course_id)));

-- notifications ----------------------------------------------------------------------------------------------------
create policy notifications_own_select on public.notifications for select to authenticated using (user_id = auth.uid() and public.auth_role() is not null);
create policy notifications_own_update on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- audit logs & settings -----------------------------------------------------------------------------------------------
create policy audit_admin_select on public.audit_logs for select to authenticated using (public.is_admin());
create policy settings_public_read on public.settings for select to anon, authenticated using (is_public);
create policy settings_admin_read  on public.settings for select to authenticated using (public.is_admin());
create policy settings_admin_write on public.settings for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select on public.settings to anon;
