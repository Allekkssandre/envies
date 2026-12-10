-- La Magie de Noël : une main tendue à un joueur démasqué, décidée par l'organisation.
-- `redemption` : réglage en base (joueur, ouverture, échéance, textes et effets), jamais dans le
-- code. Le joueur répond une fois, oui ou non ; sans réponse à l'échéance, `silence`.
-- Envoi de l'offre et décision réservés en base avant leurs effets.
alter table public.magic_games
  add column redemption jsonb,
  add column redemption_sent_at timestamptz,
  add column redemption_choice text check (redemption_choice in ('yes', 'no', 'silence')),
  add column redemption_decided_at timestamptz;
