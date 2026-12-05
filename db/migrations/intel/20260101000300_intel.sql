-- Owner: Vaidick (P3 / cached medicine information)
create table public.medicine_info (
  medicine_id uuid primary key references public.medicines,
  uses jsonb not null default '[]', side_effects jsonb not null default '[]',
  precautions jsonb not null default '[]', source text not null, model text not null,
  generated_at timestamptz not null default now(), reviewed boolean not null default false
);
