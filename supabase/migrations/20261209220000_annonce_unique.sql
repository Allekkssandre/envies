-- La Magie de Noël : annonce du coup de blizzard envoyée une seule fois.
-- `announced_at` : envoi fait (plus jamais d'autre). `announce_key_hash` : empreinte SHA-256 d'une
-- clé à usage unique qui permet à l'organisation de déclencher l'envoi tout de suite ; effacée
-- dès l'envoi.
alter table public.magic_games
  add column announced_at timestamptz,
  add column announce_key_hash text;
