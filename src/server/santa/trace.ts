import "server-only";
import { createHmac } from "node:crypto";
import { cookies, headers } from "next/headers";
import { after } from "next/server";
import { DEVICE_COOKIE, DEVICE_PATTERN } from "@/lib/santa/device";
import { getServiceDb } from "@/server/db/client";

// Traceur d'accès aux liens personnels (« encre rouge ») : repère un même appareil ou une même
// connexion utilisés avec les liens de plusieurs joueurs. Voir la vue `magic_access_shared`.
// L'adresse IP est réduite à une empreinte HMAC : comparable entre joueurs, jamais lisible.

export type TraceAction = "tirage" | "jeu" | "vue" | "vote" | "atout" | "flamme" | "note" | "epreuve";

function secret(): string | null {
  const value = process.env.EDIT_TOKEN_SECRET;
  return value && value.length >= 32 ? value : null;
}

const digest = (key: string, value: string) =>
  createHmac("sha256", key).update(`trace:${value}`).digest("hex").slice(0, 24);

/** Réseau de l'adresse : /24 en IPv4, /64 en IPv6. */
export function networkOf(ip: string): string {
  if (ip.includes(".") && !ip.includes(":")) return ip.split(".").slice(0, 3).join(".");
  const [head = "", tail = ""] = ip.toLowerCase().split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const groups = ip.includes("::")
    ? [...left, ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right]
    : left;
  return groups.slice(0, 4).join(":");
}

function decode(value: string | null): string | null {
  if (!value) return null;
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * Note l'accès après la réponse. Lit l'en-tête et le cookie tout de suite (interdit dans
 * `after`). Ne lève jamais : une trace manquée ne doit pas casser la page ni l'action.
 */
export async function traceAccess(
  santaId: string,
  participantId: string,
  action: TraceAction,
): Promise<void> {
  try {
    const key = secret();
    if (!key) return;
    const [h, c] = await Promise.all([headers(), cookies()]);
    const ip = (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "").trim();
    const rawDevice = c.get(DEVICE_COOKIE)?.value ?? "";
    const device = DEVICE_PATTERN.test(rawDevice) ? rawDevice : null;
    const userAgent = h.get("user-agent") ?? "";
    const ipHash = ip ? digest(key, ip) : null;
    const netHash = ip ? digest(key, `net:${networkOf(ip)}`) : null;
    const row = {
      p_santa: santaId,
      p_participant: participantId,
      p_key: digest(key, [device ?? "-", ipHash ?? "-", userAgent, action].join("|")),
      p_device: device,
      p_ip_hash: ipHash,
      p_net_hash: netHash,
      p_user_agent: userAgent,
      p_city: decode(h.get("x-vercel-ip-city")),
      p_country: h.get("x-vercel-ip-country"),
      p_action: action,
    };
    const write = async () => {
      const { error } = await getServiceDb().rpc("trace_access", row);
      if (error) console.error("traceAccess", error.message);
    };
    after(write);
  } catch (error) {
    console.error("traceAccess", error instanceof Error ? error.message : error);
  }
}
