import { ageAt, occurrenceIn, sortUpcoming, type BirthdayDate, type Upcoming, type Ymd } from "./dates";

// Ce que le mail du jour contient, pour un carnet (docs/15-anniversaires.md § Rappels) :
// - un rappel 14 jours avant, 7 jours avant, la veille et le jour même ;
// - le 1er du mois, la synthèse des anniversaires du mois.
// Un seul mail par carnet et par jour, même s'il y a plusieurs rappels.

export const REMINDER_DAYS = [14, 7, 1, 0] as const;
export type ReminderKind = "j14" | "j7" | "j1" | "j0";

export type PlanBirthday = BirthdayDate & {
  id: string;
  name: string;
  note: string | null;
  /** Adresse de sa liste d'envies sur le site, si elle est liée. */
  listUrl: string | null;
};

export type MonthEntry = PlanBirthday & { date: Ymd; age: number | null };

export type DayPlan = {
  reminders: (Upcoming<PlanBirthday> & { kind: ReminderKind })[];
  /** Le 1er du mois : tous les anniversaires du mois, par jour. Sinon `null`. */
  month: { month: number; year: number; entries: MonthEntry[] } | null;
  /** Pour le journal des envois : « mois,j7,j0 ». */
  kinds: string[];
};

export function planDay(birthdays: PlanBirthday[], today: Ymd): DayPlan | null {
  const reminders = sortUpcoming(birthdays, today)
    .filter((b) => (REMINDER_DAYS as readonly number[]).includes(b.inDays))
    .map((b) => ({ ...b, kind: `j${b.inDays}` as ReminderKind }));

  let month: DayPlan["month"] = null;
  if (today.d === 1) {
    const entries = birthdays
      .map((b) => {
        const date = occurrenceIn(today.y, b);
        return { ...b, date, age: ageAt(b, date) };
      })
      .filter((b) => b.date.m === today.m)
      .sort((a, b) => a.date.d - b.date.d || a.name.localeCompare(b.name, "fr"));
    if (entries.length) month = { month: today.m, year: today.y, entries };
  }

  if (!reminders.length && !month) return null;
  const kinds = [...(month ? ["mois"] : []), ...new Set(reminders.map((r) => r.kind))];
  return { reminders, month, kinds };
}
