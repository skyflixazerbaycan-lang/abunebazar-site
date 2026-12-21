import crypto from "node:crypto";
import { configured, getUser, readBody, cashbackFor, getFees, epointPost, SUPA_URL, sbHeaders, SITE } from "./_lib.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  if (!configured()) return res.status(503).json({ error: "not_configured" });
  const user = await getUser(req);
  if (!user) { console.error("epoint/create: auth failed (getUser null)"); return res.status(401).json({ error: "auth", message: "Giriş təsdiqlənmədi. Çıxış edib yenidən daxil olun." }); }

  const body = readBody(req);
  // net = müştərinin balansına düşəcək məbləğ (yazdığı rəqəm)
  const net = Math.round(Number(String(body.amount || "").replace(",", ".")) * 100) / 100;
  if (!(net >= 0.01 && net <= 500)) return res.status(400).json({ error: "amount", message: "Məbləğ 0.01 ₼ ilə 500 ₼ arasında olmalıdır." });
  const method = body.method === "wallet" ? "wallet" : "card";

  // real komissiya (settings-dən), üstünə gəlir
  const fees = await getFees();
  const pct = method === "wallet" ? fees.wallet : fees.card;
  const fee = Math.round(net * pct) / 100;                 // net * pct/100, 2 onluq
  const total = Math.round((net + fee) * 100) / 100;       // kartdan çıxılacaq cəmi
  const cashback = cashbackFor(net);                       // cashback balansa görə

  const orderId = "SKY" + Date.now().toString(36).toUpperCase() + crypto.randomBytes(4).toString("hex").toUpperCase();
  const ins = await fetch(`${SUPA_URL}/rest/v1/epoint_payments`, {
    method: "POST",
    headers: sbHeaders({ Prefer: "return=minimal" }),
    body: JSON.stringify({
      order_id: orderId, user_id: user.id, email: user.email || "",
      full_name: (user.user_metadata && user.user_metadata.full_name) || "",
      amount: total, net_amount: net, fee, cashback, method, status: "new",
    }),
  });
  if (!ins.ok) { const t = await ins.text().catch(() => ""); console.error("epoint/create: db insert failed", ins.status, t.slice(0, 300)); return res.status(500).json({ error: "db", message: "Ödəniş qeydə alınmadı (baza). " + t.slice(0, 120) }); }

  const back = (r) => `${SITE}/?pay=${r}&o=${orderId}#hesab`;
  const payload = {
    amount: total,
    currency: "AZN",
    language: "az",
    order_id: orderId,
    description: `SkyFlix balans ${net.toFixed(2)} AZN + komissiya ${fee.toFixed(2)} AZN`,
    success_redirect_url: back("success"),
    error_redirect_url: back("error"),
  };
  let r;
  try { r = await epointPost(method === "wallet" ? "/token/widget" : "/request", payload); }
  catch (e) { console.error("epoint/create: epoint connect failed", String(e)); return res.status(502).json({ error: "epoint", message: "Epoint-ə qoşulmaq olmadı." }); }
  console.error("epoint/create: epoint response", JSON.stringify(r).slice(0, 400));
  const url = method === "wallet" ? r.widget_url : r.redirect_url;
  if (r.status !== "success" || !url) {
    return res.status(502).json({ error: "epoint", message: "Epoint: " + (r.message || r.status || "ödəniş yaradılmadı") });
  }
  return res.status(200).json({ url, order_id: orderId, net, fee, total });
}
