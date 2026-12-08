-- Enactus Frankfurt – Sponsoring-Akquise (Team-Version)
-- Einmal in Supabase ausführen: SQL Editor → einfügen → Run.
--
-- Zuordnung Frontmatter (unternehmen/*.md) → Datenbank:
--   name, website, branche, groesse, stadt      → companies.name, website, sector, size, city
--   csr_programm, stellt_studierende_ein, fit   → companies.has_csr_program, hires_students, fit_score
--   ## Aufhänger / ## Recherche                 → companies.hook / companies.research_summary
--   kontakt_name, kontakt_position, kontakt_email, kontakt_linkedin, kontakt_quelle
--                                               → contacts.full_name, job_title, business_email, linkedin_url, source
--   phase, paket, erwarteter_betrag, abgeschlossener_betrag, naechster_schritt,
--   datum_naechster_schritt, verlustgrund       → opportunities.stage, package_id, amount_expected_eur,
--                                                 amount_closed_eur, next_step, next_step_date, lost_reason
--   ## Verlauf                                  → interactions
--   ## Entwürfe                                 → drafts
--
-- Phasen: neu→new, kontaktiert→contacted, im_gespraech→in_talks, angebot→proposal,
--         gewonnen→won, verloren→lost; phase_vor_verlust→opportunities.stage_before_lost
-- „recherchiert“ ist keine Phase: companies.researched_at ist gesetzt, wenn eine Recherche vorliegt.
-- Kontaktquelle: empfehlung→referral, linkedin→linkedin, website→website, event→event,
--                alumni→alumni, professor→professor, sonstiges→other
-- Werte true/false/unbekannt → true/false/null

-- ========== Typen ==========
create type opportunity_stage as enum (
  'new', 'contacted', 'in_talks', 'proposal', 'won', 'lost'
);

create type contact_source as enum (
  'referral', 'linkedin', 'website', 'event', 'alumni', 'professor', 'other'
);

create type interaction_channel as enum (
  'email', 'linkedin', 'phone', 'meeting', 'event', 'contact_form', 'other'
);

create type draft_status as enum ('draft', 'approved', 'sent');

-- ========== Tabellen ==========
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  role text default 'member',          -- z. B. 'lead', 'member'
  created_at timestamptz default now()
);

create table companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  website text,
  sector text,
  size text,                           -- z. B. '<50', '50-250', '250-1000', '>1000'
  city text default 'Frankfurt am Main',
  has_csr_program boolean,
  hires_students boolean,
  sponsored_students_before boolean,
  fit_score smallint check (fit_score between 1 and 5),
  hook text,                           -- warum GENAU DIESES Unternehmen Ja sagen würde
  research_summary text,               -- Ergebnis der KI-Recherche
  researched_at timestamptz,
  notes text,
  created_by uuid references profiles(id),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table contacts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  full_name text not null,
  job_title text,
  business_email text,
  linkedin_url text,
  business_phone text,
  source contact_source not null,      -- wie wir an diesen Kontakt gekommen sind (DSGVO)
  source_details text,                 -- z. B. "vorgestellt von Prof. X"
  created_by uuid references profiles(id),
  created_at timestamptz default now()
);

create table packages (
  id uuid primary key default gen_random_uuid(),
  name text not null,                  -- z. B. 'Bronze', 'Silber', 'Gold'
  min_amount_eur numeric(10,2),
  benefits text[] not null default '{}',
  description text,
  active boolean default true,
  sort_order smallint default 0,
  created_at timestamptz default now()
);

create table opportunities (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  contact_id uuid references contacts(id) on delete set null,
  package_id uuid references packages(id) on delete set null,
  owner_id uuid references profiles(id),
  stage opportunity_stage not null default 'new',
  amount_expected_eur numeric(10,2),
  amount_closed_eur numeric(10,2),
  next_step text,
  next_step_date date,
  lost_reason text,
  stage_before_lost opportunity_stage,  -- Phase vor „lost“ (für die Antwortquote)
  closed_at timestamptz,
  semester text,                       -- z. B. 'SoSe 2027'
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table interactions (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null references opportunities(id) on delete cascade,
  author_id uuid references profiles(id),
  happened_on date not null default current_date,
  channel interaction_channel not null,
  summary text not null,
  outcome text,
  template_id uuid,                    -- welche Vorlage verwendet wurde, um daraus zu lernen
  created_at timestamptz default now()
);

create table templates (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  channel interaction_channel not null,
  language text not null default 'de',
  body text not null,
  notes text,
  created_by uuid references profiles(id),
  created_at timestamptz default now()
);

alter table interactions
  add constraint interactions_template_fk
  foreign key (template_id) references templates(id) on delete set null;

create table drafts (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null references opportunities(id) on delete cascade,
  channel interaction_channel not null,
  package_id uuid references packages(id) on delete set null,
  content text not null,
  status draft_status not null default 'draft',
  created_by uuid references profiles(id),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- ========== Indizes ==========
create index on contacts (company_id);
create index on opportunities (company_id);
create index on opportunities (stage);
create index on opportunities (next_step_date);
create index on interactions (opportunity_id);
create index on drafts (opportunity_id);

-- ========== updated_at-Trigger ==========
create or replace function set_updated_at() returns trigger as $$
begin new.updated_at = now(); return new; end;
$$ language plpgsql;

create trigger companies_updated before update on companies
  for each row execute function set_updated_at();
create trigger opportunities_updated before update on opportunities
  for each row execute function set_updated_at();
create trigger drafts_updated before update on drafts
  for each row execute function set_updated_at();

-- ========== Profil bei Einladung/Anmeldung automatisch anlegen ==========
create or replace function handle_new_user() returns trigger as $$
begin
  insert into profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.email));
  return new;
end;
$$ language plpgsql security definer set search_path = public;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

-- ========== Row Level Security ==========
-- Kleines, vertrauenswürdiges Team: jedes angemeldete (eingeladene) Mitglied darf alles lesen und schreiben.
-- Die Registrierung ist in Supabase deaktiviert, also gilt "authenticated" = eingeladenes Teammitglied.
do $$
declare t text;
begin
  foreach t in array array[
    'profiles','companies','contacts','packages',
    'opportunities','interactions','templates','drafts'
  ] loop
    execute format('alter table %I enable row level security', t);
    execute format(
      'create policy "team full access" on %I for all to authenticated using (true) with check (true)', t
    );
  end loop;
end $$;

-- ========== Startdaten: Beispielpakete (frei anpassbar) ==========
insert into packages (name, min_amount_eur, benefits, sort_order) values
  ('Bronze', 500,  array['Logo auf Website und Social Media', 'Impact-Report am Semesterende'], 1),
  ('Silber', 1500, array['Alle Bronze-Leistungen', 'Workshop oder Case Challenge mit unseren Teams', 'Logo bei Events'], 2),
  ('Gold',   3000, array['Alle Silber-Leistungen', 'Mentoring eines Projekts durch Fachleute des Unternehmens', 'Recruiting-Event mit Enactus-Mitgliedern', 'Präsenz beim National Cup'], 3);
