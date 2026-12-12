import {
  alibiWeeks,
  CATCH_GAIN,
  CERT_ROUND,
  POINTS,
  ROUNDS,
  SABOTAGE,
  WRONG_LOSS,
  type AtoutKind,
  type Clue,
  type PointKind,
  type Role,
} from "./engine";
import type { Gazette } from "./types";

// Textes du jeu (docs/14-magie-de-noel.md § Textes). Chaleureux, simples, sans point
// d'exclamation ni tiret long. On raconte une histoire de Noël, on ne lit pas un règlement.

/** Part de la Magie de départ sous laquelle elle vacille (boule à neige et gazette). */
export const SERENE_RATIO = 0.6;

export const ROLE_LABEL: Record<Role, string> = { pn: "Père Noël", gr: "Krampus" };
export const CAMP_LABEL: Record<Role, string> = { pn: "les Pères Noël", gr: "les Krampus" };

/** Sous le nom du rôle, sur la carte. */
export const ROLE_MISSION: Record<Role, string> = {
  pn: "Protégez la Magie de Noël et trouvez qui sont les Krampus.",
  gr: "Faites tomber la Magie de Noël à zéro sans que l'on découvre qui vous êtes.",
};

/** La lettre du Pôle Nord, en tête de page : la même pour tous, elle ne trahit aucun rôle. */
export const INTRO_LETTER: string[] = [
  `Cette année, des Krampus (saboteurs anti-Noël) se sont cachés parmi les Pères Noël, et chacun d'eux, tant qu'il n'est pas démasqué, éteindra ${SABOTAGE} point de la Magie de Noël à la fin de chaque semaine.`,
  "Désignez une personne que vous suspectez d'être un Krampus sur cette page chaque semaine. Plus vite les Krampus sont démasqués, plus la Magie de Noël a de chances d'être sauvée.",
];

/** Sous la carte, une fois retournée : comment jouer, en une phrase. */
export const ROLE_HOWTO: Record<Role, string> = {
  pn: "Chaque semaine, désignez la personne que vous soupçonnez d'être un Krampus, en vous aidant des indices de la gazette et de votre pouvoir.",
  gr: "Ne vous faites pas démasquer : vous éteignez la Magie sans rien faire, et vous pouvez désigner des Pères Noël pour détourner les soupçons sur eux.",
};

export function clueText(clue: Clue): string {
  switch (clue.t) {
    case "letters":
      return `Des traces dans la neige : le prénom d'un Krampus compte ${clue.n} lettres.`;
    case "range":
      return `Une lettre oubliée près de la cheminée : le prénom d'un Krampus commence par une lettre entre ${clue.from} et ${clue.to}.`;
    case "has":
      return `Des traces dans la neige : le prénom d'un Krampus contient la lettre ${clue.letter}.`;
    case "length":
      return `Une lettre oubliée près de la cheminée : le prénom d'un Krampus compte ${clue.n} lettres ${clue.op === "max" ? "ou moins" : "ou plus"}.`;
    case "innocent":
      return `Les lutins ont vérifié : ni ${clue.names[0]} ni ${clue.names[1]} ne sont des Krampus.`;
    case "among":
      return `Les lutins ont flairé une piste : un Krampus se cache parmi ${clue.names[0]}, ${clue.names[1]} et ${clue.names[2]}.`;
  }
}

const points = (n: number) => (n > 1 ? `${n} points` : `${n} point`);

export type Story = {
  /** « Ouverture » ou « Semaine 3 ». */
  when: string;
  headline: string;
  paragraphs: string[];
};

/** La gazette racontée : un gros titre, puis quelques phrases. */
/** Manche de sanction : la décision du Haut Conseil des Pères Noël, en tête de gazette. */
export const SANCTION_HEADLINE = "Le Haut Conseil sanctionne les Krampus";
export const SANCTION_TEXT: string[] = [
  "Les lutins ont détecté une activité illégale des Krampus : manipulation des votes et usurpation d'identité de Pères Noël. La Magie de Noël en a souffert de façon déloyale. Le Haut Conseil des Pères Noël a donc décidé de sanctionner les Krampus par un gel provisoire, pour cette manche seulement.",
  "Cette semaine, les désignations des Krampus figurent au carnet mais ne comptent pas pour démasquer, et leur présence ne fait pas baisser la Magie. Tout point gagné reste acquis. Dès la semaine prochaine, la partie reprend normalement.",
];

export function gazetteStory(g: Gazette): Story {
  if (g.end === "miracle") {
    const lit = g.flames?.lit ?? 0;
    return {
      when: "Le soir de la révélation",
      headline: "Le Miracle de Noël",
      paragraphs: [
        `La Magie de Noël s'était éteinte. Mais ${lit > 1 ? `${lit} bougies brûlaient encore` : "une bougie brûlait encore"}, confiées de main en main pendant les dernières semaines.`,
        g.debt
          ? `Ce soir, elles ont remboursé une dette de ${points(-g.debt)} et rallumé la Magie à ${g.after}. Les Pères Noël ont sauvé Noël.`
          : `Ce soir, elles ont rallumé la Magie à ${g.after}. Les Pères Noël ont sauvé Noël.`,
      ],
    };
  }
  if (g.round === 0) {
    return {
      when: "Ouverture",
      headline: "La Magie de Noël s'allume",
      paragraphs: [
        "Cette année, des Krampus (saboteurs de Noël) se sont glissés parmi les joueurs. Chaque semaine où ils restent cachés, ils éteignent un peu de Magie. Personne ne sait qui ils sont, sauf eux.",
        `La Magie de Noël brille à ${g.after}. En dessous de ${Math.ceil(g.after * SERENE_RATIO)}, elle commence à vaciller. Aux Pères Noël de la protéger en démasquant les Krampus.`,
        "Un conseil des lutins : ne croyez pas tout ce que vous lisez. Une fois dans la partie, chaque Krampus peut glisser un faux indice dans ces colonnes.",
      ],
    };
  }
  const end = endText(g);
  if (g.storm !== undefined) return blizzardStory(g, end);
  let headline: string;
  const paragraphs: string[] = g.sanction ? [...SANCTION_TEXT] : [];
  if (g.unmasked?.role === "gr") {
    headline = "Un Krampus démasqué";
    paragraphs.push(
      g.dark
        ? `Le masque de ${g.unmasked.name} est tombé : c'était bien un Krampus.`
        : g.accusation > 0
          ? `Le masque de ${g.unmasked.name} est tombé : c'était bien un Krampus. Il ne pourra plus éteindre de Magie, et la Magie reprend des couleurs (+${g.accusation}).`
          : `Le masque de ${g.unmasked.name} est tombé : c'était bien un Krampus. Il ne pourra plus éteindre de Magie.`,
    );
  } else if (g.unmasked) {
    headline = "Erreur sur la personne";
    paragraphs.push(
      g.dark
        ? `Le masque de ${g.unmasked.name} est tombé, mais c'était un Père Noël.`
        : `Le masque de ${g.unmasked.name} est tombé, mais c'était un Père Noël. Cette erreur coûte de la Magie (−${-g.accusation || WRONG_LOSS}).`,
    );
  } else if (g.missed === "tie") {
    headline = "Les avis sont partagés";
    paragraphs.push("Égalité dans les désignations : personne n'a été démasqué cette semaine.");
  } else if (g.missed === "threshold") {
    headline = "Les soupçons s'éparpillent";
    paragraphs.push(
      "Les désignations se sont trop dispersées : aucun nom n'a réuni assez de voix pour être démasqué.",
    );
  } else {
    headline = "Une semaine bien calme";
    paragraphs.push(
      g.sanction
        ? "Personne n'a été démasqué cette semaine."
        : "Personne n'a désigné de Krampus présumé cette semaine.",
    );
  }
  if (g.sabotage) {
    paragraphs.push(
      g.sabotage === SABOTAGE
        ? `Pendant ce temps, le Krampus encore caché a éteint ${points(g.sabotage)} de Magie.`
        : `Pendant ce temps, dans l'ombre, les Krampus encore cachés ont éteint ${points(g.sabotage)} de Magie.`,
    );
  }
  if (g.certs) {
    paragraphs.push(
      "Les lutins ont confié à chaque Père Noël le nom d'un joueur qui n'est pas un Krampus. Regardez sous votre carte.",
    );
  }
  if (g.night) {
    paragraphs.push(...nightStory(g.night));
    if (!end) headline = "La Nuit des Krampus";
  }
  if (g.held) {
    paragraphs.push(HELD_TEXT);
    headline = "La Magie de Noël s'est éteinte";
  }
  if (g.flames) paragraphs.push(flameStory(g));
  return {
    when: `Semaine ${g.round}`,
    headline: end ?? (g.sanction ? SANCTION_HEADLINE : headline),
    paragraphs,
  };
}

/** Coup de blizzard : deux démasquages, la perte du blizzard, la dette et les bougies. */
function blizzardStory(g: Gazette, end: string | null): Story {
  const caught = [g.unmasked, g.unmasked2].filter((u): u is NonNullable<typeof u> => Boolean(u));
  const paragraphs: string[] = [
    caught.length === 2
      ? "Le blizzard a soufflé sur le Pôle Nord : les deux personnes les plus désignées ont été démasquées."
      : caught.length === 1
        ? "Le blizzard a soufflé sur le Pôle Nord, mais une seule personne a réuni assez de voix pour être démasquée."
        : "Le blizzard a soufflé sur le Pôle Nord, mais les désignations n'ont démasqué personne.",
    ...caught.map((u) =>
      u.role === "gr"
        ? `Le masque de ${u.name} est tombé : c'était bien un Krampus.`
        : `Le masque de ${u.name} est tombé, mais c'était un Père Noël.`,
    ),
  ];
  if (g.accusation > 0) paragraphs.push(`La Magie reprend des couleurs (+${g.accusation}).`);
  if (g.accusation < 0) paragraphs.push(`Ces erreurs coûtent de la Magie (−${-g.accusation}).`);
  if (g.storm) {
    paragraphs.push(
      `Le blizzard n'a pas emporté tous les Krampus. Ceux qui restent cachés éteignent ${points(g.sabotage + g.storm)} de Magie.`,
    );
  }
  if (g.debt !== undefined && g.debt < 0) {
    paragraphs.push(`La Magie tombe sous zéro : une dette de ${points(-g.debt)}.`);
  }
  if (g.flames) paragraphs.push(flameStory(g));
  if (g.end === "suspended") {
    paragraphs.push(
      "Assez de bougies brûlent encore pour rembourser la dette : le Miracle attend la révélation.",
    );
  } else if (g.end === "zero" && (g.flames?.lit ?? 0) > 0) {
    paragraphs.push("Les bougies qui brûlent encore ne suffisent pas à rembourser la dette.");
  }
  return { when: `Semaine ${g.round}`, headline: end ?? "Le blizzard est passé", paragraphs };
}

/** La Nuit des Krampus, racontée dans la gazette de la semaine où elle tombe. */
export function nightStory(night: NonNullable<Gazette["night"]>): string[] {
  const recruits =
    night.recruits > 1
      ? `Cette nuit, les Krampus ont frappé aux portes. ${night.recruits} Pères Noël ont cédé et rejoint leurs rangs en secret.`
      : "Cette nuit, les Krampus ont frappé aux portes. Un Père Noël a cédé et rejoint leurs rangs en secret.";
  const hidden =
    night.hidden > 1
      ? `Ils sont désormais ${night.hidden} à se cacher parmi vous.`
      : "Un seul Krampus se cache désormais parmi vous.";
  const projection =
    night.projection <= 0
      ? "À ce rythme, si personne ne les démasque, la Magie de Noël s'éteindra avant la fin de la partie."
      : `À ce rythme, si personne ne les démasque, il ne restera que ${points(night.projection)} de Magie à la fin de la partie.`;
  const names = night.returned ?? [];
  const returned = names.length
    ? names.length > 1
      ? `Dans le même temps, les lutins ont rendu leur bonnet rouge à ${names.slice(0, -1).join(", ")} et ${names[names.length - 1]}, de retour parmi les Pères Noël.`
      : `Dans le même temps, les lutins ont rendu son bonnet rouge à ${names[0]}, de retour parmi les Pères Noël.`
    : null;
  const drain = night.drain ? `En partant, les Krampus ont emporté ${points(night.drain)} de Magie.` : null;
  return [
    night.recruits ? `${recruits} ${hidden}` : hidden,
    ...(drain ? [drain] : []),
    ...(returned ? [returned] : []),
    projection,
    "Les secrets des lutins disaient vrai quand ils ont été donnés. Depuis, certains ont changé de camp.",
    "Les lutins murmurent pourtant qu'une flamme confiée de main en main peut sauver Noël à la dernière seconde.",
  ];
}

/** Le bilan de la flamme dans la gazette. */
export function flameStory(g: Pick<Gazette, "flames" | "night" | "end">): string {
  const { lit, blown } = g.flames!;
  if (g.night) {
    return lit > 1
      ? `Les lutins ont confié les ${lit} premières flammes. À chacun de les faire passer.`
      : "Les lutins ont confié la première flamme. À chacun de la faire passer.";
  }
  const candles =
    lit > 1 ? `${lit} bougies brûlent.` : lit === 1 ? "Une bougie brûle." : "Aucune bougie ne brûle.";
  const blownText =
    blown > 1
      ? ` Cette semaine, ${blown} flammes ont été soufflées.`
      : blown === 1
        ? " Cette semaine, une flamme a été soufflée."
        : "";
  if (g.end === "suspended") {
    return `${candles}${blownText} Rendez-vous le soir de la révélation.`;
  }
  if (g.end)
    return `${lit > 1 ? `${lit} bougies veillaient` : lit === 1 ? "Une bougie veillait" : "Aucune bougie ne veillait"} sur Noël.`;
  return `${candles}${blownText}`;
}

/** Dans la gazette de la semaine où la Magie s'éteint après la Nuit, des bougies brûlant encore. */
export const HELD_TEXT =
  "La Magie de Noël s'est éteinte. Pourtant, quelque part, des bougies brûlent encore : tant qu'elles veillent, la partie continue jusqu'à la dernière semaine. Désignez toujours, chaque Krampus démasqué compte pour le classement, et gardez vos flammes allumées.";

/** Sur la page, pendant une semaine jouée Magie éteinte. */
export const DARK_TEXT =
  "La Magie de Noël s'est éteinte, mais des bougies brûlent encore : la partie continue jusqu'à la dernière semaine. Vos désignations comptent toujours pour le classement.";

/** Pour le joueur recruté pendant la Nuit des Krampus, sur sa page et dans son mail. */
export const RETURNED_TEXT =
  "Cette nuit, les lutins vous ont rendu votre bonnet rouge. Vous voilà Père Noël : vous pouvez de nouveau désigner, et vous jouez désormais pour sauver la Magie de Noël.";

export const RECRUITED_TEXT =
  "Cette nuit, les Krampus vous ont recruté. Vous êtes désormais un Krampus : chaque semaine où vous restez caché, vous éteignez de la Magie. Les autres Krampus vous connaissent, et vous les connaissez. Personne d'autre ne le sait.";

export function endText(g: Pick<Gazette, "winner" | "end">): string | null {
  if (g.end === "suspended") {
    return "La Magie de Noël s'est éteinte. Pourtant, quelque part, des bougies brûlent encore.";
  }
  if (g.end === "miracle") return "Les bougies ont rallumé la Magie. Les Pères Noël ont sauvé Noël.";
  if (g.end === "zero") return "La dernière étincelle s'est éteinte. Les Krampus ont gagné.";
  if (g.end === "all-caught") return "Tous les Krampus sont démasqués. Les Pères Noël ont sauvé Noël.";
  if (g.end === "last-round") return "La Magie a tenu jusqu'au bout. Les Pères Noël ont sauvé Noël.";
  return null;
}

export const RULES: string[] = [
  "Au début de la partie, le hasard désigne quelques Krampus, environ un joueur sur quatre. Tous les autres sont des Pères Noël. L'objectif des Krampus est simple : saboter la Magie de Noël.",
  "Les Krampus savent qui sont les autres Krampus. Les Pères Noël, eux, ne savent rien.",
  `La Magie de Noël est un compteur commun. Chaque Krampus que personne n'a encore démasqué retire ${SABOTAGE} point de Magie à la fin de chaque semaine.`,
  `La partie dure ${ROUNDS} semaines. Chaque semaine, vous pouvez désigner une personne que vous soupçonnez d'être un Krampus.`,
  "À la fin de la semaine, la personne la plus désignée est démasquée : son vrai rôle est révélé à tous.",
  `Si c'est un Krampus, il cesse de retirer de la Magie et la Magie regagne ${CATCH_GAIN} points. Si c'est un Père Noël, la Magie perd ${WRONG_LOSS} point.`,
  "À la fin de chaque semaine, la Gazette du Pôle Nord raconte ce qui s'est passé, donne un indice sur l'identité d'un Krampus et montre qui a désigné qui : ce sont des indices précieux.",
  `À la fin de la semaine ${CERT_ROUND}, chaque Père Noël reçoit en secret le nom d'un joueur qui n'est pas un Krampus. Les Krampus, eux, peuvent prétendre avoir reçu un nom aussi…`,
  "Si la Magie tombe à zéro, les Krampus ont gagné. Si elle tient jusqu'à la fin de la dernière semaine, ou si tous les Krampus sont démasqués avant, les Pères Noël ont sauvé Noël.",
  "Chaque joueur a aussi un pouvoir, à jouer une seule fois s'il le souhaite. Les Pères Noël ont la Loupe : ils choisissent deux joueurs et apprennent en secret si au moins l'un des deux est un Krampus.",
  "Les Krampus choisissent entre la Fausse piste, qui remplace l'indice d'une gazette par un faux, et l'Alibi, qui fait que pendant deux semaines une Loupe ne trouve rien de suspect chez eux. Les indices ne sont donc pas toujours vrais.",
  `Chacun marque aussi des points personnels, pour le classement général publié à la révélation des rôles. Père Noël : ${POINTS.flair} points chaque semaine où vous désignez un Krampus encore caché, ${POINTS.catch} de plus s'il est démasqué, ${-POINTS.wrong} de moins si la personne que vous désignez est démasquée et se révèle Père Noël. Krampus : ${POINTS.camouflage} points chaque semaine traversée sans être démasqué, ${POINTS.scheme} si vous faites démasquer un Père Noël en le désignant, ${-POINTS.caught} de moins la semaine où vous êtes démasqué. Ces points ne changent rien à la Magie.`,
  "À vous de jouer.",
];

/** Nom court d'une ligne du barème. */
export const POINT_LABEL: Record<PointKind, string> = {
  flair: "Bon flair",
  catch: "Krampus démasqué",
  wrong: "Erreur sur la personne",
  camouflage: "Camouflage",
  caught: "Démasqué",
  scheme: "Manigance réussie",
  decoy: "Fausse route",
  cover: "Couverture",
  trick: "Fausse piste suivie",
  wit: "Coup d'intelligence",
};

/** Le barème, ligne par ligne, pour un rôle. */
export const POINT_RULES: Record<Role, { kind: PointKind; text: string }[]> = {
  pn: [
    { kind: "flair", text: "chaque semaine où vous désignez un Krampus encore caché" },
    { kind: "catch", text: "en plus, si ce Krampus est démasqué cette semaine-là" },
    { kind: "wrong", text: "si la personne que vous désignez est démasquée et se révèle Père Noël" },
  ],
  gr: [
    { kind: "camouflage", text: "chaque semaine traversée sans être démasqué" },
    { kind: "scheme", text: "si vous désignez un Père Noël et qu'il est démasqué" },
    { kind: "caught", text: "la semaine où vous êtes démasqué" },
  ],
};

export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");

/** Une ligne de points racontée : « Semaine 2 · Bon flair sur Léa ». */
export function pointLineText(l: { kind: PointKind; round: number; target: string | null }): string {
  const on = l.target
    ? l.kind === "flair" || l.kind === "catch"
      ? ` sur ${l.target}`
      : ` : ${l.target}`
    : "";
  return `Semaine ${l.round} · ${POINT_LABEL[l.kind]}${on}`;
}

/** Résumé du détail d'un joueur au classement : « 3 bons flairs, 1 Krampus démasqué ». */
export function pointDetailText(detail: Partial<Record<PointKind, number>>): string {
  const parts: [PointKind, string, string][] = [
    ["flair", "bon flair", "bons flairs"],
    ["catch", "Krampus démasqué", "Krampus démasqués"],
    ["wrong", "erreur", "erreurs"],
    ["camouflage", "semaine camouflée", "semaines camouflées"],
    ["scheme", "manigance réussie", "manigances réussies"],
    ["decoy", "fausse route", "fausses routes"],
    ["cover", "couverture", "couvertures"],
    ["trick", "fausse piste suivie", "fausses pistes suivies"],
    ["wit", "coup d'intelligence", "coups d'intelligence"],
  ];
  return parts
    .filter(([k]) => detail[k])
    .map(([k, one, many]) => `${detail[k]} ${detail[k]! > 1 ? many : one}`)
    .join(", ");
}

export function formatMoment(iso: string): string {
  return new Date(iso).toLocaleString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Paris",
  });
}

export const ATOUT_NAME: Record<AtoutKind, string> = {
  loupe: "La Loupe",
  fausse_piste: "La Fausse piste",
  alibi: "L'Alibi",
};

export const ATOUT_TEXT: Record<AtoutKind, string> = {
  loupe:
    "Choisissez deux joueurs. Les lutins vous diront en secret si au moins l'un des deux est un Krampus. Une seule fois dans la partie, alors choisissez bien.",
  fausse_piste:
    "Remplacez l'indice de la prochaine gazette par un faux, choisi parmi ceux que les lutins vous proposent. Tout le monde le lira comme un vrai.",
  alibi:
    "Pendant cette semaine et la suivante, si un Père Noël utilise sa Loupe sur vous, les lutins ne trouveront rien de suspect. À jouer au bon moment.",
};

/** Ce que le joueur lit une fois son atout joué. */
export function atoutResultText(a: {
  kind: AtoutKind;
  round: number;
  loupe?: { names: [string, string]; found: boolean };
  clue?: Clue;
}): string {
  if (a.kind === "loupe" && a.loupe) {
    const [x, y] = a.loupe.names;
    return a.loupe.found
      ? `Semaine ${a.round}, les lutins ont regardé de près ${x} et ${y} : au moins l'un des deux est un Krampus.`
      : `Semaine ${a.round}, les lutins ont regardé de près ${x} et ${y} : ils n'ont rien trouvé de suspect.`;
  }
  if (a.kind === "fausse_piste" && a.clue) {
    return `Votre fausse piste paraît dans la gazette de fin de semaine ${a.round} : « ${clueText(a.clue)} »`;
  }
  const weeks = alibiWeeks(a.round);
  return weeks.length > 1
    ? `Votre alibi vous couvre les semaines ${weeks[0]} et ${weeks[weeks.length - 1]} : pendant ce temps, aucune Loupe ne trouvera rien de suspect chez vous.`
    : `Votre alibi vous couvre la semaine ${a.round} : pendant ce temps, aucune Loupe ne trouvera rien de suspect chez vous.`;
}

/** La flamme, sur la page du joueur. */
export const FLAME_TEXT = {
  none: "Aucune flamme ne vous a encore été confiée. Les lutins murmurent qu'une flamme confiée de main en main peut sauver Noël à la dernière seconde.",
  received:
    "Une flamme vous a été confiée. Allumez votre bougie, puis confiez la flamme à quelqu'un en qui vous avez confiance. Les lutins disent que chaque bougie compte.",
  blowHint:
    "Ou soufflez-la : elle ne sauvera pas Noël. Mais la gazette dira qu'une flamme s'est éteinte, et la personne qui vous l'a confiée pourrait le deviner.",
  lit: "Votre bougie brûle. À qui confier la flamme ? Une seule personne, et vous ne saurez pas ce qu'elle en fera.",
  litAlone: "Votre bougie brûle. Tout le monde a déjà reçu une flamme : la vôtre veille sur Noël.",
  blown: "Vous avez soufflé la flamme. Elle ne brûlera pour personne.",
  closed: "La partie est terminée : les flammes ne passent plus de main en main.",
} as const;

export const flamePassedText = (name: string) => `Votre bougie brûle. Vous avez confié la flamme à ${name}.`;

export const FLAME_SNUFFED_TEXT =
  "Le blizzard a soufflé votre bougie : un Krampus l'a éteinte cette semaine. La flamme ne passe plus.";

/** Coup de blizzard : l'épreuve des flocons, sur la page du joueur. */
export const TRIAL_TEXT = {
  title: "L'épreuve des flocons",
  intro:
    "Le blizzard souffle sur le Pôle Nord. Les flocons s'allument un à un : regardez bien, puis touchez-les dans le même ordre. La suite s'allonge à chaque tour, jusqu'à 14 flocons.",
  stakes: "Une seule tentative. En cas d'échec, aucune conséquence : l'avantage est simplement perdu.",
  rewardPn: "Si vous réussissez, les lutins vous donnent deux noms. L'un des deux a soufflé une flamme.",
  rewardGr:
    "Si les deux Krampus réussissent l'épreuve avant la fin, le blizzard soufflera deux bougies au hasard. Tout le monde saura que des bougies ont été soufflées, sans savoir par qui. Sinon, rien ne se passe.",
  warn: "Ne quittez pas la page pendant l'épreuve : une épreuve interrompue est perdue.",
  watch: "Regardez la suite…",
  play: "À vous.",
  lost: "Épreuve manquée. Aucune conséquence, mais l'avantage est perdu.",
  interrupted: "Épreuve interrompue : l'avantage est perdu.",
  noClue: "Épreuve réussie. Mais les lutins n'ont aucune flamme soufflée à vous révéler.",
  loupePick:
    "Épreuve réussie, et les lutins vous réservaient une surprise : au lieu d'un indice, vous gagnez une Loupe. Choisissez deux joueurs : les lutins vous diront en secret si au moins l'un des deux est un Krampus.",
  pactWaiting:
    "Épreuve réussie. Si l'autre Krampus réussit aussi avant la fin de l'épreuve, le blizzard soufflera deux bougies au hasard.",
  pactDone: "Les deux Krampus ont réussi l'épreuve : le blizzard a soufflé deux bougies au hasard.",
  closed: "L'épreuve est close.",
  loupeToVote:
    "Votre Loupe n'a pas été jouée avant la fin de l'épreuve : elle passe au vote de tous les joueurs.",
} as const;

export const trialClueText = (a: string, b: string, at: string) =>
  `Épreuve réussie. Les lutins sont formels : soit ${a}, soit ${b} a soufflé une flamme, celle qui lui avait été confiée le ${formatMoment(at)}.`;

export const trialLoupeText = (x: string, y: string, found: boolean) =>
  found
    ? `Les lutins ont regardé de près ${x} et ${y} : au moins l'un des deux est un Krampus.`
    : `Les lutins ont regardé de près ${x} et ${y} : ils n'ont rien trouvé de suspect.`;

export const trialUntilText = (until: string) =>
  `L'épreuve est ouverte jusqu'au ${formatMoment(until)}. Ensuite, les avantages non obtenus sont perdus.`;

export function snuffedCountText(n: number): string {
  if (n === 0) return "Aucune bougie n'a encore été soufflée par le blizzard.";
  return n === 1 ? "Le blizzard a déjà soufflé une bougie." : `Le blizzard a déjà soufflé ${n} bougies.`;
}

// ---------------------------------------------------------------------------
// Loupe collective
// ---------------------------------------------------------------------------

/** « A », « A et B », « A, B et C ». */
export function nameList(names: readonly string[]): string {
  if (names.length < 2) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} et ${names[names.length - 1]}`;
}

export const LOUPE_VOTE_TEXT = {
  title: "La Loupe de tous",
  pick: "Désignez deux joueurs. La Loupe examinera les deux plus désignés, ex aequo compris, et dira si au moins l'un d'eux est un Krampus.",
  final: "Un vote validé est définitif.",
  alibi: "Une Loupe ne voit rien chez un joueur couvert par un alibi.",
  watch: "Les joueurs encore en jeu votent pour la Loupe. Le résultat sera annoncé à tous.",
  closing: "Le vote est clos. Les lutins préparent le résultat.",
  none: "Personne n'a voté : la Loupe n'a rien examiné.",
  tie: "Les plus désignés étaient ex aequo : la Loupe les a tous examinés.",
} as const;

export const loupeVoteIntro = (count: number) =>
  count > 1
    ? `${count} Loupes n'ont pas été jouées à temps : les lutins les confient à tous les joueurs.`
    : "Une Loupe n'a pas été jouée à temps : les lutins la confient à tous les joueurs.";

export const loupeVoteMineText = (a: string, b: string) => `Vous avez désigné ${a} et ${b}.`;

export const loupeVoteCountText = (votes: number, total: number) =>
  `${votes} ${votes > 1 ? "votes" : "vote"} sur ${total}.`;

export const loupeVoteUntilText = (iso: string) =>
  `Le vote ferme le ${formatMoment(iso)}, ou plus tôt si tout le monde a voté.`;

export const loupeVoteResultText = (names: readonly string[], found: boolean) => {
  if (!names.length) return LOUPE_VOTE_TEXT.none;
  const who = nameList(names);
  if (names.length === 1)
    return found
      ? `La Loupe a examiné ${who} : c'est un Krampus.`
      : `La Loupe a examiné ${who} : elle n'a rien trouvé de suspect.`;
  const some = names.length === 2 ? "au moins l'un des deux" : "au moins l'un d'eux";
  return found
    ? `La Loupe a examiné ${who} : ${some} est un Krampus.`
    : `La Loupe a examiné ${who} : elle n'a rien trouvé de suspect.`;
};
