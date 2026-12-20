// Dates des anniversaires (docs/15-anniversaires.md). Tout se calcule en jours du calendrier,
// à l'heure de Paris : « aujourd'hui » est le jour de Paris, quelle que soit l'heure du serveur.

/** Un jour du calendrier. `m` va de 1 à 12. */
export type Ymd = { y: number; m: number; d: number };

export type BirthdayDate = { day: number; month: number; year: number | null };

export const TIME_ZONE = "Europe/Paris";

const MONTHS = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
];
const WEEKDAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

export const monthName = (m: number) => MONTHS[m - 1] ?? "";

const SHORT = ["janv", "févr", "mars", "avr", "mai", "juin", "juil", "août", "sept", "oct", "nov", "déc"];
/** Abréviation française, sans point : « janv », « févr », « déc ». */
export const monthShort = (m: number) => SHORT[m - 1] ?? "";

/** Le jour de Paris à cet instant. */
export function parisToday(now: Date | number = Date.now()): Ymd {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(now));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { y: get("year"), m: get("month"), d: get("day") };
}

export const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

export function daysInMonth(y: number, m: number): number {
  return [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1] ?? 0;
}

/** Le jour existe-t-il ? Sans année, le 29 février existe. */
export function isValidDate(day: number, month: number, year: number | null): boolean {
  if (!Number.isInteger(day) || !Number.isInteger(month) || month < 1 || month > 12 || day < 1) return false;
  return day <= daysInMonth(year ?? 2000, month);
}

const toUtc = (a: Ymd) => Date.UTC(a.y, a.m - 1, a.d);

/** Nombre de jours de `a` à `b` (positif si `b` est après `a`). */
export function daysBetween(a: Ymd, b: Ymd): number {
  return Math.round((toUtc(b) - toUtc(a)) / 86_400_000);
}

export function compareYmd(a: Ymd, b: Ymd): number {
  return toUtc(a) - toUtc(b);
}

export function addDays(a: Ymd, n: number): Ymd {
  const t = new Date(toUtc(a) + n * 86_400_000);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}

/** Date fêtée une année donnée : le 29 février se fête le 28 les années non bissextiles. */
export function occurrenceIn(year: number, b: Pick<BirthdayDate, "day" | "month">): Ymd {
  const d = Math.min(b.day, daysInMonth(year, b.month));
  return { y: year, m: b.month, d };
}

/** Prochaine date fêtée, aujourd'hui compris. */
export function nextOccurrence(b: Pick<BirthdayDate, "day" | "month">, today: Ymd): Ymd {
  const thisYear = occurrenceIn(today.y, b);
  return compareYmd(thisYear, today) >= 0 ? thisYear : occurrenceIn(today.y + 1, b);
}

/** Âge atteint à cette date fêtée, si l'année de naissance est connue. */
export function ageAt(b: BirthdayDate, occurrence: Ymd): number | null {
  if (b.year === null) return null;
  const age = occurrence.y - b.year;
  return age >= 0 ? age : null;
}

export type Upcoming<T> = T & { next: Ymd; inDays: number; age: number | null };

/** Les anniversaires du plus proche au plus lointain. À égalité, par nom. */
export function sortUpcoming<T extends BirthdayDate & { name: string }>(
  rows: T[],
  today: Ymd,
): Upcoming<T>[] {
  return rows
    .map((row) => {
      const next = nextOccurrence(row, today);
      return { ...row, next, inDays: daysBetween(today, next), age: ageAt(row, next) };
    })
    .sort((a, b) => a.inDays - b.inDays || a.name.localeCompare(b.name, "fr"));
}

/** « Aujourd'hui », « Demain », « Dans 12 jours ». */
export function countdownLabel(inDays: number): string {
  if (inDays === 0) return "Aujourd'hui";
  if (inDays === 1) return "Demain";
  return `Dans ${inDays} jours`;
}

/** « c'est aujourd'hui », « c'est demain », « c'est dans 7 jours ». */
export function countdownPhrase(inDays: number): string {
  if (inDays === 0) return "c'est aujourd'hui";
  if (inDays === 1) return "c'est demain";
  return `c'est dans ${inDays} jours`;
}

/** « 12 mars », « 1er avril », « 12 mars 1990 ». */
export function formatBirthday(b: BirthdayDate, withYear = true): string {
  const day = b.day === 1 ? "1er" : String(b.day);
  return `${day} ${monthName(b.month)}${withYear && b.year !== null ? ` ${b.year}` : ""}`;
}

/** « lundi 12 janvier ». */
export function formatWeekday(a: Ymd): string {
  const wd = WEEKDAYS[new Date(toUtc(a)).getUTCDay()];
  return `${wd} ${a.d === 1 ? "1er" : a.d} ${monthName(a.m)}`;
}

export const ageLabel = (age: number) => (age <= 1 ? `${age} an` : `${age} ans`);

export const ymdToIso = (a: Ymd) => `${a.y}-${String(a.m).padStart(2, "0")}-${String(a.d).padStart(2, "0")}`;

export function isoToYmd(iso: string): Ymd | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const a = { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
  return isValidDate(a.d, a.m, a.y) ? a : null;
}
