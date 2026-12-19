# 15 — Anniversaires

Sous-section du site, sous `/anniversaires`. Une personne tient un carnet des anniversaires de ses proches. Elle ajoute un anniversaire en une ligne. Elle reçoit des rappels par mail.

## Routes

| Route | Contenu |
|---|---|
| `/anniversaires` | Présentation en 4 étapes, carnets ouverts sur l'appareil, création (prénom, adresse mail, mot de passe). |
| `/anniversaires/[slug]` | Le carnet. Verrouillé : mot de passe ou lien secret `#cle=…`. Jamais indexé. |
| `/api/cron/anniversaires` | Envoi des rappels du jour (Vercel Cron, en-tête `Authorization: Bearer CRON_SECRET`). |

L'adresse du carnet finit par 6 caractères aléatoires : elle ne se devine pas. Un carnet est privé : seule la personne qui a le mot de passe ou le lien secret le voit.

## Accès

Même modèle que le Secret Santa : mot de passe (scrypt) ou lien secret, puis un cookie signé `envies_bday_{id}` garde l'accès 30 jours. « Verrouiller cet appareil » efface le cookie. Toutes les écritures passent par les actions serveur de `src/server/actions/birthdays.ts`, qui vérifient le cookie.

## Ajouter un anniversaire

Un seul champ : « Ajouter un anniversaire ». La personne écrit un prénom et une date. Une ligne sous le champ montre ce qui sera enregistré, ou ce qui manque.

Formes reconnues (`src/lib/birthdays/parse.ts`, pur et testé) :

- `Marine 12 mars`, `Marine 12 mars 1990`, `1er avril Paul`, abréviations (`12 sept.`), avec ou sans accents ;
- `Marine 12/03`, `12-03-1990`, `12.03.90`, `1990-03-12` ;
- mots autour du prénom ignorés : `Marine, née le 12 mars 1990`.

Une année sur 2 chiffres prend le siècle qui ne donne pas une date future. Une date qui n'existe pas (31/04) ou future est refusée. L'année est facultative : sans elle, pas d'âge.

Un anniversaire déjà présent (même prénom sans accents, même jour, même mois) est refusé. 500 anniversaires au plus par carnet.

La fiche (clic sur une ligne) modifie le prénom, la date, une note facultative et la liste d'envies liée. Seules les listes publiques et visibles sont proposées. Le lien de la liste arrive avec les rappels.

Suppression douce, « Annuler » pendant 8 s, purge après 30 jours (`purgeDeletedBirthdays`, tâche quotidienne de maintenance).

## Dates

Toutes les dates sont des jours du calendrier de Paris (`Europe/Paris`), calculés sur le serveur. Un anniversaire du 29 février se fête le 28 février les années non bissextiles. Le carnet trie par prochain anniversaire et groupe par mois.

## Rappels

`src/lib/birthdays/plan.ts`, pur et testé.

- Rappel 14 jours avant, 7 jours avant, la veille et le jour même.
- Le 1er de chaque mois : la fiche des anniversaires du mois. Pas de fiche si le mois est vide.
- Un seul mail par jour et par carnet : les rappels et la fiche du mois partent ensemble.
- Le cron passe à 6 h 07 UTC (7 h 07 l'hiver, 8 h 07 l'été à Paris).
- Une ligne `birthday_mails (book_id, sent_on)` est réservée avant l'envoi. Un second passage le même jour ne renvoie rien.
- Les rappels partent seulement si « Recevoir les rappels par mail » est activé et si une adresse est enregistrée.

Contrôles du cron :

- `?preview=jour|mois|essai` : le HTML d'un mail d'exemple, sans base ni secret ;
- `?date=AAAA-MM-JJ` (avec le secret) : simulation pour ce jour, rien ne part.

## Mails

`src/lib/birthdays/mail.ts`, pur. Expéditeur affiché « Anniversaires », même envoi que le Secret Santa (Gmail, puis Brevo).

| Cas | Objet |
|---|---|
| Un rappel | `Anniversaire de Marine : c'est demain` |
| Plusieurs rappels | `Anniversaire de Marine : c'est aujourd'hui, et 2 autres rappels` |
| Fiche du mois seule | `Les anniversaires de janvier` |
| Mail d'essai | `Mail d'essai : vos rappels d'anniversaire` |

Le mail montre pour chaque rappel : le compte à rebours, le prénom, le jour de la semaine, l'âge, la note et le lien « Voir sa liste d'envies ». Puis le tableau du mois, le bouton « Ouvrir mon carnet » et la raison de l'envoi.

## Données

Migration `supabase/migrations/20261219100000_anniversaires.sql` : `birthday_books`, `birthday_book_secrets`, `birthdays`, `birthday_mails`. RLS active, aucun accès pour `anon`. La sauvegarde quotidienne contient les carnets (sans secret) et les anniversaires.

## Design

Ciel doré (`tex-ciel`), panneau papier, grain fin, halos. Titres avec `SplitTitle`. Le prochain anniversaire est mis en avant dans une carte. Chaque ligne a une pastille de date, et un compte à rebours à 30 jours ou moins. Cibles tactiles de 44 px. La fiche s'ouvre en feuille sur mobile et au centre sur desktop.
