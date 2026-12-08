-- Akshaya Education: learning, examination and operations tables (part 2 of 4)

-- ---------------------------------------------------------------- study materials
create table public.study_materials (
  id              uuid primary key default gen_random_uuid(),
  course_id       uuid not null references public.courses(id) on delete cascade,
  chapter_id      uuid references public.chapters(id) on delete set null,
  topic_id        uuid references public.topics(id) on delete set null,
  title           text not null check (char_length(title) between 1 and 200),
  description     text check (description is null or char_length(description) <= 2000),
  category        public.material_category not null default 'notes',
  kind            public.material_kind not null,
  storage_path    text,                    -- path inside the private 'course-materials' bucket
  external_url    text check (external_url is null or external_url ~* '^https://'),
  file_size_bytes bigint check (file_size_bytes is null or file_size_bytes between 1 and 26214400),
  mime_type       text,
  status          public.publication_status not null default 'draft',
  uploaded_by     uuid not null references public.profiles(id),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check ((kind = 'link' and external_url is not null and storage_path is null)
      or (kind <> 'link' and storage_path is not null and external_url is null)),
  -- storage objects must live under "<course_id>/" so storage policies can authorize by course
  check (storage_path is null or storage_path like course_id::text || '/%')
);
create index study_materials_course_idx on public.study_materials (course_id, status);
create index study_materials_topic_idx  on public.study_materials (topic_id) where topic_id is not null;
create trigger trg_study_materials_updated before update on public.study_materials
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------- class schedule
create table public.class_schedules (
  id          uuid primary key default gen_random_uuid(),
  course_id   uuid not null references public.courses(id) on delete cascade,
  batch_id    uuid references public.batches(id),
  teacher_id  uuid not null references public.teacher_profiles(user_id),
  chapter_id  uuid references public.chapters(id) on delete set null,
  topic       text not null check (char_length(topic) between 1 and 200),
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  meeting_url text check (meeting_url is null or meeting_url ~* '^https://meet\.google\.com/[a-z0-9-]+(\?.*)?$'),
  location    text,                         -- classroom for offline classes
  status      public.class_status not null default 'scheduled',
  created_by  uuid references public.profiles(id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (ends_at > starts_at),
  -- a teacher cannot be in two places at once
  constraint class_schedules_teacher_no_overlap exclude using gist
    (teacher_id with =, tstzrange(starts_at, ends_at) with &&) where (status <> 'cancelled'),
  -- a batch cannot have two classes at once
  constraint class_schedules_batch_no_overlap exclude using gist
    (batch_id with =, tstzrange(starts_at, ends_at) with &&) where (status <> 'cancelled' and batch_id is not null)
);
create index class_schedules_course_idx on public.class_schedules (course_id, starts_at);
create trigger trg_class_schedules_updated before update on public.class_schedules
  for each row execute function public.set_updated_at();

create table public.attendance (
  id                 uuid primary key default gen_random_uuid(),
  class_schedule_id  uuid not null references public.class_schedules(id) on delete cascade,
  enrollment_id      uuid not null references public.enrollments(id) on delete restrict,
  status             public.attendance_status not null,
  marked_by          uuid not null references public.profiles(id),
  marked_at          timestamptz not null default now(),
  unique (class_schedule_id, enrollment_id)    -- no duplicate attendance per session
);
create index attendance_enrollment_idx on public.attendance (enrollment_id);

-- attendance must belong to an enrollment of the same course as the session
create function public.attendance_check_course() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (
    select 1 from public.class_schedules cs join public.enrollments e on e.course_id = cs.course_id
    where cs.id = new.class_schedule_id and e.id = new.enrollment_id
  ) then
    raise exception 'enrollment does not belong to the course of this class session' using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger trg_attendance_course before insert or update on public.attendance
  for each row execute function public.attendance_check_course();

-- ---------------------------------------------------------------- question bank & examinations
create table public.questions (
  id           uuid primary key default gen_random_uuid(),
  subject_id   uuid not null references public.subjects(id),
  chapter_id   uuid references public.chapters(id) on delete set null,
  topic_id     uuid references public.topics(id) on delete set null,
  body         text not null check (char_length(body) between 1 and 4000),
  difficulty   public.difficulty_level not null default 'medium',
  default_marks numeric(5,2) not null default 1 check (default_marks > 0),
  is_active    boolean not null default true,
  created_by   uuid not null references public.profiles(id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index questions_topic_idx   on public.questions (topic_id) where topic_id is not null;
create index questions_chapter_idx on public.questions (chapter_id) where chapter_id is not null;
create index questions_subject_idx on public.questions (subject_id, difficulty);
create trigger trg_questions_updated before update on public.questions
  for each row execute function public.set_updated_at();

create table public.question_options (
  id          uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions(id) on delete cascade,
  position    smallint not null check (position between 1 and 8),
  body        text not null check (char_length(body) between 1 and 1000),
  unique (question_id, position)
);

-- Answer keys live in their own table so they can be locked away from students.
create table public.question_answer_keys (
  question_id       uuid primary key references public.questions(id) on delete cascade,
  correct_option_id uuid not null references public.question_options(id),
  explanation       text check (explanation is null or char_length(explanation) <= 4000)
);

create table public.tests (
  id                 uuid primary key default gen_random_uuid(),
  course_id          uuid not null references public.courses(id) on delete cascade,
  batch_id           uuid references public.batches(id),
  chapter_id         uuid references public.chapters(id) on delete set null,
  topic_id           uuid references public.topics(id) on delete set null,
  parent_test_id     uuid references public.tests(id) on delete set null,
  title              text not null check (char_length(title) between 1 and 200),
  description        text,
  kind               public.test_kind not null default 'exam',
  delivery           public.test_delivery not null default 'online',
  duration_minutes   integer check (duration_minutes is null or duration_minutes between 1 and 300),
  total_marks        numeric(7,2) not null default 0 check (total_marks >= 0),
  passing_marks      numeric(7,2) not null default 0 check (passing_marks >= 0),   -- passing <= total is validated when the test is published
  negative_marking   numeric(4,3) not null default 0 check (negative_marking between 0 and 1), -- fraction of a question's marks lost per wrong answer
  max_attempts       integer not null default 1 check (max_attempts between 1 and 20),
  opens_at           timestamptz,
  closes_at          timestamptz,
  results_visibility public.results_visibility not null default 'manual',
  results_published  boolean not null default false,
  status             public.test_status not null default 'draft',
  is_targeted        boolean not null default false,          -- only listed students may attempt
  comparison_key     text,                                     -- tests sharing a key + total marks are comparable
  created_by         uuid not null references public.profiles(id),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  check (delivery = 'offline' or duration_minutes is not null),
  check (closes_at is null or opens_at is null or closes_at > opens_at)
);
create index tests_course_idx on public.tests (course_id, status);
create trigger trg_tests_updated before update on public.tests
  for each row execute function public.set_updated_at();

create table public.test_questions (
  test_id     uuid not null references public.tests(id) on delete cascade,
  question_id uuid not null references public.questions(id),
  position    integer not null default 0,
  marks       numeric(5,2) not null check (marks > 0),
  primary key (test_id, question_id)
);
create index test_questions_question_idx on public.test_questions (question_id);

create table public.test_assignments (
  test_id    uuid not null references public.tests(id) on delete cascade,
  student_id uuid not null references public.student_profiles(user_id) on delete cascade,
  assigned_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  primary key (test_id, student_id)
);

create table public.test_attempts (
  id               uuid primary key default gen_random_uuid(),
  test_id          uuid not null references public.tests(id) on delete cascade,
  student_id       uuid not null references public.student_profiles(user_id) on delete restrict,
  attempt_no       integer not null check (attempt_no >= 1),
  status           public.attempt_status not null default 'in_progress',
  started_at       timestamptz not null default now(),
  expires_at       timestamptz not null,     -- fixed by the server at start; never taken from the client
  submitted_at     timestamptz,
  score            numeric(7,2),
  total_marks      numeric(7,2),
  correct_count    integer,
  wrong_count      integer,
  unattempted_count integer,
  unique (test_id, student_id, attempt_no)
);
create index test_attempts_student_idx on public.test_attempts (student_id, status);
-- at most one in-progress attempt per student per test
create unique index test_attempts_one_open on public.test_attempts (test_id, student_id) where status = 'in_progress';

create table public.test_answers (
  attempt_id         uuid not null references public.test_attempts(id) on delete cascade,
  question_id        uuid not null references public.questions(id),
  selected_option_id uuid references public.question_options(id),
  is_correct         boolean,                -- filled by server-side grading only
  marks_awarded      numeric(5,2),
  answered_at        timestamptz not null default now(),
  primary key (attempt_id, question_id)
);

-- marks entered by staff for tests taken on paper
create table public.offline_marks (
  id             uuid primary key default gen_random_uuid(),
  test_id        uuid not null references public.tests(id) on delete cascade,
  student_id     uuid not null references public.student_profiles(user_id) on delete restrict,
  marks_obtained numeric(7,2) not null check (marks_obtained >= 0),
  remarks        text,
  entered_by     uuid not null references public.profiles(id),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (test_id, student_id)
);
create trigger trg_offline_marks_updated before update on public.offline_marks
  for each row execute function public.set_updated_at();

create table public.revision_assignments (
  id          uuid primary key default gen_random_uuid(),
  student_id  uuid not null references public.student_profiles(user_id) on delete cascade,
  material_id uuid references public.study_materials(id) on delete cascade,
  topic_id    uuid references public.topics(id) on delete set null,
  note        text check (note is null or char_length(note) <= 500),
  assigned_by uuid not null references public.profiles(id),
  created_at  timestamptz not null default now(),
  completed_at timestamptz
);
create index revision_assignments_student_idx on public.revision_assignments (student_id);

-- ---------------------------------------------------------------- enquiries, communication, ops
create table public.enquiries (
  id               uuid primary key default gen_random_uuid(),
  student_name     text not null check (char_length(student_name) between 1 and 120),
  phone            text not null check (phone ~ '^[0-9+() -]{7,20}$'),
  email            text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  grade            smallint check (grade is null or grade between 1 and 12),
  interested_course text check (interested_course is null or char_length(interested_course) <= 150),
  interested_subject text check (interested_subject is null or char_length(interested_subject) <= 100),
  mode_preference  public.course_mode,
  preferred_batch  text check (preferred_batch is null or char_length(preferred_batch) <= 100),
  message          text check (message is null or char_length(message) <= 1500),
  status           public.enquiry_status not null default 'new',
  internal_notes   text,
  assigned_to      uuid references public.profiles(id),
  source           text not null default 'website',
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index enquiries_status_idx on public.enquiries (status, created_at desc);
create index enquiries_phone_idx  on public.enquiries (phone, created_at desc);
create trigger trg_enquiries_updated before update on public.enquiries
  for each row execute function public.set_updated_at();

create table public.announcements (
  id           uuid primary key default gen_random_uuid(),
  title        text not null check (char_length(title) between 1 and 200),
  body         text not null check (char_length(body) between 1 and 4000),
  course_id    uuid references public.courses(id) on delete cascade,  -- null = everyone (admin only)
  batch_id     uuid references public.batches(id) on delete cascade,
  is_pinned    boolean not null default false,
  published_at timestamptz not null default now(),
  expires_at   timestamptz,
  created_by   uuid not null references public.profiles(id),
  created_at   timestamptz not null default now()
);
create index announcements_course_idx on public.announcements (course_id, published_at desc);

create table public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  type       text not null,
  title      text not null,
  body       text,
  link       text,
  read_at    timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

create table public.audit_logs (
  id         bigint generated always as identity primary key,
  actor_id   uuid,
  action     text not null,
  entity     text not null,
  entity_id  text,
  details    jsonb not null default '{}'::jsonb,   -- column names / status only; never personal data values
  created_at timestamptz not null default now()
);
create index audit_logs_entity_idx on public.audit_logs (entity, created_at desc);

create table public.settings (
  key        text primary key,
  value      jsonb not null,
  is_public  boolean not null default false,
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now()
);
create trigger trg_settings_updated before update on public.settings
  for each row execute function public.set_updated_at();
