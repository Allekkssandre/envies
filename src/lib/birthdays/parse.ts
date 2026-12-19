import { isValidDate } from "./dates";

// Ajout en une ligne : « Marine 12 mars », « Marine 12/03/1990 », « 1er avril Tonton Paul ».
// Le prénom est ce qui reste quand on retire la date.

export const NAME_MAX = 60;

export type ParsedBirthday = { name: string; day: number; month: number; year: number | null };
export type ParseProblem = "empty" | "date" | "invalid-date" | "future" | "name";
export type ParseResult = { ok: true; value: ParsedBirthday } | { ok: false; problem: ParseProblem };

export const PARSE_HINTS: Record<ParseProblem, string> = {
  empty: "Écrivez un prénom et une date : Marine 12 mars, ou Marine 12/03/1990.",
  date: "Ajoutez la date : 12 mars, 12/03 ou 12/03/1990.",
  "invalid-date": "Cette date n'existe pas.",
  future: "L'année de naissance est dans le futur.",
  name: "Ajoutez le prénom.",
};

const MONTH_WORDS: [string, number][] = [
  ["janvier", 1],
  ["janv", 1],
  ["jan", 1],
  ["fevrier", 2],
  ["fevr", 2],
  ["fev", 2],
  ["mars", 3],
  ["mar", 3],
  ["avril", 4],
  ["avr", 4],
  ["mai", 5],
  ["juin", 6],
  ["juillet", 7],
  ["juil", 7],
  ["aout", 8],
  ["septembre", 9],
  ["sept", 9],
  ["sep", 9],
  ["octobre", 10],
  ["oct", 10],
  ["novembre", 11],
  ["nov", 11],
  ["decembre", 12],
  ["dec", 12],
];
const MONTHS = new Map(MONTH_WORDS);

const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\.$/, "");

/** Année sur 2 ou 4 chiffres. 2 chiffres : le siècle qui ne tombe pas dans le futur. */
function fullYear(raw: string, thisYear: number): number {
  const n = Number(raw);
  if (raw.length === 4) return n;
  const century = Math.floor(thisYear / 100) * 100;
  return century + n > thisYear ? century - 100 + n : century + n;
}

type DateMatch = { start: number; length: number; day: number; month: number; year: number | null };

function findDate(tokens: string[], thisYear: number): DateMatch | null {
  for (let i = 0; i < tokens.length; i++) {
    const t = fold(tokens[i]!);
    // 12/03, 12-03-1990, 12.03.90
    let m = /^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2}|\d{4}))?$/.exec(t);
    if (m) {
      return {
        start: i,
        length: 1,
        day: Number(m[1]),
        month: Number(m[2]),
        year: m[3] ? fullYear(m[3], thisYear) : null,
      };
    }
    // 1990-03-12 (copié d'un tableur)
    m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
    if (m) return { start: i, length: 1, day: Number(m[3]), month: Number(m[2]), year: Number(m[1]) };
    // 12 mars, 1er avril, 12 mars 1990
    m = /^(\d{1,2})(?:er)?$/.exec(t);
    const month = i + 1 < tokens.length ? MONTHS.get(fold(tokens[i + 1]!)) : undefined;
    if (m && month) {
      const next = tokens[i + 2];
      const year = next && /^\d{4}$/.test(next) ? Number(next) : null;
      return { start: i, length: year === null ? 2 : 3, day: Number(m[1]), month, year };
    }
  }
  return null;
}

/** Mots de liaison laissés autour du prénom : « Marine, née le 12 mars » → « Marine ». */
const FILLERS = new Set(["le", "du", "né", "née", "ne", "nee", "-", "–", ":", ","]);

function cleanName(words: string[]): string {
  const kept = [...words];
  while (kept.length && FILLERS.has(fold(kept[kept.length - 1]!))) kept.pop();
  while (kept.length && FILLERS.has(fold(kept[0]!))) kept.shift();
  return kept
    .join(" ")
    .replace(/^[\s,;:–-]+|[\s,;:–-]+$/g, "")
    .trim();
}

export function parseBirthdayLine(input: string, thisYear: number): ParseResult {
  const tokens = input.replace(/,/g, " , ").trim().split(/\s+/).filter(Boolean);
  if (!tokens.length) return { ok: false, problem: "empty" };
  const date = findDate(tokens, thisYear);
  if (!date) return { ok: false, problem: "date" };
  const name = cleanName([...tokens.slice(0, date.start), ...tokens.slice(date.start + date.length)]).replace(
    / ,/g,
    ",",
  );
  if (!isValidDate(date.day, date.month, date.year)) return { ok: false, problem: "invalid-date" };
  if (date.year !== null && (date.year > thisYear || date.year < 1900)) {
    return { ok: false, problem: date.year > thisYear ? "future" : "invalid-date" };
  }
  if (!name) return { ok: false, problem: "name" };
  return {
    ok: true,
    value: { name: name.slice(0, NAME_MAX), day: date.day, month: date.month, year: date.year },
  };
}
