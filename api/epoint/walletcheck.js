// MÜVƏQQƏTİ: Apple/Google Pay (widget/token) aktivdirmi yoxlayır. Pul hərəkəti yoxdur. Sonra silinir.
import { configured, epointPost, SITE } from "./_lib.js";
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!configured()) return res.status(200).json({ ok: false, reason: "not_configured" });
  const payload = {
    amount: 1, currency: "AZN", language: "az",
    order_id: "WC" + Date.now().toString(36).toUpperCase(),
    description: "SkyFlix wallet check",
    success_redirect_url: `${SITE}/?pay=success`,
    error_redirect_url: `${SITE}/?pay=error`,
  };
  let r;
  try { r = await epointPost("/token/widget", payload); }
  catch (e) { return res.status(200).json({ ok: false, error: String(e && e.message || e).slice(0, 160) }); }
  res.status(200).json({
    applepay_googlepay_active: r.status === "success" && !!r.widget_url,
    status: r.status,
    message: r.message || null,
    has_widget_url: !!r.widget_url,
  });
}
