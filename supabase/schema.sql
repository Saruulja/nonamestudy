create extension if not exists "pgcrypto";
create extension if not exists "vector";

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null unique,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.study_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_by uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.group_memberships (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.study_groups(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  role text not null check (role in ('admin', 'student')),
  created_at timestamptz not null default timezone('utc', now()),
  unique (group_id, user_id)
);

create table if not exists public.invite_codes (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.study_groups(id) on delete cascade,
  code text not null unique,
  expires_at timestamptz,
  max_uses integer,
  use_count integer not null default 0,
  created_by uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.topics (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.study_groups(id) on delete cascade,
  title text not null,
  description text,
  color text default '#5b7cfa',
  created_by uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.materials (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.study_groups(id) on delete cascade,
  topic_id uuid references public.topics(id) on delete set null,
  title text not null,
  format text not null check (format in ('pdf', 'docx', 'image', 'text')),
  storage_path text not null,
  ingestion_status text not null default 'processing' check (ingestion_status in ('processing', 'ready', 'failed')),
  page_count integer,
  uploaded_by uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

alter table public.materials
  drop constraint if exists materials_format_check;

alter table public.materials
  add constraint materials_format_check check (format in ('pdf', 'docx', 'image', 'text'));

create table if not exists public.material_chunks (
  id uuid primary key default gen_random_uuid(),
  material_id uuid not null references public.materials(id) on delete cascade,
  group_id uuid not null references public.study_groups(id) on delete cascade,
  topic_id uuid references public.topics(id) on delete set null,
  chunk_text text not null,
  section_label text,
  page_number integer,
  embedding vector(1536),
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists material_chunks_group_topic_idx
  on public.material_chunks (group_id, topic_id);

create index if not exists material_chunks_embedding_idx
  on public.material_chunks
  using ivfflat (embedding vector_cosine_ops)
  with (lists = 100);

create table if not exists public.practice_sets (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.study_groups(id) on delete cascade,
  title text not null,
  description text,
  question_limit integer not null default 0 check (question_limit >= 0),
  attempt_limit integer not null default 0 check (attempt_limit >= 0),
  test_mode text not null default 'test' check (test_mode in ('test', 'free_answer', 'mock_test')),
  published_at timestamptz,
  created_by uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

alter table public.practice_sets
  add column if not exists question_limit integer not null default 0;

alter table public.practice_sets
  add column if not exists attempt_limit integer not null default 0;

alter table public.practice_sets
  add column if not exists test_mode text not null default 'test';

alter table public.practice_sets
  drop constraint if exists practice_sets_question_limit_check;

alter table public.practice_sets
  add constraint practice_sets_question_limit_check check (question_limit >= 0);

alter table public.practice_sets
  drop constraint if exists practice_sets_attempt_limit_check;

alter table public.practice_sets
  add constraint practice_sets_attempt_limit_check check (attempt_limit >= 0);

alter table public.practice_sets
  drop constraint if exists practice_sets_test_mode_check;

alter table public.practice_sets
  add constraint practice_sets_test_mode_check check (test_mode in ('test', 'free_answer', 'mock_test'));

create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  practice_set_id uuid not null references public.practice_sets(id) on delete cascade,
  topic_id uuid not null references public.topics(id) on delete cascade,
  question_type text not null check (question_type in ('multiple_choice', 'free_text')),
  prompt text not null,
  difficulty text not null default 'core' check (difficulty in ('foundation', 'core', 'stretch')),
  rubric jsonb,
  correct_answer_text text,
  correct_option_id uuid,
  sort_order integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.question_options (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions(id) on delete cascade,
  label text not null,
  value text not null,
  sort_order integer not null default 0
);

create table if not exists public.attempts (
  id uuid primary key default gen_random_uuid(),
  practice_set_id uuid not null references public.practice_sets(id) on delete cascade,
  group_id uuid not null references public.study_groups(id) on delete cascade,
  student_id uuid not null references public.users(id) on delete cascade,
  total_score numeric(6, 2),
  max_score numeric(6, 2),
  score_percent numeric(5, 2),
  submitted_at timestamptz not null default timezone('utc', now()),
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.question_attempts (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.attempts(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  selected_option_id uuid references public.question_options(id) on delete set null,
  text_answer text,
  auto_score numeric(6, 2),
  max_score numeric(6, 2),
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.ai_feedback (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.attempts(id) on delete cascade,
  question_attempt_id uuid not null references public.question_attempts(id) on delete cascade,
  summary text not null,
  explanation text not null,
  improvement_steps jsonb not null default '[]'::jsonb,
  weak_topics jsonb not null default '[]'::jsonb,
  citations jsonb not null default '[]'::jsonb,
  insufficient_source boolean not null default false,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.topic_mastery_snapshots (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.study_groups(id) on delete cascade,
  student_id uuid not null references public.users(id) on delete cascade,
  topic_id uuid not null references public.topics(id) on delete cascade,
  mastery_score numeric(5, 2) not null,
  weak_signal_count integer not null default 0,
  snapshot_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.notification_events (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.study_groups(id) on delete cascade,
  user_id uuid references public.users(id) on delete cascade,
  event_type text not null check (event_type in ('invite', 'practice_set', 'result_ready', 'streak_nudge')),
  title text not null,
  body text not null,
  created_at timestamptz not null default timezone('utc', now())
);

create trigger touch_users_updated_at
before update on public.users
for each row execute function public.touch_updated_at();

create trigger touch_study_groups_updated_at
before update on public.study_groups
for each row execute function public.touch_updated_at();

create trigger touch_topics_updated_at
before update on public.topics
for each row execute function public.touch_updated_at();

create trigger touch_materials_updated_at
before update on public.materials
for each row execute function public.touch_updated_at();

create trigger touch_practice_sets_updated_at
before update on public.practice_sets
for each row execute function public.touch_updated_at();

create trigger touch_questions_updated_at
before update on public.questions
for each row execute function public.touch_updated_at();

create or replace function public.is_group_member(target_group_id uuid)
returns boolean
language sql
stable
as $$
  select exists (
    select 1
    from public.group_memberships membership
    where membership.group_id = target_group_id
      and membership.user_id = auth.uid()
  );
$$;

create or replace function public.is_group_admin(target_group_id uuid)
returns boolean
language sql
stable
as $$
  select exists (
    select 1
    from public.group_memberships membership
    where membership.group_id = target_group_id
      and membership.user_id = auth.uid()
      and membership.role = 'admin'
  );
$$;

alter table public.users enable row level security;
alter table public.study_groups enable row level security;
alter table public.group_memberships enable row level security;
alter table public.invite_codes enable row level security;
alter table public.topics enable row level security;
alter table public.materials enable row level security;
alter table public.material_chunks enable row level security;
alter table public.practice_sets enable row level security;
alter table public.questions enable row level security;
alter table public.question_options enable row level security;
alter table public.attempts enable row level security;
alter table public.question_attempts enable row level security;
alter table public.ai_feedback enable row level security;
alter table public.topic_mastery_snapshots enable row level security;
alter table public.notification_events enable row level security;

create policy "users can read self"
on public.users
for select
using (id = auth.uid());

create policy "users can update self"
on public.users
for update
using (id = auth.uid());

create policy "members can read study groups"
on public.study_groups
for select
using (public.is_group_member(id));

create policy "admins can manage study groups"
on public.study_groups
for all
using (public.is_group_admin(id))
with check (public.is_group_admin(id));

create policy "members can read memberships"
on public.group_memberships
for select
using (public.is_group_member(group_id));

create policy "admins can manage memberships"
on public.group_memberships
for all
using (public.is_group_admin(group_id))
with check (public.is_group_admin(group_id));

create policy "admins can manage invite codes"
on public.invite_codes
for all
using (public.is_group_admin(group_id))
with check (public.is_group_admin(group_id));

create policy "members can read topics"
on public.topics
for select
using (public.is_group_member(group_id));

create policy "admins can manage topics"
on public.topics
for all
using (public.is_group_admin(group_id))
with check (public.is_group_admin(group_id));

create policy "members can read materials"
on public.materials
for select
using (public.is_group_member(group_id));

create policy "admins can manage materials"
on public.materials
for all
using (public.is_group_admin(group_id))
with check (public.is_group_admin(group_id));

create policy "members can read material chunks"
on public.material_chunks
for select
using (public.is_group_member(group_id));

create policy "admins can manage material chunks"
on public.material_chunks
for all
using (public.is_group_admin(group_id))
with check (public.is_group_admin(group_id));

create policy "members can read practice sets"
on public.practice_sets
for select
using (public.is_group_member(group_id));

create policy "admins can manage practice sets"
on public.practice_sets
for all
using (public.is_group_admin(group_id))
with check (public.is_group_admin(group_id));

create policy "members can read questions"
on public.questions
for select
using (
  exists (
    select 1
    from public.practice_sets practice_set
    where practice_set.id = questions.practice_set_id
      and public.is_group_member(practice_set.group_id)
  )
);

create policy "admins can manage questions"
on public.questions
for all
using (
  exists (
    select 1
    from public.practice_sets practice_set
    where practice_set.id = questions.practice_set_id
      and public.is_group_admin(practice_set.group_id)
  )
)
with check (
  exists (
    select 1
    from public.practice_sets practice_set
    where practice_set.id = questions.practice_set_id
      and public.is_group_admin(practice_set.group_id)
  )
);

create policy "members can read options"
on public.question_options
for select
using (
  exists (
    select 1
    from public.questions question
    join public.practice_sets practice_set on practice_set.id = question.practice_set_id
    where question.id = question_options.question_id
      and public.is_group_member(practice_set.group_id)
  )
);

create policy "admins can manage options"
on public.question_options
for all
using (
  exists (
    select 1
    from public.questions question
    join public.practice_sets practice_set on practice_set.id = question.practice_set_id
    where question.id = question_options.question_id
      and public.is_group_admin(practice_set.group_id)
  )
)
with check (
  exists (
    select 1
    from public.questions question
    join public.practice_sets practice_set on practice_set.id = question.practice_set_id
    where question.id = question_options.question_id
      and public.is_group_admin(practice_set.group_id)
  )
);

create policy "students can read own attempts and admins can read group attempts"
on public.attempts
for select
using (student_id = auth.uid() or public.is_group_admin(group_id));

create policy "students can create own attempts"
on public.attempts
for insert
with check (student_id = auth.uid() and public.is_group_member(group_id));

create policy "admins can update attempts"
on public.attempts
for update
using (public.is_group_admin(group_id));

create policy "students can read own question attempts and admins can read group question attempts"
on public.question_attempts
for select
using (
  exists (
    select 1
    from public.attempts attempt
    where attempt.id = question_attempts.attempt_id
      and (attempt.student_id = auth.uid() or public.is_group_admin(attempt.group_id))
  )
);

create policy "students can create own question attempts"
on public.question_attempts
for insert
with check (
  exists (
    select 1
    from public.attempts attempt
    where attempt.id = question_attempts.attempt_id
      and attempt.student_id = auth.uid()
  )
);

create policy "students can read own ai feedback and admins can read group ai feedback"
on public.ai_feedback
for select
using (
  exists (
    select 1
    from public.attempts attempt
    where attempt.id = ai_feedback.attempt_id
      and (attempt.student_id = auth.uid() or public.is_group_admin(attempt.group_id))
  )
);

create policy "service role manages ai feedback"
on public.ai_feedback
for all
using (auth.role() = 'service_role')
with check (auth.role() = 'service_role');

create policy "students can read own mastery and admins can read group mastery"
on public.topic_mastery_snapshots
for select
using (student_id = auth.uid() or public.is_group_admin(group_id));

create policy "service role manages mastery snapshots"
on public.topic_mastery_snapshots
for all
using (auth.role() = 'service_role')
with check (auth.role() = 'service_role');

create policy "users can read relevant notifications"
on public.notification_events
for select
using (user_id = auth.uid() or public.is_group_admin(group_id));

create policy "admins can manage notifications"
on public.notification_events
for all
using (public.is_group_admin(group_id))
with check (public.is_group_admin(group_id));
