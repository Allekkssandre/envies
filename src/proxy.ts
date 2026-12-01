import { createClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { DEVICE_COOKIE, DEVICE_MAX_AGE, DEVICE_PATTERN } from "@/lib/santa/device";
import type { Database } from "@/types/database";

// Vérifie /l/<slug>[/a/<ref>] avant le rendu : la page est diffusée en streaming,
// donc seul ce point peut encore renvoyer un vrai 404 ou une redirection 308.

const SLUG = /^\/l\/([a-z0-9-]{1,80})(\/.*)?$/;
const ITEM = /^\/a\/([^/]{1,40})\/?$/;

let client: ReturnType<typeof createClient<Database>> | undefined;
function db() {
  client ??= createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  return client;
}

// Chemin sans page : Next y répond par `not-found.tsx` avec un vrai statut 404.
function notFound(request: NextRequest) {
  return NextResponse.rewrite(new URL("/_introuvable", request.url));
}

/**
 * Lien personnel du Secret Santa : pose un cookie d'appareil s'il manque, aussi sur la requête
 * en cours, pour que le traceur d'accès le lise dès la première visite.
 */
function withDevice(request: NextRequest) {
  if (DEVICE_PATTERN.test(request.cookies.get(DEVICE_COOKIE)?.value ?? "")) return NextResponse.next();
  const id = crypto.randomUUID();
  request.cookies.set(DEVICE_COOKIE, id);
  const response = NextResponse.next({ request });
  response.cookies.set(DEVICE_COOKIE, id, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/lutins",
    maxAge: DEVICE_MAX_AGE,
  });
  return response;
}

export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith("/lutins/moi/")) return withDevice(request);
  const match = SLUG.exec(request.nextUrl.pathname);
  if (!match) return NextResponse.next();
  const slug = match[1] ?? "";
  const rest = match[2] ?? "";

  try {
    const { data: list } = await db().from("lists").select("id, is_private").eq("slug", slug).maybeSingle();

    if (!list) {
      const { data: redirect } = await db()
        .from("list_redirects")
        .select("lists(slug)")
        .eq("old_slug", slug)
        .maybeSingle();
      const target = redirect?.lists?.slug;
      if (!target) return notFound(request);
      const url = request.nextUrl.clone();
      url.pathname = `/l/${target}${rest}`;
      return NextResponse.redirect(url, 308);
    }

    // Liste privée : ses articles ne se lisent pas avec la clé publique, la page vérifie l'accès.
    const item = list.is_private ? null : ITEM.exec(rest);
    if (item) {
      const { data } = await db()
        .from("items")
        .select("id")
        .eq("list_id", list.id)
        .eq("ref", item[1] ?? "")
        .maybeSingle();
      if (!data) return notFound(request);
    }
  } catch {
    // Base injoignable : laisser la page gérer (elle affichera l'erreur ou le 404).
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/l/:path*", "/lutins/moi/:path*"],
};
