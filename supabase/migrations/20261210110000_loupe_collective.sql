-- La Magie de Noël : bilan de l'épreuve des flocons et Loupe collective.
-- À la clôture de l'épreuve, un bilan part à tous (`trial_report_at`, réservé avant l'envoi).
-- Une Loupe pas encore jouée passe au vote de tous les joueurs : chacun désigne deux joueurs,
-- une seule fois, jusqu'à `loupe_vote_until` (ou plus tôt si tout le monde a voté). La Loupe
-- examine alors les plus désignés, ex aequo compris (`loupe_vote_result`).
-- Lue et écrite par le serveur seulement (RLS sans politique).
alter table public.magic_games
  add column trial_report_at timestamptz,
  add column loupe_vote_until timestamptz,
  add column loupe_vote_count smallint not null default 0,
  add column loupe_vote_closed_at timestamptz,
  add column loupe_vote_result jsonb;

create table public.magic_loupe_votes (
  santa_id   uuid not null references public.magic_games (santa_id) on delete cascade,
  voter      uuid not null references public.santa_participants (id) on delete cascade,
  targets    uuid[] not null check (cardinality(targets) = 2 and targets[1] <> targets[2]),
  created_at timestamptz not null default now(),
  primary key (santa_id, voter)
);

alter table public.magic_loupe_votes enable row level security;
revoke all on public.magic_loupe_votes from anon, authenticated;
