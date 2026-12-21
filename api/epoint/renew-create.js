// Netflix müştəri kabineti üçün onlayn yeniləmə ödənişi (telefon+PIN müştərisi, Supabase auth YOX)
import crypto from "node:crypto";
import { configured, readBody, getFees, epointPost, SUPA_URL, sbHeaders, SITE } from "./_lib.js";

// Server-tərəfi plan qiymətləri (frontend RENEW_PLANS ilə eyni) — məbləğ müştəridən qəbul edilmir
const RENEW_PLANS = { 1: "3.22", 3: "8.55", 6: "16.39", 12: "21.77" };

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  if (!configured()) return res.status(503).json({ error: "not_configured" });

  const body = readBody(req);
  const months = parseInt(body.months, 10);
  const phone = String(body.phone || "").replace(/[^0-9]/g, "");
  const slug = String(body.slug || "").trim().slice(0, 120);
  const gifts = String(body.gifts || "").slice(0, 200);
  if (!RENEW_PLANS[months]) return res.status(400).json({ error: "plan", message: "Plan yanlışdır." });
  if (phone.length < 7) return res.status(400).json({ error: "phone", message: "Nömrə yanlışdır." });

  // Nömrə sistemdə varmı? (spam/sui-istifadə qarşısı)
  try {
    const chk = await fetch(`${SUPA_URL}/rest/v1/netflix_list?phone=eq.${encodeURIComponent(phone)}&select=id&limit=1`, { headers: sbHeaders() });
    const rows = chk.ok ? await chk.json() : [];
    if (!rows || !rows.length) return res.status(404).json({ error: "notfound", message: "Bu nömrə üzrə abunəlik tapılmadı." });
  } catch (e) { console.error("renew-create check", String(e)); }

  const amount = Math.round(parseFloat(RENEW_PLANS[months]) * 100) / 100;
  const fees = await getFees();
  const pct = fees.card;
  const fee = Math.round(amount * pct) / 100;
  const total = Math.round((amount + fee) * 100) / 100;

  const orderId = "RNW" + Date.now().toString(36).toUpperCase() + crypto.randomBytes(4).toString("hex").toUpperCase();
  const ins = await fetch(`${SUPA_URL}/rest/v1/renewal_payments`, {
    method: "POST", headers: sbHeaders({ Prefer: "return=minimal" }),
    body: JSON.stringify({ order_id: orderId, slug, phone, months, gifts, amount, fee, total, status: "new" }),
  });
  if (!ins.ok) { const t = await ins.text().catch(() => ""); console.error("renew-create db", ins.status, t.slice(0, 200)); return res.status(500).json({ error: "db", message: "Qeydə alınmadı (baza). " + t.slice(0, 100) }); }

  const back = (r) => `${SITE}/?nf=${encodeURIComponent(phone)}&renew=${r}&o=${orderId}#hesabgiris`;
  const payload = {
    amount: total, currency: "AZN", language: "az", order_id: orderId,
    description: `SkyFlix Netflix yenileme ${months} ay ${amount.toFixed(2)} AZN + komissiya ${fee.toFixed(2)}`,
    success_redirect_url: back("success"), error_redirect_url: back("error"),
  };
  let r;
  try { r = await epointPost("/request", payload); }
  catch (e) { console.error("renew-create epoint connect", String(e)); return res.status(502).json({ error: "epoint", message: "Epoint-ə qoşulmaq olmadı." }); }
  console.error("renew-create epoint", JSON.stringify(r).slice(0, 300));
  if (r.status !== "success" || !r.redirect_url) return res.status(502).json({ error: "epoint", message: "Epoint: " + (r.message || r.status || "ödəniş yaradılmadı") });
  return res.status(200).json({ url: r.redirect_url, order_id: orderId, amount, fee, total });
}
