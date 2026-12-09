-- La Magie de Noël : coup de blizzard, décidé par l'organisation pour une semaine
-- (`magic_games.blizzard_round`, nulle par défaut). Pendant cette semaine, chaque joueur peut tenter
-- une fois l'épreuve des flocons (`magic_trials`). Récompense chiffrée dans `secret` : pour un Père
-- Noël, un indice sur une flamme soufflée ; pour un Krampus, le droit de souffler une bougie.
-- Lue et écrite par le serveur seulement (RLS sans politique).
alter table public.magic_games add column blizzard_round smallint;

create table public.magic_trials (
  participant_id uuid primary key references public.santa_participants (id) on delete cascade,
  santa_id       uuid not null references public.magic_games (santa_id) on delete cascade,
  round          smallint not null,
  -- Suite de flocons à reproduire (un chiffre par flocon).
  sequence       text not null,
  started_at     timestamptz not null default now(),
  finished_at    timestamptz,
  success        boolean,
  -- Récompense chiffrée ; nulle tant que l'épreuve n'est pas finie.
  secret         text
);
create index magic_trials_santa_idx on public.magic_trials (santa_id);

alter table public.magic_trials enable row level security;
revoke all on public.magic_trials from anon, authenticated;
