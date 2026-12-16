import type { ProgramDetail, ProgramSummary } from "../shared/model";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method,
    credentials: "same-origin",
    headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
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
  exportAll: () => request<ProgramDetail[]>("GET", "/export"),
};
