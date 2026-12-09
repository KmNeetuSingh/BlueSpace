-- BlueSpace database setup for a new Supabase project.
-- Paste into Supabase > SQL Editor and run once.

create table if not exists public.user_profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text default '',
  preferred_language text default 'en',
  created_at timestamptz default now()
);

create table if not exists public.todos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  notes text,
  completed boolean not null default false,
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  due_date timestamptz,
  attachment_url text,
  created_at timestamptz not null default now()
);

create index if not exists todos_user_id_idx on public.todos (user_id);

-- The backend uses the service key, which bypasses these policies.
-- They stop anyone with the public key from reading other users' data.
alter table public.user_profiles enable row level security;
alter table public.todos enable row level security;

drop policy if exists "own profile" on public.user_profiles;
create policy "own profile" on public.user_profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "own todos" on public.todos;
create policy "own todos" on public.todos
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Create a profile row automatically when someone signs up.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.user_profiles (id, full_name, preferred_language)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.raw_user_meta_data ->> 'preferred_language', 'en')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Billing and AI usage. Safe to run again on an existing project.
-- ---------------------------------------------------------------------------

-- One row per paying (or once-paying) user, written only by the payment webhook.
-- Users may read their own row but never write it, so nobody can make themselves Pro.
create table if not exists public.subscriptions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  status text not null default 'none',      -- Dodo status: active, past_due, on_hold, cancelled, expired, ...
  dodo_subscription_id text unique,
  dodo_customer_id text,
  product_id text,
  billing_email text,                        -- lets the webhook find the user if metadata is missing
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  last_event_at timestamptz,                 -- ignore webhooks that arrive out of order
  updated_at timestamptz not null default now()
);

create index if not exists subscriptions_billing_email_idx on public.subscriptions (billing_email); -- stored lowercased
create index if not exists subscriptions_customer_idx on public.subscriptions (dodo_customer_id);

alter table public.subscriptions enable row level security;
drop policy if exists "read own subscription" on public.subscriptions;
create policy "read own subscription" on public.subscriptions
  for select using (auth.uid() = user_id);

-- AI suggestions used to live in server memory and vanished on every restart.
create table if not exists public.ai_suggestions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null default 'AI Suggestion',
  prompt text not null,
  suggestion text not null,
  created_at timestamptz not null default now()
);

create index if not exists ai_suggestions_user_idx on public.ai_suggestions (user_id, created_at desc);

alter table public.ai_suggestions enable row level security;
drop policy if exists "own ai suggestions" on public.ai_suggestions;
create policy "own ai suggestions" on public.ai_suggestions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- One row per AI request, kept apart from ai_suggestions so that deleting a
-- suggestion does not hand the quota back.
create table if not exists public.ai_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists ai_usage_user_idx on public.ai_usage (user_id, created_at);

alter table public.ai_usage enable row level security;
drop policy if exists "read own ai usage" on public.ai_usage;
create policy "read own ai usage" on public.ai_usage
  for select using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- Goal plans: a goal becomes an ordered list of dated tasks in todos.
-- Safe to run again on an existing project.
-- ---------------------------------------------------------------------------

create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  start_date date not null,
  target_date date not null,
  minutes_per_day integer not null default 60 check (minutes_per_day between 15 and 600),
  last_rescheduled_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists goals_user_idx on public.goals (user_id, created_at);

alter table public.goals enable row level security;
drop policy if exists "own goals" on public.goals;
create policy "own goals" on public.goals
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- A plan's tasks are ordinary todos, so they show up in Today and Upcoming.
-- Deleting a goal deletes its tasks.
alter table public.todos add column if not exists goal_id uuid references public.goals (id) on delete cascade;
alter table public.todos add column if not exists goal_order integer;
alter table public.todos add column if not exists estimated_minutes integer;

create index if not exists todos_goal_idx on public.todos (goal_id, goal_order);
