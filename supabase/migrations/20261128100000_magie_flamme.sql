-- La Magie de Noël : la flamme (docs/14-magie-de-noel.md § La flamme et le Miracle).
-- Une flamme par joueur au plus. Elle arrive « confiée » (lit_round nul), puis est allumée
-- (lit_round) et confiée à une seule autre personne (passed_to). Un Krampus peut la souffler :
-- cette décision est chiffrée dans `secret`, car elle trahirait son rôle.
-- Lue et écrite par le serveur seulement (RLS sans politique).
create table public.magic_flames (
  participant_id uuid primary key references public.santa_participants (id) on delete cascade,
  santa_id       uuid not null references public.magic_games (santa_id) on delete cascade,
  -- Qui l'a confiée ; nul pour les premières flammes, confiées par les lutins.
  giver          uuid references public.santa_participants (id) on delete set null,
  -- Semaine où la bougie a été allumée ; nul tant qu'elle ne l'est pas.
  lit_round      smallint,
  -- À qui la flamme a été confiée ensuite ; une seule fois.
  passed_to      uuid references public.santa_participants (id) on delete set null,
  -- { blown?: semaine } chiffré.
  secret         text not null,
  created_at     timestamptz not null default now()
);
create index magic_flames_santa_idx on public.magic_flames (santa_id);

alter table public.magic_flames enable row level security;
revoke all on public.magic_flames from anon, authenticated;
