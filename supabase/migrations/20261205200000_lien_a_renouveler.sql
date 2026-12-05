-- Secret Santa : lien personnel à renouveler au prochain rappel de La Magie de Noël.
-- Le rappel crée un lien neuf pour chaque participant marqué, l'envoie dans le mail, puis efface
-- la marque. L'ancien lien ne vaut plus. Si le mail ne part pas, l'ancien lien est rétabli et la
-- marque reste. Marque posée par l'organisation, en base (jamais par un joueur).
alter table public.santa_participants add column renew_link boolean not null default false;
