-- Adds the AI-origin marker used by the AI Game Creator and the publish flow.
alter table public.projects
  add column if not exists ai_generated boolean not null default false;

create index if not exists projects_published_idx
  on public.projects (is_published, updated_at desc);

-- Existing AI-created projects store the flag inside data.aiGenerated.
update public.projects
set ai_generated = true
where coalesce((data ->> 'aiGenerated')::boolean, false) = true;
