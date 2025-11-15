-- Drop existing tables if they exist
drop table if exists agents cascade;
drop table if exists agent_sessions cascade;

-- Create agents table
create table public.agents (
  id uuid primary key default uuid_generate_v4(),
  company_name text not null,
  industry text not null,
  sub_industry text not null,
  data_points text[] not null default '{}',
  custom_instructions text,
  voice text not null,
  greeting_message text,
  agent_type text not null,
  selected_gender text not null,
  summary text,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Create agent_sessions table to store call sessions
create table public.agent_sessions (
  id uuid primary key default uuid_generate_v4(),
  agent_id uuid not null references public.agents(id) on delete cascade,
  transcript jsonb not null default '[]'::jsonb,
  structured_data jsonb not null default '{}'::jsonb,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Enable Row Level Security
alter table public.agents enable row level security;
alter table public.agent_sessions enable row level security;

-- Create policies for agents table
create policy "Public agents are viewable by everyone"
  on public.agents for select
  using (true);

create policy "Users can insert their own agents"
  on public.agents for insert
  with check (true);

create policy "Users can update their own agents"
  on public.agents for update
  using (true);

-- Create policies for agent_sessions table
create policy "Public sessions are viewable by everyone"
  on public.agent_sessions for select
  using (true);

create policy "Users can insert their own sessions"
  on public.agent_sessions for insert
  with check (true);

-- Create function to update updated_at column
create or replace function public.update_updated_at_column()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

-- Create triggers to automatically update the updated_at column
create trigger update_agents_updated_at
  before update on public.agents
  for each row
  execute function public.update_updated_at_column();

-- Create indexes for better performance
create index idx_agents_created_at on public.agents(created_at);
create index idx_agent_sessions_agent_id on public.agent_sessions(agent_id);
