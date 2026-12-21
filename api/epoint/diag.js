// MÜVƏQQƏTİ diaqnostika — Epoint bağlantısını yoxlayır (sonra silinəcək). Pul hərəkəti yoxdur.
import { EP_PUB, EP_PRIV, SERVICE, SITE, epointPost } from "./_lib.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const present = {
    EPOINT_PUBLIC_KEY: !!EP_PUB,
    EPOINT_PRIVATE_KEY: !!EP_PRIV,
    SUPABASE_SERVICE_ROLE_KEY: !!SERVICE,
    public_key_prefix: EP_PUB ? EP_PUB.slice(0, 6) : null,
    private_key_len: EP_PRIV ? EP_PRIV.length : 0,
  };
  const payload = {
    amount: 1,
    currency: "AZN",
    language: "az",
    order_id: "DIAG" + Date.now().toString(36).toUpperCase(),
    description: "SkyFlix diag test",
    success_redirect_url: `${SITE}/?pay=success`,
    error_redirect_url: `${SITE}/?pay=error`,
  };
  let epoint;
  try {
    const r = await epointPost("/request", payload);
    epoint = { ok: true, status: r.status, message: r.message || null, has_redirect: !!r.redirect_url, raw: r };
  } catch (e) {
    epoint = { ok: false, error: String(e && e.message || e) };
  }
  res.status(200).json({ present, epoint });
}
