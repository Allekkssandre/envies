"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { birthdayFields, birthdayUpdateSchema, createBookSchema, emailSchema } from "@/lib/birthdays/schema";
import { testMail } from "@/lib/birthdays/mail";
import type { BirthdayRow } from "@/lib/birthdays/types";
import { siteUrl } from "@/lib/siteUrl";
import { slugify } from "@/lib/text";
import { editKeysMatch, generateEditKey } from "@/server/auth/editKey";
import { hashPassword, verifyPassword } from "@/server/auth/password";
import { hitRateLimit, ipHash, unlockWindowSeconds } from "@/server/auth/rateLimit";
import {
  bookPath,
  MAIL_FROM_NAME,
  readableLists,
  upcomingForMail,
  type BookRow,
} from "@/server/birthdays/db";
import { clearBookCookie, hasBookAccess, setBookCookie } from "@/server/birthdays/session";
import { getServiceDb, type Db } from "@/server/db/client";
import { mailConfigured, sendMail } from "@/server/santa/mail";
import type { Tables } from "@/types/database";
import { fail, GENERIC_ERROR, ok, type Result } from "./result";

// Carnets d'anniversaires (docs/15-anniversaires.md). Toutes les écritures passent ici,
// après contrôle de l'accès au carnet (cookie signé, posé par le mot de passe ou le lien secret).

const uuid = z.uuid();
const LOCKED = "Le carnet s'est verrouillé. Saisissez le mot de passe pour continuer.";
const NOT_FOUND = "Ce carnet n'existe pas, ou plus.";
const UNIQUE_VIOLATION = "23505";
const MAX_BIRTHDAYS = 500;

function logError(where: string, error: unknown) {
  console.error(where, error instanceof Error ? error.message : error);
}

function firstIssue(error: z.ZodError, fallbackField: string): Result<never> {
  const issue = error.issues[0];
  const field = issue?.path.filter((p) => typeof p === "string").at(-1) ?? fallbackField;
  return fail("VALIDATION", issue?.message ?? GENERIC_ERROR, String(field));
}

async function guardBook(
  bookId: string,
): Promise<{ ok: true; db: Db; book: BookRow } | { ok: false; result: Result<never> }> {
  if (!uuid.safeParse(bookId).success) return { ok: false, result: fail("NOT_FOUND", NOT_FOUND) };
  const db = getServiceDb();
  const { data: book } = await db.from("birthday_books").select("*").eq("id", bookId).maybeSingle();
  if (!book) return { ok: false, result: fail("NOT_FOUND", NOT_FOUND) };
  if (!(await hasBookAccess(book.id))) return { ok: false, result: fail("EDIT_LOCKED", LOCKED) };
  return { ok: true, db, book };
}

const refresh = (book: BookRow) => revalidatePath(bookPath(book.slug));

// ---------------------------------------------------------------------------
// Création et accès
// ---------------------------------------------------------------------------

export type CreatedBook = { slug: string };

export async function createBook(input: z.input<typeof createBookSchema>): Promise<Result<CreatedBook>> {
  const parsed = createBookSchema.safeParse(input);
  if (!parsed.success) return firstIssue(parsed.error, "ownerName");
  const { ownerName, email, password, website } = parsed.data;
  // Pot de miel : un robot remplit le champ caché. On fait comme si tout allait bien.
  if (website && website.trim() !== "") return ok({ slug: "anniversaires" });
  try {
    const limit = await hitRateLimit(`bday-create:${await ipHash()}`, 10, 60 * 60);
    if (!limit.allowed) return fail("RATE_LIMITED", "Trop de créations d'un coup. Réessayez dans une heure.");
    const db = getServiceDb();
    const stem = slugify(ownerName, 40) || "carnet";
    let created: { id: string; slug: string } | null = null;
    for (let attempt = 0; attempt < 5 && !created; attempt++) {
      // Suffixe aléatoire : l'adresse du carnet ne se devine pas.
      const suffix = generateEditKey().replace(/-/g, "").slice(0, 6).toLowerCase();
      const { data, error } = await db
        .from("birthday_books")
        .insert({ slug: `${stem}-${suffix}`, owner_name: ownerName, email })
        .select("id, slug")
        .single();
      if (data) created = data;
      else if (error?.code !== UNIQUE_VIOLATION) throw new Error(error?.message ?? "insertion impossible");
    }
    if (!created) throw new Error("aucune adresse libre");
    const { error } = await db.from("birthday_book_secrets").insert({
      book_id: created.id,
      password_hash: await hashPassword(password),
      edit_key: generateEditKey(),
    });
    if (error) {
      await db.from("birthday_books").delete().eq("id", created.id);
      throw new Error(error.message);
    }
    await setBookCookie(created.id, 1);
    return ok({ slug: created.slug });
  } catch (error) {
    logError("createBook", error);
    return fail("INTERNAL", GENERIC_ERROR);
  }
}

const unlockInput = z.object({
  bookId: uuid,
  password: z.string().max(200).optional(),
  key: z.string().max(40).optional(),
});

/** Mot de passe du carnet, ou clé du lien secret (`#cle=…`). */
export async function unlockBook(input: z.input<typeof unlockInput>): Promise<Result<null>> {
  const parsed = unlockInput.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", "Ce n'est pas le bon mot de passe.", "password");
  const { bookId, password, key } = parsed.data;
  try {
    const limit = await hitRateLimit(`bday-unlock:${bookId}:${await ipHash()}`, 10, unlockWindowSeconds());
    if (!limit.allowed) {
      const n = limit.retryInMinutes;
      return fail("RATE_LIMITED", `Trop d'essais. Réessayez dans ${n} ${n > 1 ? "minutes" : "minute"}.`);
    }
    const { data: secret } = await getServiceDb()
      .from("birthday_book_secrets")
      .select("password_hash, edit_key, auth_version")
      .eq("book_id", bookId)
      .maybeSingle();
    if (!secret) return fail("NOT_FOUND", NOT_FOUND);
    if (key !== undefined) {
      if (!editKeysMatch(key, secret.edit_key))
        return fail("VALIDATION", "Ce lien secret n'est plus valable.");
    } else if (!password || !(await verifyPassword(password, secret.password_hash))) {
      return fail("VALIDATION", "Ce n'est pas le bon mot de passe.", "password");
    }
    await setBookCookie(bookId, secret.auth_version);
    return ok(null);
  } catch (error) {
    logError("unlockBook", error);
    return fail("INTERNAL", GENERIC_ERROR);
  }
}

/** Verrouille le carnet sur cet appareil. */
export async function lockBook(bookId: string): Promise<Result<null>> {
  if (!uuid.safeParse(bookId).success) return fail("NOT_FOUND", NOT_FOUND);
  await clearBookCookie(bookId);
  return ok(null);
}

// ---------------------------------------------------------------------------
// Anniversaires
// ---------------------------------------------------------------------------

async function readableList(db: Db, listId: string | null) {
  if (!listId) return null;
  const lists = await readableLists(db);
  return lists.find((l) => l.id === listId) ?? null;
}

function rowOf(b: Tables<"birthdays">, list: { slug: string; title: string } | null): BirthdayRow {
  return {
    id: b.id,
    name: b.name,
    day: b.day,
    month: b.month,
    year: b.year,
    note: b.note,
    listId: b.list_id,
    list,
  };
}

async function isDuplicate(
  db: Db,
  bookId: string,
  f: { name: string; day: number; month: number },
  except?: string,
) {
  const { data } = await db
    .from("birthdays")
    .select("id, name")
    .eq("book_id", bookId)
    .eq("day", f.day)
    .eq("month", f.month)
    .is("deleted_at", null);
  const same = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
  return (data ?? []).some((r) => r.id !== except && same(r.name) === same(f.name));
}

const addInput = z.object({ bookId: uuid, fields: birthdayFields });

export async function addBirthday(input: z.input<typeof addInput>): Promise<Result<BirthdayRow>> {
  const parsed = addInput.safeParse(input);
  if (!parsed.success) return firstIssue(parsed.error, "line");
  const guard = await guardBook(parsed.data.bookId);
  if (!guard.ok) return guard.result;
  const { db, book } = guard;
  const f = parsed.data.fields;
  try {
    const { count } = await db
      .from("birthdays")
      .select("id", { count: "exact", head: true })
      .eq("book_id", book.id)
      .is("deleted_at", null);
    if ((count ?? 0) >= MAX_BIRTHDAYS)
      return fail("VALIDATION", "Le carnet est plein : 500 anniversaires au plus.");
    if (await isDuplicate(db, book.id, f)) {
      return fail("DUPLICATE", "Cet anniversaire est déjà dans le carnet.", "line");
    }
    const { data, error } = await db
      .from("birthdays")
      .insert({ book_id: book.id, name: f.name, day: f.day, month: f.month, year: f.year })
      .select("*")
      .single();
    if (error || !data) throw new Error(error?.message ?? "insertion impossible");
    refresh(book);
    return ok(rowOf(data, null));
  } catch (error) {
    logError("addBirthday", error);
    return fail("INTERNAL", GENERIC_ERROR);
  }
}

const updateInput = birthdayUpdateSchema.extend({ bookId: uuid });

export async function updateBirthday(input: z.input<typeof updateInput>): Promise<Result<BirthdayRow>> {
  const parsed = updateInput.safeParse(input);
  if (!parsed.success) return firstIssue(parsed.error, "name");
  const guard = await guardBook(parsed.data.bookId);
  if (!guard.ok) return guard.result;
  const { db, book } = guard;
  const { id, fields: f, note, listId } = parsed.data;
  try {
    const list = await readableList(db, listId);
    if (listId && !list) return fail("VALIDATION", "Cette liste d'envies n'existe plus.", "listId");
    if (await isDuplicate(db, book.id, f, id)) {
      return fail("DUPLICATE", "Cet anniversaire est déjà dans le carnet.", "name");
    }
    const { data, error } = await db
      .from("birthdays")
      .update({ name: f.name, day: f.day, month: f.month, year: f.year, note, list_id: listId })
      .eq("id", id)
      .eq("book_id", book.id)
      .is("deleted_at", null)
      .select("*")
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return fail("NOT_FOUND", "Cet anniversaire n'est plus dans le carnet.");
    refresh(book);
    return ok(rowOf(data, list ? { slug: list.slug, title: list.title } : null));
  } catch (error) {
    logError("updateBirthday", error);
    return fail("INTERNAL", GENERIC_ERROR);
  }
}

const oneInput = z.object({ bookId: uuid, id: uuid });

/** Suppression douce : « Annuler » la défait pendant 8 s, la purge passe après 30 jours. */
export async function deleteBirthday(input: z.input<typeof oneInput>): Promise<Result<null>> {
  return setDeleted(input, new Date().toISOString());
}

export async function restoreBirthday(input: z.input<typeof oneInput>): Promise<Result<null>> {
  return setDeleted(input, null);
}

async function setDeleted(input: z.input<typeof oneInput>, deletedAt: string | null): Promise<Result<null>> {
  const parsed = oneInput.safeParse(input);
  if (!parsed.success) return fail("NOT_FOUND", "Cet anniversaire n'est plus dans le carnet.");
  const guard = await guardBook(parsed.data.bookId);
  if (!guard.ok) return guard.result;
  const { db, book } = guard;
  try {
    const { error } = await db
      .from("birthdays")
      .update({ deleted_at: deletedAt })
      .eq("id", parsed.data.id)
      .eq("book_id", book.id);
    if (error) throw new Error(error.message);
    refresh(book);
    return ok(null);
  } catch (error) {
    logError("setDeleted", error);
    return fail("INTERNAL", GENERIC_ERROR);
  }
}

// ---------------------------------------------------------------------------
// Rappels et carnet
// ---------------------------------------------------------------------------

const remindersInput = z.object({ bookId: uuid, email: emailSchema, reminders: z.boolean() });

export async function saveReminders(input: z.input<typeof remindersInput>): Promise<Result<null>> {
  const parsed = remindersInput.safeParse(input);
  if (!parsed.success) return firstIssue(parsed.error, "email");
  const guard = await guardBook(parsed.data.bookId);
  if (!guard.ok) return guard.result;
  const { db, book } = guard;
  try {
    const { error } = await db
      .from("birthday_books")
      .update({ email: parsed.data.email, reminders: parsed.data.reminders })
      .eq("id", book.id);
    if (error) throw new Error(error.message);
    refresh(book);
    return ok(null);
  } catch (error) {
    logError("saveReminders", error);
    return fail("INTERNAL", GENERIC_ERROR);
  }
}

/** Mail d'essai à l'adresse enregistrée : il montre les prochains anniversaires. */
export async function sendTestMail(bookId: string): Promise<Result<{ email: string }>> {
  const guard = await guardBook(bookId);
  if (!guard.ok) return guard.result;
  const { db, book } = guard;
  if (!book.email) return fail("VALIDATION", "Enregistrez d'abord une adresse mail.", "email");
  if (!mailConfigured()) return fail("VALIDATION", "L'envoi des mails n'est pas configuré.");
  try {
    const limit = await hitRateLimit(`bday-test:${book.id}`, 5, 60 * 60);
    if (!limit.allowed) return fail("RATE_LIMITED", "Trop de mails d'essai. Réessayez dans une heure.");
    const [{ data: rows }, lists] = await Promise.all([
      db.from("birthdays").select("*").eq("book_id", book.id).is("deleted_at", null),
      readableLists(db),
    ]);
    const byId = new Map(lists.map((l) => [l.id, l]));
    const birthdays = (rows ?? []).map((b) => {
      const list = b.list_id ? byId.get(b.list_id) : undefined;
      return rowOf(b, list ? { slug: list.slug, title: list.title } : null);
    });
    const mail = testMail(book.owner_name, upcomingForMail(birthdays), `${siteUrl()}${bookPath(book.slug)}`);
    const sent = await sendMail({
      to: book.email,
      toName: book.owner_name,
      fromName: MAIL_FROM_NAME,
      ...mail,
    });
    if (!sent.ok) {
      logError("sendTestMail", sent.error);
      return fail("INTERNAL", "Le mail n'est pas parti. Réessayez plus tard.");
    }
    return ok({ email: book.email });
  } catch (error) {
    logError("sendTestMail", error);
    return fail("INTERNAL", GENERIC_ERROR);
  }
}

/** Suppression définitive : il faut retaper le prénom du carnet. */
export async function deleteBook(input: { bookId: string; confirmName: string }): Promise<Result<null>> {
  const guard = await guardBook(input.bookId);
  if (!guard.ok) return guard.result;
  const { db, book } = guard;
  if (input.confirmName.trim() !== book.owner_name.trim()) {
    return fail("VALIDATION", "Le prénom ne correspond pas.", "confirmName");
  }
  try {
    const { error } = await db.from("birthday_books").delete().eq("id", book.id);
    if (error) throw new Error(error.message);
    await clearBookCookie(book.id);
    return ok(null);
  } catch (error) {
    logError("deleteBook", error);
    return fail("INTERNAL", GENERIC_ERROR);
  }
}
