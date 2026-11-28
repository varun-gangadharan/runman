-- Accounts that are not Strava accounts, and more than one data source.
--
-- Until now an athlete *was* a Strava athlete: the primary key was the Strava
-- id and the only way in was Strava OAuth. Strava now blocks API access for any
-- application whose owner does not pay, so a Strava-only account model leaves
-- every athlete stranded the moment that happens. This migration makes the
-- athlete Runman's own record and Strava one linked source among several.
--
-- Additive only. Existing rows keep their ids (the Strava id), so every API key
-- already issued to RunCoach, and every activity, stays attached to the same
-- athlete. Nothing is dropped or renamed.

-- ---------------------------------------------------------------- athletes --

-- Supabase Auth user (email magic link). Null for Strava-only accounts.
alter table athletes add column if not exists auth_user_id uuid unique;
alter table athletes add column if not exists email text;

-- Which Strava athlete this account is linked to. Previously implied by `id`;
-- explicit now, because an email-first account gets a generated id and links
-- Strava afterwards.
alter table athletes add column if not exists strava_athlete_id text unique;
update athletes set strava_athlete_id = id where strava_athlete_id is null and id ~ '^[0-9]+$';

-- ------------------------------------------------------------- connections --

-- Credentials for non-Strava sources. Strava keeps its own `strava_tokens`
-- table: it works, and migrating live OAuth tokens buys nothing.
--
-- `credentials` is AES-256-GCM ciphertext produced by the API with a key that
-- exists only in the server environment (CONNECTIONS_ENCRYPTION_KEY). A dump of
-- this table does not yield working keys.
create table if not exists connections (
  athlete_id          text        not null references athletes(id) on delete cascade,
  provider            text        not null check (provider in ('intervals')),
  -- The provider's own athlete id, for display and for API paths.
  external_id         text        not null,
  external_name       text,
  credentials         text        not null,
  status              text        not null default 'active' check (status in ('active', 'reauthorize_required', 'error')),
  last_error          text,
  last_synced_at      timestamptz,
  -- Incremental-sync cursor for this source alone.
  last_activity_date  timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  primary key (athlete_id, provider)
);

alter table connections enable row level security;
alter table connections force row level security;
revoke all on connections from anon, authenticated;

drop trigger if exists connections_touch_updated_at on connections;
create trigger connections_touch_updated_at
  before update on connections
  for each row execute function touch_updated_at();

-- -------------------------------------------------------------- activities --

-- Where each activity came from. Existing rows are Strava (API or export, both
-- keyed by Strava activity id).
alter table activities add column if not exists source text not null default 'strava'
  check (source in ('strava', 'intervals', 'import'));

-- Set when this row is the same run as another stored row, reported by a
-- different source. Every read filters these out, so a run that reached Runman
-- through both Strava and Intervals.icu counts once. Kept rather than deleted,
-- so a wrong match is recoverable by clearing the column.
alter table activities add column if not exists duplicate_of text references activities(id) on delete set null;

create index if not exists activities_athlete_canonical_idx
  on activities (athlete_id, start_date desc) where duplicate_of is null;
