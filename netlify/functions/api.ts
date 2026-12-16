import type { Config, Context } from "@netlify/functions";
import { getDatabase } from "@netlify/database";
import { getUser, verifyRequestOrigin } from "@netlify/identity";
import { handleApi, HttpError } from "../lib/api.js";

const db = getDatabase();

// Local testing only: `ALLOW_DEV_AUTH=1 netlify dev` skips the login check.
// NETLIFY_DEV is only set by the Netlify CLI, never on the live site.
const devBypass = () => process.env.NETLIFY_DEV === "true" && process.env.ALLOW_DEV_AUTH === "1";

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export default async (req: Request, _context: Context) => {
  try {
    if (!devBypass()) {
      const user = await getUser();
      if (!user) return json({ error: "Please log in." }, 401);
      if (req.method !== "GET") verifyRequestOrigin(req);
    }

    const path = new URL(req.url).pathname.replace(/^\/api/, "");
    let body: Record<string, unknown> = {};
    if (req.method === "POST" || req.method === "PUT") {
      const raw = await req.text();
      if (raw) {
        try {
          body = JSON.parse(raw);
        } catch {
          return json({ error: "Invalid JSON" }, 400);
        }
      }
    }
    const result = await handleApi(db.sql, req.method, path, body);
    return json(result.body, result.status);
  } catch (err) {
    if (err instanceof HttpError) return json({ error: err.message }, err.status);
    const status = (err as { status?: number })?.status;
    if (status === 403) return json({ error: "Request blocked." }, 403);
    console.error(err);
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
};

export const config: Config = { path: "/api/*" };
