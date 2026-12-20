import "server-only";
import { cookies } from "next/headers";
import { signEditToken, verifyEditToken } from "@/server/auth/token";
import { getServiceDb } from "@/server/db/client";

// Accès à un carnet d'anniversaires : même jeton signé que les listes, préfixé `b:`
// (un jeton de carnet ne vaut jamais pour une liste ni pour un Secret Santa). 30 jours.

const LIFETIME = 30 * 24 * 60 * 60;
const PREFIX = "envies_bday_";
const cookieName = (bookId: string) => `${PREFIX}${bookId}`;
const nowSeconds = () => Math.floor(Date.now() / 1000);

function secret(): string {
  const value = process.env.EDIT_TOKEN_SECRET;
  if (!value || value.length < 32) throw new Error("EDIT_TOKEN_SECRET manquant ou trop court");
  return value;
}

export async function setBookCookie(bookId: string, authVersion: number): Promise<void> {
  const token = signEditToken(
    { l: `b:${bookId}`, v: authVersion, e: nowSeconds() + LIFETIME, r: 1 },
    secret(),
  );
  (await cookies()).set(cookieName(bookId), token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: LIFETIME,
  });
}

export async function clearBookCookie(bookId: string): Promise<void> {
  (await cookies()).delete({ name: cookieName(bookId), path: "/" });
}

/** Jeton valable (signature, durée, carnet) : la version d'accès reste à vérifier en base. */
function readToken(bookId: string, raw: string | undefined): number | null {
  if (!raw) return null;
  const payload = verifyEditToken(raw, secret(), nowSeconds());
  return payload && payload.l === `b:${bookId}` ? payload.v : null;
}

/** L'appareil a-t-il accès à ce carnet ? */
export async function hasBookAccess(bookId: string): Promise<boolean> {
  const version = readToken(bookId, (await cookies()).get(cookieName(bookId))?.value);
  if (version === null) return false;
  const { data } = await getServiceDb()
    .from("birthday_book_secrets")
    .select("auth_version")
    .eq("book_id", bookId)
    .maybeSingle();
  return data !== null && data.auth_version === version;
}

/** Les carnets ouverts sur cet appareil (accueil de la section). */
export async function booksOnDevice(): Promise<{ slug: string; ownerName: string }[]> {
  const jar = await cookies();
  const candidates = jar
    .getAll()
    .filter((c) => c.name.startsWith(PREFIX))
    .map((c) => ({
      id: c.name.slice(PREFIX.length),
      version: readToken(c.name.slice(PREFIX.length), c.value),
    }))
    .filter((c): c is { id: string; version: number } => c.version !== null && /^[0-9a-f-]{36}$/.test(c.id))
    .slice(0, 20);
  if (!candidates.length) return [];
  const db = getServiceDb();
  const ids = candidates.map((c) => c.id);
  const [{ data: books }, { data: secrets }] = await Promise.all([
    db.from("birthday_books").select("id, slug, owner_name").in("id", ids),
    db.from("birthday_book_secrets").select("book_id, auth_version").in("book_id", ids),
  ]);
  const versions = new Map((secrets ?? []).map((s) => [s.book_id, s.auth_version]));
  return (books ?? [])
    .filter((b) => candidates.some((c) => c.id === b.id && versions.get(b.id) === c.version))
    .map((b) => ({ slug: b.slug, ownerName: b.owner_name }))
    .sort((a, b) => a.ownerName.localeCompare(b.ownerName, "fr"));
}
