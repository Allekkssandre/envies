-- Retenue de la dernière semaine : votes clos à l'heure, résultat gardé jusqu'à la révélation.
alter table public.magic_games add column if not exists final_hold boolean not null default false;
