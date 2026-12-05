-- La Magie de Noël : manche de sanction, décidée par l'organisation (le Haut Conseil des Pères
-- Noël). Pendant la semaine `sanction_round` : les désignations des Krampus sont publiées dans la
-- gazette mais ne comptent pas pour démasquer, et la Magie ne peut que monter (pas de sabotage,
-- pas de perte pour une erreur ; un Krampus démasqué la fait toujours remonter). La gazette de
-- cette semaine explique la sanction. Nul : aucune sanction, la partie suit ses règles normales.
alter table public.magic_games add column sanction_round smallint;
