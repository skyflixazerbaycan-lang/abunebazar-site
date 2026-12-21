// Epoint inteqrasiyası üçün ortaq köməkçilər (yalnız serverdə işləyir)
import crypto from "node:crypto";

export const SUPA_URL = process.env.SUPABASE_URL || "https://jxrzvqfpsnezphajerxh.supabase.co";
export const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
export const EP_PUB = process.env.EPOINT_PUBLIC_KEY || "";
export const EP_PRIV = process.env.EPOINT_PRIVATE_KEY || "";
export const SITE = (process.env.SITE_URL || "https://skyflixazerbaycan.com").replace(/\/$/, "");
export const EP_BASE = "https://epoint.az/api/1";

export const configured = () => !!(EP_PUB && EP_PRIV && SERVICE);

// Saytdakı cashback pillələri ilə eyni
const CASHBACK_TIERS = [
  { amount: 10, cashback: 1 },
  { amount: 15, cashback: 2 },
  { amount: 20, cashback: 3 },
  { amount: 40, cashback: 5 },
  { amount: 50, cashback: 7 },
];
export function cashbackFor(amount) {
  let cb = 0;
  for (const t of CASHBACK_TIERS) if (amount >= t.amount) cb = t.cashback;
  return cb;
}

// signature = base64( sha1_raw( private_key + data + private_key ) )
export function sign(data, priv = EP_PRIV) {
  return crypto.createHash("sha1").update(priv + data + priv, "utf8").digest("base64");
}
export function verify(data, signature, priv = EP_PRIV) {
  if (!data || !signature || !priv) return false;
  const a = Buffer.from(sign(data, priv));
  const b = Buffer.from(String(signature));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
export function encode(obj) {
  return Buffer.from(JSON.stringify(obj), "utf8").toString("base64");
}
export function decode(data) {
  return JSON.parse(Buffer.from(String(data), "base64").toString("utf8"));
}

export async function epointPost(path, payload) {
  const data = encode({ public_key: EP_PUB, ...payload });
  const body = new URLSearchParams({ data, signature: sign(data) });
  const r = await fetch(EP_BASE + path, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const text = await r.text();
  try { return JSON.parse(text); } catch { return { status: "error", message: text.slice(0, 300) }; }
}

export function sbHeaders(extra = {}) {
  return { apikey: SERVICE, Authorization: "Bearer " + SERVICE, "Content-Type": "application/json", ...extra };
}
export async function sbRpc(fn, args) {
  const r = await fetch(`${SUPA_URL}/rest/v1/rpc/${fn}`, { method: "POST", headers: sbHeaders(), body: JSON.stringify(args) });
  const t = await r.text();
  if (!r.ok) throw new Error(`rpc ${fn} ${r.status}: ${t.slice(0, 300)}`);
  try { return JSON.parse(t); } catch { return t; }
}
export async function sbSelectPayment(orderId) {
  const r = await fetch(`${SUPA_URL}/rest/v1/epoint_payments?order_id=eq.${encodeURIComponent(orderId)}&select=*`, { headers: sbHeaders() });
  if (!r.ok) return null;
  const rows = await r.json();
  return rows && rows[0] ? rows[0] : null;
}
export async function sbMarkFailed(orderId, raw) {
  await fetch(`${SUPA_URL}/rest/v1/epoint_payments?order_id=eq.${encodeURIComponent(orderId)}&status=eq.new`, {
    method: "PATCH", headers: sbHeaders({ Prefer: "return=minimal" }),
    body: JSON.stringify({ status: "failed", raw }),
  });
}
// Daxil olmuş müştərini Supabase tokeni ilə yoxla
export async function getUser(req) {
  const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token || token === "undefined" || token === "null") { console.error("getUser: token yoxdur/yanlisdir, len=", token.length, "val=", token.slice(0,8)); return null; }
  let r;
  try { r = await fetch(`${SUPA_URL}/auth/v1/user`, { headers: { apikey: SERVICE, Authorization: "Bearer " + token } }); }
  catch (e) { console.error("getUser: fetch xeta", String(e)); return null; }
  if (!r.ok) { const t = await r.text().catch(()=> ""); console.error("getUser: supabase", r.status, "tokenLen=", token.length, "body=", t.slice(0,200)); return null; }
  const u = await r.json();
  if (!(u && u.id)) { console.error("getUser: user id yoxdur", JSON.stringify(u).slice(0,200)); return null; }
  return u;
}
export function readBody(req) {
  let b = req.body;
  if (typeof b === "string") {
    try { return JSON.parse(b); } catch { return Object.fromEntries(new URLSearchParams(b)); }
  }
  return b || {};
}
// Uğurlu ödənişi balansa yaz (bir dəfə; məbləğ uyğun gəlməlidir)
export async function creditIfPaid(orderId, d) {
  return sbRpc("epoint_credit", {
    p_order_id: orderId,
    p_amount: Number(d.amount),
    p_transaction: String(d.transaction || ""),
    p_card_mask: String(d.card_mask || ""),
    p_raw: d,
  });
}

// Komissiya faizləri (settings cədvəlindən; tapılmasa 3%)
export async function getFees() {
  try {
    const r = await fetch(`${SUPA_URL}/rest/v1/settings?key=in.(epoint_fee_card,epoint_fee_wallet)&select=key,value`, { headers: sbHeaders() });
    if (r.ok) {
      const rows = await r.json();
      const m = {};
      (rows || []).forEach((x) => { m[x.key] = parseFloat(String(x.value).replace(",", ".")); });
      return {
        card: Number.isFinite(m.epoint_fee_card) ? m.epoint_fee_card : 3,
        wallet: Number.isFinite(m.epoint_fee_wallet) ? m.epoint_fee_wallet : 3,
      };
    }
  } catch (e) { console.error("getFees xeta", String(e)); }
  return { card: 3, wallet: 3 };
}
