-- Akshaya Education: transactional business logic (part 4 of 5)
-- Everything here is SECURITY DEFINER with an empty search_path. Each function checks the
-- caller itself. Execute grants are set at the end of the file (deny-by-default).

-- ---------------------------------------------------------------- notifications
create function public._notify(p_user uuid, p_type text, p_title text, p_body text default null, p_link text default null)
returns void language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, type, title, body, link) values (p_user, p_type, p_title, p_body, p_link)
$$;

-- ---------------------------------------------------------------- account administration
create function public.set_user_active(p_user uuid, p_active boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  if p_user = auth.uid() then raise exception 'you cannot change your own active status'; end if;
  update public.profiles set is_active = p_active where id = p_user;
  if not found then raise exception 'user not found'; end if;
end $$;

create function public.admin_set_user_role(p_user uuid, p_role public.app_role) returns void
language plpgsql security definer set search_path = '' as $$
declare v_old public.app_role;
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  if p_user = auth.uid() then raise exception 'you cannot change your own role'; end if;
  select role into v_old from public.user_roles where user_id = p_user;
  if not found then raise exception 'user not found'; end if;
  if v_old = 'admin' and p_role <> 'admin' and (select count(*) from public.user_roles where role = 'admin') <= 1 then
    raise exception 'at least one administrator must remain';
  end if;
  update public.user_roles set role = p_role, granted_by = auth.uid() where user_id = p_user;
  if p_role = 'teacher' then
    insert into public.teacher_profiles (user_id, faculty_code) values (p_user, '') on conflict do nothing;
  end if;
end $$;

-- One-time bootstrap: run from the Supabase SQL editor (as the project owner) AFTER creating the
-- first user in Authentication > Users. Refuses to run once any admin exists. Not callable by clients.
create function public.bootstrap_first_admin(p_email text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if exists (select 1 from public.user_roles where role = 'admin') then
    raise exception 'an administrator already exists; use the Management Portal to add more';
  end if;
  select id into v_id from public.profiles where lower(email) = lower(p_email);
  if v_id is null then raise exception 'no such user: create it in Authentication > Users first'; end if;
  update public.user_roles set role = 'admin' where user_id = v_id;
  delete from public.student_profiles where user_id = v_id;
end $$;

-- Student (or their guardian) confirms consent after an admin-created account is activated.
create function public.accept_guardian_consent(p_guardian_name text, p_guardian_phone text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.auth_role() is distinct from 'student' then raise exception 'students only' using errcode = '42501'; end if;
  if coalesce(trim(p_guardian_name), '') = '' or p_guardian_phone !~ '^[0-9+() -]{7,20}$' then
    raise exception 'guardian name and a valid phone number are required';
  end if;
  update public.student_profiles
     set guardian_name = left(trim(p_guardian_name), 120), guardian_phone = p_guardian_phone,
         guardian_consent_at = now(), consent_version = 'v1'
   where user_id = auth.uid();
  if not found then raise exception 'student profile not found'; end if;
end $$;

-- ---------------------------------------------------------------- public enquiry (anon-callable)
create function public.submit_enquiry(
  p_name text, p_phone text, p_email text default null, p_grade int default null,
  p_course text default null, p_subject text default null, p_mode text default null,
  p_batch text default null, p_message text default null, p_website text default null  -- p_website = honeypot
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_mode public.course_mode;
begin
  if coalesce(p_website, '') <> '' then return jsonb_build_object('ok', true); end if;   -- bot: pretend success
  p_name := trim(coalesce(p_name, '')); p_phone := trim(coalesce(p_phone, ''));
  if char_length(p_name) not between 1 and 120 then raise exception 'invalid name'; end if;
  if p_phone !~ '^[0-9+() -]{7,20}$' then raise exception 'invalid phone number'; end if;
  if nullif(trim(p_email), '') is not null and trim(p_email) !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'invalid email'; end if;
  if p_mode in ('online','offline') then v_mode := p_mode::public.course_mode; end if;
  -- abuse limits: per phone and global
  if (select count(*) from public.enquiries where phone = p_phone and created_at > now() - interval '1 hour') >= 3 then
    raise exception 'too many enquiries from this number, please call us instead' using errcode = '54000';
  end if;
  if (select count(*) from public.enquiries where created_at > now() - interval '1 hour') >= 100 then
    raise exception 'enquiries are temporarily unavailable, please call us' using errcode = '54000';
  end if;
  insert into public.enquiries (student_name, phone, email, grade, interested_course, interested_subject,
                                mode_preference, preferred_batch, message)
  values (p_name, p_phone, nullif(trim(p_email), ''),
          case when p_grade between 1 and 12 then p_grade end,
          left(nullif(trim(p_course), ''), 150), left(nullif(trim(p_subject), ''), 100), v_mode,
          left(nullif(trim(p_batch), ''), 100), left(nullif(trim(p_message), ''), 1500));
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- enrollment
create function public._today_ist() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'Asia/Kolkata')::date $$;

create function public._create_enrollment(p_student uuid, p_course uuid, p_batch uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare c public.courses; sp public.student_profiles; e public.enrollments; v_taken int; v_id uuid; v_exists boolean;
begin
  select * into sp from public.student_profiles where user_id = p_student;
  if not found or sp.archived_at is not null then raise exception 'student profile not found'; end if;
  if sp.guardian_consent_at is null then raise exception 'parent/guardian consent is required before enrolling'; end if;

  select * into c from public.courses where id = p_course for share;
  if not found or c.status <> 'published' then raise exception 'course is not available'; end if;
  if (c.enrollment_opens_on is not null and public._today_ist() < c.enrollment_opens_on)
     or (c.enrollment_closes_on is not null and public._today_ist() > c.enrollment_closes_on) then
    raise exception 'enrollment is not open for this course';
  end if;

  if exists (select 1 from public.batches b where b.course_id = p_course and b.is_active) then
    if p_batch is null then raise exception 'please select a batch'; end if;
  end if;
  if p_batch is not null and not exists (select 1 from public.batches b where b.id = p_batch and b.course_id = p_course and b.is_active) then
    raise exception 'invalid batch for this course';
  end if;

  select * into e from public.enrollments where student_id = p_student and course_id = p_course for update;
  v_exists := found;
  if v_exists then
    if e.status = 'active' then raise exception 'already enrolled in this course'; end if;
    if e.status = 'revoked' then raise exception 'this enrollment was revoked; please contact the institute'; end if;
    if e.status = 'pending' then
      update public.enrollments set batch_id = p_batch where id = e.id;
      return e.id;
    end if;
  end if;

  select count(*) into v_taken from public.enrollments
   where course_id = p_course and status in ('pending','active') and student_id <> p_student;
  if c.max_seats is not null and v_taken >= c.max_seats then raise exception 'this course is full'; end if;

  if v_exists then   -- cancelled/expired: re-open as pending
    update public.enrollments set status = 'pending', batch_id = p_batch, valid_from = null, valid_until = null,
           activated_at = null, status_reason = null where id = e.id returning id into v_id;
    return v_id;
  end if;
  insert into public.enrollments (student_id, course_id, batch_id) values (p_student, p_course, p_batch) returning id into v_id;
  return v_id;
end $$;

create function public.request_enrollment(p_course uuid, p_batch uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  if public.auth_role() is distinct from 'student' then raise exception 'students only' using errcode = '42501'; end if;
  return public._create_enrollment(auth.uid(), p_course, p_batch);
end $$;

create function public.admin_create_enrollment(p_student uuid, p_course uuid, p_batch uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  if not (public.is_admin() or public.has_perm('enrollments.manage')) then raise exception 'not allowed' using errcode = '42501'; end if;
  return public._create_enrollment(p_student, p_course, p_batch);
end $$;

create function public._activate_enrollment(p_enrollment uuid, p_by uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.enrollments; c public.courses;
begin
  select * into e from public.enrollments where id = p_enrollment for update;
  select * into c from public.courses where id = e.course_id;
  update public.enrollments set
      status = 'active', valid_from = now(), activated_at = now(), approved_by = p_by, status_reason = null,
      valid_until = case when c.ends_on is not null then ((c.ends_on + 1)::timestamp at time zone 'Asia/Kolkata') end
   where id = p_enrollment;
  perform public._notify(e.student_id, 'enrollment_active', 'Enrollment activated', c.title, '/portal/student/courses');
end $$;

create function public.set_enrollment_status(p_enrollment uuid, p_status public.enrollment_status,
                                             p_valid_until timestamptz default null, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (public.is_admin() or public.has_perm('enrollments.manage')) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_status = 'active' then
    raise exception 'activate an enrollment by recording a payment (approve_offline_payment)';
  end if;
  update public.enrollments set status = p_status, status_reason = left(p_reason, 500),
         valid_until = coalesce(p_valid_until, valid_until) where id = p_enrollment;
  if not found then raise exception 'enrollment not found'; end if;
end $$;

-- ---------------------------------------------------------------- payments
create function public._next_receipt_no() returns text
language sql security definer set search_path = '' as $$
  select 'AKS-' || to_char(now() at time zone 'Asia/Kolkata', 'YYYY') || '-' || lpad(nextval('public.receipt_no_seq')::text, 6, '0')
$$;

-- Admin / authorised staff records money received at the institute, then activates access.
create function public.approve_offline_payment(p_enrollment uuid, p_amount_paise integer,
    p_method public.payment_method, p_reference text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare e public.enrollments; c public.courses; v_pay uuid;
begin
  if not (public.is_admin() or public.has_perm('payments.record')) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_method = 'razorpay' then raise exception 'online payments are confirmed by the payment gateway only'; end if;
  select * into e from public.enrollments where id = p_enrollment for update;
  if not found then raise exception 'enrollment not found'; end if;
  if e.status not in ('pending','expired','cancelled') then raise exception 'enrollment is %, cannot approve', e.status; end if;
  select * into c from public.courses where id = e.course_id;
  if c.fee_paise > 0 then
    if p_amount_paise is null or p_amount_paise <= 0 then raise exception 'amount is required'; end if;
    if p_amount_paise <> c.fee_paise and not public.is_admin() then
      raise exception 'amount must equal the course fee (%)', c.fee_paise;
    end if;
    insert into public.payments (student_id, course_id, enrollment_id, amount_paise, method, status, reference,
                                 recorded_by, captured_at, receipt_no)
    values (e.student_id, e.course_id, e.id, p_amount_paise, p_method, 'captured', left(p_reference, 120),
            auth.uid(), now(), public._next_receipt_no())
    returning id into v_pay;
  end if;
  perform public._activate_enrollment(e.id, auth.uid());
  return v_pay;
end $$;

-- ---- service-role-only: used by the create-payment / verify-payment / payment-webhook Edge Functions
create function public.prepare_online_payment(p_student uuid, p_enrollment uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare e public.enrollments; c public.courses; p public.payments;
begin
  select * into e from public.enrollments where id = p_enrollment and student_id = p_student for update;
  if not found then raise exception 'enrollment not found'; end if;
  if e.status <> 'pending' then raise exception 'enrollment is %, payment not required', e.status; end if;
  select * into c from public.courses where id = e.course_id;
  if c.status <> 'published' then raise exception 'course is not available'; end if;
  if c.fee_paise <= 0 then raise exception 'this course is free; no payment needed'; end if;   -- price ALWAYS comes from the database
  if exists (select 1 from public.payments where enrollment_id = e.id and status = 'captured') then
    raise exception 'already paid';
  end if;
  select * into p from public.payments
   where enrollment_id = e.id and status in ('created','pending') and amount_paise = c.fee_paise
   order by created_at desc limit 1;
  if not found then
    insert into public.payments (student_id, course_id, enrollment_id, amount_paise, method, status)
    values (e.student_id, e.course_id, e.id, c.fee_paise, 'razorpay', 'created') returning * into p;
  end if;
  return jsonb_build_object('payment_id', p.id, 'amount_paise', p.amount_paise, 'currency', p.currency,
                            'course_title', c.title, 'razorpay_order_id', p.razorpay_order_id);
end $$;

create function public.attach_gateway_order(p_payment uuid, p_order_id text) returns void
language sql security definer set search_path = '' as $$
  update public.payments set razorpay_order_id = p_order_id, status = 'pending'
   where id = p_payment and razorpay_order_id is null and status = 'created'
$$;

-- Idempotent. Called only after the Edge Function has verified the Razorpay signature
-- (checkout) or webhook signature, and fetched the payment from Razorpay's API.
create function public.capture_payment(p_order_id text, p_gateway_payment_id text, p_amount_paise integer,
    p_currency text, p_event_id text, p_event_type text, p_payload jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.payments; v_new int;
begin
  select * into p from public.payments where razorpay_order_id = p_order_id for update;
  if not found then raise exception 'unknown order'; end if;

  insert into public.payment_events (payment_id, provider, event_id, event_type, payload)
  values (p.id, 'razorpay', p_event_id, p_event_type, coalesce(p_payload, '{}'::jsonb))
  on conflict (provider, event_id) do nothing;
  get diagnostics v_new = row_count;

  if p.status = 'captured' then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;
  if p_amount_paise is distinct from p.amount_paise or upper(coalesce(p_currency, '')) <> p.currency then
    update public.payments set status = 'failed', failure_reason = 'amount_or_currency_mismatch' where id = p.id;
    return jsonb_build_object('ok', false, 'reason', 'amount_or_currency_mismatch');
  end if;

  update public.payments set status = 'captured', razorpay_payment_id = p_gateway_payment_id,
         captured_at = now(), failure_reason = null, receipt_no = coalesce(receipt_no, public._next_receipt_no())
   where id = p.id;
  perform public._activate_enrollment(p.enrollment_id, null);
  perform public._notify(p.student_id, 'payment_confirmed', 'Payment confirmed', null, '/portal/student/payments');
  return jsonb_build_object('ok', true, 'duplicate', false);
end $$;

create function public.mark_payment_failed(p_order_id text, p_reason text, p_event_id text, p_payload jsonb default '{}'::jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.payments;
begin
  select * into p from public.payments where razorpay_order_id = p_order_id for update;
  if not found then return; end if;
  insert into public.payment_events (payment_id, provider, event_id, event_type, payload)
  values (p.id, 'razorpay', p_event_id, 'payment.failed', coalesce(p_payload, '{}'::jsonb))
  on conflict (provider, event_id) do nothing;
  if p.status in ('created','pending') then
    update public.payments set status = 'failed', failure_reason = left(p_reason, 200) where id = p.id;
  end if;
end $$;

-- ---------------------------------------------------------------- tests: totals, publish rules, notifications
create function public.tests_recompute_total() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_test uuid := coalesce(new.test_id, old.test_id);
begin
  update public.tests t set total_marks = coalesce((select sum(marks) from public.test_questions where test_id = v_test), 0)
   where t.id = v_test and t.delivery = 'online';
  return null;
end $$;
create trigger trg_test_questions_total after insert or update or delete on public.test_questions
  for each row execute function public.tests_recompute_total();

create function public.test_questions_lock() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_test uuid := coalesce(new.test_id, old.test_id);
begin
  if exists (select 1 from public.test_attempts where test_id = v_test) then
    raise exception 'questions cannot change after students have started this test; create a retest instead';
  end if;
  return coalesce(new, old);
end $$;
create trigger trg_test_questions_lock before insert or update or delete on public.test_questions
  for each row execute function public.test_questions_lock();

create function public.tests_publish_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    if new.delivery = 'online' then
      if tg_op = 'INSERT' or not exists (select 1 from public.test_questions where test_id = new.id) then
        raise exception 'add at least one question before publishing';
      end if;
      -- every question must have an answer key
      if exists (select 1 from public.test_questions tq left join public.question_answer_keys k on k.question_id = tq.question_id
                 where tq.test_id = new.id and k.question_id is null) then
        raise exception 'every question needs a correct answer before publishing';
      end if;
    end if;
    if new.passing_marks > new.total_marks then raise exception 'passing marks cannot exceed total marks'; end if;
  end if;
  return new;
end $$;
create trigger trg_tests_publish_guard before insert or update on public.tests
  for each row execute function public.tests_publish_guard();

create function public.tests_notify_published() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'published' and new.delivery = 'online' and old.status is distinct from 'published' and new.kind <> 'practice' then
    insert into public.notifications (user_id, type, title, body, link)
    select e.student_id, 'test_published', 'New test: ' || new.title, null, '/portal/student/tests'
      from public.enrollments e
     where e.course_id = new.course_id and e.status = 'active'
       and (new.batch_id is null or e.batch_id = new.batch_id)
       and (not new.is_targeted or exists (select 1 from public.test_assignments a where a.test_id = new.id and a.student_id = e.student_id));
  end if;
  return new;
end $$;
create trigger trg_tests_notify after update on public.tests
  for each row execute function public.tests_notify_published();

create function public.materials_notify_published() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    insert into public.notifications (user_id, type, title, body, link)
    select e.student_id, 'material_uploaded', 'New study material: ' || new.title, null, '/portal/student/materials'
      from public.enrollments e where e.course_id = new.course_id and e.status = 'active';
  end if;
  return new;
end $$;
create trigger trg_materials_notify after insert or update on public.study_materials
  for each row execute function public.materials_notify_published();

create function public.announcements_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (user_id, type, title, body, link)
  select distinct s.user_id, 'announcement', new.title, left(new.body, 200), '/portal/student/announcements'
    from public.student_profiles s
    left join public.enrollments e on e.student_id = s.user_id and e.status = 'active' and e.course_id = new.course_id
   where s.archived_at is null
     and (new.course_id is null or (e.id is not null and (new.batch_id is null or e.batch_id = new.batch_id)));
  return new;
end $$;
create trigger trg_announcements_notify after insert on public.announcements
  for each row execute function public.announcements_notify();

-- ---------------------------------------------------------------- online examination (server-side)
create function public._grade_attempt(p_attempt uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  a public.test_attempts; v_neg numeric; v_total numeric; v_qs int; v_score numeric; v_ok int; v_bad int;
begin
  select * into a from public.test_attempts where id = p_attempt for update;
  if a.status <> 'in_progress' then return; end if;
  select negative_marking into v_neg from public.tests where id = a.test_id;

  update public.test_answers ans set
    is_correct = (ans.selected_option_id is not null and ans.selected_option_id = k.correct_option_id),
    marks_awarded = case
      when ans.selected_option_id is null then 0
      when ans.selected_option_id = k.correct_option_id then tq.marks
      else -round(v_neg * tq.marks, 2) end
  from public.test_questions tq, public.question_answer_keys k
  where ans.attempt_id = p_attempt and tq.test_id = a.test_id
    and tq.question_id = ans.question_id and k.question_id = ans.question_id;

  select count(*), coalesce(sum(marks), 0) into v_qs, v_total from public.test_questions where test_id = a.test_id;
  select coalesce(sum(marks_awarded), 0),
         count(*) filter (where is_correct),
         count(*) filter (where selected_option_id is not null and not coalesce(is_correct, false))
    into v_score, v_ok, v_bad from public.test_answers where attempt_id = p_attempt;

  update public.test_attempts set status = 'submitted', submitted_at = least(now(), expires_at),
         score = v_score, total_marks = v_total, correct_count = v_ok, wrong_count = v_bad,
         unattempted_count = v_qs - v_ok - v_bad
   where id = p_attempt;
end $$;

-- Grades any of this student's attempts whose time ran out (called lazily; also safe to cron).
create function public._finalize_expired(p_student uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select id from public.test_attempts
            where status = 'in_progress' and expires_at + interval '5 seconds' < now()
              and (p_student is null or student_id = p_student) loop
    perform public._grade_attempt(r.id);
  end loop;
end $$;

create function public.start_attempt(p_test uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare t public.tests; a public.test_attempts; v_no int; v_exp timestamptz;
begin
  if public.auth_role() is distinct from 'student' then raise exception 'students only' using errcode = '42501'; end if;
  perform public._finalize_expired(auth.uid());
  if not public.student_can_access_test(p_test) then raise exception 'this test is not available to you' using errcode = '42501'; end if;
  select * into t from public.tests where id = p_test;
  if t.opens_at is not null and now() < t.opens_at then raise exception 'this test has not opened yet'; end if;
  if t.closes_at is not null and now() > t.closes_at then raise exception 'this test has closed'; end if;

  select * into a from public.test_attempts where test_id = p_test and student_id = auth.uid() and status = 'in_progress';
  if found then
    return jsonb_build_object('attempt_id', a.id, 'expires_at', a.expires_at, 'server_now', now(), 'resumed', true);
  end if;
  select count(*) into v_no from public.test_attempts where test_id = p_test and student_id = auth.uid();
  if v_no >= t.max_attempts then raise exception 'attempt limit reached'; end if;

  v_exp := least(now() + make_interval(mins => t.duration_minutes), coalesce(t.closes_at, 'infinity'::timestamptz));
  insert into public.test_attempts (test_id, student_id, attempt_no, expires_at)
  values (p_test, auth.uid(), v_no + 1, v_exp) returning * into a;
  return jsonb_build_object('attempt_id', a.id, 'expires_at', a.expires_at, 'server_now', now(), 'resumed', false);
end $$;

create function public.get_attempt_paper(p_attempt uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.test_attempts; t public.tests; v_q jsonb;
begin
  select * into a from public.test_attempts where id = p_attempt and student_id = auth.uid();
  if not found then raise exception 'attempt not found' using errcode = '42501'; end if;
  if a.status <> 'in_progress' then return jsonb_build_object('expired', false, 'submitted', true); end if;
  if now() > a.expires_at + interval '5 seconds' then
    perform public._grade_attempt(a.id);
    return jsonb_build_object('expired', true, 'submitted', true);
  end if;
  select * into t from public.tests where id = a.test_id;
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', q.id, 'body', q.body, 'marks', tq.marks, 'selected_option_id', ans.selected_option_id,
           'options', (select jsonb_agg(jsonb_build_object('id', o.id, 'body', o.body) order by o.position)
                         from public.question_options o where o.question_id = q.id))
         order by tq.position, q.id), '[]'::jsonb)
    into v_q
    from public.test_questions tq
    join public.questions q on q.id = tq.question_id
    left join public.test_answers ans on ans.attempt_id = a.id and ans.question_id = q.id
   where tq.test_id = a.test_id;
  return jsonb_build_object('expired', false, 'submitted', false, 'attempt_id', a.id, 'title', t.title,
         'expires_at', a.expires_at, 'server_now', now(), 'negative_marking', t.negative_marking, 'questions', v_q);
end $$;

create function public.save_answer(p_attempt uuid, p_question uuid, p_option uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.test_attempts;
begin
  select * into a from public.test_attempts where id = p_attempt and student_id = auth.uid() for update;
  if not found then raise exception 'attempt not found' using errcode = '42501'; end if;
  if a.status <> 'in_progress' then return jsonb_build_object('saved', false, 'expired', true); end if;
  if now() > a.expires_at + interval '5 seconds' then
    perform public._grade_attempt(a.id);
    return jsonb_build_object('saved', false, 'expired', true);
  end if;
  if not exists (select 1 from public.test_questions where test_id = a.test_id and question_id = p_question) then
    raise exception 'question is not part of this test';
  end if;
  if p_option is not null and not exists (select 1 from public.question_options where id = p_option and question_id = p_question) then
    raise exception 'invalid option';
  end if;
  insert into public.test_answers (attempt_id, question_id, selected_option_id)
  values (p_attempt, p_question, p_option)
  on conflict (attempt_id, question_id) do update set selected_option_id = excluded.selected_option_id, answered_at = now();
  return jsonb_build_object('saved', true, 'expired', false);
end $$;

create function public.submit_attempt(p_attempt uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.test_attempts;
begin
  select * into a from public.test_attempts where id = p_attempt and student_id = auth.uid() for update;
  if not found then raise exception 'attempt not found' using errcode = '42501'; end if;
  perform public._grade_attempt(p_attempt);      -- no-op if already graded (idempotent)
  select * into a from public.test_attempts where id = p_attempt;
  return jsonb_build_object('status', a.status, 'results_visible', public.results_visible(a.test_id));
end $$;

create function public.get_attempt_result(p_attempt uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.test_attempts; t public.tests; v_q jsonb;
begin
  select * into a from public.test_attempts where id = p_attempt and student_id = auth.uid();
  if not found then raise exception 'attempt not found' using errcode = '42501'; end if;
  if a.status <> 'submitted' then raise exception 'this attempt has not been submitted'; end if;
  if not public.results_visible(a.test_id) then raise exception 'results have not been published yet'; end if;
  select * into t from public.tests where id = a.test_id;
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', q.id, 'body', q.body, 'marks', tq.marks,
           'selected_option_id', ans.selected_option_id, 'correct_option_id', k.correct_option_id,
           'is_correct', coalesce(ans.is_correct, false), 'marks_awarded', coalesce(ans.marks_awarded, 0),
           'explanation', k.explanation,
           'options', (select jsonb_agg(jsonb_build_object('id', o.id, 'body', o.body) order by o.position)
                         from public.question_options o where o.question_id = q.id))
         order by tq.position, q.id), '[]'::jsonb)
    into v_q
    from public.test_questions tq
    join public.questions q on q.id = tq.question_id
    join public.question_answer_keys k on k.question_id = q.id
    left join public.test_answers ans on ans.attempt_id = a.id and ans.question_id = q.id
   where tq.test_id = a.test_id;
  return jsonb_build_object('attempt_id', a.id, 'title', t.title, 'score', a.score, 'total_marks', a.total_marks,
         'passing_marks', t.passing_marks, 'passed', a.score >= t.passing_marks,
         'correct', a.correct_count, 'wrong', a.wrong_count, 'unattempted', a.unattempted_count,
         'submitted_at', a.submitted_at, 'questions', v_q);
end $$;

-- A student's attempts. Scores stay NULL until results are published for that test.
create function public.my_attempts(p_test uuid default null)
returns table (attempt_id uuid, test_id uuid, test_title text, attempt_no int, status public.attempt_status,
               started_at timestamptz, submitted_at timestamptz, results_visible boolean,
               score numeric, total_marks numeric)
language plpgsql security definer set search_path = '' as $$
begin
  if public.auth_role() is distinct from 'student' then raise exception 'students only' using errcode = '42501'; end if;
  perform public._finalize_expired(auth.uid());
  return query
    select a.id, a.test_id, t.title, a.attempt_no, a.status, a.started_at, a.submitted_at,
           public.results_visible(a.test_id),
           case when public.results_visible(a.test_id) then a.score end,
           case when public.results_visible(a.test_id) then a.total_marks end
      from public.test_attempts a join public.tests t on t.id = a.test_id
     where a.student_id = auth.uid() and (p_test is null or a.test_id = p_test)
     order by a.started_at desc;
end $$;

-- ---------------------------------------------------------------- performance (rule-based, no AI)
-- Accuracy = correct answers / questions presented (unanswered counts as not correct), grouped by
-- subject / chapter / topic, over submitted attempts. Bands come from settings.performance_thresholds.
-- Anything below settings.min_questions_for_classification questions is 'insufficient_data'.
create function public._perf(p_student uuid, p_only_visible boolean)
returns table (lvl text, subject_id uuid, chapter_id uuid, topic_id uuid, total bigint, correct bigint, accuracy numeric, band text)
language sql stable security definer set search_path = '' as $$
  with th as (
    select coalesce((select (value->>'weak_below')::numeric from public.settings where key = 'performance_thresholds'), 40) as weak,
           coalesce((select (value->>'average_below')::numeric from public.settings where key = 'performance_thresholds'), 70) as avg,
           coalesce((select (value #>> '{}')::int from public.settings where key = 'min_questions_for_classification'), 5) as minq
  ), base as (
    select q.subject_id, q.chapter_id, q.topic_id, coalesce(ans.is_correct, false) as ok
      from public.test_attempts a
      join public.tests t on t.id = a.test_id
      join public.test_questions tq on tq.test_id = a.test_id
      join public.questions q on q.id = tq.question_id
      left join public.test_answers ans on ans.attempt_id = a.id and ans.question_id = tq.question_id
     where a.student_id = p_student and a.status = 'submitted'
       and ((p_only_visible and public.results_visible(t.id))
         or (not p_only_visible and public.can_manage_course(t.course_id)))
  ), agg as (
    select 'subject'::text as lvl, subject_id, null::uuid as chapter_id, null::uuid as topic_id,
           count(*) as total, count(*) filter (where ok) as correct from base group by subject_id
    union all
    select 'chapter', subject_id, chapter_id, null::uuid, count(*), count(*) filter (where ok)
      from base where chapter_id is not null group by subject_id, chapter_id
    union all
    select 'topic', subject_id, chapter_id, topic_id, count(*), count(*) filter (where ok)
      from base where topic_id is not null group by subject_id, chapter_id, topic_id
  )
  select agg.lvl, agg.subject_id, agg.chapter_id, agg.topic_id, agg.total, agg.correct,
         round(100.0 * agg.correct / agg.total, 1),
         case when agg.total < th.minq then 'insufficient_data'
              when 100.0 * agg.correct / agg.total < th.weak then 'weak'
              when 100.0 * agg.correct / agg.total < th.avg then 'average'
              else 'strong' end
    from agg cross join th
$$;

create function public.get_performance(p_student uuid default null)
returns table (lvl text, subject_id uuid, chapter_id uuid, topic_id uuid, total bigint, correct bigint, accuracy numeric, band text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_student is null or p_student = auth.uid() then
    if public.auth_role() is distinct from 'student' then raise exception 'students only' using errcode = '42501'; end if;
    return query select * from public._perf(auth.uid(), true);
  elsif public.is_admin() or public.teacher_sees_student(p_student) then
    return query select * from public._perf(p_student, false);
  else
    raise exception 'not allowed' using errcode = '42501';
  end if;
end $$;

-- Improvement is reported only across comparable tests: same comparison_key AND same total marks
-- AND same negative-marking rule, with at least two submitted attempts.
create function public.get_improvement(p_student uuid default null)
returns table (comparison_key text, total_marks numeric, attempts int, first_pct numeric, latest_pct numeric,
               delta numeric, comparable boolean)
language plpgsql stable security definer set search_path = '' as $$
declare v_self boolean := (p_student is null or p_student = auth.uid());
begin
  if v_self then
    if public.auth_role() is distinct from 'student' then raise exception 'students only' using errcode = '42501'; end if;
    p_student := auth.uid();
  elsif not (public.is_admin() or public.teacher_sees_student(p_student)) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
    with att as (
      select t.comparison_key as ck, a.total_marks as tm, t.negative_marking as nm, a.started_at,
             100.0 * a.score / nullif(a.total_marks, 0) as pct
        from public.test_attempts a join public.tests t on t.id = a.test_id
       where a.student_id = p_student and a.status = 'submitted' and t.comparison_key is not null
         and ((v_self and public.results_visible(t.id)) or (not v_self and public.can_manage_course(t.course_id)))
    ), g as (
      select ck, tm, nm, count(*)::int as n,
             (array_agg(pct order by started_at))[1] as f,
             (array_agg(pct order by started_at desc))[1] as l
        from att group by ck, tm, nm
    )
    select g.ck, g.tm, g.n, round(g.f, 1), round(g.l, 1),
           case when g.n >= 2 then round(g.l - g.f, 1) end, g.n >= 2
      from g order by g.ck;
end $$;

create function public.get_my_recommendations() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if public.auth_role() is distinct from 'student' then raise exception 'students only' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'level', w.lvl, 'subject', s.name, 'chapter', ch.title, 'topic', tp.title,
      'topic_id', w.topic_id, 'chapter_id', w.chapter_id, 'accuracy', w.accuracy,
      'materials', coalesce((
        select jsonb_agg(jsonb_build_object('id', m.id, 'title', m.title, 'category', m.category, 'course_id', m.course_id))
          from public.study_materials m
         where m.status = 'published' and public.is_enrolled(m.course_id)
           and ((w.lvl = 'topic' and m.topic_id = w.topic_id)
             or (w.lvl = 'chapter' and m.chapter_id = w.chapter_id and m.topic_id is null))), '[]'::jsonb),
      'practice_questions_available', (
        select count(*) from public.questions q
         where q.is_active and ((w.lvl = 'topic' and q.topic_id = w.topic_id) or (w.lvl = 'chapter' and q.chapter_id = w.chapter_id)))
    ) order by w.accuracy)
    from public._perf(auth.uid(), true) w
    join public.subjects s on s.id = w.subject_id
    left join public.chapters ch on ch.id = w.chapter_id
    left join public.topics tp on tp.id = w.topic_id
    where w.band = 'weak' and w.lvl in ('topic','chapter')
  ), '[]'::jsonb);
end $$;

-- A practice test drawn from the question bank for the student's weak topics.
create function public.generate_practice_test(p_course uuid, p_topic_ids uuid[], p_count int default 10) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_test uuid; v_ids uuid[]; v_n int;
begin
  if public.auth_role() is distinct from 'student' then raise exception 'students only' using errcode = '42501'; end if;
  if not public.is_enrolled(p_course) then raise exception 'you are not enrolled in this course' using errcode = '42501'; end if;
  if p_count not between 1 and 30 then raise exception 'choose between 1 and 30 questions'; end if;
  if coalesce(array_length(p_topic_ids, 1), 0) = 0 then raise exception 'select at least one topic'; end if;
  if (select count(*) from public.tests where created_by = auth.uid() and kind = 'practice' and created_at > now() - interval '1 day') >= 10 then
    raise exception 'daily practice test limit reached';
  end if;

  select array_agg(id) into v_ids from (
    select q.id from public.questions q
      join public.topics tp on tp.id = q.topic_id
      join public.chapters ch on ch.id = tp.chapter_id
     where q.is_active and q.topic_id = any(p_topic_ids) and ch.course_id = p_course
       and exists (select 1 from public.question_answer_keys k where k.question_id = q.id)
     order by random() limit p_count) x;
  v_n := coalesce(array_length(v_ids, 1), 0);
  if v_n = 0 then raise exception 'no practice questions are available for these topics yet'; end if;

  insert into public.tests (course_id, title, kind, delivery, duration_minutes, max_attempts, results_visibility,
                            status, is_targeted, created_by)
  values (p_course, 'Practice test ' || to_char(now() at time zone 'Asia/Kolkata', 'DD Mon HH24:MI'), 'practice', 'online',
          ceil(v_n * 1.5)::int, 3, 'immediate', 'draft', true, auth.uid())
  returning id into v_test;
  insert into public.test_questions (test_id, question_id, position, marks)
    select v_test, q.id, row_number() over (), q.default_marks from public.questions q where q.id = any(v_ids);
  insert into public.test_assignments (test_id, student_id, assigned_by) values (v_test, auth.uid(), auth.uid());
  update public.tests set status = 'published' where id = v_test;
  return v_test;
end $$;

-- Teacher/admin: clone a test (same questions and marks => comparable) for chosen students.
create function public.create_retest(p_source uuid, p_students uuid[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare s public.tests; v_new uuid;
begin
  select * into s from public.tests where id = p_source;
  if not found or not public.can_manage_course(s.course_id) then raise exception 'not allowed' using errcode = '42501'; end if;
  if s.delivery <> 'online' then raise exception 'only online tests can be re-assigned'; end if;
  if coalesce(array_length(p_students, 1), 0) = 0 then raise exception 'select at least one student'; end if;
  if exists (select 1 from unnest(p_students) u(id) where not exists (
        select 1 from public.enrollments e where e.student_id = u.id and e.course_id = s.course_id and e.status = 'active')) then
    raise exception 'all selected students must have an active enrollment in this course';
  end if;
  if s.comparison_key is null then
    update public.tests set comparison_key = 'test-' || s.id where id = s.id;
    s.comparison_key := 'test-' || s.id;
  end if;
  insert into public.tests (course_id, batch_id, chapter_id, topic_id, parent_test_id, title, description, kind, delivery,
        duration_minutes, passing_marks, negative_marking, max_attempts, results_visibility, status, is_targeted,
        comparison_key, created_by)
  values (s.course_id, s.batch_id, s.chapter_id, s.topic_id, s.id, 'Retest: ' || s.title, s.description, 'retest', 'online',
        s.duration_minutes, s.passing_marks, s.negative_marking, 1, s.results_visibility, 'draft', true,
        s.comparison_key, auth.uid())
  returning id into v_new;
  insert into public.test_questions (test_id, question_id, position, marks)
    select v_new, question_id, position, marks from public.test_questions where test_id = s.id;
  insert into public.test_assignments (test_id, student_id, assigned_by)
    select v_new, u, auth.uid() from unnest(p_students) u;
  update public.tests set status = 'published' where id = v_new;
  return v_new;
end $$;

create function public.assign_revision(p_student uuid, p_material uuid, p_topic uuid default null, p_note text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare m public.study_materials; v_id uuid;
begin
  select * into m from public.study_materials where id = p_material;
  if not found or not public.can_manage_course(m.course_id) then raise exception 'not allowed' using errcode = '42501'; end if;
  if not exists (select 1 from public.enrollments e where e.student_id = p_student and e.course_id = m.course_id and e.status = 'active') then
    raise exception 'student is not actively enrolled in this course';
  end if;
  insert into public.revision_assignments (student_id, material_id, topic_id, note, assigned_by)
  values (p_student, p_material, p_topic, left(p_note, 500), auth.uid()) returning id into v_id;
  perform public._notify(p_student, 'revision_assigned', 'Revision assigned: ' || m.title, left(p_note, 200), '/portal/student/materials');
  return v_id;
end $$;

-- ---------------------------------------------------------------- execute privileges: deny by default
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;

-- helpers used inside RLS policies / by the signed-in app
grant execute on function
  public.auth_role(), public.is_admin(), public.is_management(), public.has_perm(text),
  public.teaches_course(uuid), public.can_manage_course(uuid), public.teaches_subject(uuid),
  public.is_enrolled(uuid), public.my_batch(uuid), public.teacher_sees_student(uuid),
  public.results_visible(uuid), public.student_can_access_test(uuid), public.try_uuid(text)
to authenticated;

-- RPCs for signed-in users (each re-checks the caller's role internally)
grant execute on function
  public.set_user_active(uuid, boolean), public.admin_set_user_role(uuid, public.app_role),
  public.accept_guardian_consent(text, text),
  public.request_enrollment(uuid, uuid), public.admin_create_enrollment(uuid, uuid, uuid),
  public.set_enrollment_status(uuid, public.enrollment_status, timestamptz, text),
  public.approve_offline_payment(uuid, integer, public.payment_method, text),
  public.start_attempt(uuid), public.get_attempt_paper(uuid), public.save_answer(uuid, uuid, uuid),
  public.submit_attempt(uuid), public.get_attempt_result(uuid), public.my_attempts(uuid),
  public.get_performance(uuid), public.get_improvement(uuid), public.get_my_recommendations(),
  public.generate_practice_test(uuid, uuid[], int), public.create_retest(uuid, uuid[]),
  public.assign_revision(uuid, uuid, uuid, text)
to authenticated;

-- public website
grant execute on function
  public.submit_enquiry(text, text, text, int, text, text, text, text, text, text)
to anon, authenticated;

-- service role only (Edge Functions). bootstrap_first_admin: run from the SQL editor as owner.
grant execute on function
  public.prepare_online_payment(uuid, uuid), public.attach_gateway_order(uuid, text),
  public.capture_payment(text, text, integer, text, text, text, jsonb),
  public.mark_payment_failed(text, text, text, jsonb), public._finalize_expired(uuid),
  public.bootstrap_first_admin(text)
to service_role;
