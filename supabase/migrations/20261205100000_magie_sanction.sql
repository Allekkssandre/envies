-- La Magie de Noël : manche de sanction, décidée par l'organisation (le Haut Conseil des Pères
-- Noël). Pendant la semaine `sanction_round` : les désignations des Krampus sont publiées dans la
-- gazette mais ne comptent pas pour démasquer, et les Krampus cachés n'éteignent pas de Magie
-- (pas de sabotage ; le démasquage garde ses effets, +2 ou −1). La gazette de
-- cette semaine explique la sanction. Nul : aucune sanction, la partie suit ses règles normales.
alter table public.magic_games add column sanction_round smallint;
