-- public.baustelle
create table if not exists public.baustelle (
  id           uuid primary key default gen_random_uuid(),
  nummer       text,
  name         text not null,
  adresse      text,
  plz          text,
  ort          text,
  projekt_nr   text,
  kunden_nr    text,
  durchgaenge  int,
  rhythm_days  int,
  start_date   date,
  aktiv        boolean default true,
  created_at   timestamptz default now()
);

-- Kompatibilität: einige Stellen fragen fälschlich "baustellen" (Plural) ab:
create or replace view public.baustellen as
  select * from public.baustelle;

-- public.einsatz (Zähler in /baustellen.tsx)
create table if not exists public.einsatz (
  id            uuid primary key default gen_random_uuid(),
  baustelle_id  uuid references public.baustelle(id) on delete cascade,
  status        text,  -- z.B. 'geplant' | 'erledigt'
  work_rs       boolean,
  work_hs       boolean,
  work_ss       boolean,
  work_bp       boolean,
  work_grau     boolean,
  work_l        boolean,
  work_wk       boolean,
  work_muell    boolean,
  created_at    timestamptz default now()
);

create index if not exists idx_einsatz_baustelle on public.einsatz(baustelle_id);
