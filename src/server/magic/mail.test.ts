import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { reminderMail } = await import("./mail");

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
