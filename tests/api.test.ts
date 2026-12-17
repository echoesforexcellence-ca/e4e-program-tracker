import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { NetlifyDB } from "@netlify/database-dev";
import { getDatabase } from "@netlify/database";
import { handleApi } from "../netlify/lib/api.js";
import type { ProgramDetail } from "../shared/model.js";

let devDb: NetlifyDB;
let conn: ReturnType<typeof getDatabase>;
let sql: ReturnType<typeof getDatabase>["sql"];

beforeAll(async () => {
  devDb = new NetlifyDB();
  const url = await devDb.start();
  await devDb.applyMigrations("./netlify/database/migrations");
  conn = getDatabase({ connectionString: url });
  sql = conn.sql;
}, 60_000);

afterAll(async () => {
  await conn?.pool.end();
  await devDb?.stop();
});

const call = async (method: string, path: string, body: Record<string, unknown> = {}) =>
  handleApi(sql, method, path, body);

describe("tracker API", () => {
  let cohort: ProgramDetail;

  it("creates a 7-session cohort with sessions 1..7", async () => {
    const res = await call("POST", "/programs", {
      type: "cohort", name: "Spring Cohort", start_date: "2027-03-01", end_date: "2027-04-12",
      e4e_lead: "Darius", session_count: 7,
    });
    expect(res.status).toBe(201);
    cohort = res.body as ProgramDetail;
    expect(cohort.program.start_date).toBe("2027-03-01");
    expect(cohort.sessions.map((s) => s.number)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("lets one grant fund two programs, with completion dates", async () => {
    const g = (await call("POST", "/grants", {
      name: "Shoot for Peace", provider: "City Youth Fund", amount: "$5,000", received: 2500,
      end_date: "2027-06-30", report_due: "2027-07-31",
    })).body as { id: number; amount: number };
    expect(g.amount).toBe(5000);
    const workshop = (await call("POST", "/programs", {
      type: "boys_workshop", name: "Oct 24 Workshop", start_date: "2026-10-24", grant_id: g.id,
    })).body as ProgramDetail;
    const linked = (await call("PUT", `/programs/${cohort.program.id}`, { ...cohort.program, grant_id: g.id })).body as ProgramDetail;
    expect(linked.grant?.programs.map((p) => p.name).sort()).toEqual(["Oct 24 Workshop", "Spring Cohort"]);
    expect(workshop.grant?.name).toBe("Shoot for Peace");
    cohort = linked;

    const done = (await call("PUT", `/grants/${g.id}`, {
      name: "Shoot for Peace", provider: "City Youth Fund", amount: 5000, received: 5000,
      report_due: "2027-07-31", report_submitted: "2027-07-20", completed_on: "2027-08-01",
    })).body as { report_submitted: string; completed_on: string };
    expect(done).toMatchObject({ report_submitted: "2027-07-20", completed_on: "2027-08-01" });

    const list = (await call("GET", "/programs")).body as { name: string; grant: { completed_on: string } | null }[];
    expect(list.find((p) => p.name === "Oct 24 Workshop")?.grant?.completed_on).toBe("2027-08-01");

    await expect(call("POST", "/grants", { amount: 10 })).rejects.toThrow(/name or a provider/);
    await expect(call("PUT", `/programs/${workshop.program.id}`, { ...workshop.program, grant_id: 99999 }))
      .rejects.toThrow(/no longer exists/);

    // Grants can be put in a manual order, and new ones go to the top.
    const g2 = (await call("POST", "/grants", { name: "Second" })).body as { id: number };
    let order = ((await call("GET", "/grants")).body as { id: number }[]).map((x) => x.id);
    expect(order[0]).toBe(g2.id);
    order = ((await call("PUT", "/grants/order", { ids: [...order].reverse() })).body as { id: number }[]).map((x) => x.id);
    expect(order[order.length - 1]).toBe(g2.id);
    await call("DELETE", `/grants/${g2.id}`);

    // Deleting a grant unlinks its programs but keeps them.
    await call("DELETE", `/grants/${g.id}`);
    const after = (await call("GET", `/programs/${workshop.program.id}`)).body as ProgramDetail;
    expect(after.program.grant_id).toBeNull();
    expect(after.grant).toBeNull();
    await call("DELETE", `/programs/${workshop.program.id}`);
  });

  it("creates a workshop with one session on its date", async () => {
    const res = await call("POST", "/programs", {
      type: "girls_workshop", name: "Girls Workshop", start_date: "2027-05-02", session_count: 8,
    });
    const w = res.body as ProgramDetail;
    expect(w.program.session_count).toBe(1);
    expect(w.program.end_date).toBe("2027-05-02");
    expect(w.sessions).toHaveLength(1);
    expect(w.sessions[0].session_date).toBe("2027-05-02");
  });

  it("rejects end before start", async () => {
    await expect(call("POST", "/programs", {
      type: "cohort", name: "Bad", start_date: "2027-03-02", end_date: "2027-03-01",
    })).rejects.toThrow(/before/);
  });

  it("adds participants with first name and one-letter initial", async () => {
    await call("POST", `/programs/${cohort.program.id}/participants`, { first_name: "Amara", last_initial: "j" });
    const res = await call("POST", `/programs/${cohort.program.id}/participants`, { first_name: "Leo", last_initial: "K" });
    cohort = res.body as ProgramDetail;
    expect(cohort.participants.map((p) => `${p.first_name} ${p.last_initial}`)).toEqual(["Amara J", "Leo K"]);
    await expect(call("POST", `/programs/${cohort.program.id}/participants`, { first_name: "X", last_initial: "Smith" }))
      .resolves.toBeTruthy(); // trimmed to one letter
  });

  it("stores optional participant and parent emails, and rejects bad ones", async () => {
    const res = await call("POST", `/programs/${cohort.program.id}/participants`, {
      first_name: "Mia", last_initial: "R", participant_email: " Mia@Example.com ", parent_email: "parent@example.org",
    });
    const mia = (res.body as ProgramDetail).participants.find((p) => p.first_name === "Mia")!;
    expect(mia).toMatchObject({ participant_email: "mia@example.com", parent_email: "parent@example.org" });
    await expect(call("PUT", `/participants/${mia.id}`, { ...mia, parent_email: "not-an-email" })).rejects.toThrow(/email/);
    const cleared = await call("PUT", `/participants/${mia.id}`, { ...mia, participant_email: "" });
    expect((cleared.body as ProgramDetail).participants.find((p) => p.id === mia.id)?.participant_email).toBe("");
    await call("DELETE", `/participants/${mia.id}`);
  });

  it("saves session details and roles", async () => {
    const s1 = cohort.sessions[0];
    const [amara, leo] = cohort.participants;
    const res = await call("PUT", `/sessions/${s1.id}`, {
      session_date: "2027-03-01", facilitators: ["Ms. Lee", " ", "Mr. Ade"], youth_mentors: ["Kai"],
      guest_speaker_name: "Dr. Obi", guest_speaker_topic: "Confidence",
      roles: { chair: amara.id, timer: leo.id, jokester: "" },
    });
    const s = (res.body as ProgramDetail).sessions[0];
    expect(s.facilitators).toEqual(["Ms. Lee", "Mr. Ade"]);
    expect(s.roles).toEqual({ chair: amara.id, timer: leo.id });
  });

  it("refuses a role held by someone from another program", async () => {
    const other = (await call("POST", "/programs", { type: "boys_workshop", name: "Boys" })).body as ProgramDetail;
    const o = (await call("POST", `/programs/${other.program.id}/participants`, { first_name: "Zed" })).body as ProgramDetail;
    await expect(call("PUT", `/sessions/${cohort.sessions[0].id}`, { roles: { chair: o.participants[0].id } }))
      .rejects.toThrow(/belong/);
  });

  it("records attendance with excused note, and mark-all-present fills the rest", async () => {
    const s2 = cohort.sessions[1];
    const [amara, leo] = cohort.participants;
    await call("PUT", `/sessions/${s2.id}/attendance`, { participant_id: amara.id, status: "excused", note: "Family event" });
    const res = await call("POST", `/sessions/${s2.id}/mark-all-present`);
    const att = (res.body as ProgramDetail).attendance.filter((a) => a.session_id === s2.id);
    expect(att.find((a) => a.participant_id === amara.id)).toMatchObject({ status: "excused", note: "Family event" });
    expect(att.find((a) => a.participant_id === leo.id)?.status).toBe("present");
    const cleared = await call("PUT", `/sessions/${s2.id}/attendance`, { participant_id: leo.id, status: null });
    const after = (cleared.body as ProgramDetail).attendance.filter((a) => a.session_id === s2.id);
    expect(after).toHaveLength(att.length - 1);
    expect(after.some((a) => a.participant_id === leo.id)).toBe(false);
  });

  it("shrinking to 6 sessions removes session 7; deleting a participant clears their roles", async () => {
    const p = cohort.program;
    let res = await call("PUT", `/programs/${p.id}`, { ...p, session_count: 6 });
    expect((res.body as ProgramDetail).sessions).toHaveLength(6);
    res = await call("DELETE", `/participants/${cohort.participants[0].id}`);
    const d = res.body as ProgramDetail;
    expect(d.sessions[0].roles).toEqual({ timer: cohort.participants[1].id });
  });

  it("saves a manual dashboard order, and new programs go to the top", async () => {
    const before = (await call("GET", "/programs")).body as { id: number }[];
    const reversed = before.map((p) => p.id).reverse();
    const after = (await call("PUT", "/programs/order", { ids: reversed })).body as { id: number }[];
    expect(after.map((p) => p.id)).toEqual(reversed);
    const created = (await call("POST", "/programs", { type: "cohort", name: "Newest" })).body as ProgramDetail;
    const list = (await call("GET", "/programs")).body as { id: number }[];
    expect(list[0].id).toBe(created.program.id);
    await expect(call("PUT", "/programs/order", { ids: [1, 1] })).rejects.toThrow(/ids/);
  });

  it("lists programs with registered counts and exports everything", async () => {
    const list = (await call("GET", "/programs")).body as { name: string; registered_count: number }[];
    expect(list.find((p) => p.name === "Spring Cohort")?.registered_count).toBe(2); // Amara deleted; Leo + X remain
    const all = (await call("GET", "/export")).body as ProgramDetail[];
    expect(all.length).toBe(4);
  });
});
