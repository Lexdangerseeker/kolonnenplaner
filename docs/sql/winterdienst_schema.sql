-- ===========================================
--  Winterdienst – Schema (Vorlage)
--  Manuell in Supabase ausführen/anpassen.
-- ===========================================

create table if not exists public.winterdienst_baustellen (
  id uuid primary key default gen_random_uuid(),
  projektnr text unique,
  name text,
  adresse text,
  plz text,
  ort text,
  kolonne int check (kolonne between 1 and 3),
  reihenfolge int,
  aktiv boolean default true,
  hinweis text
);

create table if not exists public.winterdienst_durchgang (
  id uuid primary key default gen_random_uuid(),
  baustelle_id uuid not null references public.winterdienst_baustellen(id) on delete cascade,
  kolonne int,
  end_at timestamptz not null default now(),
  erledigt_by uuid,
  fahrzeit_min_zum_next int
);

-- optional: kontakte + rollen (greengala-kompatibel)
create table if not exists public.kontakte (
  id uuid primary key default gen_random_uuid(),
  personalnr text unique,
  name text,
  email text,
  telefon text
);

create table if not exists public.baustelle_kontakt (
  id uuid primary key default gen_random_uuid(),
  sparte text check (sparte in ('winterdienst','bautechnik')),
  baustelle_id uuid not null,
  kontakt_id uuid not null references public.kontakte(id) on delete cascade,
  rolle text check (rolle in ('ansprechpartner','eigentuemer','rechnung'))
);