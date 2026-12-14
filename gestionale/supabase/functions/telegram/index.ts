// Funzione "telegram" del Gestionale Ralph Lauren.
// 1) azione "collega" (dall'app, con login): registra il webhook del bot.
// 2) webhook Telegram: al primo /start salva la chat; ogni altro messaggio viene ignorato (nessuna AI, nessuna azione).
// 3) azione "riepilogo" (da pg_cron, con codice segreto salvato nel database): manda il riepilogo serale, solo dati.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { ...cors, "Content-Type": "application/json" } });
const URL_BASE = Deno.env.get("SUPABASE_URL")!;
const admin = createClient(URL_BASE, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

async function segreto(k: string) {
  const { data } = await admin.from("segreti").select("valore").eq("k", k).maybeSingle();
  return data?.valore as string | undefined;
}
async function doc(path: string) {
  const { data } = await admin.from("docs").select("data").eq("path", path).maybeSingle();
  return (data?.data || null) as Record<string, any> | null;
}
async function coll(c: string) {
  const out: Record<string, any>[] = [];
  for (let f = 0; ; f += 1000) {
    const { data } = await admin.from("docs").select("data").eq("coll", c).range(f, f + 999);
    out.push(...(data || []).map((r) => r.data));
    if (!data || data.length < 1000) break;
  }
  return out;
}
async function tg(token: string, metodo: string, body: unknown) {
  const r = await fetch(`https://api.telegram.org/bot${token}/${metodo}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  return r.json();
}
const eur = (n: number) => (Math.round(n * 100) / 100).toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
const oraRoma = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hour12: false }).format(new Date());

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "metodo" }, 405);

  // Webhook da Telegram
  const tgSecret = req.headers.get("X-Telegram-Bot-Api-Secret-Token");
  if (tgSecret !== null) {
    if (tgSecret !== (await segreto("telegram"))) return json({ ok: false }, 403);
    const up = await req.json().catch(() => ({}));
    const m = up?.message;
    const cfg = await doc("config/telegram");
    if (m && cfg?.token && /^\/start\b/.test(String(m.text || "")) && !cfg.chatId && m.chat?.type === "private") {
      await admin.from("docs").upsert({ path: "config/telegram", coll: "config", data: { ...cfg, chatId: String(m.chat.id) }, updated_at: new Date().toISOString() });
      await tg(cfg.token, "sendMessage", { chat_id: m.chat.id, text: "Collegato al gestionale. Ogni sera alle 22 ti mando il riepilogo." });
    }
    return json({ ok: true });
  }

  const body = await req.json().catch(() => ({}));

  // Collegamento del bot dall'app
  if (body?.azione === "collega") {
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: u } = await admin.auth.getUser(token);
    if (!u?.user) return json({ error: "login" }, 401);
    const cfg = await doc("config/telegram");
    if (!cfg?.token) return json({ error: "token mancante" }, 400);
    const r = await tg(cfg.token, "setWebhook", {
      url: `${URL_BASE}/functions/v1/telegram`, secret_token: await segreto("telegram"), allowed_updates: ["message"],
    });
    return json({ ok: !!r?.ok, descrizione: r?.description || "" });
  }

  // Riepilogo serale da pg_cron
  if (body?.azione === "riepilogo") {
    if (req.headers.get("x-cron") !== (await segreto("cron"))) return json({ error: "vietato" }, 403);
    const ora = oraRoma(); // "AAAA-MM-GG HH"
    if (!body.forza && !ora.endsWith(" 22")) return json({ saltato: ora });
    const cfg = await doc("config/telegram");
    if (!cfg?.token || !cfg?.chatId) return json({ saltato: "telegram non collegato" });
    const oggi = ora.slice(0, 10), mese = oggi.slice(0, 7);
    const capi = await coll("capi");
    const VEND = ["Venduto", "Spedito", "Concluso"];
    const pv = (c: any) => Number(c.prezzoVenduto) || Number(c.prezzo) || 0;
    const vOggi = capi.filter((c) => VEND.includes(c.stato) && c.dataVendita === oggi);
    const vMese = capi.filter((c) => VEND.includes(c.stato) && String(c.dataVendita || "").startsWith(mese));
    const entMese = vMese.reduce((s, c) => s + pv(c), 0);
    const marMese = vMese.reduce((s, c) => s + pv(c) - (Number(c.costo) || 0), 0);
    const daSped = capi.filter((c) => c.stato === "Venduto").length;
    const pubbl = capi.filter((c) => c.stato === "Pubblicato").length;
    const pronti = capi.filter((c) => c.stato === "Pronto").length;
    const foto = capi.filter((c) => c.stato === "Da fotografare").length;
    const msg = (await coll("messaggi")).filter((x) => x.stato === "da rispondere").length;
    const saldo = await doc("storico/saldo");
    const righe = [
      `Riepilogo del ${oggi.split("-").reverse().join("/")}`,
      `Vendite oggi: ${vOggi.length}${vOggi.length ? " (" + eur(vOggi.reduce((s, c) => s + pv(c), 0)) + ")" : ""}`,
      `Vendite del mese: ${vMese.length}, incassato ${eur(entMese)}, margine ${eur(marMese)}`,
      `Da spedire: ${daSped}`,
      `In vendita: ${pubbl} · Pronti da pubblicare: ${pronti} · Da fotografare: ${foto}`,
      `Messaggi da rispondere: ${msg}`,
    ];
    if (saldo && (saldo.disponibile != null || saldo.sospeso != null)) righe.push(`Saldo Vinted: disponibile ${saldo.disponibile ?? "-"}, in sospeso ${saldo.sospeso ?? "-"}`);
    const r = await tg(cfg.token, "sendMessage", { chat_id: cfg.chatId, text: righe.join("\n") });
    return json({ ok: !!r?.ok });
  }

  return json({ error: "azione" }, 400);
});
