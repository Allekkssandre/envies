import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { blizzardMail, lastFlameMail, loupeResultMail, reminderMail, storyMail, trialReportMail } =
  await import("./mail");

const base = {
  title: "Secret Santa",
  url: "https://exemple.fr/lutins/moi/abc/jeu",
  round: 4,
  deadline: "dimanche 6 décembre à 21:25",
};

describe("reminderMail", () => {
  it("rappelle la clôture et mène au jeu par le lien personnel", () => {
    const mail = reminderMail("lou@exemple.fr", "Lou", base);
    expect(mail.subject).toBe("La Magie de Noël : dernière ligne droite pour désigner");
    expect(mail.text).toContain("La semaine 4 se termine dimanche 6 décembre à 21:25.");
    expect(mail.html).toContain('href="https://exemple.fr/lutins/moi/abc/jeu"');
    expect(mail.text).not.toContain("renouvelé");
  });

  it("annonce le lien renouvelé et donne la nouvelle page du tirage", () => {
    const mail = reminderMail("lou@exemple.fr", "Lou", {
      ...base,
      renewed: { tirageUrl: "https://exemple.fr/lutins/moi/abc" },
    });
    expect(mail.text).toContain("votre lien personnel a été renouvelé");
    expect(mail.text).toContain("L'ancien ne fonctionne plus");
    expect(mail.text).toContain("https://exemple.fr/lutins/moi/abc");
  });

  it("n'a pas de point d'exclamation", () => {
    const mail = reminderMail("lou@exemple.fr", "Lou", { ...base, renewed: { tirageUrl: "x" } });
    expect(mail.text).not.toContain("!");
  });
});

describe("blizzardMail", () => {
  const mail = blizzardMail("lou@exemple.fr", "Lou", {
    title: "Secret Santa",
    url: "https://exemple.fr/lutins/moi/abc/jeu",
    deadline: "vendredi 11 décembre à 21:25",
    trialUntil: "jeudi 10 décembre à 21:00",
  });

  it("annonce le mini-jeu de mémoire et son échéance", () => {
    expect(mail.text).toContain("mini-jeu de mémoire");
    expect(mail.text).toContain("ouvert jusqu'au jeudi 10 décembre à 21:00");
    expect(mail.text).toContain("Fin du mini-jeu : jeudi 10 décembre à 21:00");
  });

  it("dit que les deux Krampus doivent réussir pour souffler deux bougies", () => {
    expect(mail.text).toContain("Si les deux Krampus réussissent le jeu");
    expect(mail.text).toContain("deux bougies au hasard");
    expect(mail.text).not.toContain("!");
  });
});

describe("trialReportMail", () => {
  const facts = {
    title: "Secret Santa",
    url: "https://exemple.fr/lutins/moi/abc/jeu",
    deadline: "vendredi 11 décembre à 21:25",
    canVote: true,
    done: 10,
    total: 11,
    won: 3,
    lost: 7,
    krampusBoth: false,
    snuffed: 0,
    lit: 8,
    allPlayed: true,
    loupes: 0,
    voteUntil: null,
  };

  it("donne le bilan sans Loupe", () => {
    const mail = trialReportMail("lou@exemple.fr", "Lou", facts);
    expect(mail.subject).toBe("La Magie de Noël : bilan de l'épreuve des flocons");
    expect(mail.text).toContain("10 joueurs sur 11 ont tenté l'épreuve : 3 l'ont réussie, 7 l'ont échouée.");
    expect(mail.text).toContain("Ce n'est pas le cas : aucune bougie n'est soufflée.");
    expect(mail.text).toContain("Il reste 8 bougies allumées en jeu.");
    expect(mail.text).toContain("Tous les pouvoirs ont été joués.");
    expect(mail.text).not.toContain("Loupe");
    expect(mail.text).not.toContain("!");
  });

  it("confie la Loupe restante au vote de tous", () => {
    const mail = trialReportMail("lou@exemple.fr", "Lou", {
      ...facts,
      allPlayed: false,
      loupes: 1,
      voteUntil: "vendredi 11 décembre à 09:00",
    });
    expect(mail.text).toContain("Tous les pouvoirs n'ont pas été joués.");
    expect(mail.text).toContain("Une Loupe n'a pas été jouée à temps");
    expect(mail.text).toContain("Un vote validé est définitif.");
    expect(mail.text).toContain("Fin du vote de la Loupe : vendredi 11 décembre à 09:00");
    expect(mail.text).toContain("Voter pour la Loupe");
  });

  it("un Krampus démasqué ne vote pas", () => {
    const mail = trialReportMail("lou@exemple.fr", "Lou", {
      ...facts,
      canVote: false,
      loupes: 1,
      voteUntil: "vendredi 11 décembre à 09:00",
    });
    expect(mail.text).toContain("Les joueurs encore en jeu désignent chacun deux joueurs.");
    expect(mail.text).not.toContain("Voter pour la Loupe");
  });
});

describe("loupeResultMail", () => {
  const base = { title: "Secret Santa", url: null, deadline: "vendredi 11 décembre à 21:25" };

  it("dit ce que la Loupe a vu", () => {
    const mail = loupeResultMail("lou@exemple.fr", "Lou", { ...base, names: ["Lou", "Max"], found: true });
    expect(mail.text).toContain("La Loupe a examiné Lou et Max : au moins l'un des deux est un Krampus.");
  });

  it("signale les ex aequo", () => {
    const mail = loupeResultMail("lou@exemple.fr", "Lou", {
      ...base,
      names: ["Lou", "Max", "Zoé"],
      found: false,
    });
    expect(mail.text).toContain("La Loupe a examiné Lou, Max et Zoé : elle n'a rien trouvé de suspect.");
    expect(mail.text).toContain("ex aequo");
  });
});

describe("storyMail", () => {
  it("reprend les textes réglés en base", () => {
    const mail = storyMail("lou@exemple.fr", "Lou", {
      title: "Secret Santa",
      url: "https://exemple.fr/lutins/moi/abc/jeu",
      subject: "Objet",
      heading: "Titre",
      paragraphs: ["Premier.", "Second."],
      cta: "Voir la partie",
      clue: { label: "Fin des désignations", text: "vendredi 11 décembre à 21:25" },
    });
    expect(mail.subject).toBe("Objet");
    expect(mail.text).toContain("Premier.");
    expect(mail.text).toContain("Fin des désignations : vendredi 11 décembre à 21:25");
    expect(mail.html).toContain('href="https://exemple.fr/lutins/moi/abc/jeu"');
  });
});

describe("lastFlameMail", () => {
  it("donne des idées aux Pères Noël, en liste, sans promettre de points", () => {
    const mail = lastFlameMail("lou@exemple.fr", "Lou", { ...base, role: "pn" });
    expect(mail.subject).toBe("La Magie de Noël : une dernière mission pour les Pères Noël");
    expect(mail.text).toContain("- Prenez une photo de groupe.");
    expect(mail.html).toContain("<li");
    expect(mail.text).toContain("Ce ne sont que des suggestions. À vous d'être inventifs.");
    expect(mail.text).toContain("Ces actions ne donnent pas de points.");
  });

  it("donne aux Krampus des idées de sabotage", () => {
    const mail = lastFlameMail("lou@exemple.fr", "Lou", { ...base, role: "gr" });
    expect(mail.subject).toBe("La Magie de Noël : une dernière chance pour les Krampus");
    expect(mail.text).toContain("- Remplacez un cadeau par des clémentines.");
    expect(mail.text).toContain("vrais cadeaux compris");
  });
});
