// StreakGuard cloud backup — Netlify Function backed by Netlify Database.
//
// POST /.netlify/functions/sync
//   { "action": "backup",  "code": "SG-XXXXX-...", "data": [ ...sites ] }
//   { "action": "restore", "code": "SG-XXXXX-..." }
//
// The recovery code is generated in the browser (125 bits of entropy).
// Only its SHA-256 hash is stored or looked up; the raw code never
// touches the database. Anyone holding the code can restore/overwrite
// that backup — that is the documented, account-less trade-off.

import { createHash } from "node:crypto";
import { getDatabase } from "@netlify/database";

const CODE_PATTERN = /^SG-[0-9A-HJKMNP-TV-Z]{5}(-[0-9A-HJKMNP-TV-Z]{5}){4}$/;
const MAX_SITES = 500;
const MAX_PAYLOAD_BYTES = 512 * 1024; // ~512 KB of JSON for the data array
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

function hashCode(code) {
  return createHash("sha256").update(code, "utf8").digest("hex");
}

// Returns an error string, or null when the sites array is acceptable.
function validateSites(data) {
  if (!Array.isArray(data)) return "Data must be an array of sites.";
  if (data.length > MAX_SITES) return "Too many sites (max " + MAX_SITES + ").";
  let serialized;
  try {
    serialized = JSON.stringify(data);
  } catch {
    return "Data is not serializable.";
  }
  if (serialized.length > MAX_PAYLOAD_BYTES) return "Backup is too large.";
  for (const site of data) {
    if (!site || typeof site !== "object" || Array.isArray(site)) {
      return "Each site must be an object.";
    }
    if (typeof site.name !== "string" || !site.name.trim() || site.name.length > 200) {
      return "Each site needs a name of at most 200 characters.";
    }
    if (site.url !== undefined && (typeof site.url !== "string" || site.url.length > 2000)) {
      return "Site URL is invalid.";
    }
    if (site.note !== undefined && (typeof site.note !== "string" || site.note.length > 2000)) {
      return "Site note is invalid.";
    }
    if (site.checkins !== undefined) {
      if (!Array.isArray(site.checkins) || site.checkins.length > 10000) {
        return "Site check-ins are invalid.";
      }
      for (const key of site.checkins) {
        if (typeof key !== "string" || !DATE_PATTERN.test(key)) {
          return "Site check-ins must be YYYY-MM-DD dates.";
        }
      }
    }
  }
  return null;
}

export default async (req) => {
  if (req.method !== "POST") {
    return json({ ok: false, error: "Method not allowed." }, 405);
  }

  let body;
  try {
    const text = await req.text();
    if (text.length > MAX_PAYLOAD_BYTES + 4096) {
      return json({ ok: false, error: "Request is too large." }, 413);
    }
    body = JSON.parse(text);
  } catch {
    return json({ ok: false, error: "Request body must be valid JSON." }, 400);
  }

  const action = body && body.action;
  const code = typeof (body && body.code) === "string"
    ? body.code.trim().toUpperCase()
    : "";
  if (action !== "backup" && action !== "restore") {
    return json({ ok: false, error: "Unknown action." }, 400);
  }
  if (!CODE_PATTERN.test(code)) {
    return json({ ok: false, error: "Invalid recovery code format." }, 400);
  }

  const codeHash = hashCode(code);

  try {
    const db = getDatabase();

    if (action === "backup") {
      const problem = validateSites(body.data);
      if (problem) return json({ ok: false, error: problem }, 400);
      const rows = await db.sql`
        INSERT INTO streak_backups (code_hash, data, updated_at)
        VALUES (${codeHash}, ${JSON.stringify(body.data)}::jsonb, now())
        ON CONFLICT (code_hash)
        DO UPDATE SET data = EXCLUDED.data, updated_at = now()
        RETURNING updated_at
      `;
      return json({
        ok: true,
        sites: body.data.length,
        updatedAt: rows[0] ? rows[0].updated_at : null,
      });
    }

    // action === "restore"
    const rows = await db.sql`
      SELECT data, updated_at FROM streak_backups WHERE code_hash = ${codeHash}
    `;
    if (!rows.length) {
      return json({ ok: false, error: "No backup found for that recovery code." }, 404);
    }
    const data = typeof rows[0].data === "string"
      ? JSON.parse(rows[0].data)
      : rows[0].data;
    return json({ ok: true, data, updatedAt: rows[0].updated_at });
  } catch (err) {
    // Log server-side for Netlify function logs; never leak internals.
    console.error("sync failed:", err && err.message ? err.message : err);
    return json({ ok: false, error: "Cloud backup is unavailable right now. Try again later." }, 500);
  }
};
