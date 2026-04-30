insert into public.users (id, full_name, email)
values
  ('11111111-1111-1111-1111-111111111111', 'Sara Chen', 'sara@nonamestudy.app'),
  ('22222222-2222-2222-2222-222222222222', 'Lina Park', 'lina@nonamestudy.app'),
  ('33333333-3333-3333-3333-333333333333', 'Omar Ali', 'omar@nonamestudy.app')
on conflict (id) do nothing;

insert into public.study_groups (id, name, created_by)
values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'NoNameStudy Algebra Crew', '11111111-1111-1111-1111-111111111111')
on conflict (id) do nothing;

insert into public.group_memberships (group_id, user_id, role)
values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'admin'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '22222222-2222-2222-2222-222222222222', 'student'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '33333333-3333-3333-3333-333333333333', 'student')
on conflict (group_id, user_id) do nothing;

insert into public.invite_codes (group_id, code, created_by)
values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'NNSTUDY-ALG', '11111111-1111-1111-1111-111111111111')
on conflict (code) do nothing;
