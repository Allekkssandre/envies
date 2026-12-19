import "server-only";
import { parisToday, sortUpcoming, ymdToIso } from "@/lib/birthdays/dates";
import { dayMail } from "@/lib/birthdays/mail";
import { planDay, type PlanBirthday } from "@/lib/birthdays/plan";
import type { BirthdayRow, BookView, ListOption } from "@/lib/birthdays/types";
import { siteUrl } from "@/lib/siteUrl";
import type { Db } from "@/server/db/client";
import { getServiceDb } from "@/server/db/client";
import { mailConfigured, sendMail } from "@/server/santa/mail";
import type { Tables } from "@/types/database";

// Lectures des carnets d'anniversaires et envoi des rappels du jour (docs/15-anniversaires.md).

export type BookRow = Tables<"birthday_books">;
type BirthdayDbRow = Tables<"birthdays">;

export const MAIL_FROM_NAME = "Anniversaires";
export const bookPath = (slug: string) => `/anniversaires/${slug}`;

export async function getBookBySlug(slug: string): Promise<BookRow | null> {
  if (!/^[a-z0-9-]{3,90}$/.test(slug)) return null;
  const { data } = await getServiceDb().from("birthday_books").select("*").eq("slug", slug).maybeSingle();
  return data;
}

/** Listes d'envies du site qui se lisent publiquement, à lier à un anniversaire. */
export async function readableLists(db: Db): Promise<ListOption[]> {
  const { data } = await db
    .from("lists")
    .select("id, slug, title, owner_name")
    .is("deleted_at", null)
    .eq("hidden", false)
    .eq("is_private", false)
    .order("owner_name")
    .limit(500);
  return (data ?? []).map((l) => ({ id: l.id, slug: l.slug, title: l.title, ownerName: l.owner_name }));
}

async function liveBirthdays(db: Db, bookIds: string[]): Promise<BirthdayDbRow[]> {
  if (!bookIds.length) return [];
  const { data, error } = await db
    .from("birthdays")
    .select("*")
    .in("book_id", bookIds)
    .is("deleted_at", null)
    .order("month")
    .order("day");
  if (error) throw new Error(error.message);
  return data ?? [];
}

function toRow(b: BirthdayDbRow, lists: Map<string, ListOption>): BirthdayRow {
  const list = b.list_id ? lists.get(b.list_id) : undefined;
  return {
    id: b.id,
    name: b.name,
    day: b.day,
    month: b.month,
    year: b.year,
    note: b.note,
    listId: b.list_id,
    list: list ? { slug: list.slug, title: list.title } : null,
  };
}

export async function loadBookView(book: BookRow): Promise<BookView> {
  const db = getServiceDb();
  const [rows, lists, { data: secret }] = await Promise.all([
    liveBirthdays(db, [book.id]),
    readableLists(db),
    db.from("birthday_book_secrets").select("edit_key").eq("book_id", book.id).single(),
  ]);
  const byId = new Map(lists.map((l) => [l.id, l]));
  return {
    id: book.id,
    slug: book.slug,
    ownerName: book.owner_name,
    email: book.email,
    reminders: book.reminders,
    birthdays: rows.map((b) => toRow(b, byId)),
    lists,
    secretUrl: `${siteUrl()}${bookPath(book.slug)}#cle=${secret?.edit_key ?? ""}`,
    mailReady: mailConfigured(),
  };
}

/** Anniversaires d'un carnet, prêts pour un mail (liens absolus vers les listes). */
export function toPlanBirthdays(rows: BirthdayRow[]): PlanBirthday[] {
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    day: r.day,
    month: r.month,
    year: r.year,
    note: r.note,
    listUrl: r.list ? `${siteUrl()}/l/${r.list.slug}` : null,
  }));
}

export type ReminderReport = {
  date: string;
  books: number;
  planned: number;
  sent: number;
  skipped: number;
  failed: number;
  details?: { slug: string; kinds: string[]; subject: string }[];
};

/**
 * Rappels du jour pour tous les carnets dont les rappels sont actifs. Un mail par carnet et par
 * jour au plus : la ligne `birthday_mails` est posée avant l'envoi, un second passage ne renvoie rien.
 * `dryRun` : rien n'est écrit ni envoyé, le rapport détaille ce qui partirait.
 */
export async function runBirthdayReminders(
  db: Db,
  { now = Date.now(), dryRun = false }: { now?: number; dryRun?: boolean } = {},
): Promise<ReminderReport> {
  const today = parisToday(now);
  const date = ymdToIso(today);
  const report: ReminderReport = { date, books: 0, planned: 0, sent: 0, skipped: 0, failed: 0 };
  if (dryRun) report.details = [];
  const { data: books, error } = await db
    .from("birthday_books")
    .select("*")
    .eq("reminders", true)
    .not("email", "is", null);
  if (error) throw new Error(error.message);
  report.books = books?.length ?? 0;
  if (!books?.length) return report;

  const [rows, lists] = await Promise.all([
    liveBirthdays(
      db,
      books.map((b) => b.id),
    ),
    readableLists(db),
  ]);
  const byList = new Map(lists.map((l) => [l.id, l]));

  for (const book of books) {
    const own = rows.filter((r) => r.book_id === book.id).map((r) => toRow(r, byList));
    const plan = planDay(toPlanBirthdays(own), today);
    if (!plan || !book.email) continue;
    report.planned++;
    const mail = dayMail(book.owner_name, plan, `${siteUrl()}${bookPath(book.slug)}`);
    if (dryRun) {
      report.details!.push({ slug: book.slug, kinds: plan.kinds, subject: mail.subject });
      continue;
    }
    const { error: claim } = await db
      .from("birthday_mails")
      .insert({ book_id: book.id, sent_on: date, kinds: plan.kinds.join(",") });
    if (claim) {
      // 23505 : déjà envoyé aujourd'hui.
      if (claim.code === "23505") report.skipped++;
      else report.failed++;
      continue;
    }
    const result = await sendMail({
      to: book.email,
      toName: book.owner_name,
      fromName: MAIL_FROM_NAME,
      ...mail,
    });
    if (result.ok) report.sent++;
    else {
      report.failed++;
      await db
        .from("birthday_mails")
        .update({ error: result.error.slice(0, 300) })
        .eq("book_id", book.id)
        .eq("sent_on", date);
    }
  }
  return report;
}

/** Les prochains anniversaires d'un carnet (mail d'essai). */
export function upcomingForMail(rows: BirthdayRow[], now = Date.now()) {
  return sortUpcoming(toPlanBirthdays(rows), parisToday(now));
}
