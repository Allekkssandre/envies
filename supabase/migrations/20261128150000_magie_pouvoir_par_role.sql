-- La Magie de Noël : un pouvoir par rôle (docs/14-magie-de-noel.md). Un joueur qui change de camp
-- à la Nuit des Krampus peut jouer le pouvoir de son nouveau rôle, même s'il a joué celui de
-- l'ancien. Le serveur vérifie qu'il n'en joue qu'un par rôle ; la base, qu'il n'en joue qu'un
-- par semaine.
alter table public.magic_atouts drop constraint magic_atouts_pkey;
alter table public.magic_atouts add primary key (participant_id, round);
