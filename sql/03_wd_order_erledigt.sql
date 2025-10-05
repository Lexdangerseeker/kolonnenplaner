-- UUID-Funktion (einmalig)
create extension if not exists pgcrypto;

-- Per-Tag/ Kolonne: Reihenfolge-Override
create table if not exists public.wd_order (
  id            uuid primary key default gen_random_uuid(),
  datum         date        not null,
  kolonne       int         not null,
  baustelle_id  uuid        not null references public.baustelle_winterdienst(id) on delete cascade,
  pos           int         not null,
  user_id       uuid,
  created_at    timestamptz default now(),
  unique (datum, kolonne, baustelle_id)
);
create index if not exists idx_wd_order_kd on public.wd_order(datum, kolonne);
create index if not exists idx_wd_order_pos on public.wd_order(pos);

-- Erledigt-Events; next_gap_min = Zeit bis zum NÄCHSTEN "Erledigt"
create table if not exists public.wd_erledigt (
  id             uuid primary key default gen_random_uuid(),
  datum          date        not null,
  kolonne        int         not null,
  baustelle_id   uuid        not null references public.baustelle_winterdienst(id) on delete cascade,
  done_at        timestamptz not null default now(),
  note           text,
  user_id        uuid,
  prev_id        uuid,
  next_gap_min   int,
  created_at     timestamptz default now()
);
create index if not exists idx_wd_erledigt_kd on public.wd_erledigt(datum, kolonne, done_at);
