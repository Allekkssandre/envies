-- La Magie de Noël : récompense spéciale de l'épreuve des flocons, posée par l'organisation pour
-- un joueur (jamais visible avant la réussite). `loupe` : au lieu de l'indice sur une flamme
-- soufflée, un Père Noël qui réussit gagne une Loupe à jouer pendant la semaine.
alter table public.magic_players add column trial_prize text check (trial_prize in ('loupe'));
