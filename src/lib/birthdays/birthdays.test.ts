import { describe, expect, it } from "vitest";
import {
  addDays,
  countdownLabel,
  daysBetween,
  formatBirthday,
  formatWeekday,
  nextOccurrence,
  parisToday,
  sortUpcoming,
  type Ymd,
} from "./dates";
import { dayMail, daySubject, ofMonth, testMail } from "./mail";
import { parseBirthdayLine } from "./parse";
import { planDay, type PlanBirthday } from "./plan";

const Y = 2026;

describe("parseBirthdayLine", () => {
  const ok = (input: string) => {
    const r = parseBirthdayLine(input, Y);
    if (!r.ok) throw new Error(`${input} → ${r.problem}`);
    return r.value;
  };

  it("lit le prénom et la date en toutes lettres", () => {
    expect(ok("Marine 12 mars")).toEqual({ name: "Marine", day: 12, month: 3, year: null });
    expect(ok("Marine 12 mars 1990")).toEqual({ name: "Marine", day: 12, month: 3, year: 1990 });
    expect(ok("1er avril Tonton Paul")).toEqual({ name: "Tonton Paul", day: 1, month: 4, year: null });
    expect(ok("Léa 3 févr. 2001")).toEqual({ name: "Léa", day: 3, month: 2, year: 2001 });
    expect(ok("Thomas 15 Août")).toEqual({ name: "Thomas", day: 15, month: 8, year: null });
    expect(ok("Mamie 25 déc")).toEqual({ name: "Mamie", day: 25, month: 12, year: null });
  });

  it("lit les dates en chiffres", () => {
    expect(ok("Marine 12/03")).toEqual({ name: "Marine", day: 12, month: 3, year: null });
    expect(ok("Marine 12/03/1990")).toEqual({ name: "Marine", day: 12, month: 3, year: 1990 });
    expect(ok("Marine 12.03.90")).toEqual({ name: "Marine", day: 12, month: 3, year: 1990 });
    expect(ok("Hugo 04-07-12")).toEqual({ name: "Hugo", day: 4, month: 7, year: 2012 });
    expect(ok("Hugo 2012-07-04")).toEqual({ name: "Hugo", day: 4, month: 7, year: 2012 });
  });

  it("retire les mots de liaison et garde les noms composés", () => {
    expect(ok("Marine, née le 12 mars").name).toBe("Marine");
    expect(ok("Jean-Pierre Martin : 2/11").name).toBe("Jean-Pierre Martin");
    expect(ok("Jean, Paul 12/03").name).toBe("Jean, Paul");
  });

  it("accepte le 29 février sans année, ou avec une année bissextile", () => {
    expect(ok("Léon 29 février")).toMatchObject({ day: 29, month: 2, year: null });
    expect(ok("Léon 29/02/2000")).toMatchObject({ day: 29, month: 2, year: 2000 });
    expect(parseBirthdayLine("Léon 29/02/2001", Y)).toEqual({ ok: false, problem: "invalid-date" });
  });

  it("explique ce qui manque", () => {
    expect(parseBirthdayLine("", Y)).toEqual({ ok: false, problem: "empty" });
    expect(parseBirthdayLine("Marine", Y)).toEqual({ ok: false, problem: "date" });
    expect(parseBirthdayLine("12 mars", Y)).toEqual({ ok: false, problem: "name" });
    expect(parseBirthdayLine("Marine 31/04", Y)).toEqual({ ok: false, problem: "invalid-date" });
    expect(parseBirthdayLine("Marine 12/13", Y)).toEqual({ ok: false, problem: "invalid-date" });
    expect(parseBirthdayLine("Marine 12/03/2031", Y)).toEqual({ ok: false, problem: "future" });
  });
});

describe("dates", () => {
  it("prend le jour de Paris, pas celui du serveur", () => {
    // 31 décembre 23:30 UTC = 1er janvier 00:30 à Paris
    expect(parisToday(Date.UTC(2026, 11, 31, 23, 30))).toEqual({ y: 2027, m: 1, d: 1 });
    // 30 juin 22:30 UTC = 1er juillet 00:30 à Paris (heure d'été)
    expect(parisToday(Date.UTC(2026, 5, 30, 22, 30))).toEqual({ y: 2026, m: 7, d: 1 });
  });

  it("trouve la prochaine date fêtée", () => {
    const today: Ymd = { y: 2026, m: 12, d: 19 };
    expect(nextOccurrence({ day: 19, month: 12 }, today)).toEqual({ y: 2026, m: 12, d: 19 });
    expect(nextOccurrence({ day: 18, month: 12 }, today)).toEqual({ y: 2027, m: 12, d: 18 });
    expect(nextOccurrence({ day: 2, month: 1 }, today)).toEqual({ y: 2027, m: 1, d: 2 });
  });

  it("fête le 29 février le 28 les années non bissextiles", () => {
    expect(nextOccurrence({ day: 29, month: 2 }, { y: 2027, m: 1, d: 10 })).toEqual({ y: 2027, m: 2, d: 28 });
    expect(nextOccurrence({ day: 29, month: 2 }, { y: 2028, m: 1, d: 10 })).toEqual({ y: 2028, m: 2, d: 29 });
  });

  it("compte les jours à travers les mois et les années", () => {
    expect(daysBetween({ y: 2026, m: 12, d: 19 }, { y: 2027, m: 1, d: 2 })).toBe(14);
    expect(addDays({ y: 2026, m: 12, d: 25 }, 7)).toEqual({ y: 2027, m: 1, d: 1 });
    // passage à l'heure d'été : toujours des jours entiers
    expect(daysBetween({ y: 2027, m: 3, d: 27 }, { y: 2027, m: 3, d: 29 })).toBe(2);
  });

  it("trie du plus proche au plus lointain, avec l'âge atteint", () => {
    const rows = [
      { name: "Zoé", day: 2, month: 1, year: 1990 },
      { name: "Anne", day: 19, month: 12, year: null },
      { name: "Bob", day: 2, month: 1, year: null },
    ];
    const sorted = sortUpcoming(rows, { y: 2026, m: 12, d: 19 });
    expect(sorted.map((r) => [r.name, r.inDays, r.age])).toEqual([
      ["Anne", 0, null],
      ["Bob", 14, null],
      ["Zoé", 14, 37],
    ]);
  });

  it("écrit les dates en français", () => {
    expect(formatBirthday({ day: 1, month: 4, year: 1990 })).toBe("1er avril 1990");
    expect(formatBirthday({ day: 12, month: 3, year: null })).toBe("12 mars");
    expect(formatWeekday({ y: 2027, m: 1, d: 1 })).toBe("vendredi 1er janvier");
    expect(countdownLabel(0)).toBe("Aujourd'hui");
    expect(countdownLabel(1)).toBe("Demain");
    expect(countdownLabel(7)).toBe("Dans 7 jours");
  });
});

const b = (name: string, day: number, month: number, year: number | null = null): PlanBirthday => ({
  id: name,
  name,
  day,
  month,
  year,
  note: null,
  listUrl: null,
});

describe("planDay", () => {
  const book = [
    b("Marine", 2, 1, 1990),
    b("Thomas", 26, 12),
    b("Léa", 20, 12),
    b("Paul", 19, 12),
    b("Ana", 21, 12),
  ];

  it("rappelle à 14 jours, 7 jours, la veille et le jour même, et rien d'autre", () => {
    const plan = planDay(book, { y: 2026, m: 12, d: 19 });
    expect(plan?.reminders.map((r) => [r.name, r.kind])).toEqual([
      ["Paul", "j0"],
      ["Léa", "j1"],
      ["Thomas", "j7"],
      ["Marine", "j14"],
    ]);
    expect(plan?.month).toBeNull();
    expect(plan?.kinds).toEqual(["j0", "j1", "j7", "j14"]);
  });

  it("n'envoie rien les jours sans rappel", () => {
    expect(planDay(book, { y: 2026, m: 12, d: 23 })).toBeNull();
  });

  it("le 1er du mois, ajoute la synthèse du mois, par jour", () => {
    const plan = planDay(book, { y: 2027, m: 1, d: 1 });
    expect(plan?.month?.entries.map((e) => [e.name, e.date.d, e.age])).toEqual([["Marine", 2, 37]]);
    expect(plan?.reminders.map((r) => [r.name, r.kind])).toEqual([["Marine", "j1"]]);
    expect(plan?.kinds).toEqual(["mois", "j1"]);
  });

  it("le 1er du mois sans anniversaire dans le mois, pas de synthèse", () => {
    expect(planDay(book, { y: 2027, m: 3, d: 1 })).toBeNull();
  });

  it("met le 29 février dans la synthèse de février, le 28", () => {
    const plan = planDay([b("Léon", 29, 2, 2000)], { y: 2027, m: 2, d: 1 });
    expect(plan?.month?.entries.map((e) => [e.date.d, e.age])).toEqual([[28, 27]]);
  });
});

describe("mails", () => {
  const url = "https://exemple.fr/anniversaires/merin-abc123";

  it("écrit l'objet avec les mots du rappel", () => {
    const one = planDay([b("Marine", 20, 12)], { y: 2026, m: 12, d: 19 })!;
    expect(daySubject(one)).toBe("Anniversaire de Marine : c'est demain");
    const two = planDay([b("Marine", 20, 12), b("Tom", 26, 12)], { y: 2026, m: 12, d: 19 })!;
    expect(daySubject(two)).toBe("Anniversaire de Marine : c'est demain, et 1 autre rappel");
    const month = planDay([b("Marine", 12, 4)], { y: 2027, m: 4, d: 1 })!;
    expect(daySubject(month)).toBe("Les anniversaires d'avril");
    expect(ofMonth(1)).toBe("de janvier");
    expect(ofMonth(10)).toBe("d'octobre");
  });

  it("échappe les noms et met le lien du carnet", () => {
    const plan = planDay([{ ...b("<b>Marine</b>", 19, 12), listUrl: "https://exemple.fr/l/marine" }], {
      y: 2026,
      m: 12,
      d: 19,
    })!;
    const mail = dayMail("Merin", plan, url);
    expect(mail.html).not.toContain("<b>Marine</b>");
    expect(mail.html).toContain("&lt;b&gt;Marine&lt;/b&gt;");
    expect(mail.html).toContain(url);
    expect(mail.html).toContain("Voir sa liste d'envies");
    expect(mail.text).toContain("Aujourd'hui : <b>Marine</b>");
  });

  it("le mail d'essai montre les prochains anniversaires", () => {
    const upcoming = sortUpcoming([b("Marine", 20, 12)], { y: 2026, m: 12, d: 19 });
    const mail = testMail("Merin", upcoming, url);
    expect(mail.subject).toBe("Mail d'essai : vos rappels d'anniversaire");
    expect(mail.text).toContain("Demain : Marine, dimanche 20 décembre");
  });
});
