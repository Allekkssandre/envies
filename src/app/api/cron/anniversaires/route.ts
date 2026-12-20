import { timingSafeEqual } from "node:crypto";
import { isoToYmd, parisToday, sortUpcoming, type Ymd } from "@/lib/birthdays/dates";
import { dayMail, testMail } from "@/lib/birthdays/mail";
import { planDay, type PlanBirthday } from "@/lib/birthdays/plan";
import { siteUrl } from "@/lib/siteUrl";
import { runBirthdayReminders } from "@/server/birthdays/db";
import { getServiceDb } from "@/server/db/client";

// Rappels d'anniversaire (docs/15-anniversaires.md § Rappels). Vercel Cron, chaque jour à
// 06:07 UTC (7 h ou 8 h à Paris). Vercel envoie `Authorization: Bearer ${CRON_SECRET}`.
// - `?preview=jour|mois|essai` : montre un mail d'exemple, sans rien lire ni envoyer.
// - `?date=AAAA-MM-JJ` (avec le secret) : dit ce qui partirait ce jour-là, sans rien envoyer.

export const maxDuration = 60;

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

const sample = (name: string, day: number, month: number, year: number | null, extra = {}): PlanBirthday => ({
  id: name,
  name,
  day,
  month,
  year,
  note: null,
  listUrl: null,
  ...extra,
});

function previewMail(kind: string, today: Ymd) {
  const url = `${siteUrl()}/anniversaires/exemple`;
  const shift = (n: number) => {
    const t = new Date(Date.UTC(today.y, today.m - 1, today.d + n));
    return { day: t.getUTCDate(), month: t.getUTCMonth() + 1 };
  };
  const rows = [
    sample("Marine", shift(1).day, shift(1).month, 1990, { note: "Elle aime les plantes et le thé fumé." }),
    sample("Thomas", shift(7).day, shift(7).month, null, { listUrl: `${siteUrl()}/` }),
    sample("Mamie", shift(14).day, shift(14).month, 1946),
  ];
  if (kind === "essai") return testMail("Merin", sortUpcoming(rows, today), url);
  const day: Ymd = kind === "mois" ? { y: today.y, m: today.m, d: 1 } : today;
  const monthRows = kind === "mois" ? [...rows, sample("Léa", 18, today.m, 2001)] : rows;
  return dayMail("Merin", planDay(monthRows, day) ?? planDay(rows, today)!, url);
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const preview = url.searchParams.get("preview");
  if (preview) {
    const mail = previewMail(preview, parisToday());
    return new Response(mail.html, {
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
    });
  }
  if (!authorized(request)) return Response.json({ error: "unauthorized" }, { status: 401 });
  const forced = url.searchParams.get("date");
  const day = forced ? isoToYmd(forced) : null;
  if (forced && !day) return Response.json({ error: "date" }, { status: 400 });
  // Une date forcée ne sert qu'à vérifier : rien ne part.
  const now = day ? Date.UTC(day.y, day.m - 1, day.d, 11) : Date.now();
  const report = await runBirthdayReminders(getServiceDb(), { now, dryRun: Boolean(day) });
  return Response.json(report, { headers: { "Cache-Control": "no-store" } });
}
