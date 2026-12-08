-- Akshaya Education: core schema (part 1 of 4)
-- Enums, identity, academic structure, courses, enrollments, payments.
-- All money is stored as integer paise. All timestamps are timestamptz (UTC);
-- the UI renders them in Asia/Kolkata.

create extension if not exists btree_gist;

-- ---------------------------------------------------------------- enums
create type public.app_role           as enum ('admin','teacher','staff','student');
create type public.course_mode        as enum ('online','offline');
create type public.course_status      as enum ('draft','published','unpublished','archived');
create type public.enrollment_status  as enum ('pending','active','expired','cancelled','revoked');
create type public.payment_status     as enum ('created','pending','captured','failed','refunded');
create type public.payment_method     as enum ('razorpay','cash','bank_transfer','upi_offline','other');
create type public.attendance_status  as enum ('present','absent','late');
create type public.enquiry_status     as enum ('new','contacted','interested','enrolled','closed');
create type public.publication_status as enum ('draft','published');
create type public.material_category  as enum ('notes','question_paper','assignment','resource');
create type public.material_kind      as enum ('pdf','docx','image','link');
create type public.class_status       as enum ('scheduled','completed','cancelled');
create type public.difficulty_level   as enum ('easy','medium','hard');
create type public.test_kind          as enum ('exam','practice','retest');
create type public.test_delivery      as enum ('online','offline');
create type public.test_status        as enum ('draft','published','archived');
create type public.results_visibility as enum ('immediate','after_close','manual');
create type public.attempt_status     as enum ('in_progress','submitted');

-- ---------------------------------------------------------------- utilities
create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create function public.try_uuid(p text) returns uuid
language plpgsql immutable set search_path = '' as $$
begin
  return p::uuid;
exception when others then
  return null;
end $$;

create sequence public.student_code_seq start 1;
create sequence public.faculty_code_seq start 1;
create sequence public.receipt_no_seq   start 1;

-- ---------------------------------------------------------------- identity
-- profiles.id mirrors auth.users.id. Deleting an auth user is blocked while
-- academic/financial history exists: deactivate instead (is_active = false).
create table public.profiles (
  id          uuid primary key references auth.users(id) on delete restrict,
  email       text not null,
  full_name   text not null check (char_length(full_name) between 1 and 120),
  phone       text check (phone is null or phone ~ '^[0-9+() -]{7,20}$'),
  avatar_path text,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index profiles_email_key on public.profiles (lower(email));
create trigger trg_profiles_updated before update on public.profiles
  for each row execute function public.set_updated_at();

-- One role per user. Written only by SECURITY DEFINER functions / service role.
create table public.user_roles (
  user_id    uuid primary key references public.profiles(id) on delete restrict,
  role       public.app_role not null default 'student',
  granted_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);
create index user_roles_role_idx on public.user_roles (role);

-- Catalogue of permission codes, and per-user grants (used for staff).
create table public.permissions (
  code        text primary key,
  description text not null
);
create table public.user_permissions (
  user_id         uuid not null references public.profiles(id) on delete cascade,
  permission_code text not null references public.permissions(code) on delete cascade,
  granted_by      uuid references public.profiles(id),
  created_at      timestamptz not null default now(),
  primary key (user_id, permission_code)
);

-- ---------------------------------------------------------------- academic structure
create table public.academic_years (
  id         uuid primary key default gen_random_uuid(),
  label      text not null unique,            -- e.g. 2026-27
  starts_on  date not null,
  ends_on    date not null,
  is_current boolean not null default false,
  created_at timestamptz not null default now(),
  check (ends_on > starts_on)
);
create unique index academic_years_one_current on public.academic_years (is_current) where is_current;

-- Grades 6-12 are seeded. The existing website also lists PU-I/II (= grades 11/12).
create table public.academic_classes (
  id         uuid primary key default gen_random_uuid(),
  grade      smallint not null unique check (grade between 1 and 12),
  name       text not null,
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.subjects (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index subjects_name_key on public.subjects (lower(name));

create table public.student_profiles (
  user_id             uuid primary key references public.profiles(id) on delete restrict,
  student_code        text not null unique,
  class_id            uuid references public.academic_classes(id),
  academic_year_id    uuid references public.academic_years(id),
  guardian_name       text check (guardian_name is null or char_length(guardian_name) <= 120),
  guardian_phone      text check (guardian_phone is null or guardian_phone ~ '^[0-9+() -]{7,20}$'),
  guardian_consent_at timestamptz,            -- required before any enrollment
  consent_version     text,
  archived_at         timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index student_profiles_class_idx on public.student_profiles (class_id);
create trigger trg_student_profiles_updated before update on public.student_profiles
  for each row execute function public.set_updated_at();

create function public.assign_student_code() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.student_code is null or new.student_code = '' then
    new.student_code := 'STU-' || lpad(nextval('public.student_code_seq')::text, 5, '0');
  end if;
  return new;
end $$;
create trigger trg_student_code before insert on public.student_profiles
  for each row execute function public.assign_student_code();

create table public.teacher_profiles (
  user_id        uuid primary key references public.profiles(id) on delete restrict,
  faculty_code   text not null unique,
  bio            text check (bio is null or char_length(bio) <= 1000),
  show_publicly  boolean not null default false,   -- appear on public course pages
  archived_at    timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create trigger trg_teacher_profiles_updated before update on public.teacher_profiles
  for each row execute function public.set_updated_at();

create function public.assign_faculty_code() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.faculty_code is null or new.faculty_code = '' then
    new.faculty_code := 'FAC-' || lpad(nextval('public.faculty_code_seq')::text, 4, '0');
  end if;
  return new;
end $$;
create trigger trg_faculty_code before insert on public.teacher_profiles
  for each row execute function public.assign_faculty_code();

-- ---------------------------------------------------------------- courses
create table public.courses (
  id                    uuid primary key default gen_random_uuid(),
  code                  text not null unique,
  slug                  text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title                 text not null check (char_length(title) between 3 and 150),
  description           text check (description is null or char_length(description) <= 4000),
  thumbnail_path        text,
  class_id              uuid not null references public.academic_classes(id),
  subject_id            uuid references public.subjects(id),   -- null = multi-subject programme
  academic_year_id      uuid not null references public.academic_years(id),
  board                 text check (board is null or board in ('State','CBSE','ICSE')),
  mode                  public.course_mode not null,
  fee_paise             integer not null check (fee_paise >= 0),
  duration_text         text,
  starts_on             date,
  ends_on               date,
  enrollment_opens_on   date,
  enrollment_closes_on  date,
  max_seats             integer check (max_seats is null or max_seats > 0),
  schedule_summary      text,
  venue                 text,                                   -- classroom location (offline)
  status                public.course_status not null default 'draft',
  published_at          timestamptz,
  created_by            uuid references public.profiles(id),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  check (ends_on is null or starts_on is null or ends_on >= starts_on),
  check (enrollment_closes_on is null or enrollment_opens_on is null or enrollment_closes_on >= enrollment_opens_on),
  check (status <> 'published' or mode = 'online' or venue is not null)
);
create index courses_status_idx on public.courses (status);
create index courses_class_subject_idx on public.courses (class_id, subject_id);
create trigger trg_courses_updated before update on public.courses
  for each row execute function public.set_updated_at();

create function public.courses_publish_stamp() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status <> 'published') then
    new.published_at := now();
  end if;
  return new;
end $$;
create trigger trg_courses_publish before insert or update on public.courses
  for each row execute function public.courses_publish_stamp();

create table public.chapters (
  id         uuid primary key default gen_random_uuid(),
  course_id  uuid not null references public.courses(id) on delete cascade,
  title      text not null check (char_length(title) between 1 and 200),
  position   integer not null default 0,
  created_at timestamptz not null default now()
);
create index chapters_course_idx on public.chapters (course_id, position);

create table public.topics (
  id         uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  title      text not null check (char_length(title) between 1 and 200),
  position   integer not null default 0,
  created_at timestamptz not null default now()
);
create index topics_chapter_idx on public.topics (chapter_id, position);

create table public.batches (
  id         uuid primary key default gen_random_uuid(),
  course_id  uuid not null references public.courses(id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 80),
  timings    text,                          -- e.g. "5:00 PM to 8:00 PM, Mon-Sat"
  capacity   integer check (capacity is null or capacity > 0),
  is_active  boolean not null default true,
  created_at timestamptz not null default now(),
  unique (course_id, name)
);

-- A rule row grants a teacher either one specific course, or every course of a
-- subject+class pair ("Physics for classes 10, 11, 12" = three rows).
create table public.teacher_assignments (
  id          uuid primary key default gen_random_uuid(),
  teacher_id  uuid not null references public.teacher_profiles(user_id) on delete cascade,
  course_id   uuid references public.courses(id) on delete cascade,
  subject_id  uuid references public.subjects(id),
  class_id    uuid references public.academic_classes(id),
  created_at  timestamptz not null default now(),
  check ((course_id is not null and subject_id is null and class_id is null)
      or (course_id is null and subject_id is not null and class_id is not null))
);
create unique index teacher_assignments_course_uq on public.teacher_assignments (teacher_id, course_id) where course_id is not null;
create unique index teacher_assignments_rule_uq   on public.teacher_assignments (teacher_id, subject_id, class_id) where course_id is null;

-- ---------------------------------------------------------------- enrollments & payments
create table public.enrollments (
  id            uuid primary key default gen_random_uuid(),
  student_id    uuid not null references public.student_profiles(user_id) on delete restrict,
  course_id     uuid not null references public.courses(id) on delete restrict,
  batch_id      uuid references public.batches(id),
  status        public.enrollment_status not null default 'pending',
  valid_from    timestamptz,
  valid_until   timestamptz,
  activated_at  timestamptz,
  approved_by   uuid references public.profiles(id),
  status_reason text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (student_id, course_id)                     -- no duplicate enrollments
);
create index enrollments_course_idx  on public.enrollments (course_id, status);
create index enrollments_student_idx on public.enrollments (student_id, status);
create trigger trg_enrollments_updated before update on public.enrollments
  for each row execute function public.set_updated_at();

create table public.payments (
  id                   uuid primary key default gen_random_uuid(),
  student_id           uuid not null references public.student_profiles(user_id) on delete restrict,
  course_id            uuid not null references public.courses(id) on delete restrict,
  enrollment_id        uuid not null references public.enrollments(id) on delete restrict,
  amount_paise         integer not null check (amount_paise > 0),
  currency             text not null default 'INR' check (currency = 'INR'),
  method               public.payment_method not null,
  status               public.payment_status not null default 'created',
  razorpay_order_id    text unique,
  razorpay_payment_id  text unique,
  receipt_no           text unique,
  reference            text,                      -- offline: cheque/UPI/bank reference
  failure_reason       text,
  recorded_by          uuid references public.profiles(id),
  captured_at          timestamptz,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
-- One captured payment per enrollment: prevents double charging/activation.
create unique index payments_one_captured_per_enrollment on public.payments (enrollment_id) where status = 'captured';
create index payments_student_idx on public.payments (student_id, created_at desc);
create index payments_status_idx  on public.payments (status);
create trigger trg_payments_updated before update on public.payments
  for each row execute function public.set_updated_at();

-- Raw gateway events; unique (provider, event_id) makes webhook handling idempotent.
create table public.payment_events (
  id           uuid primary key default gen_random_uuid(),
  payment_id   uuid references public.payments(id) on delete set null,
  provider     text not null default 'razorpay',
  event_id     text not null,
  event_type   text not null,
  payload      jsonb not null default '{}'::jsonb,
  received_at  timestamptz not null default now(),
  unique (provider, event_id)
);
