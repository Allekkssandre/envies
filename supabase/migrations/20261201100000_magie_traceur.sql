-- La Magie de Noël : traceur d'accès (« encre rouge »).
-- Chaque passage par un lien personnel laisse une trace : appareil (cookie posé par le proxy),
-- empreinte de l'adresse IP et de son réseau, navigateur, ville. Une ligne par combinaison,
-- avec un compteur : le sondage régulier de la page ne fait pas grossir la table.
-- L'adresse IP n'est jamais stockée en clair : HMAC côté serveur, comparable mais illisible.
-- Lue et écrite par le serveur seulement (RLS sans politique). Aucun joueur ne la voit.
create table public.magic_access (
  participant_id uuid not null references public.santa_participants (id) on delete cascade,
  santa_id       uuid not null references public.santas (id) on delete cascade,
  -- Empreinte de la combinaison (appareil, IP, navigateur, action), calculée par le serveur.
  key            text not null,
  -- Identifiant aléatoire du cookie `envies_appareil` ; nul si le navigateur refuse les cookies.
  device         text,
  ip_hash        text,
  -- Même empreinte, sur le réseau (/24 en IPv4, /64 en IPv6) : une box ou un opérateur mobile.
  net_hash       text,
  user_agent     text,
  city           text,
  country        text,
  -- tirage, jeu, vue, vote, atout, flamme, note.
  action         text not null,
  hits           integer not null default 1,
  first_seen     timestamptz not null default now(),
  last_seen      timestamptz not null default now(),
  primary key (participant_id, key)
);
create index magic_access_santa_idx on public.magic_access (santa_id);

alter table public.magic_access enable row level security;
revoke all on public.magic_access from anon, authenticated;

create or replace function public.trace_access(
  p_santa uuid,
  p_participant uuid,
  p_key text,
  p_device text,
  p_ip_hash text,
  p_net_hash text,
  p_user_agent text,
  p_city text,
  p_country text,
  p_action text
) returns void
language sql
set search_path to ''
as $$
  insert into public.magic_access
    (participant_id, santa_id, key, device, ip_hash, net_hash, user_agent, city, country, action)
  values
    (p_participant, p_santa, p_key, p_device, p_ip_hash, p_net_hash, left(p_user_agent, 400),
     left(p_city, 80), left(p_country, 8), p_action)
  on conflict (participant_id, key) do update
    set hits = public.magic_access.hits + 1, last_seen = now();
$$;
revoke execute on function public.trace_access(uuid, uuid, text, text, text, text, text, text, text, text)
  from public, anon, authenticated;

-- Encre rouge : un même appareil, une même IP ou un même navigateur sur le même réseau
-- utilisé avec les liens de plusieurs joueurs. Le signal « appareil » est le plus fort.
create view public.magic_access_shared
with (security_invoker = true) as
with tagged as (
  select a.*, p.first_name
  from public.magic_access a
  join public.santa_participants p on p.id = a.participant_id
),
signals as (
  select santa_id, 'appareil' as signal, device as value, first_name, participant_id, first_seen, last_seen, hits
  from tagged where device is not null
  union all
  select santa_id, 'ip', ip_hash, first_name, participant_id, first_seen, last_seen, hits
  from tagged where ip_hash is not null
  union all
  select santa_id, 'reseau+navigateur', net_hash || '|' || md5(coalesce(user_agent, '')),
         first_name, participant_id, first_seen, last_seen, hits
  from tagged where net_hash is not null
)
select
  santa_id,
  signal,
  value,
  array_agg(distinct first_name order by first_name) as players,
  count(distinct participant_id) as player_count,
  min(first_seen) as first_seen,
  max(last_seen) as last_seen,
  sum(hits) as hits
from signals
group by santa_id, signal, value
having count(distinct participant_id) > 1;

revoke all on public.magic_access_shared from anon, authenticated;
