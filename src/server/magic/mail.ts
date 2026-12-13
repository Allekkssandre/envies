import "server-only";
import type { Role } from "@/lib/magic/engine";
import {
  RECRUITED_TEXT,
  RETURNED_TEXT,
  clueText,
  endText,
  formatMoment,
  gazetteStory,
  LOUPE_VOTE_TEXT,
  loupeVoteIntro,
  loupeVoteResultText,
} from "@/lib/magic/texts";
import type { Gazette } from "@/lib/magic/types";
import type { Mail } from "@/server/santa/mail";

// Mails de La Magie de Noël. Jamais de rôle ni de secret personnel : seulement ce que la
// gazette dit à tout le monde, et le lien personnel vers le jeu.

const escape = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const NO_LINK = "Ouvrez le lien reçu pour le Secret Santa : le jeu vous attend en haut de la page.";

type Block = { kind: "p" | "clue" | "small" | "list"; text: string; label?: string; items?: string[] };

function layout(opts: {
  to: string;
  toName: string;
  subject: string;
  kicker: string;
  heading: string;
  blocks: Block[];
  url: string | null;
  cta: string;
}): Mail {
  const text = [
    `Bonjour ${opts.toName},`,
    "",
    ...opts.blocks.flatMap((b) => [
      b.kind === "clue"
        ? `${b.label ?? "Indice"} : ${b.text}`
        : b.kind === "list"
          ? [b.text, ...(b.items ?? []).map((i) => `- ${i}`)].join("\n")
          : b.text,
      "",
    ]),
    opts.url ? `${opts.cta} : ${opts.url}` : NO_LINK,
    "",
    "Ce lien est personnel. Ne le transférez pas.",
  ].join("\n");
  const body = opts.blocks
    .map((b) =>
      b.kind === "clue"
        ? `<p style="margin:0 0 18px;padding:14px 18px;border:1px solid #6B5A2E;border-radius:14px;background:#1A2740;color:#F3D9A0;font-size:16px;line-height:1.5"><span style="display:block;font-family:Arial,sans-serif;font-size:11px;letter-spacing:.2em;text-transform:uppercase;color:#C9A55C;margin-bottom:4px">${escape(b.label ?? "Indice")}</span>${escape(b.text)}</p>`
        : b.kind === "list"
          ? `<p style="margin:0 0 8px;font-size:17px;line-height:1.55;color:#EEF1F7">${escape(b.text)}</p><ul style="margin:0 0 16px;padding-left:22px;font-size:17px;line-height:1.55;color:#EEF1F7">${(b.items ?? []).map((i) => `<li style="margin:0 0 6px">${escape(i)}</li>`).join("")}</ul>`
          : b.kind === "small"
            ? `<p style="margin:0 0 14px;font-family:Arial,sans-serif;font-size:13px;line-height:1.5;color:#A9B4C8">${escape(b.text)}</p>`
            : `<p style="margin:0 0 14px;font-size:17px;line-height:1.55;color:#EEF1F7">${escape(b.text)}</p>`,
    )
    .join("");
  const cta = opts.url
    ? `<p style="margin:26px 0 8px"><a href="${escape(opts.url)}" style="display:inline-block;background:#E8C170;color:#141D30;text-decoration:none;font-family:Arial,sans-serif;font-weight:700;font-size:16px;padding:14px 28px;border-radius:999px">${escape(opts.cta)}</a></p>`
    : `<p style="margin:22px 0 8px;font-family:Arial,sans-serif;font-size:14px;color:#A9B4C8">${escape(NO_LINK)}</p>`;
  const html = `<!doctype html><html lang="fr"><body style="margin:0;background:#0E1626;font-family:Georgia,serif">
<div style="max-width:540px;margin:0 auto;padding:40px 24px;color:#EEF1F7">
<p style="font-family:Arial,sans-serif;font-size:12px;letter-spacing:.22em;text-transform:uppercase;color:#C9A55C;margin:0 0 10px">${escape(opts.kicker)}</p>
<h1 style="font-weight:400;font-size:32px;line-height:1.12;margin:0 0 24px;color:#F7E7C1">${escape(opts.heading)}</h1>
<p style="margin:0 0 14px;font-size:17px;line-height:1.55;color:#EEF1F7">Bonjour ${escape(opts.toName)},</p>
${body}${cta}
<p style="font-family:Arial,sans-serif;font-size:12px;color:#7D8AA3;margin:30px 0 0">Ce lien est personnel. Ne le transférez pas. Si ce mail est arrivé dans les indésirables, marquez-le comme « non spam » pour recevoir la gazette chaque semaine.</p>
</div></body></html>`;
  return { to: opts.to, toName: opts.toName, subject: opts.subject, text, html };
}

export function openingMail(
  to: string,
  firstName: string,
  c: { title: string; url: string | null; startsAt: string; gazette: Gazette },
): Mail {
  const started = new Date(c.startsAt).getTime() <= Date.now();
  return layout({
    to,
    toName: firstName,
    subject: "La Magie de Noël : votre rôle vous attend",
    kicker: c.title,
    heading: "La Magie de Noël s'allume",
    blocks: [
      {
        kind: "p",
        text: `En marge du Secret Santa « ${c.title} », un petit jeu commence. Le sort a désigné en secret quelques Krampus parmi les participants, environ un sur quatre. Chaque semaine où ils restent cachés, ils éteignent un peu de la Magie de Noël. Tous les autres sont des Pères Noël : à eux de découvrir qui sont les Krampus.`,
      },
      {
        kind: "p",
        text: started
          ? "Chaque semaine, vous pouvez désigner la personne que vous soupçonnez d'être un Krampus. Un clic suffit, et rien n'est obligatoire."
          : `À partir du ${formatMoment(c.startsAt)}, vous pourrez chaque semaine désigner la personne que vous soupçonnez d'être un Krampus. Un clic suffit, et rien n'est obligatoire.`,
      },
      {
        kind: "p",
        text: "Votre rôle vous attend sur votre page, face cachée. Personne d'autre que vous ne peut le voir.",
      },
      ...(c.gazette.clue ? [{ kind: "clue" as const, text: clueText(c.gazette.clue) }] : []),
    ],
    url: c.url,
    cta: "Découvrir mon rôle",
  });
}

export function gazetteMail(
  to: string,
  firstName: string,
  c: { title: string; url: string | null; gazette: Gazette; recruited?: boolean; returned?: boolean },
): Mail {
  const story = gazetteStory(c.gazette);
  const end = endText(c.gazette);
  return layout({
    to,
    toName: firstName,
    subject: end
      ? "La Magie de Noël : fin de partie"
      : `La Gazette du Pôle Nord, ${story.when.toLowerCase()}`,
    kicker: `La Gazette du Pôle Nord · ${story.when}`,
    heading: story.headline,
    blocks: [
      ...(c.recruited ? [{ kind: "clue" as const, label: "Votre rôle a changé", text: RECRUITED_TEXT }] : []),
      ...(c.returned ? [{ kind: "clue" as const, label: "Votre rôle a changé", text: RETURNED_TEXT }] : []),
      ...story.paragraphs.map((text) => ({ kind: "p" as const, text })),
      {
        kind: "p" as const,
        text: c.gazette.dark
          ? "La Magie de Noël reste éteinte."
          : `La Magie de Noël passe de ${c.gazette.before} à ${c.gazette.after}.`,
      },
      ...(c.gazette.clue ? [{ kind: "clue" as const, text: clueText(c.gazette.clue) }] : []),
      ...(c.gazette.votes.length
        ? [
            {
              kind: "small" as const,
              text: "Qui a désigné qui cette semaine : c'est dans le carnet de la gazette, sur votre page.",
            },
          ]
        : []),
    ],
    url: c.url,
    cta: end ? "Voir la fin de partie" : "Désigner un Krampus présumé",
  });
}

export function revealMail(
  to: string,
  firstName: string,
  c: {
    title: string;
    url: string | null;
    winner: Role | null;
    podium?: { name: string; points: number }[];
    /** Le Miracle de Noël : bougies allumées et Magie rallumée. */
    miracle?: { lit: number; magic: number } | null;
  },
): Mail {
  const podium = c.podium ?? [];
  const pts = (n: number) => (Math.abs(n) > 1 ? `${n} points` : `${n} point`);
  return layout({
    to,
    toName: firstName,
    subject: "La Magie de Noël : les rôles sont révélés",
    kicker: c.title,
    heading: "Les masques tombent",
    blocks: [
      ...(c.miracle
        ? [
            {
              kind: "clue" as const,
              label: "Le Miracle de Noël",
              text: `La Magie de Noël s'était éteinte. Mais ${c.miracle.lit > 1 ? `${c.miracle.lit} bougies brûlaient encore` : "une bougie brûlait encore"}, et elles l'ont rallumée à ${c.miracle.magic}.`,
            },
          ]
        : []),
      {
        kind: "p",
        text: `${c.winner ? `La partie est terminée, et la victoire revient aux ${c.winner === "pn" ? "Pères Noël" : "Krampus"}. ` : "La partie est terminée. "}Tous les rôles sont maintenant dévoilés : venez découvrir qui était Krampus, le classement général et les coulisses de la partie.`,
      },
      ...(podium.length
        ? [
            {
              kind: "clue" as const,
              label: "Le podium",
              text: podium.map((r, i) => `${i + 1}. ${r.name}, ${pts(r.points)}`).join(" · "),
            },
          ]
        : []),
    ],
    url: c.url,
    cta: "Voir les rôles",
  });
}

/** Révélation avec un film : le mail ne dit rien du résultat, il invite à voir le film sur la page. */
export function revealFilmMail(
  to: string,
  firstName: string,
  c: { title: string; url: string | null },
): Mail {
  return layout({
    to,
    toName: firstName,
    subject: "La Magie de Noël : le résultat",
    kicker: c.title,
    heading: "Le dernier chapitre",
    blocks: [
      {
        kind: "p",
        text: "La partie est terminée. Les lutins ont préparé un petit film pour vous révéler le résultat. Découvrez-le sur votre page.",
      },
    ],
    url: c.url,
    cta: "Découvrir le résultat",
  });
}

/** Une flamme vient d'être confiée au joueur, par quelqu'un qu'il ne connaît pas. */
/**
 * Rappel avant la clôture d'une semaine. `renewed` : le lien personnel vient d'être renouvelé,
 * l'ancien ne vaut plus ; le mail donne aussi le nouveau lien de la page du tirage.
 */
export function reminderMail(
  to: string,
  firstName: string,
  c: {
    title: string;
    url: string | null;
    round: number;
    /** « dimanche 6 décembre à 21:25 » */
    deadline: string;
    renewed?: { tirageUrl: string };
  },
): Mail {
  return layout({
    to,
    toName: firstName,
    subject: "La Magie de Noël : dernière ligne droite pour désigner",
    kicker: c.title,
    heading: "Dernière ligne droite",
    blocks: [
      {
        kind: "p",
        text: `La semaine ${c.round} se termine ${c.deadline}. C'est la dernière ligne droite pour désigner la personne que vous soupçonnez d'être un Krampus.`,
      },
      { kind: "p", text: "Vous pouvez désigner, ou changer d'avis, jusqu'à la dernière minute." },
      ...(c.renewed
        ? [
            {
              kind: "p" as const,
              text: `Par mesure de sécurité, votre lien personnel a été renouvelé. L'ancien ne fonctionne plus : utilisez le bouton ci-dessous pour le jeu, et ce lien pour votre page du tirage : ${c.renewed.tirageUrl}`,
            },
          ]
        : []),
      { kind: "small", text: "Les lutins comptent sur vous." },
    ],
    url: c.url,
    cta: "Désigner mon suspect",
  });
}

/** Annonce du coup de blizzard : règles de la dernière semaine et épreuve des flocons. */
export function blizzardMail(
  to: string,
  firstName: string,
  c: { title: string; url: string | null; deadline: string; trialUntil: string },
): Mail {
  return layout({
    to,
    toName: firstName,
    subject: "La Magie de Noël : coup de blizzard sur le Pôle Nord",
    kicker: c.title,
    heading: "Coup de blizzard sur le Pôle Nord",
    blocks: [
      {
        kind: "p",
        text: "Un Krampus est tombé la semaine dernière. Il en reste deux, cachés parmi vous. Pour cette dernière semaine, un blizzard se lève et change les règles.",
      },
      {
        kind: "p",
        text: "Cette semaine, les deux personnes les plus désignées sont démasquées. Si ce sont les deux derniers Krampus, Noël est sauvé. Sinon, chaque Krampus encore caché au coup de sifflet final éteint 4 points de Magie, en plus de son sabotage habituel.",
      },
      {
        kind: "p",
        text: "La Magie peut alors passer sous zéro. Seules les bougies allumées pourront rembourser cette dette : chaque bougie rallume un point. S'il y a plus de bougies que de points de dette, les Pères Noël gagnent. Sinon, les Krampus l'emportent.",
      },
      {
        kind: "p",
        text: `Dès maintenant, un mini-jeu de mémoire vous attend sur votre page : l'épreuve des flocons. Les flocons s'allument un à un, en une suite de plus en plus longue : reproduisez-la. Une seule tentative. En cas d'échec, aucune conséquence : l'avantage est simplement perdu. Le mini-jeu est ouvert jusqu'au ${c.trialUntil} : passé ce délai, les avantages non obtenus sont perdus.`,
      },
      {
        kind: "p",
        text: "Si vous réussissez le mini-jeu de mémoire, vous obtenez un avantage qui dépend de votre rôle. Un Père Noël qui réussit le jeu obtient deux noms : l'un des deux est le nom d'un joueur qui a soufflé une flamme durant la manche précédente. Si les deux Krampus réussissent le jeu avant cette échéance, le blizzard soufflera deux bougies au hasard ; sinon, rien ne se passe. Le nombre de bougies soufflées sera annoncé à tous, sans dire par qui.",
      },
      { kind: "clue", label: "Fin du mini-jeu", text: c.trialUntil },
      { kind: "clue", label: "Fin des désignations", text: c.deadline },
      { kind: "small", text: "Les lutins vous souhaitent bon courage dans la tempête." },
    ],
    url: c.url,
    cta: "Relever l'épreuve",
  });
}

/** Rappel de l'épreuve des flocons, aux joueurs qui ne l'ont pas encore tentée. */
export function trialReminderMail(
  to: string,
  firstName: string,
  c: { title: string; url: string | null; trialUntil: string },
): Mail {
  return layout({
    to,
    toName: firstName,
    subject: "La Magie de Noël : l'épreuve des flocons ferme ce soir",
    kicker: c.title,
    heading: "L'épreuve des flocons ferme ce soir",
    blocks: [
      {
        kind: "p",
        text: `L'épreuve des flocons ferme le ${c.trialUntil}. Vous ne l'avez pas encore tentée : c'est votre dernière chance d'obtenir l'avantage que les lutins réservent à ceux qui la réussissent.`,
      },
      { kind: "p", text: "Une seule tentative, à faire d'une traite." },
    ],
    url: c.url,
    cta: "Relever l'épreuve",
  });
}

export function flameMail(to: string, firstName: string, c: { title: string; url: string | null }): Mail {
  return layout({
    to,
    toName: firstName,
    subject: "La Magie de Noël : une flamme vous a été confiée",
    kicker: c.title,
    heading: "Une flamme vous a été confiée",
    blocks: [
      {
        kind: "p",
        text: "Quelqu'un vous a confié une flamme. Allumez votre bougie sur votre page, puis confiez-la à votre tour à quelqu'un en qui vous avez confiance.",
      },
      { kind: "small", text: "Les lutins disent que chaque bougie compte." },
    ],
    url: c.url,
    cta: "Allumer ma bougie",
  });
}

const plural = (n: number, one: string, many: string) => (n > 1 ? many : one);

export type TrialReportFacts = {
  done: number;
  total: number;
  won: number;
  lost: number;
  krampusBoth: boolean;
  snuffed: number;
  lit: number;
  allPlayed: boolean;
  loupes: number;
  voteUntil: string | null;
};

/** Bilan de l'épreuve des flocons, à tous, à sa clôture ; et la Loupe collective s'il en reste. */
export function trialReportMail(
  to: string,
  firstName: string,
  c: TrialReportFacts & { title: string; url: string | null; deadline: string; canVote: boolean },
): Mail {
  const blocks: Block[] = [
    {
      kind: "p",
      text: `${c.done} ${plural(c.done, "joueur", "joueurs")} sur ${c.total} ${plural(c.done, "a", "ont")} tenté l'épreuve : ${c.won} ${plural(c.won, "l'a réussie", "l'ont réussie")}, ${c.lost} ${plural(c.lost, "l'a échouée", "l'ont échouée")}.`,
    },
    {
      kind: "p",
      text: c.krampusBoth
        ? `Il fallait que les deux Krampus réussissent l'épreuve pour que le blizzard souffle des bougies. C'est le cas : le blizzard a soufflé ${c.snuffed} ${plural(c.snuffed, "bougie", "bougies")}.`
        : "Il fallait que les deux Krampus réussissent l'épreuve pour que le blizzard souffle des bougies. Ce n'est pas le cas : aucune bougie n'est soufflée.",
    },
    {
      kind: "p",
      text: `Il reste ${c.lit} ${plural(c.lit, "bougie allumée", "bougies allumées")} en jeu.`,
    },
    {
      kind: "p",
      text: c.allPlayed ? "Tous les pouvoirs ont été joués." : "Tous les pouvoirs n'ont pas été joués.",
    },
  ];
  if (c.loupes > 0) {
    blocks.push(
      {
        kind: "p",
        text: `${loupeVoteIntro(c.loupes)} ${
          c.canVote
            ? "Sur votre page, désignez deux joueurs. La Loupe examinera les deux plus désignés, ex aequo compris, et dira si au moins l'un d'eux est un Krampus."
            : "Les joueurs encore en jeu désignent chacun deux joueurs. La Loupe examinera les deux plus désignés, ex aequo compris, et dira si au moins l'un d'eux est un Krampus."
        }`,
      },
      {
        kind: "p",
        text: `${c.canVote ? `${LOUPE_VOTE_TEXT.final} ` : ""}Le vote ferme le ${c.voteUntil}, ou plus tôt si tout le monde a voté. Le résultat partira alors à tous. ${LOUPE_VOTE_TEXT.alibi}`,
      },
      { kind: "clue", label: "Fin du vote de la Loupe", text: c.voteUntil ?? c.deadline },
    );
  }
  blocks.push({ kind: "clue", label: "Fin des désignations", text: c.deadline });
  return layout({
    to,
    toName: firstName,
    subject: "La Magie de Noël : bilan de l'épreuve des flocons",
    kicker: c.title,
    heading: "L'épreuve des flocons est terminée",
    blocks,
    url: c.url,
    cta: c.loupes > 0 && c.canVote ? "Voter pour la Loupe" : "Voir la partie",
  });
}

/** Résultat de la Loupe collective, à tous. */
export function loupeResultMail(
  to: string,
  firstName: string,
  c: { title: string; url: string | null; names: string[]; found: boolean; deadline: string },
): Mail {
  const blocks: Block[] = [{ kind: "p", text: loupeVoteResultText(c.names, c.found) }];
  if (c.names.length > 2) blocks.push({ kind: "p", text: LOUPE_VOTE_TEXT.tie });
  if (c.names.length) blocks.push({ kind: "small", text: LOUPE_VOTE_TEXT.alibi });
  blocks.push({ kind: "clue", label: "Fin des désignations", text: c.deadline });
  return layout({
    to,
    toName: firstName,
    subject: "La Magie de Noël : résultat de la Loupe",
    kicker: c.title,
    heading: "Ce que la Loupe a vu",
    blocks,
    url: c.url,
    cta: "Voir la partie",
  });
}

/** Mail simple de l'organisation : textes réglés en base (main tendue). */
export function storyMail(
  to: string,
  firstName: string,
  c: {
    title: string;
    url: string | null;
    subject: string;
    heading: string;
    paragraphs: readonly string[];
    cta: string;
    clue?: { label: string; text: string };
  },
): Mail {
  return layout({
    to,
    toName: firstName,
    subject: c.subject,
    kicker: c.title,
    heading: c.heading,
    blocks: [
      ...c.paragraphs.map((text) => ({ kind: "p" as const, text })),
      ...(c.clue ? [{ kind: "clue" as const, label: c.clue.label, text: c.clue.text }] : []),
    ],
    url: c.url,
    cta: c.cta,
  });
}

/** Le dernier soir : des idées pour chaque camp, sans effet sur les points. */
export function lastFlameMail(
  to: string,
  firstName: string,
  c: { title: string; url: string | null; role: Role },
): Mail {
  const pn = c.role === "pn";
  return layout({
    to,
    toName: firstName,
    subject: pn
      ? "La Magie de Noël : une dernière mission pour les Pères Noël"
      : "La Magie de Noël : une dernière chance pour les Krampus",
    kicker: c.title,
    heading: pn ? "La flamme a besoin de vous" : "La flamme vacille encore",
    blocks: pn
      ? [
          {
            kind: "p",
            text: "La partie est finie, mais la Magie de Noël est encore fragile. Elle a fini à un seul point. Aujourd'hui, pendant le Secret Santa, vous pouvez la faire grandir.",
          },
          {
            kind: "list",
            text: "Voici quelques idées :",
            items: [
              "Servez à boire à quelqu'un avant qu'il le demande.",
              "Aidez en cuisine, ou débarrassez la table sans attendre qu'on vous le demande.",
              "Faites un vrai compliment à chaque personne de votre table.",
              "Prenez une photo de groupe.",
              "Levez votre verre pour remercier la personne qui vous reçoit.",
              "Racontez un bon souvenir de Noël.",
              "Réparez sans bruit ce que les Krampus dérangent.",
            ],
          },
          { kind: "p", text: "Ce ne sont que des suggestions. À vous d'être inventifs." },
          {
            kind: "p",
            text: "Les Krampus ont reçu un autre mail. Ils vont sans doute essayer de gâcher la fête. Ouvrez l'œil, mais restez discrets.",
          },
          {
            kind: "small",
            text: "Ces actions ne donnent pas de points. Le classement de la partie ne change pas.",
          },
        ]
      : [
          {
            kind: "p",
            text: "Les Pères Noël ont gagné, mais la Magie de Noël a fini à un seul point. Une petite flamme brûle encore. Aujourd'hui, pendant le Secret Santa, vous pouvez la faire trembler.",
          },
          {
            kind: "list",
            text: "Voici quelques idées de sabotage :",
            items: [
              "Cachez un objet indispensable sur le moment.",
              "Remplacez un cadeau par des clémentines.",
              "Accusez un Père Noël d'être un Krampus, avec des preuves inventées.",
              "Glissez dans la poche d'un Père Noël un mot qui dit : « Je sais ce que tu as fait. »",
              "Inventez une nouvelle règle pour l'ouverture des cadeaux, et faites-la respecter.",
              "Faites une grimace sur chaque photo de groupe.",
            ],
          },
          {
            kind: "p",
            text: "Ce ne sont que des suggestions. À vous d'être inventifs. Restez discrets, et ne faites de mal à personne.",
          },
          {
            kind: "p",
            text: "Les Pères Noël ont reçu un autre mail. Ils vont sans doute vous surveiller. Ne vous faites pas prendre.",
          },
          {
            kind: "small",
            text: "Ces sabotages ne donnent pas de points. Le classement de la partie ne change pas. Remettez tout en place avant la fin de la soirée, vrais cadeaux compris.",
          },
        ],
    url: c.url,
    cta: "Ouvrir ma page du jeu",
  });
}
