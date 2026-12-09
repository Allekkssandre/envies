-- La Magie de Noël : fin de l'épreuve des flocons, avant la clôture de la semaine de blizzard.
-- Après `trial_until`, on ne peut plus tenter l'épreuve : les avantages non obtenus sont perdus.
-- Nul : l'épreuve reste ouverte jusqu'à la clôture de la semaine.
alter table public.magic_games add column trial_until timestamptz;
