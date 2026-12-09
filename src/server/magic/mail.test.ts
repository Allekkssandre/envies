import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { blizzardMail, reminderMail } = await import("./mail");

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
