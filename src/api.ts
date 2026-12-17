import { refreshSession } from "@netlify/identity";
import type { Grant, ProgramDetail, ProgramSummary } from "../shared/model";

const DEV_NO_AUTH = import.meta.env.DEV && import.meta.env.VITE_DEV_NO_AUTH === "1";

/** Fired when the login has expired and can't be renewed; the app shows the sign-in screen. */
export const SESSION_EXPIRED_EVENT = "e4e:session-expired";

/** Renews the login token if it has expired or is about to (tokens last one hour). */
async function freshSession() {
  if (DEV_NO_AUTH) return;
  try {
    await refreshSession();
  } catch {
    /* the request itself will report the problem */
  }
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const send = () =>
    fetch(`/api${path}`, {
      method,
      credentials: "same-origin",
      headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  await freshSession();
  let res = await send();
  if (res.status === 401 && !DEV_NO_AUTH) {
    // The login token may have expired while the page sat open: renew it and try once more.
    await freshSession();
    res = await send();
    if (res.status === 401) {
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
      throw new ApiError(401, "Your sign-in has expired. Please sign in again; nothing was saved.");
    }
  }
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    /* empty body */
  }
  if (!res.ok) {
    const msg = (data as { error?: string } | null)?.error ?? `Request failed (${res.status})`;
    throw new ApiError(res.status, msg);
  }
  return data as T;
}

export const api = {
  listPrograms: () => request<ProgramSummary[]>("GET", "/programs"),
  reorderPrograms: (ids: number[]) => request<ProgramSummary[]>("PUT", "/programs/order", { ids }),
  getProgram: (id: number) => request<ProgramDetail>("GET", `/programs/${id}`),
  createProgram: (p: Record<string, unknown>) => request<ProgramDetail>("POST", "/programs", p),
  updateProgram: (id: number, p: Record<string, unknown>) => request<ProgramDetail>("PUT", `/programs/${id}`, p),
  deleteProgram: (id: number) => request<{ deleted: boolean }>("DELETE", `/programs/${id}`),
  addParticipant: (programId: number, p: Record<string, unknown>) =>
    request<ProgramDetail>("POST", `/programs/${programId}/participants`, p),
  updateParticipant: (id: number, p: Record<string, unknown>) => request<ProgramDetail>("PUT", `/participants/${id}`, p),
  deleteParticipant: (id: number) => request<ProgramDetail>("DELETE", `/participants/${id}`),
  updateSession: (id: number, s: Record<string, unknown>) => request<ProgramDetail>("PUT", `/sessions/${id}`, s),
  setAttendance: (sessionId: number, participantId: number, status: string | null, note = "") =>
    request<ProgramDetail>("PUT", `/sessions/${sessionId}/attendance`, { participant_id: participantId, status, note }),
  markAllPresent: (sessionId: number) => request<ProgramDetail>("POST", `/sessions/${sessionId}/mark-all-present`),
  listGrants: () => request<Grant[]>("GET", "/grants"),
  createGrant: (g: Record<string, unknown>) => request<Grant>("POST", "/grants", g),
  updateGrant: (id: number, g: Record<string, unknown>) => request<Grant>("PUT", `/grants/${id}`, g),
  reorderGrants: (ids: number[]) => request<Grant[]>("PUT", "/grants/order", { ids }),
  deleteGrant: (id: number) => request<{ deleted: boolean }>("DELETE", `/grants/${id}`),
  exportAll: () => request<ProgramDetail[]>("GET", "/export"),
};
