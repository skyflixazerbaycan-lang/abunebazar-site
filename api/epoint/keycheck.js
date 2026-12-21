// MÜVƏQQƏTİ: service_role açarının etibarlılığını yoxlayır (gizli dəyər qaytarmır). Sonra silinir.
import { SUPA_URL, SERVICE, sbHeaders } from "./_lib.js";
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const out = { present: !!SERVICE, prefix: SERVICE ? SERVICE.slice(0, 10) : null, len: SERVICE.length };
  try {
    const r = await fetch(`${SUPA_URL}/rest/v1/settings?select=key&limit=1`, { headers: sbHeaders() });
    const t = await r.text();
    out.rest_status = r.status;
    out.rest_ok = r.ok;
    if (!r.ok) out.rest_body = t.slice(0, 160);
  } catch (e) { out.rest_error = String(e).slice(0, 160); }
  res.status(200).json(out);
}
