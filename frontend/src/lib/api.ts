const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";

// ── Token management ─────────────────────────────────────────
export function getAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("eduboard_access_token");
}
export function setTokens(access: string, refresh: string) {
  localStorage.setItem("eduboard_access_token", access);
  localStorage.setItem("eduboard_refresh_token", refresh);
}
export function clearTokens() {
  localStorage.removeItem("eduboard_access_token");
  localStorage.removeItem("eduboard_refresh_token");
}

// ── Base fetch with auto-refresh ─────────────────────────────
async function apiFetch(path: string, options: RequestInit = {}): Promise<Response> {
  const token = getAccessToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${API}${path}`, { ...options, headers });

  if (res.status === 401) {
    // Try refresh
    const refreshToken = localStorage.getItem("eduboard_refresh_token");
    if (refreshToken) {
      const refreshRes = await fetch(`${API}/api/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken }),
      });
      if (refreshRes.ok) {
        const { accessToken, refreshToken: newRefresh } = await refreshRes.json();
        setTokens(accessToken, newRefresh);
        headers["Authorization"] = `Bearer ${accessToken}`;
        return fetch(`${API}${path}`, { ...options, headers });
      }
    }
    clearTokens();
    window.location.href = "/login";
  }
  return res;
}

async function json<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await apiFetch(path, options);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "Request failed" }));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  return res.json();
}

// ── Auth ──────────────────────────────────────────────────────
export const auth = {
  login: (email: string, password: string) =>
    json<{ user: User; accessToken: string; refreshToken: string }>("/api/auth/login", {
      method: "POST", body: JSON.stringify({ email, password }),
    }),
  register: (data: { name: string; email: string; password: string; role?: string; organizationId?: string }) =>
    json<{ user: User; accessToken: string; refreshToken: string }>("/api/auth/register", {
      method: "POST", body: JSON.stringify(data),
    }),
  logout: () => {
    const refreshToken = localStorage.getItem("eduboard_refresh_token");
    clearTokens();
    return apiFetch("/api/auth/logout", { method: "POST", body: JSON.stringify({ refreshToken }) });
  },
};

// ── Users ─────────────────────────────────────────────────────
export const users = {
  me: () => json<User>("/api/users/users/me"),
  updateMe: (data: Partial<User>) => json<User>("/api/users/users/me", { method: "PATCH", body: JSON.stringify(data) }),
  list: () => json<User[]>("/api/users/users"),
  updateRole: (id: string, role: string) =>
    json<User>(`/api/users/users/${id}/role`, { method: "PATCH", body: JSON.stringify({ role }) }),
  deactivate: (id: string) => apiFetch(`/api/users/users/${id}`, { method: "DELETE" }),
  createOrg: (data: { name: string; slug: string }) =>
    json<Org>("/api/users/orgs", { method: "POST", body: JSON.stringify(data) }),
  getOrg: (id: string) => json<Org>(`/api/users/orgs/${id}`),
};

// ── Sessions ──────────────────────────────────────────────────
export const sessions = {
  list: () => json<LiveSession[]>("/api/sessions/sessions"),
  get: (id: string) => json<LiveSession>(`/api/sessions/sessions/${id}`),
  create: (data: { title: string; batchId: string; scheduledAt?: string; notes?: string }) =>
    json<LiveSession>("/api/sessions/sessions", { method: "POST", body: JSON.stringify(data) }),
  start: (id: string) => json<LiveSession>(`/api/sessions/sessions/${id}/start`, { method: "PATCH" }),
  end: (id: string) => json<LiveSession>(`/api/sessions/sessions/${id}/end`, { method: "PATCH" }),
  saveSnapshot: (id: string, snapshot: unknown) =>
    apiFetch(`/api/sessions/sessions/${id}/snapshot`, { method: "PATCH", body: JSON.stringify({ snapshot }) }),
  batches: {
    list: () => json<Batch[]>("/api/sessions/batches"),
    get: (id: string) => json<Batch>(`/api/sessions/batches/${id}`),
    create: (data: { name: string; subjectId: string; description?: string; maxStudents?: number }) =>
      json<Batch>("/api/sessions/batches", { method: "POST", body: JSON.stringify(data) }),
    enroll: (batchId: string, studentId: string) =>
      apiFetch(`/api/sessions/batches/${batchId}/enroll`, { method: "POST", body: JSON.stringify({ studentId }) }),
    students: (batchId: string) => json<any[]>(`/api/sessions/batches/${batchId}/students`),
  },
  subjects: {
    list: () => json<Subject[]>("/api/sessions/batches/subjects"),
    create: (data: { name: string; description?: string }) =>
      json<Subject>("/api/sessions/batches/subjects", { method: "POST", body: JSON.stringify(data) }),
  },
};

// ── AI ────────────────────────────────────────────────────────
export const ai = {
  // Streaming — returns EventSource-style reader
  streamLessonPlan: (data: { topic: string; subject: string; gradeLevel?: string; durationMinutes?: number; sessionId?: string }) =>
    apiFetch("/api/ai/lesson-plan", { method: "POST", body: JSON.stringify(data) }),
  streamExplain: (data: { concept: string; context?: string; sessionId?: string }) =>
    apiFetch("/api/ai/explain", { method: "POST", body: JSON.stringify(data) }),
  streamDoubt: (data: { question: string; topic?: string; sessionId?: string }) =>
    apiFetch("/api/ai/doubt", { method: "POST", body: JSON.stringify(data) }),
  generateQuiz: (data: { topic: string; subject: string; numQuestions?: number; difficulty?: string; sessionId?: string }) =>
    json<{ questions: QuizQuestion[] }>("/api/ai/generate-quiz", { method: "POST", body: JSON.stringify(data) }),
  practiceQuestions: (data: { topic: string; numQuestions?: number; sessionId?: string }) =>
    json<{ questions: string }>("/api/ai/practice-questions", { method: "POST", body: JSON.stringify(data) }),
};

// ── Quizzes ───────────────────────────────────────────────────
export const quizzes = {
  list: () => json<Quiz[]>("/api/quizzes/"),
  get: (id: string) => json<Quiz>(`/api/quizzes/${id}`),
  create: (data: { title: string; batchId: string; sessionId?: string; questions: QuizQuestion[] }) =>
    json<Quiz>("/api/quizzes/", { method: "POST", body: JSON.stringify(data) }),
  activate: (id: string) => json<Quiz>(`/api/quizzes/${id}/activate`, { method: "POST" }),
  answer: (id: string, answers: QuizAnswer[]) =>
    json<QuizResult>(`/api/quizzes/${id}/answer`, { method: "POST", body: JSON.stringify({ answers }) }),
  results: (id: string) => json<QuizResults>(`/api/quizzes/${id}/results`),
};

// ── Storage ───────────────────────────────────────────────────
export const storage = {
  getUploadUrl: (data: { fileName: string; fileType: string; folder?: string }) =>
    json<{ uploadUrl: string; publicUrl: string; key: string }>("/api/storage/upload-url", {
      method: "POST", body: JSON.stringify(data),
    }),
  uploadFile: async (file: File, folder = "attachments") => {
    const { uploadUrl, publicUrl } = await storage.getUploadUrl({ fileName: file.name, fileType: file.type, folder });
    await fetch(uploadUrl, { method: "PUT", body: file, headers: { "Content-Type": file.type } });
    return publicUrl;
  },
};

// ── Types ─────────────────────────────────────────────────────
export interface User {
  id: string; name: string; email: string;
  role: "owner" | "admin" | "tutor" | "student";
  organizationId: string; image?: string;
}
export interface Org { id: string; name: string; slug: string; plan: string; trialEndsAt?: string; }
export interface Subject { id: string; name: string; description?: string; }
export interface Batch { id: string; name: string; description?: string; subjectId: string; tutorId: string; maxStudents: number; isActive: boolean; }
export interface LiveSession {
  id: string; title: string; batchId: string; tutorId: string; status: "scheduled" | "live" | "ended" | "cancelled";
  scheduledAt?: string; startedAt?: string; endedAt?: string; durationSeconds?: number;
  whiteboardSnapshot?: unknown; recordingUrl?: string; notes?: string; createdAt: string;
}
export interface QuizQuestion { id: string; question: string; options: string[]; correctIndex: number; explanation?: string; }
export interface QuizAnswer { questionId: string; selectedIndex: number; }
export interface Quiz { id: string; title: string; batchId: string; sessionId?: string; questions: QuizQuestion[]; isActive: boolean; }
export interface QuizResult { score: number; correct: number; total: number; feedback: any[]; }
export interface QuizResults { responses: any[]; averageScore: number; totalResponses: number; }
