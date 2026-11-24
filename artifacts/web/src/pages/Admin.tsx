import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useAdminAuth, useGetAdminMessages, useMarkMessageRead, useDeleteMessage, type AdminMessagesResponse } from "@workspace/api-client-react";
import { useAdminAuthState } from "@/hooks/use-admin-auth-state";
import type { JobOpening } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Loader2, LogOut, Plus, Pencil, Trash2, ToggleLeft, ToggleRight,
  X, ChevronDown, ChevronUp, FileText, Users, Inbox, Briefcase, Settings, Save, Check,
  Mail, Phone, Building2, MailOpen, Reply, Circle, Flag, ArrowUpDown, PhoneCall, ExternalLink, Search,
  Star, Film, Video, Tag, CheckCheck, Lock, Eye, EyeOff, ImageIcon,
  ShieldAlert, LogIn, KeyRound, Trash, AlertTriangle, ChevronLeft, ChevronRight, Filter, BarChart2,
} from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, CartesianGrid,
} from "recharts";
import { API_BASE as BASE } from "@/lib/constants";

// ─── Toast Notification System ────────────────────────────────────────────────
type ToastType = "success" | "error" | "info";
type ToastItem = { id: number; message: string; type: ToastType };
type ToastAPI = { success: (m: string) => void; error: (m: string) => void; info: (m: string) => void };
const ToastContext = React.createContext<ToastAPI | null>(null);

function useToast(): ToastAPI {
  const ctx = React.useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be inside ToastProvider");
  return ctx;
}

function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = React.useState<ToastItem[]>([]);
  const counter = React.useRef(0);

  const add = (message: string, type: ToastType) => {
    const id = ++counter.current;
    setToasts((prev) => [...prev.slice(-2), { id, message, type }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), type === "error" ? 5000 : 3500);
  };

  const toast: ToastAPI = {
    success: (m) => add(m, "success"),
    error: (m) => add(m, "error"),
    info: (m) => add(m, "info"),
  };

  return (
    <ToastContext.Provider value={toast}>
      {children}
      {createPortal(
        <div className="fixed bottom-6 right-6 z-[9999] flex flex-col gap-2 pointer-events-none" style={{ maxWidth: 360 }}>
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`flex items-start gap-3 px-4 py-3 text-sm font-medium shadow-2xl pointer-events-auto border backdrop-blur-sm ${
                t.type === "success"
                  ? "bg-emerald-950/95 border-emerald-500/40 text-emerald-200"
                  : t.type === "error"
                  ? "bg-red-950/95 border-red-500/40 text-red-200"
                  : "bg-zinc-900/95 border-white/15 text-white/80"
              }`}
              style={{ animation: "toast-slide-in 0.22s ease-out" }}
            >
              <span className="shrink-0 mt-0.5">
                {t.type === "success" ? <Check className="w-4 h-4 text-emerald-400" /> :
                 t.type === "error" ? <AlertTriangle className="w-4 h-4 text-red-400" /> :
                 <Circle className="w-3 h-3 text-white/50" />}
              </span>
              <span className="flex-1 leading-snug">{t.message}</span>
              <button
                className="shrink-0 mt-0.5 opacity-40 hover:opacity-80 transition-opacity"
                onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>,
        document.body
      )}
      <style>{`@keyframes toast-slide-in { from { opacity: 0; transform: translateX(16px); } to { opacity: 1; transform: translateX(0); } }`}</style>
    </ToastContext.Provider>
  );
}
// ─────────────────────────────────────────────────────────────────────────────

const loginSchema = z.object({
  password: z.string().min(1, "Password is required"),
});

/** Matches the generated public project queries: the list key
 *  `["/api/projects", params?]` and the detail key `["/api/projects/<slug>"]`. */
function isPublicProjectQuery(q: { queryKey: readonly unknown[] }): boolean {
  const k = q.queryKey[0];
  return typeof k === "string" && (k === "/api/projects" || k.startsWith("/api/projects/"));
}

export default function Admin() {
  const { isAuthenticated, isRestoring, setToken, logout, token, restoreSession } = useAdminAuthState();
  // Start the cookie → session restore now (no-op if it already ran). The
  // provider only does this automatically when /osadmin is the entry URL, so
  // client-side navigation to the admin panel triggers it here.
  useEffect(() => { restoreSession(); }, [restoreSession]);
  // While the cookie-restore check is in-flight, show nothing to avoid a
  // flash of the login form before the session is confirmed.
  if (isRestoring) return null;
  return (
    <ToastProvider>
      {isAuthenticated
        ? <AdminDashboard token={token!} onLogout={logout} />
        : <AdminLogin onLogin={setToken} />}
    </ToastProvider>
  );
}

const LOCKOUT_KEY = "os_admin_lockout";
const FAIL_KEY = "os_admin_fails";
const MAX_ATTEMPTS = 7;
const LOCKOUT_DURATION_MS = 10 * 60 * 1000;

function useLoginLockout() {
  const getState = () => {
    const lockedUntil = parseInt(localStorage.getItem(LOCKOUT_KEY) ?? "0", 10);
    const fails = parseInt(localStorage.getItem(FAIL_KEY) ?? "0", 10);
    return { lockedUntil, fails };
  };

  const [state, setState] = React.useState(getState);
  const [secondsLeft, setSecondsLeft] = React.useState(0);

  React.useEffect(() => {
    const tick = () => {
      const now = Date.now();
      const { lockedUntil } = getState();
      if (lockedUntil > now) {
        setSecondsLeft(Math.ceil((lockedUntil - now) / 1000));
      } else {
        setSecondsLeft(0);
        if (lockedUntil > 0) {
          localStorage.removeItem(LOCKOUT_KEY);
          localStorage.removeItem(FAIL_KEY);
          setState({ lockedUntil: 0, fails: 0 });
        }
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [state.lockedUntil]);

  const recordFailure = () => {
    const { fails } = getState();
    const newFails = fails + 1;
    localStorage.setItem(FAIL_KEY, String(newFails));
    if (newFails >= MAX_ATTEMPTS) {
      const lockedUntil = Date.now() + LOCKOUT_DURATION_MS;
      localStorage.setItem(LOCKOUT_KEY, String(lockedUntil));
      setState({ lockedUntil, fails: newFails });
    } else {
      setState({ lockedUntil: 0, fails: newFails });
    }
  };

  const clearFailures = () => {
    localStorage.removeItem(LOCKOUT_KEY);
    localStorage.removeItem(FAIL_KEY);
    setState({ lockedUntil: 0, fails: 0 });
  };

  const isLocked = secondsLeft > 0;
  const attemptsLeft = Math.max(0, MAX_ATTEMPTS - state.fails);
  const minutes = Math.floor(secondsLeft / 60);
  const seconds = secondsLeft % 60;
  const countdownLabel = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;

  return { isLocked, attemptsLeft, countdownLabel, secondsLeft, recordFailure, clearFailures };
}

function AdminLogin({ onLogin }: { onLogin: (token: string) => void }) {
  const { register, handleSubmit, formState: { errors }, reset } = useForm({
    resolver: zodResolver(loginSchema),
  });

  const { isLocked, attemptsLeft, countdownLabel, recordFailure, clearFailures } = useLoginLockout();
  const [showWrongCreds, setShowWrongCreds] = React.useState(false);

  const { mutate: login, isPending } = useAdminAuth({
    mutation: {
      onSuccess: (data) => {
        clearFailures();
        onLogin(data.token);
      },
      onError: () => {
        recordFailure();
        setShowWrongCreds(true);
        reset();
      },
    },
  });

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="w-full max-w-md p-8 rounded-2xl" style={{
        background: "rgba(255,255,255,0.04)",
        border: "1px solid rgba(255,255,255,0.09)",
        boxShadow: "0 1px 3px rgba(0,0,0,0.40), 0 8px 32px rgba(0,0,0,0.40), inset 0 1px 0 rgba(255,255,255,0.07)",
      }}>
        <h1 className="font-display text-3xl mb-2 text-center text-primary">SECURE ACCESS</h1>
        <p className="text-muted-foreground text-sm text-center mb-8">Authorized personnel only.</p>

        {isLocked ? (
          <div className="space-y-6 text-center">
            <div className="p-5 rounded-xl" style={{ background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.20)" }}>
              <p className="text-destructive text-xs font-bold tracking-widest uppercase mb-3">Access Temporarily Locked</p>
              <p className="text-muted-foreground text-xs mb-5">Too many failed attempts. Please wait before trying again.</p>
              <div
                className="font-display text-5xl text-destructive mx-auto tabular-nums"
                style={{ letterSpacing: "0.05em" }}
              >
                {countdownLabel}
              </div>
              <p className="text-muted-foreground text-xs mt-3">minutes remaining</p>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit((data) => { setShowWrongCreds(false); login({ data: data as any }); })} className="space-y-6">
            {showWrongCreds && (
              <div className="p-3 bg-destructive/10 text-destructive border border-destructive/20 text-xs text-center space-y-1">
                <p className="font-bold">Invalid credentials.</p>
                {attemptsLeft <= 3 && attemptsLeft > 0 && (
                  <p>{attemptsLeft} attempt{attemptsLeft !== 1 ? "s" : ""} remaining before 10-minute lockout.</p>
                )}
              </div>
            )}
            <input type="text" name="username" value="admin" autoComplete="username" readOnly style={{ display: "none" }} />
            <div className="space-y-2">
              <Label htmlFor="password">Passphrase</Label>
              <Input
                id="password" type="password" autoComplete="current-password"
                {...register("password")} className={errors.password ? "border-destructive" : ""}
              />
            </div>
            <Button type="submit" className="w-full" disabled={isPending}>
              {isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Authenticate"}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}

type Tab = "analytics" | "inbox" | "jobs" | "applications" | "settings" | "services" | "works" | "projects" | "audit";

type JobApplication = {
  id: number;
  job_id: number;
  name: string;
  email: string;
  phone: string;
  showreel_link: string | null;
  resume_filename: string | null;
  resume_mimetype: string | null;
  notice_period: string | null;
  is_read: boolean;
  created_at: string;
};

const jobFormSchema = z.object({
  title: z.string().min(1, "Title is required"),
  department: z.string().min(1, "Department is required"),
  location: z.string().min(1, "Location is required"),
  type: z.string().min(1, "Type is required"),
  description: z.string().min(1, "Description is required"),
  responsibilities: z.string(),
  skills_required: z.string(),
});
type JobFormData = z.infer<typeof jobFormSchema>;

function JobFormModal({
  token,
  job,
  onClose,
  onSessionExpired,
}: {
  token: string;
  job?: JobOpening;
  onClose: () => void;
  onSessionExpired: () => void;
}) {
  const qc = useQueryClient();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<JobFormData>({
    resolver: zodResolver(jobFormSchema),
    defaultValues: job
      ? {
          title: job.title,
          department: job.department,
          location: job.location,
          type: job.type,
          description: job.description,
          responsibilities: (job.responsibilities ?? []).join("\n"),
          skills_required: (job.skills_required ?? []).join("\n"),
        }
      : { type: "Full-time", responsibilities: "", skills_required: "" },
  });

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleEsc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handleEsc);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", handleEsc);
    };
  }, [onClose]);

  const onSubmit = async (data: JobFormData) => {
    setSaving(true);
    setError(null);
    try {
      const payload = {
        title: data.title,
        department: data.department,
        location: data.location,
        type: data.type,
        description: data.description,
        responsibilities: data.responsibilities
          .split("\n")
          .map((r) => r.trim())
          .filter(Boolean),
        skills_required: data.skills_required
          .split("\n")
          .map((r) => r.trim())
          .filter(Boolean),
        is_active: true,
      };

      const url = job
        ? `${BASE}/api/admin/jobs/${job.id}`
        : `${BASE}/api/admin/jobs`;
      const method = job ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      if (res.status === 401) {
        onSessionExpired();
        return;
      }
      if (!res.ok) {
        let message = "Failed to save job";
        try {
          const err = await res.json();
          message = err.error ?? message;
        } catch {}
        throw new Error(message);
      }

      await qc.invalidateQueries({ queryKey: ["admin-jobs"] });
      onClose();
    } catch (e: any) {
      setError(e.message ?? "Something went wrong");
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 flex items-center justify-center p-4"
      style={{ background: "rgba(0,0,0,0.85)", zIndex: 200 }}
      onClick={onClose}
      data-lenis-prevent
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto relative"
        onClick={(e) => e.stopPropagation()}
        data-lenis-prevent
        style={{
          background: "rgba(255,255,255,0.05)",
          border: "1px solid rgba(255,255,255,0.09)",
          boxShadow: "0 1px 3px rgba(0,0,0,0.45), 0 8px 40px rgba(0,0,0,0.50), inset 0 1px 0 rgba(255,255,255,0.07)",
        }}
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-muted-foreground hover:text-white transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="p-5 sm:p-8">
          <h2 className="font-display text-xl sm:text-2xl mb-6 text-white">
            {job ? "EDIT JOB OPENING" : "CREATE JOB OPENING"}
          </h2>

          {error && (
            <div className="mb-4 p-3 bg-destructive/10 border border-destructive/20 text-destructive text-xs">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5 col-span-2">
                <Label>Job Title <span className="text-primary">*</span></Label>
                <Input placeholder="e.g. Senior Compositor" {...register("title")} className={errors.title ? "border-destructive" : ""} />
                {errors.title && <p className="text-destructive text-xs">{errors.title.message}</p>}
              </div>
              <div className="space-y-1.5">
                <Label>Department <span className="text-primary">*</span></Label>
                <Input placeholder="e.g. VFX, CG, Pipeline" {...register("department")} className={errors.department ? "border-destructive" : ""} />
                {errors.department && <p className="text-destructive text-xs">{errors.department.message}</p>}
              </div>
              <div className="space-y-1.5">
                <Label>Location <span className="text-primary">*</span></Label>
                <Input placeholder="e.g. Mumbai / Pune / Remote" {...register("location")} className={errors.location ? "border-destructive" : ""} />
                {errors.location && <p className="text-destructive text-xs">{errors.location.message}</p>}
              </div>
              <div className="space-y-1.5 col-span-2">
                <Label>Employment Type <span className="text-primary">*</span></Label>
                <Input placeholder="e.g. Full-time, Contract, Freelance" {...register("type")} className={errors.type ? "border-destructive" : ""} />
                {errors.type && <p className="text-destructive text-xs">{errors.type.message}</p>}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Job Description <span className="text-primary">*</span></Label>
              <textarea
                rows={5}
                placeholder="Describe the role, responsibilities, and what the candidate will work on..."
                {...register("description")}
                className="w-full px-3 py-2 text-sm bg-background border border-input rounded-none resize-none focus:outline-none focus:ring-1 focus:ring-primary text-foreground placeholder:text-muted-foreground"
                style={{ borderColor: errors.description ? "var(--destructive)" : undefined }}
              />
              {errors.description && <p className="text-destructive text-xs">{errors.description.message}</p>}
            </div>

            <div className="space-y-1.5">
              <Label>Roles & Responsibilities <span className="text-muted-foreground text-xs">(one per line)</span></Label>
              <textarea
                rows={5}
                placeholder={"Build and manage weekly schedules\nTranslate milestones into actionable plans\nIdentify risks early and resolve challenges"}
                {...register("responsibilities")}
                className="w-full px-3 py-2 text-sm bg-background border border-input rounded-none resize-none focus:outline-none focus:ring-1 focus:ring-primary text-foreground placeholder:text-muted-foreground"
              />
            </div>

            <div className="space-y-1.5">
              <Label>Skills Required <span className="text-muted-foreground text-xs">(one per line)</span></Label>
              <textarea
                rows={5}
                placeholder={"5+ years experience in Nuke\nStrong understanding of CG lighting\nExperience with ShotGrid"}
                {...register("skills_required")}
                className="w-full px-3 py-2 text-sm bg-background border border-input rounded-none resize-none focus:outline-none focus:ring-1 focus:ring-primary text-foreground placeholder:text-muted-foreground"
              />
            </div>

            <div className="flex gap-3 pt-2">
              <Button type="submit" disabled={saving} className="flex-1">
                {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                {saving ? "Saving..." : job ? "Save Changes" : "Create Job Opening"}
              </Button>
              <Button type="button" variant="outline" onClick={onClose} className="border-white/10">
                Cancel
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>,
    document.body
  );
}

function JobsTab({ token, onSessionExpired }: { token: string; onSessionExpired: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [showForm, setShowForm] = useState(false);
  const [editJob, setEditJob] = useState<JobOpening | undefined>();
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const { data: jobs, isLoading } = useQuery<JobOpening[]>({
    queryKey: ["admin-jobs"],
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/admin/jobs`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) { onSessionExpired(); return []; }
      if (!res.ok) throw new Error("Failed to fetch jobs");
      return res.json();
    },
  });

  const toggleActive = async (job: JobOpening) => {
    try {
      const res = await fetch(`${BASE}/api/admin/jobs/${job.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ is_active: !job.is_active }),
      });
      if (res.status === 401) { onSessionExpired(); return; }
      if (!res.ok) throw new Error("Failed to update job");
      qc.invalidateQueries({ queryKey: ["admin-jobs"] });
    } catch {
      toast.error("Failed to update job status. Please try again.");
    }
  };

  const deleteJob = async (job: JobOpening) => {
    if (!confirm(`Delete "${job.title}"? This cannot be undone.`)) return;
    try {
      const res = await fetch(`${BASE}/api/admin/jobs/${job.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) { onSessionExpired(); return; }
      if (!res.ok) throw new Error("Failed to delete job");
      qc.invalidateQueries({ queryKey: ["admin-jobs"] });
    } catch {
      toast.error("Failed to delete job opening. Please try again.");
    }
  };

  return (
    <>
      {(showForm || editJob) && (
        <JobFormModal
          token={token}
          job={editJob}
          onClose={() => { setShowForm(false); setEditJob(undefined); }}
          onSessionExpired={onSessionExpired}
        />
      )}

      <div className="flex justify-between items-center mb-6">
        <p className="text-muted-foreground text-sm">{jobs?.length ?? 0} job opening{jobs?.length !== 1 ? "s" : ""}</p>
        <Button size="sm" onClick={() => setShowForm(true)}>
          <Plus className="w-4 h-4 mr-2" /> New Job Opening
        </Button>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>
      ) : jobs && jobs.length > 0 ? (
        <div className="space-y-3">
          {jobs.map((job) => (
            <div
              key={job.id}
              className="bg-card border border-white/5 overflow-hidden"
            >
              <div className="px-6 py-5 flex flex-col sm:flex-row sm:items-center gap-4 justify-between">
                <div className="flex items-center gap-4 flex-1 min-w-0">
                  <div className={`w-2 h-2 rounded-full shrink-0 ${job.is_active ? "bg-primary" : "bg-muted-foreground/40"}`} />
                  <div className="min-w-0">
                    <p className="font-semibold text-white truncate">{job.title}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {job.department} &middot; {job.location} &middot; {job.type}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className={`text-[10px] uppercase tracking-widest px-2 py-1 ${job.is_active ? "bg-primary/10 text-primary" : "bg-white/5 text-muted-foreground"}`}>
                    {job.is_active ? "Active" : "Inactive"}
                  </span>
                  <button
                    onClick={() => toggleActive(job)}
                    title={job.is_active ? "Disable" : "Enable"}
                    className="p-2 text-muted-foreground hover:text-white transition-colors"
                  >
                    {job.is_active ? <ToggleRight className="w-5 h-5 text-primary" /> : <ToggleLeft className="w-5 h-5" />}
                  </button>
                  <button
                    onClick={() => { setEditJob(job); setShowForm(false); }}
                    title="Edit"
                    aria-label="Edit job"
                    className="p-2 text-muted-foreground hover:text-white transition-colors"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => deleteJob(job)}
                    title="Delete"
                    aria-label="Delete job"
                    className="p-2 text-muted-foreground hover:text-destructive transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setExpandedId(expandedId === job.id ? null : job.id)}
                    className="p-2 text-muted-foreground hover:text-white transition-colors"
                  >
                    {expandedId === job.id ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              {expandedId === job.id && (
                <div className="px-6 pb-6 border-t border-white/5 pt-4 space-y-4">
                  <div>
                    <p className="text-xs text-primary font-mono uppercase tracking-widest mb-2">About the Role</p>
                    <p className="text-muted-foreground text-sm whitespace-pre-line">{job.description}</p>
                  </div>
                  {job.responsibilities && job.responsibilities.length > 0 && (
                    <div>
                      <p className="text-xs text-primary font-mono uppercase tracking-widest mb-2">Roles & Responsibilities</p>
                      <ul className="space-y-1">
                        {job.responsibilities.map((r, i) => (
                          <li key={i} className="text-sm text-muted-foreground flex gap-2">
                            <span className="text-primary shrink-0">—</span>{r}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {job.skills_required && job.skills_required.length > 0 && (
                    <div>
                      <p className="text-xs text-primary font-mono uppercase tracking-widest mb-2">Skills Required</p>
                      <ul className="space-y-1">
                        {job.skills_required.map((r, i) => (
                          <li key={i} className="text-sm text-muted-foreground flex gap-2">
                            <span className="text-primary shrink-0">—</span>{r}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="text-center py-16 border border-white/5 bg-card">
          <Briefcase className="w-12 h-12 text-muted-foreground/30 mx-auto mb-4" />
          <p className="text-muted-foreground">No job openings yet.</p>
          <Button size="sm" className="mt-4" onClick={() => setShowForm(true)}>
            <Plus className="w-4 h-4 mr-2" /> Create Your First Opening
          </Button>
        </div>
      )}
    </>
  );
}

function loadAppFlaggedIds(): Set<number> {
  try {
    const saved = localStorage.getItem("admin_app_flagged_ids");
    return saved ? new Set(JSON.parse(saved) as number[]) : new Set();
  } catch { return new Set(); }
}

function ApplicationsTab({ token, onSessionExpired }: { token: string; onSessionExpired: () => void }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [sort, setSort] = useState<SortType>("newest");
  const [appFilter, setAppFilter] = useState<"all" | "unread" | "read" | "flagged">("all");
  const [flaggedIds, setFlaggedIds] = useState<Set<number>>(loadAppFlaggedIds);
  const [searchQuery, setSearchQuery] = useState("");
  const [jobRoleFilter, setJobRoleFilter] = useState<"all" | number>("all");
  const [isExporting, setIsExporting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [isBulkWorking, setIsBulkWorking] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const toggleFlag = (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    setFlaggedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      try { localStorage.setItem("admin_app_flagged_ids", JSON.stringify([...next])); } catch {}
      return next;
    });
  };

  const { data: applications, isLoading } = useQuery<JobApplication[]>({
    queryKey: ["admin-applications"],
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/admin/applications`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) { onSessionExpired(); return []; }
      if (!res.ok) throw new Error("Failed to fetch applications");
      return res.json();
    },
  });

  const { data: jobs } = useQuery<JobOpening[]>({
    queryKey: ["admin-jobs"],
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/admin/jobs`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Failed to fetch jobs");
      return res.json();
    },
  });

  const jobMap = new Map<number, string>(jobs?.map((j) => [j.id, j.title]) ?? []);

  const markRead = async (id: number, is_read: boolean) => {
    const previous = queryClient.getQueryData<JobApplication[]>(["admin-applications"]);
    queryClient.setQueryData<JobApplication[]>(["admin-applications"], (prev) =>
      prev ? prev.map((a) => a.id === id ? { ...a, is_read } : a) : prev
    );
    try {
      const res = await fetch(`${BASE}/api/admin/applications/${id}/read`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ is_read }),
      });
      if (!res.ok) throw new Error("Server error");
    } catch {
      if (previous) queryClient.setQueryData(["admin-applications"], previous);
      toast.error("Failed to update read status — change was rolled back.");
    }
  };

  const handleExpand = (id: number) => {
    const isExpanding = expandedId !== id;
    setExpandedId(isExpanding ? id : null);
    if (isExpanding) {
      const app = (applications ?? []).find((a) => a.id === id);
      if (app && !app.is_read) markRead(id, true);
    }
  };

  const deleteSingle = async (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm("Delete this application? This cannot be undone.")) return;
    setDeletingId(id);
    try {
      const res = await fetch(`${BASE}/api/admin/applications/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(`Delete failed: ${res.status}`);
      queryClient.setQueryData<JobApplication[]>(["admin-applications"], (prev) =>
        prev ? prev.filter((a) => a.id !== id) : prev
      );
      setSelectedIds((prev) => { const n = new Set(prev); n.delete(id); return n; });
      if (expandedId === id) setExpandedId(null);
    } catch {
      toast.error("Failed to delete application. Please try again.");
    } finally {
      setDeletingId(null);
    }
  };

  const bulkAction = async (action: "mark_read" | "mark_unread" | "delete") => {
    if (selectedIds.size === 0) return;
    if (action === "delete" && !confirm(`Delete ${selectedIds.size} application(s)? This cannot be undone.`)) return;
    setIsBulkWorking(true);
    const previousSnap = queryClient.getQueryData<JobApplication[]>(["admin-applications"]);
    if (action !== "delete") {
      const is_read = action === "mark_read";
      queryClient.setQueryData<JobApplication[]>(["admin-applications"], (prev) =>
        prev ? prev.map((a) => selectedIds.has(a.id) ? { ...a, is_read } : a) : prev
      );
    }
    try {
      const res = await fetch(`${BASE}/api/admin/applications/bulk`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ ids: [...selectedIds], action }),
      });
      if (!res.ok) throw new Error("Server error");
      if (action === "delete") {
        queryClient.setQueryData<JobApplication[]>(["admin-applications"], (prev) =>
          prev ? prev.filter((a) => !selectedIds.has(a.id)) : prev
        );
        if (expandedId && selectedIds.has(expandedId)) setExpandedId(null);
        toast.success(`Deleted ${selectedIds.size} application(s).`);
      } else {
        toast.success(`Marked ${selectedIds.size} application(s) as ${action === "mark_read" ? "read" : "unread"}.`);
      }
      setSelectedIds(new Set());
    } catch {
      if (action !== "delete" && previousSnap) queryClient.setQueryData(["admin-applications"], previousSnap);
      toast.error("Bulk action failed — changes were rolled back.");
    } finally {
      setIsBulkWorking(false);
    }
  };

  const exportCsv = async () => {
    setIsExporting(true);
    try {
      const params = jobRoleFilter !== "all" ? `?job_id=${jobRoleFilter}` : "";
      const res = await fetch(`${BASE}/api/admin/applications/export/csv${params}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Export failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const disposition = res.headers.get("Content-Disposition") ?? "";
      const match = disposition.match(/filename="([^"]+)"/);
      a.download = match?.[1] ?? "applications.csv";
      a.href = url;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      toast.error("Failed to export CSV. Please try again.");
    } finally {
      setIsExporting(false);
    }
  };

  const downloadResume = async (appId: number, filename: string) => {
    try {
      const res = await fetch(`${BASE}/api/admin/applications/${appId}/resume`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Failed to fetch resume");
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(blobUrl);
    } catch {
      toast.error("Failed to download resume. Please try again.");
    }
  };

  const allApps = applications ?? [];
  const unreadCount = allApps.filter((a) => !a.is_read).length;
  const readCount = allApps.filter((a) => a.is_read).length;
  const flaggedCount = allApps.filter((a) => flaggedIds.has(a.id)).length;
  const appSearchLower = searchQuery.trim().toLowerCase();
  const uniqueJobIds = [...new Set(allApps.map((a) => a.job_id))];

  const visibleApps = allApps
    .filter((a) => {
      if (appFilter === "unread") return !a.is_read;
      if (appFilter === "read") return a.is_read;
      if (appFilter === "flagged") return flaggedIds.has(a.id);
      return true;
    })
    .filter((a) => jobRoleFilter === "all" ? true : a.job_id === jobRoleFilter)
    .filter((a) => {
      if (!appSearchLower) return true;
      const jobTitle = (jobMap.get(a.job_id) ?? "").toLowerCase();
      return (
        a.name.toLowerCase().includes(appSearchLower) ||
        a.email.toLowerCase().includes(appSearchLower) ||
        (a.phone ?? "").toLowerCase().includes(appSearchLower) ||
        jobTitle.includes(appSearchLower) ||
        (a.notice_period ?? "").toLowerCase().includes(appSearchLower)
      );
    })
    .sort((a, b) => {
      const diff = new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      return sort === "newest" ? diff : -diff;
    });

  const visibleIds = visibleApps.map((a) => a.id);
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id));
  const someVisibleSelected = visibleIds.some((id) => selectedIds.has(id));

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds((prev) => { const n = new Set(prev); visibleIds.forEach((id) => n.delete(id)); return n; });
    } else {
      setSelectedIds((prev) => { const n = new Set(prev); visibleIds.forEach((id) => n.add(id)); return n; });
    }
  };

  const toggleSelect = (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedIds((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  };

  if (isLoading) {
    return <div className="flex justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;
  }

  return (
    <>
      {/* Toolbar */}
      <div className="flex flex-col gap-2.5 mb-5">
        {/* Row 1: filter pills + sort + export */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            {(["all", "unread", "read", "flagged"] as const).map((key) => {
              const counts: Record<string, number> = { all: allApps.length, unread: unreadCount, read: readCount, flagged: flaggedCount };
              const active = appFilter === key;
              return (
                <button
                  key={key}
                  onClick={() => setAppFilter(key)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-widest transition-colors ${
                    active
                      ? key === "flagged"
                        ? "bg-amber-500/20 text-amber-400 border border-amber-500/40"
                        : key === "unread"
                        ? "bg-sky-500/20 text-sky-400 border border-sky-500/40"
                        : "bg-primary/15 text-primary border border-primary/40"
                      : "text-white/40 border border-white/8 hover:text-muted-foreground hover:border-white/20"
                  }`}
                >
                  {key === "flagged" && <Flag className="w-3 h-3" />}
                  {key === "unread" && <span className="w-2 h-2 rounded-full bg-sky-400 inline-block" />}
                  {key.charAt(0).toUpperCase() + key.slice(1)} · {counts[key]}
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setSort((s) => s === "newest" ? "oldest" : "newest")}
              className="flex items-center gap-2 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-widest text-white/50 border border-white/8 hover:text-muted-foreground hover:border-white/25 transition-colors"
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
              {sort === "newest" ? "Newest First" : "Oldest First"}
            </button>
            <button
              onClick={exportCsv}
              disabled={isExporting || allApps.length === 0}
              className="flex items-center gap-2 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-widest border transition-colors disabled:opacity-40 disabled:cursor-not-allowed text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/10"
            >
              {isExporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />}
              {isExporting ? "Exporting…" : jobRoleFilter === "all" ? "Export All CSV" : "Export CSV"}
            </button>
          </div>
        </div>

        {/* Row 2: job role filter */}
        {uniqueJobIds.length > 1 && (
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[10px] uppercase tracking-widest text-white/25 mr-1">Role:</span>
            <button
              onClick={() => setJobRoleFilter("all")}
              className={`px-3 py-1 text-[11px] font-semibold uppercase tracking-widest transition-colors ${
                jobRoleFilter === "all"
                  ? "bg-white/10 text-white border border-white/20"
                  : "text-white/35 border border-white/8 hover:text-white/60 hover:border-white/20"
              }`}
            >
              All Roles
            </button>
            {uniqueJobIds.map((jid) => {
              const title = jobMap.get(jid) ?? `Job #${jid}`;
              const count = allApps.filter((a) => a.job_id === jid).length;
              const isActive = jobRoleFilter === jid;
              return (
                <button
                  key={jid}
                  onClick={() => setJobRoleFilter(isActive ? "all" : jid)}
                  className={`px-3 py-1 text-[11px] font-semibold tracking-wide transition-colors truncate max-w-[180px] ${
                    isActive
                      ? "bg-primary/15 text-primary border border-primary/40"
                      : "text-white/35 border border-white/8 hover:text-white/60 hover:border-white/20"
                  }`}
                  title={title}
                >
                  {title} · {count}
                </button>
              );
            })}
          </div>
        )}

        {/* Row 3: search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-white/25 pointer-events-none" />
          <input
            type="text"
            placeholder="Search by name, email, phone, or job role…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-9 py-2 text-sm bg-black/30 border border-white/8 text-white placeholder-white/25 focus:outline-none focus:border-primary/40 focus:bg-black/50 transition-colors"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-white/30 hover:text-muted-foreground transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Bulk action bar */}
      {selectedIds.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 px-4 py-2.5 mb-3 bg-primary/8 border border-primary/20">
          <span className="text-xs font-semibold text-primary">{selectedIds.size} selected</span>
          <div className="flex flex-wrap items-center gap-2 ml-auto">
            <button
              onClick={() => bulkAction("mark_read")}
              disabled={isBulkWorking}
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-widest text-white/60 border border-white/15 hover:text-white hover:border-white/30 disabled:opacity-40 transition-colors"
            >
              <MailOpen className="w-3 h-3" /> <span className="hidden sm:inline">Mark </span>Read
            </button>
            <button
              onClick={() => bulkAction("mark_unread")}
              disabled={isBulkWorking}
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-widest text-white/60 border border-white/15 hover:text-white hover:border-white/30 disabled:opacity-40 transition-colors"
            >
              <Mail className="w-3 h-3" /> <span className="hidden sm:inline">Mark </span>Unread
            </button>
            <button
              onClick={() => bulkAction("delete")}
              disabled={isBulkWorking}
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-widest text-red-400 border border-red-500/30 hover:bg-red-500/10 disabled:opacity-40 transition-colors"
            >
              {isBulkWorking ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
              Delete
            </button>
            <button
              onClick={() => setSelectedIds(new Set())}
              className="text-white/30 hover:text-muted-foreground transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {allApps.length === 0 ? (
        <div className="text-center py-20 border border-white/5 bg-card">
          <Users className="w-12 h-12 text-muted-foreground/30 mx-auto mb-4" />
          <p className="text-muted-foreground">No applications yet.</p>
        </div>
      ) : visibleApps.length === 0 ? (
        <div className="text-center py-16 border border-white/8" style={{ background: "transparent" }}>
          <Search className="w-8 h-8 text-muted-foreground/30 mx-auto mb-3" />
          <p className="text-muted-foreground/60">
            {appSearchLower ? `No applications match "${searchQuery}"` : "No applications match this filter."}
          </p>
          {appSearchLower && (
            <button onClick={() => setSearchQuery("")} className="mt-2 text-xs text-primary hover:text-primary/70 transition-colors">
              Clear search
            </button>
          )}
        </div>
      ) : (
        <div className="divide-y divide-white/5 border border-white/8" style={{ background: "transparent" }}>
          {/* Select-all header */}
          <div className="flex items-center gap-3 px-4 py-2 bg-white/2 border-b border-white/8">
            <input
              type="checkbox"
              checked={allVisibleSelected}
              ref={(el) => { if (el) el.indeterminate = someVisibleSelected && !allVisibleSelected; }}
              onChange={toggleSelectAll}
              className="w-3.5 h-3.5 rounded-sm accent-primary cursor-pointer"
            />
            <span className="text-[10px] uppercase tracking-widest text-white/25">
              {allVisibleSelected ? "Deselect all" : `Select all ${visibleApps.length}`}
            </span>
          </div>

          {visibleApps.map((app) => {
            const isExpanded = expandedId === app.id;
            const isFlagged = flaggedIds.has(app.id);
            const isSelected = selectedIds.has(app.id);
            const date = new Date(app.created_at);
            const jobTitle = jobMap.get(app.job_id) ?? `Job #${app.job_id}`;

            return (
              <div
                key={app.id}
                style={{ borderLeft: isFlagged ? "3px solid rgb(245,158,11)" : !app.is_read ? "3px solid rgb(56,189,248)" : "3px solid transparent" }}
              >
                {/* Row */}
                <div
                  className={`flex items-start gap-3 px-4 py-4 cursor-pointer transition-colors duration-200 ${
                    isExpanded
                      ? isFlagged ? "bg-amber-500/6" : "bg-white/4"
                      : isFlagged ? "bg-amber-500/4 hover:bg-amber-500/8" : "hover:bg-white/3"
                  }`}
                  onClick={() => handleExpand(app.id)}
                >
                  {/* Checkbox */}
                  <div className="shrink-0 flex items-center pt-1" onClick={(e) => toggleSelect(app.id, e)}>
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => {}}
                      className="w-3.5 h-3.5 rounded-sm accent-primary cursor-pointer"
                    />
                  </div>

                  {/* Unread dot / Avatar */}
                  <div className="shrink-0 relative mt-0.5">
                    <div className="w-8 h-8 rounded-full bg-primary/15 border border-primary/20 flex items-center justify-center text-primary text-xs font-bold uppercase">
                      {app.name.charAt(0)}
                    </div>
                    {!app.is_read && (
                      <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-sky-400 border border-black" />
                    )}
                  </div>

                  {/* Main info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className={`text-sm font-semibold ${app.is_read ? "text-white/80" : "text-white"}`}>{app.name}</span>
                      {!app.is_read && (
                        <span className="text-[9px] uppercase tracking-widest text-sky-400 bg-sky-500/15 border border-sky-500/30 px-1.5 py-0.5 font-bold">New</span>
                      )}
                      {isFlagged && (
                        <span className="flex items-center gap-1 text-[9px] uppercase tracking-widest text-amber-400 bg-amber-500/15 border border-amber-500/30 px-1.5 py-0.5 font-bold">
                          <Flag className="w-2.5 h-2.5" /> Flagged
                        </span>
                      )}
                      <span className="text-[10px] uppercase tracking-widest bg-primary/10 text-primary px-2 py-0.5">
                        {jobTitle}
                      </span>
                    </div>
                    <p className="text-xs text-primary mt-0.5">{app.email}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{app.phone}</p>
                  </div>

                  {/* Flag button */}
                  <button
                    onClick={(e) => toggleFlag(app.id, e)}
                    title={isFlagged ? "Remove flag" : "Flag applicant"}
                    className={`shrink-0 p-1.5 rounded transition-colors ${
                      isFlagged ? "text-amber-400 hover:text-amber-300" : "text-white/15 hover:text-amber-400"
                    }`}
                  >
                    <Flag className={`w-3.5 h-3.5 ${isFlagged ? "fill-amber-400" : ""}`} />
                  </button>

                  {/* Date */}
                  <div className="hidden sm:block text-right shrink-0 text-xs text-muted-foreground">
                    <div>{date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</div>
                    <div className="mt-0.5 text-white/25">{date.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</div>
                  </div>

                  {/* Chevron */}
                  <div className="shrink-0 text-muted-foreground pt-0.5">
                    {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </div>
                </div>

                {/* Expanded detail */}
                {isExpanded && (
                  <div className="px-6 pb-6 border-t border-white/8 bg-black/20">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-6">
                      {/* Contact info */}
                      <div>
                        <h4 className="text-xs font-bold uppercase tracking-widest text-primary mb-4">Applicant Details</h4>
                        <div className="space-y-3 text-sm">
                          <div className="flex items-center gap-2 text-muted-foreground">
                            <Users className="w-3.5 h-3.5 shrink-0" />
                            <span className="text-white">{app.name}</span>
                          </div>
                          <div className="flex items-center gap-2 text-muted-foreground">
                            <Mail className="w-3.5 h-3.5 shrink-0" />
                            <a href={`mailto:${app.email}`} className="text-primary hover:underline">{app.email}</a>
                          </div>
                          <div className="flex items-center gap-2 text-muted-foreground">
                            <Phone className="w-3.5 h-3.5 shrink-0" />
                            <a href={`tel:${app.phone}`} className="text-white hover:text-primary transition-colors">{app.phone}</a>
                          </div>
                          <div className="flex items-center gap-2 text-muted-foreground">
                            <Briefcase className="w-3.5 h-3.5 shrink-0" />
                            <span className="text-white">{jobTitle}</span>
                          </div>
                          {app.notice_period && (
                            <div className="flex items-center gap-2 text-muted-foreground">
                              <Check className="w-3.5 h-3.5 shrink-0" />
                              <span className="text-muted-foreground">Notice: <span className="text-white">{app.notice_period}</span></span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Showreel & Resume */}
                      <div>
                        <h4 className="text-xs font-bold uppercase tracking-widest text-primary mb-4">Submissions</h4>
                        <div className="space-y-4">
                          {app.showreel_link ? (
                            <a
                              href={app.showreel_link}
                              target="_blank"
                              rel="noreferrer"
                              className="flex items-center gap-2 text-sm text-primary hover:text-primary/80 transition-colors"
                            >
                              <ExternalLink className="w-3.5 h-3.5" /> View Showreel
                            </a>
                          ) : (
                            <p className="text-sm text-white/30">No showreel submitted</p>
                          )}
                          {app.resume_filename ? (
                            <button
                              onClick={() => downloadResume(app.id, app.resume_filename!)}
                              className="flex items-center gap-2 text-sm text-primary hover:text-primary/80 transition-colors"
                            >
                              <FileText className="w-3.5 h-3.5" /> Download Resume
                            </button>
                          ) : (
                            <p className="text-sm text-white/30">No resume uploaded</p>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex flex-wrap gap-3 mt-6 pt-4 border-t border-white/8">
                      <ReplyDropdown
                        email={app.email}
                        name={app.name}
                        subject={`Re: Your Application for ${jobTitle} at Openslate VFX`}
                        body={`Hi ${app.name},\n\nThank you for applying for the ${jobTitle} position at Openslate VFX.\n\n`}
                      />
                      <a
                        href={`tel:${app.phone}`}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium tracking-widest text-white border border-white/15 hover:border-primary/50 hover:text-primary transition-colors"
                      >
                        <PhoneCall className="w-3.5 h-3.5" /> Call Now
                      </a>
                      <button
                        onClick={(e) => { e.stopPropagation(); markRead(app.id, !app.is_read); }}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium tracking-widest text-white/50 border border-white/10 hover:text-white hover:border-white/25 transition-colors"
                      >
                        {app.is_read ? <Mail className="w-3.5 h-3.5" /> : <MailOpen className="w-3.5 h-3.5" />}
                        {app.is_read ? "Mark Unread" : "Mark Read"}
                      </button>
                      <button
                        onClick={(e) => toggleFlag(app.id, e)}
                        className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium tracking-widest transition-colors ${
                          isFlagged
                            ? "text-amber-400 border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/5"
                            : "text-white/40 border border-white/10 hover:text-amber-400 hover:border-amber-500/40"
                        }`}
                      >
                        <Flag className={`w-3.5 h-3.5 ${isFlagged ? "fill-amber-400" : ""}`} />
                        {isFlagged ? "Remove Flag" : "Flag Applicant"}
                      </button>
                      <button
                        onClick={(e) => deleteSingle(app.id, e)}
                        disabled={deletingId === app.id}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium tracking-widest text-red-400 border border-red-500/30 hover:bg-red-500/10 disabled:opacity-40 transition-colors ml-auto"
                      >
                        {deletingId === app.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                        Delete Application
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

const SETTING_GROUPS: { label: string; prefix: string; keys?: string[] }[] = [
  { label: "Hero Section", prefix: "hero_" },
  { label: "Stats", prefix: "stat_" },
  { label: "Why Section", prefix: "why_" },
  { label: "CTA Section", prefix: "cta_" },
  { label: "Branding", keys: ["logo_url"], prefix: "" },
  { label: "Showreel & Media", keys: ["showreel_url"], prefix: "" },
  { label: "About Page", prefix: "about_" },
  { label: "Careers Page", prefix: "careers_" },
];

function ChangePasswordSection({ token, onSessionExpired }: { token: string; onSessionExpired: () => void }) {
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPw.length < 8) { setError("New password must be at least 8 characters"); return; }
    if (newPw !== confirmPw) { setError("Passwords do not match"); return; }
    setSaving(true);
    try {
      const res = await fetch(`${BASE}/api/admin/change-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ currentPassword: currentPw, newPassword: newPw }),
      });
      if (res.status === 401) {
        const data = await res.json();
        if (data.error === "Current password is incorrect") {
          setError("Current password is incorrect");
        } else {
          onSessionExpired();
        }
        return;
      }
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? "Failed to change password");
        return;
      }
      setSuccess(true);
      setCurrentPw(""); setNewPw(""); setConfirmPw("");
      setTimeout(() => setSuccess(false), 4000);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-card border border-white/5 overflow-hidden">
      <div className="px-6 py-4 border-b border-white/5 bg-black/30 flex items-center gap-2">
        <Lock className="w-3.5 h-3.5 text-primary" />
        <h3 className="text-xs font-mono uppercase tracking-widest text-primary">Change Admin Password</h3>
      </div>
      <div className="p-6">
        {success && (
          <div className="mb-4 flex items-center gap-2 p-3 bg-primary/10 border border-primary/20 text-primary text-xs">
            <Check className="w-4 h-4 shrink-0" /> Password changed successfully.
          </div>
        )}
        {error && (
          <div className="mb-4 p-3 bg-destructive/10 border border-destructive/20 text-destructive text-xs">{error}</div>
        )}
        <form onSubmit={handleSubmit} className="space-y-4 max-w-md">
          <div className="space-y-1.5">
            <Label htmlFor="current-pw">Current Password</Label>
            <div className="relative">
              <Input
                id="current-pw"
                type={showCurrent ? "text" : "password"}
                value={currentPw}
                onChange={(e) => setCurrentPw(e.target.value)}
                autoComplete="current-password"
                required
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowCurrent((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-white transition-colors"
              >
                {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="new-pw">New Password <span className="text-muted-foreground font-normal text-xs">(min 8 characters)</span></Label>
            <div className="relative">
              <Input
                id="new-pw"
                type={showNew ? "text" : "password"}
                value={newPw}
                onChange={(e) => setNewPw(e.target.value)}
                autoComplete="new-password"
                required
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowNew((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-white transition-colors"
              >
                {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="confirm-pw">Confirm New Password</Label>
            <Input
              id="confirm-pw"
              type="password"
              value={confirmPw}
              onChange={(e) => setConfirmPw(e.target.value)}
              autoComplete="new-password"
              required
            />
          </div>
          <Button type="submit" disabled={saving || !currentPw || !newPw || !confirmPw} size="sm">
            {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Lock className="w-4 h-4 mr-2" />}
            {saving ? "Updating…" : "Update Password"}
          </Button>
        </form>
      </div>
    </div>
  );
}

type NotifEmail = { id: number; email: string; label: string; is_active: boolean; created_at: string };

function NotificationEmailsSection({ token, onSessionExpired }: { token: string; onSessionExpired: () => void }) {
  const qc = useQueryClient();
  const [addEmail, setAddEmail] = useState("");
  const [addLabel, setAddLabel] = useState("");
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [togglingId, setTogglingId] = useState<number | null>(null);

  const { data: emails, isLoading } = useQuery<NotifEmail[]>({
    queryKey: ["admin-notification-emails"],
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/admin/notification-emails`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) { onSessionExpired(); return []; }
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
  });

  const refresh = () => qc.invalidateQueries({ queryKey: ["admin-notification-emails"] });

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddError(null);
    if (!addEmail.trim()) return;
    setAdding(true);
    try {
      const res = await fetch(`${BASE}/api/admin/notification-emails`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ email: addEmail.trim(), label: addLabel.trim(), is_active: true }),
      });
      if (res.status === 401) { onSessionExpired(); return; }
      const data = await res.json();
      if (!res.ok) { setAddError(data.error ?? "Failed to add email"); return; }
      setAddEmail(""); setAddLabel("");
      refresh();
    } finally {
      setAdding(false);
    }
  };

  const handleToggle = async (row: NotifEmail) => {
    setTogglingId(row.id);
    try {
      const res = await fetch(`${BASE}/api/admin/notification-emails/${row.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ is_active: !row.is_active }),
      });
      if (res.status === 401) { onSessionExpired(); return; }
      refresh();
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async (row: NotifEmail) => {
    if (!confirm(`Remove "${row.email}" from notification list?`)) return;
    setDeletingId(row.id);
    try {
      const res = await fetch(`${BASE}/api/admin/notification-emails/${row.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) { onSessionExpired(); return; }
      refresh();
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="bg-card border border-white/5 overflow-hidden">
      <div className="px-6 py-4 border-b border-white/5 bg-black/30 flex items-center gap-2">
        <Mail className="w-3.5 h-3.5 text-primary" />
        <h3 className="text-xs font-mono uppercase tracking-widest text-primary">Notification Emails</h3>
        <span className="ml-auto text-[10px] text-muted-foreground">Contact form alerts are sent to all active addresses below</span>
      </div>
      <div className="p-6 space-y-4">
        {isLoading ? (
          <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
        ) : (
          <div className="space-y-2">
            {(emails ?? []).length === 0 && (
              <p className="text-xs text-muted-foreground italic">No notification emails configured. Add one below.</p>
            )}
            {(emails ?? []).map((row) => (
              <div key={row.id} className={`flex items-center gap-3 px-4 py-3 border transition-colors ${row.is_active ? "border-primary/20 bg-primary/5" : "border-white/5 bg-card opacity-60"}`}>
                <div className={`w-2 h-2 rounded-full shrink-0 ${row.is_active ? "bg-primary" : "bg-white/20"}`} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-white font-mono truncate">{row.email}</p>
                  {row.label && <p className="text-xs text-muted-foreground mt-0.5">{row.label}</p>}
                </div>
                <span className={`text-[10px] uppercase tracking-widest px-2 py-0.5 shrink-0 ${row.is_active ? "text-primary bg-primary/10" : "text-muted-foreground bg-white/5"}`}>
                  {row.is_active ? "Active" : "Paused"}
                </span>
                <button
                  onClick={() => handleToggle(row)}
                  disabled={togglingId === row.id}
                  title={row.is_active ? "Pause" : "Activate"}
                  className="p-1.5 text-muted-foreground hover:text-white transition-colors disabled:opacity-40"
                >
                  {togglingId === row.id ? <Loader2 className="w-4 h-4 animate-spin" /> : row.is_active ? <ToggleRight className="w-4 h-4 text-primary" /> : <ToggleLeft className="w-4 h-4" />}
                </button>
                <button
                  onClick={() => handleDelete(row)}
                  disabled={deletingId === row.id}
                  title="Remove"
                  className="p-1.5 text-muted-foreground hover:text-destructive transition-colors disabled:opacity-40"
                >
                  {deletingId === row.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                </button>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleAdd} className="pt-2 border-t border-white/5 space-y-3">
          <p className="text-xs text-muted-foreground font-mono uppercase tracking-widest">Add New Recipient</p>
          {addError && <p className="text-xs text-destructive">{addError}</p>}
          <div className="flex gap-2 flex-wrap">
            <Input
              type="email"
              placeholder="email@example.com"
              value={addEmail}
              onChange={(e) => setAddEmail(e.target.value)}
              required
              className="flex-1 min-w-48 font-mono text-sm"
            />
            <Input
              type="text"
              placeholder="Label (e.g. Jobs Team)"
              value={addLabel}
              onChange={(e) => setAddLabel(e.target.value)}
              className="flex-1 min-w-40 text-sm"
            />
            <Button type="submit" size="sm" disabled={adding || !addEmail.trim()}>
              {adding ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Plus className="w-4 h-4 mr-1" />}
              Add
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

function SettingsTab({ token, onSessionExpired }: { token: string; onSessionExpired: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [draftValues, setDraftValues] = useState<Record<string, string>>({});
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [savedKey, setSavedKey] = useState<string | null>(null);

  const { data: settings, isLoading } = useQuery<Record<string, string>>({
    queryKey: ["admin-settings"],
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/admin/settings`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) { onSessionExpired(); return {}; }
      if (!res.ok) throw new Error("Failed to fetch settings");
      return res.json();
    },
  });

  const saveSetting = async (key: string) => {
    const value = draftValues[key] ?? settings?.[key] ?? "";
    setSavingKey(key);
    try {
      const res = await fetch(`${BASE}/api/admin/settings/${encodeURIComponent(key)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ value }),
      });
      if (res.status === 401) { onSessionExpired(); return; }
      if (!res.ok) throw new Error("Failed to save");
      await qc.invalidateQueries({ queryKey: ["admin-settings"] });
      setEditingKey(null);
      setSavedKey(key);
      setTimeout(() => setSavedKey(null), 2000);
      toast.success("Setting saved.");
    } catch (err: any) {
      if (err?.message !== "Failed to save") return;
      toast.error("Failed to save setting — please check your connection and try again.");
    } finally {
      setSavingKey(null);
    }
  };

  const getValue = (key: string) =>
    draftValues[key] !== undefined ? draftValues[key] : (settings?.[key] ?? "");

  const getGroupKeys = (group: typeof SETTING_GROUPS[0], allKeys: string[]) => {
    if (group.keys) {
      return group.keys.filter(k => allKeys.includes(k));
    }
    return allKeys.filter(k => k.startsWith(group.prefix));
  };

  if (isLoading) {
    return <div className="flex justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;
  }

  const allKeys = Object.keys(settings ?? {}).sort();

  return (
    <div className="space-y-8">
      <p className="text-muted-foreground text-sm">Edit site-wide content settings. Changes take effect immediately after saving.</p>

      <ChangePasswordSection token={token} onSessionExpired={onSessionExpired} />

      <NotificationEmailsSection token={token} onSessionExpired={onSessionExpired} />

      {SETTING_GROUPS.map((group) => {
        const groupKeys = getGroupKeys(group, allKeys);
        if (groupKeys.length === 0) return null;

        return (
          <div key={group.label} className="bg-card border border-white/5 overflow-hidden">
            <div className="px-6 py-4 border-b border-white/5 bg-black/30">
              <h3 className="text-xs font-mono uppercase tracking-widest text-primary">{group.label}</h3>
            </div>
            <div className="divide-y divide-white/5">
              {groupKeys.map((key) => {
                const value = getValue(key);
                const isEditing = editingKey === key;
                const isSaving = savingKey === key;
                const isSaved = savedKey === key;
                const isLong = (settings?.[key] ?? "").length > 80 || (settings?.[key] ?? "").includes("\n");

                return (
                  <div key={key} className="px-6 py-4 flex flex-col sm:flex-row sm:items-start gap-3">
                    <div className="sm:w-56 shrink-0">
                      <p className="text-xs font-mono text-white/50 break-all">{key}</p>
                    </div>
                    <div className="flex-1 min-w-0">
                      {isEditing ? (
                        <div className="space-y-2">
                          {isLong ? (
                            <textarea
                              rows={Math.max(3, (value.match(/\n/g)?.length ?? 0) + 2)}
                              value={value}
                              onChange={(e) => setDraftValues((d) => ({ ...d, [key]: e.target.value }))}
                              className="w-full px-3 py-2 text-sm bg-background border border-input rounded-none resize-y focus:outline-none focus:ring-1 focus:ring-primary text-foreground font-mono"
                            />
                          ) : (
                            <Input
                              value={value}
                              onChange={(e) => setDraftValues((d) => ({ ...d, [key]: e.target.value }))}
                              className="font-mono text-sm"
                            />
                          )}
                          <div className="flex gap-2">
                            <Button size="sm" disabled={isSaving} onClick={() => saveSetting(key)} className="h-7 px-3">
                              {isSaving ? <Loader2 className="w-3 h-3 animate-spin mr-1" /> : <Save className="w-3 h-3 mr-1" />}
                              Save
                            </Button>
                            <Button size="sm" variant="outline" className="h-7 px-3 border-white/10" onClick={() => { setEditingKey(null); setDraftValues((d) => { const n = { ...d }; delete n[key]; return n; }); }}>
                              Cancel
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-start gap-3">
                          <p className="text-sm text-muted-foreground flex-1 font-mono break-all whitespace-pre-wrap min-w-0">
                            {value || <span className="text-white/25 italic">empty</span>}
                          </p>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {isSaved && <Check className="w-4 h-4 text-primary" />}
                            <button
                              onClick={() => { setEditingKey(key); setDraftValues((d) => ({ ...d, [key]: settings?.[key] ?? "" })); }}
                              className="p-1.5 text-muted-foreground hover:text-white transition-colors"
                              title="Edit"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

const INBOX_QUERY_KEY = ["/api/admin/messages", { page: 1, limit: 100 }] as const;

function ReplyDropdown({ email, name, subject, body }: { email: string; name: string; subject: string; body: string }) {
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  const encodedTo = encodeURIComponent(email);
  const encodedSubject = encodeURIComponent(subject);
  const encodedBody = encodeURIComponent(body);

  const services = [
    {
      name: "Gmail",
      icon: (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" fill="none">
          <path d="M2 6.5C2 5.67 2.67 5 3.5 5h17c.83 0 1.5.67 1.5 1.5v11c0 .83-.67 1.5-1.5 1.5h-17C2.67 19 2 18.33 2 17.5v-11z" fill="#FAFAFA" fillOpacity="0.06" stroke="rgba(255,255,255,0.12)" strokeWidth="1"/>
          <path d="M2 6.5l10 7 10-7" stroke="rgba(255,255,255,0.35)" strokeWidth="1.4" strokeLinecap="round"/>
          <path d="M2 6.5L12 13.5" stroke="#EA4335" strokeWidth="1.4" strokeLinecap="round"/>
          <path d="M22 6.5L12 13.5" stroke="#4285F4" strokeWidth="1.4" strokeLinecap="round"/>
        </svg>
      ),
      href: `https://mail.google.com/mail/?view=cm&to=${encodedTo}&su=${encodedSubject}&body=${encodedBody}`,
    },
    {
      name: "Outlook",
      icon: (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" fill="none">
          <rect x="2" y="5" width="20" height="14" rx="1.5" fill="#FAFAFA" fillOpacity="0.06" stroke="rgba(255,255,255,0.12)" strokeWidth="1"/>
          <path d="M2 8l10 7 10-7" stroke="#0078D4" strokeWidth="1.4" strokeLinecap="round"/>
        </svg>
      ),
      href: `https://outlook.live.com/mail/0/deeplink/compose?to=${encodedTo}&subject=${encodedSubject}&body=${encodedBody}`,
    },
    {
      name: "Yahoo Mail",
      icon: (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" fill="none">
          <rect x="2" y="5" width="20" height="14" rx="1.5" fill="#FAFAFA" fillOpacity="0.06" stroke="rgba(255,255,255,0.12)" strokeWidth="1"/>
          <path d="M2 8l10 7 10-7" stroke="#6001D2" strokeWidth="1.4" strokeLinecap="round"/>
        </svg>
      ),
      href: `https://compose.mail.yahoo.com/?to=${encodedTo}&subject=${encodedSubject}&body=${encodedBody}`,
    },
    {
      name: "Apple Mail",
      icon: (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" fill="none">
          <rect x="2" y="5" width="20" height="14" rx="1.5" fill="#FAFAFA" fillOpacity="0.06" stroke="rgba(255,255,255,0.12)" strokeWidth="1"/>
          <path d="M2 8l10 7 10-7" stroke="rgba(255,255,255,0.5)" strokeWidth="1.4" strokeLinecap="round"/>
        </svg>
      ),
      href: `mailto:${email}?subject=${encodedSubject}&body=${encodedBody}`,
    },
  ];

  return (
    <div ref={ref} className="relative">
      <button
        onClick={(e) => { e.stopPropagation(); setOpen((v) => !v); }}
        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium tracking-widest text-black bg-primary hover:bg-primary/90 transition-colors"
      >
        <Reply className="w-3.5 h-3.5" /> Reply
        <ChevronDown className={`w-3 h-3 transition-transform duration-150 ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div
          className="absolute left-0 top-full mt-1.5 w-44 z-50 overflow-hidden"
          style={{
            background: "rgba(14,14,16,0.97)",
            border: "1px solid rgba(255,255,255,0.10)",
            boxShadow: "0 8px 32px rgba(0,0,0,0.6), 0 2px 8px rgba(0,0,0,0.4)",
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <p className="px-3 py-2 text-[9px] uppercase tracking-widest text-white/25 border-b border-white/5">Open with</p>
          {services.map((svc) => (
            <a
              key={svc.name}
              href={svc.href}
              target="_blank"
              rel="noreferrer"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 px-3 py-2.5 text-xs text-white/70 hover:text-white hover:bg-white/5 transition-colors"
            >
              {svc.icon}
              {svc.name}
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

type FilterType = "all" | "unread" | "read" | "flagged";
type SortType = "newest" | "oldest";

function loadFlaggedIds(): Set<number> {
  try {
    const saved = localStorage.getItem("admin_flagged_ids");
    return saved ? new Set(JSON.parse(saved) as number[]) : new Set();
  } catch { return new Set(); }
}

function InboxTab({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const authHeaders = { request: { headers: { Authorization: `Bearer ${token}` } } };
  const { data, isLoading } = useGetAdminMessages({ page: 1, limit: 100 }, authHeaders);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [filter, setFilter] = useState<FilterType>("all");
  const [sort, setSort] = useState<SortType>("newest");
  const [flaggedIds, setFlaggedIds] = useState<Set<number>>(loadFlaggedIds);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);

  const toggleFlag = (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    setFlaggedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      try { localStorage.setItem("admin_flagged_ids", JSON.stringify([...next])); } catch {}
      return next;
    });
  };

  const markRead = useMarkMessageRead({
    mutation: {
      onMutate: async ({ id, data: { is_read } }: { id: number; data: { is_read: boolean } }) => {
        await queryClient.cancelQueries({ queryKey: INBOX_QUERY_KEY });
        const previous = queryClient.getQueryData<AdminMessagesResponse>(INBOX_QUERY_KEY);
        queryClient.setQueryData<AdminMessagesResponse>(INBOX_QUERY_KEY, (old) => {
          if (!old) return old;
          return { ...old, data: old.data.map((m) => m.id === id ? { ...m, is_read } : m) };
        });
        return { previous };
      },
      onError: (_err, _vars, context: any) => {
        if (context?.previous) queryClient.setQueryData(INBOX_QUERY_KEY, context.previous);
      },
      onSettled: () => queryClient.invalidateQueries({ queryKey: ["/api/admin/messages"] }),
    },
    ...authHeaders,
  });

  const deleteMsg = useDeleteMessage({
    mutation: {
      onMutate: async ({ id }: { id: number }) => {
        await queryClient.cancelQueries({ queryKey: INBOX_QUERY_KEY });
        const previous = queryClient.getQueryData<AdminMessagesResponse>(INBOX_QUERY_KEY);
        queryClient.setQueryData<AdminMessagesResponse>(INBOX_QUERY_KEY, (old) => {
          if (!old) return old;
          return { ...old, data: old.data.filter((m) => m.id !== id), total: old.total - 1 };
        });
        return { previous };
      },
      onError: (_err, _vars, context: any) => {
        if (context?.previous) queryClient.setQueryData(INBOX_QUERY_KEY, context.previous);
      },
      onSuccess: () => { setExpandedId(null); setDeletingId(null); },
      onSettled: () => queryClient.invalidateQueries({ queryKey: ["/api/admin/messages"] }),
    },
    ...authHeaders,
  });

  const allMessages = data?.data ?? [];
  const unread = allMessages.filter((m) => !m.is_read).length;
  const flaggedCount = allMessages.filter((m) => flaggedIds.has(m.id)).length;

  const searchLower = searchQuery.trim().toLowerCase();
  const visibleMessages = allMessages
    .filter((m) => {
      if (filter === "unread") return !m.is_read;
      if (filter === "read") return m.is_read;
      if (filter === "flagged") return flaggedIds.has(m.id);
      return true;
    })
    .filter((m) => {
      if (!searchLower) return true;
      return (
        m.name.toLowerCase().includes(searchLower) ||
        m.email.toLowerCase().includes(searchLower) ||
        (m.mobile ?? "").toLowerCase().includes(searchLower) ||
        (m.message ?? "").toLowerCase().includes(searchLower) ||
        (m.company ?? "").toLowerCase().includes(searchLower)
      );
    })
    .sort((a, b) => {
      const diff = new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      return sort === "newest" ? diff : -diff;
    });

  const handleExpand = (id: number, isRead: boolean) => {
    if (expandedId === id) { setExpandedId(null); return; }
    setExpandedId(id);
    if (!isRead) markRead.mutate({ id, data: { is_read: true } });
  };

  const [isExporting, setIsExporting] = useState(false);

  const exportCsv = async () => {
    setIsExporting(true);
    try {
      const res = await fetch(`${BASE}/api/admin/messages/export/csv`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Export failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const disposition = res.headers.get("Content-Disposition") ?? "";
      const match = disposition.match(/filename="([^"]+)"/);
      a.download = match?.[1] ?? "inquiries.csv";
      a.href = url;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      toast.error("Failed to export CSV. Please try again.");
    } finally {
      setIsExporting(false);
    }
  };

  const [markingAllRead, setMarkingAllRead] = useState(false);

  const markAllRead = async () => {
    const unreadMessages = allMessages.filter((m) => !m.is_read);
    if (unreadMessages.length === 0) return;
    setMarkingAllRead(true);
    try {
      const results = await Promise.allSettled(
        unreadMessages.map((m) =>
          fetch(`${BASE}/api/admin/messages/${m.id}/read`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
            body: JSON.stringify({ is_read: true }),
          }).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r; })
        )
      );
      const failed = results.filter((r) => r.status === "rejected").length;
      await queryClient.invalidateQueries({ queryKey: ["/api/admin/messages"] });
      if (failed > 0) toast.error(`${failed} message(s) could not be marked read — please try again.`);
      else toast.success("All messages marked as read.");
    } catch {
      toast.error("Failed to mark all read. Please try again.");
    } finally {
      setMarkingAllRead(false);
    }
  };

  // ─── Bulk-selection helpers ──────────────────────────────────────────────
  const toggleSelect = (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
    setConfirmBulkDelete(false);
  };

  const selectAllVisible = () => {
    setSelectedIds(new Set(visibleMessages.map((m) => m.id)));
    setConfirmBulkDelete(false);
  };

  const clearSelection = () => {
    setSelectedIds(new Set());
    setConfirmBulkDelete(false);
  };

  const bulkSetRead = async (is_read: boolean) => {
    const ids = [...selectedIds];
    if (ids.length === 0 || bulkBusy) return;
    setBulkBusy(true);
    try {
      const results = await Promise.allSettled(
        ids.map((id) =>
          fetch(`${BASE}/api/admin/messages/${id}/read`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
            body: JSON.stringify({ is_read }),
          }).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r; })
        )
      );
      const failed = results.filter((r) => r.status === "rejected").length;
      await queryClient.invalidateQueries({ queryKey: ["/api/admin/messages"] });
      clearSelection();
      if (failed > 0) toast.error(`${failed} message(s) failed to update — please try again.`);
      else toast.success(`Marked ${ids.length} message(s) as ${is_read ? "read" : "unread"}.`);
    } catch {
      toast.error("Failed to update messages. Please try again.");
    } finally {
      setBulkBusy(false);
    }
  };

  const bulkDelete = async () => {
    const ids = [...selectedIds];
    if (ids.length === 0 || bulkBusy) return;
    setBulkBusy(true);
    try {
      const results = await Promise.allSettled(
        ids.map((id) =>
          fetch(`${BASE}/api/admin/messages/${id}`, {
            method: "DELETE",
            headers: { Authorization: `Bearer ${token}` },
          }).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r; })
        )
      );
      const failed = results.filter((r) => r.status === "rejected").length;
      await queryClient.invalidateQueries({ queryKey: ["/api/admin/messages"] });
      if (failed > 0) toast.error(`${failed} message(s) could not be deleted.`);
      else toast.success(`Deleted ${ids.length} message(s).`);
      clearSelection();
    } finally {
      setBulkBusy(false);
    }
  };

  const allVisibleSelected =
    visibleMessages.length > 0 && visibleMessages.every((m) => selectedIds.has(m.id));

  const PROJECT_LABELS: Record<string, string> = {
    film_tv: "Film & TV",
    advertising: "Advertising",
    ai: "Generative AI",
    unreal: "Unreal / Previz",
    web_series: "Web Series",
  };

  const FILTERS: { key: FilterType; label: string; count?: number }[] = [
    { key: "all", label: "All", count: allMessages.length },
    { key: "unread", label: "Unread", count: unread },
    { key: "read", label: "Read", count: allMessages.length - unread },
    { key: "flagged", label: "Flagged", count: flaggedCount },
  ];

  if (isLoading) {
    return <div className="flex justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;
  }

  return (
    <div>
      {/* Toolbar */}
      <div className="flex flex-col gap-2.5 mb-5">
        {/* Row 1: filter pills + sort */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Filter pills */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {FILTERS.map(({ key, label, count }) => (
              <button
                key={key}
                onClick={() => setFilter(key)}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-widest transition-colors ${
                  filter === key
                    ? key === "flagged"
                      ? "bg-amber-500/20 text-amber-400 border border-amber-500/40"
                      : "bg-primary/15 text-primary border border-primary/40"
                    : "text-white/40 border border-white/8 hover:text-muted-foreground hover:border-white/20"
                }`}
              >
                {key === "flagged" && <Flag className="w-3 h-3" />}
                {key === "unread" && <Circle className="w-2 h-2 fill-current" />}
                {label}
                {count !== undefined && (
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                    filter === key
                      ? key === "flagged" ? "bg-amber-500/20 text-amber-400" : "bg-primary/20 text-primary"
                      : "bg-white/8 text-white/35"
                  }`}>{count}</span>
                )}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {/* Mark all read */}
            {unread > 0 && (
              <button
                onClick={markAllRead}
                disabled={markingAllRead}
                className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-widest text-primary border border-primary/30 hover:bg-primary/10 transition-colors disabled:opacity-50"
              >
                {markingAllRead ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCheck className="w-3.5 h-3.5" />}
                Mark All Read
              </button>
            )}
            {/* Sort toggle */}
            <button
              onClick={() => setSort((s) => s === "newest" ? "oldest" : "newest")}
              className="flex items-center gap-2 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-widest text-white/50 border border-white/8 hover:text-muted-foreground hover:border-white/25 transition-colors"
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
              {sort === "newest" ? "Newest First" : "Oldest First"}
            </button>
            {/* Export CSV */}
            <button
              onClick={exportCsv}
              disabled={isExporting || allMessages.length === 0}
              className="flex items-center gap-2 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-widest border transition-colors disabled:opacity-40 disabled:cursor-not-allowed text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/10"
            >
              {isExporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />}
              {isExporting ? "Exporting…" : "Export CSV"}
            </button>
          </div>
        </div>

        {/* Row 2: search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-white/25 pointer-events-none" />
          <input
            type="text"
            placeholder="Search by name, email, company, or message…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-9 py-2 text-sm bg-black/30 border border-white/8 text-white placeholder-white/25 focus:outline-none focus:border-primary/40 focus:bg-black/50 transition-colors"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-white/30 hover:text-muted-foreground transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Bulk-actions bar — only renders when at least one message is selected */}
      {selectedIds.size > 0 && (
        <div className="sticky top-0 z-20 mb-3 flex flex-wrap items-center gap-3 bg-primary/10 border border-primary/40 px-4 py-3 backdrop-blur-md">
          <button
            onClick={clearSelection}
            title="Clear selection"
            className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-primary hover:text-white transition-colors"
          >
            <X className="w-3.5 h-3.5" />
            {selectedIds.size} selected
          </button>

          {!allVisibleSelected && visibleMessages.length > selectedIds.size && (
            <button
              onClick={selectAllVisible}
              className="text-xs text-white/60 hover:text-primary transition-colors underline-offset-2 hover:underline"
            >
              Select all {visibleMessages.length}
            </button>
          )}

          <div className="flex-1" />

          {confirmBulkDelete ? (
            <>
              <span className="text-sm text-white">
                Delete <span className="font-bold text-red-300">{selectedIds.size}</span> message{selectedIds.size === 1 ? "" : "s"}? This cannot be undone.
              </span>
              <button
                onClick={bulkDelete}
                disabled={bulkBusy}
                className="px-3 py-1.5 text-xs font-bold text-white bg-red-600/80 hover:bg-red-600 transition-colors disabled:opacity-50 inline-flex items-center gap-2"
              >
                {bulkBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
                Confirm Delete
              </button>
              <button
                onClick={() => setConfirmBulkDelete(false)}
                disabled={bulkBusy}
                className="px-3 py-1.5 text-xs text-muted-foreground border border-white/15 hover:text-white hover:border-white/30 transition-colors"
              >
                Cancel
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => bulkSetRead(true)}
                disabled={bulkBusy}
                className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium tracking-widest text-primary border border-primary/40 hover:bg-primary/10 transition-colors disabled:opacity-50"
              >
                {bulkBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <MailOpen className="w-3.5 h-3.5" />}
                Mark Read
              </button>
              <button
                onClick={() => bulkSetRead(false)}
                disabled={bulkBusy}
                className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium tracking-widest text-white/60 border border-white/15 hover:text-white hover:border-white/30 transition-colors disabled:opacity-50"
              >
                {bulkBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Circle className="w-2.5 h-2.5 fill-current" />}
                Mark Unread
              </button>
              <button
                onClick={() => setConfirmBulkDelete(true)}
                disabled={bulkBusy}
                className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium tracking-widest text-red-400 border border-red-400/30 hover:bg-red-500/10 hover:border-red-400/60 transition-colors disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete
              </button>
            </>
          )}
        </div>
      )}

      {allMessages.length === 0 ? (
        <div className="text-center py-24 border border-white/8" style={{ background: "transparent" }}>
          <Inbox className="w-16 h-16 text-muted-foreground/30 mx-auto mb-6" />
          <h2 className="font-display text-3xl mb-3 text-muted-foreground">No Messages Yet</h2>
          <p className="text-muted-foreground/60 max-w-sm mx-auto">Inquiries submitted through the contact form will appear here.</p>
        </div>
      ) : visibleMessages.length === 0 ? (
        <div className="text-center py-16 border border-white/8" style={{ background: "transparent" }}>
          <Search className="w-8 h-8 text-muted-foreground/30 mx-auto mb-3" />
          <p className="text-muted-foreground/60">
            {searchLower ? `No messages match "${searchQuery}"` : "No messages match this filter."}
          </p>
          {searchLower && (
            <button onClick={() => setSearchQuery("")} className="mt-2 text-xs text-primary hover:text-primary/70 transition-colors">
              Clear search
            </button>
          )}
        </div>
      ) : (
        <div className="divide-y divide-white/5 border border-white/8" style={{ background: "transparent" }}>
          {visibleMessages.map((msg) => {
            const isExpanded = expandedId === msg.id;
            const isUnread = !msg.is_read;
            const isFlagged = flaggedIds.has(msg.id);
            const date = new Date(msg.created_at);

            return (
              <div
                key={msg.id}
                style={{
                  borderLeft: isFlagged
                    ? "3px solid rgb(245,158,11)"
                    : isUnread
                    ? "3px solid var(--primary)"
                    : "3px solid transparent",
                }}
              >
                {/* Row */}
                <div
                  className={`flex items-start gap-4 px-6 py-5 cursor-pointer transition-colors duration-200 ${
                    selectedIds.has(msg.id)
                      ? "bg-primary/15"
                      : isExpanded
                        ? isFlagged ? "bg-amber-500/6" : isUnread ? "bg-primary/8" : "bg-white/4"
                        : isFlagged ? "bg-amber-500/4 hover:bg-amber-500/8" : isUnread ? "bg-primary/5 hover:bg-primary/10" : "hover:bg-white/3"
                  }`}
                  onClick={() => handleExpand(msg.id, msg.is_read)}
                >
                  {/* Selection checkbox */}
                  <button
                    onClick={(e) => toggleSelect(msg.id, e)}
                    title={selectedIds.has(msg.id) ? "Deselect" : "Select"}
                    aria-label={selectedIds.has(msg.id) ? "Deselect message" : "Select message"}
                    className={`shrink-0 mt-0.5 w-4 h-4 border flex items-center justify-center transition-colors ${
                      selectedIds.has(msg.id)
                        ? "bg-primary border-primary text-black"
                        : "border-white/25 hover:border-primary/60 bg-transparent"
                    }`}
                  >
                    {selectedIds.has(msg.id) && <Check className="w-3 h-3" strokeWidth={3} />}
                  </button>

                  {/* Status dot */}
                  <div className="pt-1 shrink-0 w-4 flex justify-center">
                    {isUnread ? (
                      <span className="w-2.5 h-2.5 rounded-full bg-primary block mt-0.5 shadow-[0_0_6px_rgba(255,255,255,0.50)]" />
                    ) : (
                      <span className="w-2 h-2 rounded-full bg-white/20 block mt-1" />
                    )}
                  </div>

                  {/* Main content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className={`text-sm ${isUnread ? "text-white font-bold tracking-wide" : "text-white/45 font-normal"}`}>
                        {msg.name}
                      </span>
                      {isFlagged && (
                        <span className="flex items-center gap-1 text-[9px] uppercase tracking-widest text-amber-400 bg-amber-500/15 border border-amber-500/30 px-1.5 py-0.5 font-bold">
                          <Flag className="w-2.5 h-2.5" /> Flagged
                        </span>
                      )}
                      {isUnread && !isFlagged && (
                        <span className="text-[9px] uppercase tracking-widest bg-primary text-black px-1.5 py-0.5 font-bold">NEW</span>
                      )}
                      {msg.project_type && (
                        <span className={`text-[10px] uppercase tracking-widest px-2 py-0.5 ${isUnread ? "bg-primary/15 text-primary" : "bg-white/5 text-white/35"}`}>
                          {PROJECT_LABELS[msg.project_type] ?? msg.project_type.replaceAll("_", " ")}
                        </span>
                      )}
                      {!isUnread && (
                        <span className="text-[10px] text-white/25 flex items-center gap-1">
                          <MailOpen className="w-3 h-3" /> Read
                        </span>
                      )}
                    </div>
                    <p className={`text-xs mt-0.5 ${isUnread ? "text-primary" : "text-white/30"}`}>{msg.email}</p>
                    <p className={`text-sm mt-2 leading-relaxed ${isUnread ? "text-muted-foreground" : "text-white/30"} ${isExpanded ? "" : "line-clamp-2"}`}>
                      {msg.message}
                    </p>
                  </div>

                  {/* Flag button */}
                  <button
                    onClick={(e) => toggleFlag(msg.id, e)}
                    title={isFlagged ? "Remove flag" : "Flag message"}
                    className={`shrink-0 p-1.5 mt-0.5 rounded transition-colors ${
                      isFlagged ? "text-amber-400 hover:text-amber-300" : "text-white/15 hover:text-amber-400"
                    }`}
                  >
                    <Flag className={`w-3.5 h-3.5 ${isFlagged ? "fill-amber-400" : ""}`} />
                  </button>

                  {/* Delete button */}
                  <button
                    onClick={(e) => { e.stopPropagation(); setDeletingId(msg.id); }}
                    title="Delete message"
                    className="shrink-0 p-1.5 mt-0.5 rounded transition-colors text-white/15 hover:text-red-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>

                  {/* Time */}
                  <div className={`hidden sm:block text-right shrink-0 text-xs ${isUnread ? "text-muted-foreground" : "text-white/25"}`}>
                    <div>{date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</div>
                    <div className="mt-0.5">{date.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</div>
                  </div>

                  {/* Chevron */}
                  <div className={`shrink-0 pt-0.5 ${isUnread ? "text-muted-foreground" : "text-white/25"}`}>
                    {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </div>
                </div>

                {/* Inline delete confirmation strip — shown when delete is requested
                    on a collapsed message row. Lets you confirm without expanding. */}
                {deletingId === msg.id && !isExpanded && (
                  <div className="px-6 py-3 bg-red-500/10 border-t border-red-500/30 flex flex-wrap items-center gap-3">
                    <Trash2 className="w-4 h-4 text-red-400 shrink-0" />
                    <span className="text-sm text-white/90 flex-1 min-w-[180px]">
                      Delete message from <span className="font-bold">{msg.name}</span>? This cannot be undone.
                    </span>
                    <button
                      onClick={(e) => { e.stopPropagation(); deleteMsg.mutate({ id: msg.id }); }}
                      disabled={deleteMsg.isPending}
                      className="px-3 py-1.5 text-xs font-bold text-white bg-red-600/80 hover:bg-red-600 transition-colors disabled:opacity-50 inline-flex items-center gap-2"
                    >
                      {deleteMsg.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : "Confirm Delete"}
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); setDeletingId(null); }}
                      className="px-3 py-1.5 text-xs text-muted-foreground border border-white/15 hover:text-white hover:border-white/30 transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                )}

                {/* Expanded detail */}
                {isExpanded && (
                  <div className="px-6 pb-6 border-t border-white/8 bg-black/20">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-6">
                      {/* Contact info */}
                      <div>
                        <h4 className="text-xs font-bold uppercase tracking-widest text-primary mb-4">Contact Details</h4>
                        <div className="space-y-3 text-sm">
                          <div className="flex items-center gap-2 text-muted-foreground">
                            <Users className="w-3.5 h-3.5 shrink-0" />
                            <span className="text-white">{msg.name}</span>
                          </div>
                          <div className="flex items-center gap-2 text-muted-foreground">
                            <Mail className="w-3.5 h-3.5 shrink-0" />
                            <a href={`mailto:${msg.email}`} className="text-primary hover:underline">{msg.email}</a>
                          </div>
                          <div className="flex items-center gap-2 text-muted-foreground">
                            <Phone className="w-3.5 h-3.5 shrink-0" />
                            <a href={`tel:${msg.mobile}`} className="text-white hover:text-primary transition-colors">{msg.mobile}</a>
                          </div>
                          {msg.company && (
                            <div className="flex items-center gap-2 text-muted-foreground">
                              <Building2 className="w-3.5 h-3.5 shrink-0" />
                              <span className="text-white">{msg.company}</span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Full message */}
                      <div>
                        <h4 className="text-xs font-bold uppercase tracking-widest text-primary mb-4">Message</h4>
                        <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-wrap">{msg.message}</p>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex flex-wrap gap-3 mt-6 pt-4 border-t border-white/8">
                      <ReplyDropdown
                        email={msg.email}
                        name={msg.name}
                        subject={`Re: Your Openslate VFX Inquiry`}
                        body={`Hi ${msg.name},\n\nThank you for reaching out to Openslate VFX.\n\n`}
                      />
                      <a
                        href={`tel:${msg.mobile}`}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium tracking-widest text-white border border-white/15 hover:border-primary/50 hover:text-primary transition-colors"
                      >
                        <PhoneCall className="w-3.5 h-3.5" /> Call Now
                      </a>
                      <button
                        onClick={(e) => { e.stopPropagation(); markRead.mutate({ id: msg.id, data: { is_read: !msg.is_read } }); }}
                        className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium tracking-widest transition-colors ${
                          msg.is_read
                            ? "text-primary border border-primary/30 hover:bg-primary/10 hover:border-primary/60"
                            : "text-white/50 border border-white/10 hover:text-muted-foreground hover:border-white/25"
                        }`}
                      >
                        {msg.is_read
                          ? <><Circle className="w-2.5 h-2.5 fill-primary" /> Mark Unread</>
                          : <><MailOpen className="w-3.5 h-3.5" /> Mark Read</>
                        }
                      </button>
                      <button
                        onClick={(e) => toggleFlag(msg.id, e)}
                        className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium tracking-widest transition-colors ${
                          isFlagged
                            ? "text-amber-400 border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/5"
                            : "text-white/40 border border-white/10 hover:text-amber-400 hover:border-amber-500/40"
                        }`}
                      >
                        <Flag className={`w-3.5 h-3.5 ${isFlagged ? "fill-amber-400" : ""}`} />
                        {isFlagged ? "Remove Flag" : "Flag Message"}
                      </button>
                      {deletingId === msg.id ? (
                        <div className="ml-auto flex gap-2 items-center">
                          <span className="text-xs text-muted-foreground">Delete this message?</span>
                          <button
                            onClick={(e) => { e.stopPropagation(); deleteMsg.mutate({ id: msg.id }); }}
                            className="px-3 py-1.5 text-xs font-bold text-white bg-red-600/80 hover:bg-red-600 transition-colors"
                          >
                            {deleteMsg.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : "Confirm Delete"}
                          </button>
                          <button
                            onClick={(e) => { e.stopPropagation(); setDeletingId(null); }}
                            className="px-3 py-1.5 text-xs text-muted-foreground border border-white/10 hover:text-white transition-colors"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={(e) => { e.stopPropagation(); setDeletingId(msg.id); }}
                          className="ml-auto inline-flex items-center gap-2 px-4 py-2 text-xs font-medium tracking-widest text-red-400 border border-red-400/20 hover:border-red-400/60 hover:text-red-300 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Delete
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

type ServiceRecord = {
  id: number;
  slug: string;
  title: string;
  description: string;
  video_url: string | null;
  poster_url: string | null;
  carousel_tag: string | null;
};

function ServiceEditModal({
  token,
  service,
  onClose,
  onSessionExpired,
}: {
  token: string;
  service: ServiceRecord;
  onClose: () => void;
  onSessionExpired: () => void;
}) {
  const qc = useQueryClient();
  const [videoUrl, setVideoUrl] = useState(service.video_url ?? "");
  const [posterUrl, setPosterUrl] = useState(service.poster_url ?? "");
  const [carouselTag, setCarouselTag] = useState(service.carousel_tag ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [onClose]);

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`${BASE}/api/admin/services/${service.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ video_url: videoUrl || null, poster_url: posterUrl || null, carousel_tag: carouselTag || null }),
      });
      if (res.status === 401) { onSessionExpired(); return; }
      if (!res.ok) throw new Error("Failed to save");
      await qc.invalidateQueries({ queryKey: ["admin-services"] });
      setSaved(true);
      setTimeout(() => { setSaved(false); onClose(); }, 800);
    } catch (e: any) {
      setError(e.message ?? "Something went wrong");
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 flex items-center justify-center p-4"
      style={{ background: "rgba(0,0,0,0.85)", zIndex: 200 }}
      onClick={onClose}
      data-lenis-prevent
    >
      <div
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto relative"
        onClick={(e) => e.stopPropagation()}
        data-lenis-prevent
        style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.09)", boxShadow: "0 1px 3px rgba(0,0,0,0.45), 0 8px 40px rgba(0,0,0,0.50), inset 0 1px 0 rgba(255,255,255,0.07)" }}
      >
        <button onClick={onClose} className="absolute top-4 right-4 text-muted-foreground hover:text-white transition-colors">
          <X className="w-5 h-5" />
        </button>
        <div className="p-8">
          <p className="text-[10px] uppercase tracking-widest text-primary font-mono mb-1">Editing Service</p>
          <h2 className="font-display text-2xl mb-6 text-white">{service.title}</h2>
          {error && (
            <div className="mb-4 p-3 bg-destructive/10 border border-destructive/20 text-destructive text-xs">{error}</div>
          )}
          <div className="space-y-5">
            <div className="space-y-1.5">
              <Label className="flex items-center gap-1.5"><Video className="w-3.5 h-3.5 text-primary" /> Background Video URL</Label>
              <Input
                placeholder="https://example.com/video.mp4"
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
              />
              <p className="text-[11px] text-muted-foreground">MP4 video displayed in the expertise carousel card.</p>
            </div>
            <div className="space-y-1.5">
              <Label className="flex items-center gap-1.5"><ImageIcon className="w-3.5 h-3.5 text-primary" /> Mobile Poster Image URL</Label>
              <Input
                placeholder="https://example.com/poster.jpg"
                value={posterUrl}
                onChange={(e) => setPosterUrl(e.target.value)}
              />
              <p className="text-[11px] text-muted-foreground">Static image shown on mobile instead of the video. Paste any image URL — your custom Gumlet thumbnail or any hosted image.</p>
            </div>
            <div className="space-y-1.5">
              <Label className="flex items-center gap-1.5"><Tag className="w-3.5 h-3.5 text-primary" /> Carousel Tag</Label>
              <Input
                placeholder="01 — VFX · Color · Compositing"
                value={carouselTag}
                onChange={(e) => setCarouselTag(e.target.value)}
              />
              <p className="text-[11px] text-muted-foreground">Short descriptor shown on the carousel card (e.g. "01 — VFX · Color").</p>
            </div>
          </div>
          <div className="flex gap-3 pt-6">
            <Button onClick={handleSave} disabled={saving || saved} className="flex-1">
              {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : saved ? <Check className="w-4 h-4 mr-2" /> : <Save className="w-4 h-4 mr-2" />}
              {saving ? "Saving…" : saved ? "Saved!" : "Save Changes"}
            </Button>
            <Button variant="outline" onClick={onClose} className="border-white/10">Cancel</Button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

function ServicesTab({ token, onSessionExpired }: { token: string; onSessionExpired: () => void }) {
  const [editService, setEditService] = useState<ServiceRecord | null>(null);

  const { data: services, isLoading } = useQuery<ServiceRecord[]>({
    queryKey: ["admin-services"],
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/admin/services`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) { onSessionExpired(); return []; }
      if (!res.ok) throw new Error("Failed to fetch services");
      return res.json();
    },
  });

  return (
    <>
      {editService && (
        <ServiceEditModal
          token={token}
          service={editService}
          onClose={() => setEditService(null)}
          onSessionExpired={onSessionExpired}
        />
      )}

      <div className="mb-6">
        <p className="text-muted-foreground text-sm">
          Manage the background video and carousel tag for each expertise card displayed on the homepage.
        </p>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>
      ) : (
        <div className="space-y-3">
          {(services ?? []).map((svc) => (
            <div key={svc.id} className="bg-card border border-white/5 px-6 py-5 flex flex-col sm:flex-row sm:items-center gap-4 justify-between">
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-white">{svc.title}</p>
                <div className="mt-1.5 space-y-0.5">
                  <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                    <Video className="w-3 h-3 shrink-0" />
                    {svc.video_url ? (
                      <span className="truncate max-w-xs text-white/50">{svc.video_url}</span>
                    ) : (
                      <span className="text-destructive/70 italic">No video set</span>
                    )}
                  </p>
                  <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                    <Tag className="w-3 h-3 shrink-0" />
                    {svc.carousel_tag ? (
                      <span className="text-white/50">{svc.carousel_tag}</span>
                    ) : (
                      <span className="text-destructive/70 italic">No tag set</span>
                    )}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setEditService(svc)}
                className="flex items-center gap-2 px-4 py-2 text-xs font-medium tracking-widest text-primary border border-primary/30 hover:bg-primary/10 transition-colors shrink-0"
              >
                <Pencil className="w-3.5 h-3.5" /> Edit
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

type ProjectRecord = {
  id: number;
  slug: string;
  title: string;
  category: string;
  client: string;
  year: number;
  is_featured: boolean;
};

type FullProjectRecord = ProjectRecord & {
  client_logo: string | null;
  client_display_mode: "logo" | "text";
  client_display_text: string | null;
  highlights: string;
  vfx_supervisor: string;
  vfx_producer?: string | null;
  video_url: string;
  created_at: string;
};

const PROJECT_CATEGORIES = [
  { value: "film_tv", label: "Film & TV" },
  { value: "advertising", label: "Advertising & Brand" },
  { value: "ai", label: "Generative AI" },
  { value: "unreal", label: "Unreal Previz & Post Viz" },
  { value: "web_series", label: "Web Series" },
];

const projectFormSchema = z.object({
  title: z.string().min(1, "Title is required"),
  slug: z.string().min(1, "Slug is required").regex(/^[a-z0-9_-]+$/, "Lowercase letters, numbers, hyphens only"),
  category: z.string().min(1, "Category is required"),
  client: z.string(),
  year: z.coerce.number().int().min(1900).max(2100),
  video_url: z.string().min(1, "Video URL is required"),
  vfx_supervisor: z.string().default(""),
  vfx_producer: z.string().optional(),
  highlights: z.string().min(1, "Highlights is required"),
  client_display_mode: z.enum(["logo", "text"]).default("text"),
  client_display_text: z.string().default(""),
});
type ProjectFormData = z.infer<typeof projectFormSchema>;

const PRESET_LOGOS = [
  { name: "Netflix", logo: "/logos/netflix.png", bg: "#000" },
  { name: "Amazon Prime Video", logo: "/logos/amazon-prime.png", bg: "#00A8E0" },
];

function slugify(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
}

function ProjectFormModal({
  token,
  project,
  onClose,
  onSessionExpired,
}: {
  token: string;
  project?: FullProjectRecord;
  onClose: () => void;
  onSessionExpired: () => void;
}) {
  const qc = useQueryClient();
  const isEdit = !!project;
  const [saving, setSaving] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [clientLogo, setClientLogo] = useState<string | null>(project?.client_logo ?? null);
  const [logoError, setLogoError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<ProjectFormData>({
    resolver: zodResolver(projectFormSchema),
    defaultValues: project
      ? {
          title: project.title,
          slug: project.slug,
          category: project.category,
          client: project.client,
          year: project.year,
          video_url: project.video_url,
          vfx_supervisor: project.vfx_supervisor,
          vfx_producer: project.vfx_producer ?? "",
          highlights: project.highlights.replace(/;+/g, "\n"),
          client_display_mode: project.client_display_mode ?? (project.client_logo ? "logo" : "text"),
          client_display_text: project.client_display_text ?? "",
        }
      : {
          year: new Date().getFullYear(),
          client_display_mode: "text",
          client_display_text: "",
        },
  });

  const [customLogoUrl, setCustomLogoUrl] = useState<string>(
    project?.client_logo && !PRESET_LOGOS.some((p) => p.logo === project.client_logo)
      ? project.client_logo
      : ""
  );

  const clientDisplayText = watch("client_display_text");
  useEffect(() => {
    if (clientDisplayText?.trim()) {
      setValue("client", "", { shouldValidate: false });
    }
  }, [clientDisplayText]);

  const titleValue = watch("title");
  const [slugEdited, setSlugEdited] = useState(isEdit);

  useEffect(() => {
    if (!slugEdited && titleValue) {
      setValue("slug", slugify(titleValue), { shouldValidate: true });
    }
  }, [titleValue, slugEdited, setValue]);

  useEffect(() => {
    const scrollY = window.scrollY;
    const prevBodyOverflow = document.body.style.overflow;
    const prevBodyPosition = document.body.style.position;
    const prevBodyTop = document.body.style.top;
    const prevBodyWidth = document.body.style.width;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    document.body.style.position = "fixed";
    document.body.style.top = `-${scrollY}px`;
    document.body.style.width = "100%";
    const handleEsc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handleEsc);
    return () => {
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
      document.body.style.position = prevBodyPosition;
      document.body.style.top = prevBodyTop;
      document.body.style.width = prevBodyWidth;
      window.scrollTo(0, scrollY);
      window.removeEventListener("keydown", handleEsc);
    };
  }, [onClose]);

  const onSubmit = async (data: ProjectFormData) => {
    setSaving(true);
    setApiError(null);
    const payload = {
      ...data,
      year: Number(data.year),
      client_logo: data.client_display_mode === "logo" ? (clientLogo ?? null) : null,
      client_display_text: data.client_display_mode === "text" ? (data.client_display_text?.trim() || null) : null,
      client: data.client_display_text?.trim() ? "" : data.client,
    };
    const url = isEdit
      ? `${BASE}/api/admin/projects/${project!.id}`
      : `${BASE}/api/admin/projects`;
    const method = isEdit ? "PUT" : "POST";
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) { onSessionExpired(); return; }
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setApiError(body.error ?? "Failed to save project");
        return;
      }
      await qc.invalidateQueries({ queryKey: ["admin-projects"] });
      // Public Home/Work/related lists and project pages are cached
      // (staleTime) — refresh them too.
      void qc.invalidateQueries({ predicate: isPublicProjectQuery });
      onClose();
    } catch {
      setApiError("Network error — please try again");
    } finally {
      setSaving(false);
    }
  };

  const inputCls = (err?: { message?: string }) =>
    `w-full px-3 py-2 text-sm bg-white/5 border ${err ? "border-destructive" : "border-white/10"} rounded focus:outline-none focus:border-primary/50 focus:bg-white/8 transition-colors text-white placeholder:text-white/30`;

  return createPortal(
    <div
      className="fixed inset-0 overflow-y-auto overscroll-contain flex items-start justify-center p-2 sm:p-4 md:p-6"
      style={{ background: "rgba(0,0,0,0.88)", zIndex: 300, WebkitOverflowScrolling: "touch" } as React.CSSProperties}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      data-lenis-prevent
    >
      <div
        className="w-full max-w-2xl my-auto"
        data-lenis-prevent
        style={{
          background: "rgba(20,20,22,0.98)",
          border: "1px solid rgba(255,255,255,0.10)",
          boxShadow: "0 8px 64px rgba(0,0,0,0.7)",
        }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/8 sticky top-0 z-10" style={{ background: "rgba(20,20,22,0.98)" }}>
          <h2 className="font-display text-xl text-white">
            {isEdit ? "Edit Project" : "Add New Project"}
          </h2>
          <button onClick={onClose} className="p-1.5 text-white/40 hover:text-white transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit(onSubmit)} className="px-6 py-5 space-y-5">
          {apiError && (
            <div className="px-4 py-3 bg-destructive/10 border border-destructive/30 text-destructive text-sm">
              {apiError}
            </div>
          )}

          {/* Title + Slug */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-widest text-white/50">Title *</label>
              <input {...register("title")} placeholder="Project title" className={inputCls(errors.title)} />
              {errors.title && <p className="text-xs text-destructive">{errors.title.message}</p>}
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-widest text-white/50">Slug *</label>
              <input
                {...register("slug")}
                placeholder="url-friendly-slug"
                className={inputCls(errors.slug)}
                onChange={(e) => { setSlugEdited(true); register("slug").onChange(e); }}
              />
              {errors.slug && <p className="text-xs text-destructive">{errors.slug.message}</p>}
            </div>
          </div>

          {/* Category + Year */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-widest text-white/50">Category *</label>
              <select {...register("category")} className={inputCls(errors.category) + " cursor-pointer"} style={{ colorScheme: "dark" }}>
                <option value="" style={{ background: "#141416", color: "#fff" }}>Select category…</option>
                {PROJECT_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value} style={{ background: "#141416", color: "#fff" }}>{c.label}</option>
                ))}
              </select>
              {errors.category && <p className="text-xs text-destructive">{errors.category.message}</p>}
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-widest text-white/50">Year *</label>
              <input {...register("year")} type="number" placeholder="2024" className={inputCls(errors.year)} />
              {errors.year && <p className="text-xs text-destructive">{errors.year.message}</p>}
            </div>
          </div>

          {/* Client Display Mode Toggle */}
          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-widest text-white/50">Client Display</label>
            <div className="inline-flex rounded-md border border-white/10 overflow-hidden">
              {(["logo", "text"] as const).map((mode) => {
                const active = (watch("client_display_mode") ?? "text") === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setValue("client_display_mode", mode, { shouldValidate: true })}
                    className={`px-4 py-2 text-xs uppercase tracking-widest font-bold transition-colors ${active ? "bg-primary text-black" : "bg-transparent text-white/50 hover:text-muted-foreground"}`}
                  >
                    {mode === "logo" ? "Show Logo" : "Show Text"}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-white/40">
              {watch("client_display_mode") === "logo"
                ? "Pick a preset or upload a logo image to display on work cards."
                : "Enter the text below to display on work cards (e.g. an in-house tag, a network name, or a custom label)."}
            </p>
            {watch("client_display_mode") === "text" && (
              <div className="space-y-1.5 pt-2">
                <label className="text-xs font-bold uppercase tracking-widest text-white/50">Display Text *</label>
                <input
                  {...register("client_display_text")}
                  placeholder="e.g. In-House Production / Disney+ Hotstar"
                  className={inputCls()}
                />
                <p className="text-[11px] text-white/40">When set, the Client Name field above will be cleared automatically.</p>
              </div>
            )}
          </div>

          {/* Client Logo Picker */}
          {watch("client_display_mode") === "logo" && (
          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-widest text-white/50">Client Logo</label>
            <div className="flex flex-wrap gap-3 items-center">
              {PRESET_LOGOS.map((p) => {
                const isSelected = clientLogo === p.logo;
                return (
                  <button
                    key={p.name}
                    type="button"
                    onClick={() => { setClientLogo(p.logo); setCustomLogoUrl(""); setValue("client", p.name, { shouldValidate: true }); setLogoError(null); }}
                    className={`relative h-12 px-4 border-2 transition-all overflow-hidden flex items-center justify-center ${isSelected ? "border-primary/70 shadow-[0_0_0_2px_rgba(255,255,255,0.08)]" : "border-white/10 hover:border-white/25"}`}
                    style={{ background: p.bg, minWidth: 100 }}
                    title={p.name}
                  >
                    <img src={p.logo} alt={p.name} className="h-8 object-contain" />
                    {isSelected && (
                      <span className="absolute top-1 right-1 w-3.5 h-3.5 rounded-full bg-primary flex items-center justify-center">
                        <Check className="w-2 h-2 text-black" />
                      </span>
                    )}
                  </button>
                );
              })}
              {clientLogo && (
                <button type="button" onClick={() => { setClientLogo(null); setCustomLogoUrl(""); }} className="text-xs text-white/30 hover:text-muted-foreground underline underline-offset-2 ml-1">
                  Clear
                </button>
              )}
            </div>
            <div className="flex items-center gap-2 pt-1">
              <input
                type="url"
                value={customLogoUrl}
                placeholder="Or paste a logo URL (e.g. /logos/my-client.png)"
                className="flex-1 px-3 py-2 text-sm bg-white/5 border border-white/10 rounded focus:outline-none focus:border-primary/50 focus:bg-white/8 transition-colors text-white placeholder:text-white/30"
                onChange={(e) => {
                  const val = e.target.value.trim();
                  setCustomLogoUrl(val);
                  if (val) {
                    setClientLogo(val);
                    setLogoError(null);
                  } else if (!PRESET_LOGOS.some((p) => p.logo === clientLogo)) {
                    setClientLogo(null);
                  }
                }}
              />
            </div>
            {logoError && <p className="text-xs text-destructive">{logoError}</p>}
          </div>
          )}

          {/* Client Name + VFX Supervisor */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-widest text-white/50">
                Client / Production House
                {clientDisplayText?.trim() && <span className="ml-2 normal-case font-normal text-white/30 text-[10px]">(cleared — Display Text is set)</span>}
              </label>
              <input
                {...register("client")}
                placeholder="e.g. Red Chillies / T-Series"
                disabled={!!clientDisplayText?.trim()}
                className={inputCls(errors.client) + (clientDisplayText?.trim() ? " opacity-30 cursor-not-allowed" : "")}
              />
              <p className="text-[11px] text-white/40">Leave blank when using Display Text — they are mutually exclusive.</p>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-widest text-white/50">VFX Supervisor</label>
              <input {...register("vfx_supervisor")} placeholder="e.g. Anand Menon" className={inputCls()} />
            </div>
          </div>

          {/* VFX Producer */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-widest text-white/50">VFX Producer</label>
            <input {...register("vfx_producer")} placeholder="e.g. Priya Menon" className={inputCls()} />
          </div>

          {/* Video URL */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-widest text-white/50">Video URL *</label>
            <input {...register("video_url")} placeholder="https://www.youtube.com/embed/…" className={inputCls(errors.video_url)} />
            {errors.video_url && <p className="text-xs text-destructive">{errors.video_url.message}</p>}
          </div>

          {/* Highlights */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-widest text-white/50">Highlights * <span className="normal-case font-normal">(one point per line)</span></label>
            <textarea
              {...register("highlights")}
              rows={6}
              placeholder={"Sole VFX Vendor for this Netflix feature film\nShots Managed – 425\n2D Comp | Chroma BG Replacement | Set Extensions | Cleanups"}
              className={inputCls(errors.highlights) + " resize-none"}
            />
            {errors.highlights && <p className="text-xs text-destructive">{errors.highlights.message}</p>}
            <p className="text-[11px] text-white/40">Each line becomes a separate bullet point on the project page. Legacy semicolon-separated entries also display correctly.</p>
          </div>

        </form>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-white/8 flex items-center justify-end gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 text-sm text-muted-foreground border border-white/10 hover:border-white/20 hover:text-white transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit(onSubmit)}
            disabled={saving}
            className="px-6 py-2 text-sm font-bold tracking-widest uppercase bg-primary text-black hover:bg-primary/90 transition-colors disabled:opacity-60 flex items-center gap-2"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {isEdit ? "Save Changes" : "Create Project"}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

function ProjectDeleteConfirm({
  project,
  token,
  onClose,
  onSessionExpired,
}: {
  project: FullProjectRecord;
  token: string;
  onClose: () => void;
  onSessionExpired: () => void;
}) {
  const qc = useQueryClient();
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleEsc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handleEsc);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", handleEsc); };
  }, [onClose]);

  const handleDelete = async () => {
    setDeleting(true);
    setError(null);
    try {
      const res = await fetch(`${BASE}/api/admin/projects/${project.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) { onSessionExpired(); return; }
      if (!res.ok) { setError("Failed to delete project"); return; }
      await qc.invalidateQueries({ queryKey: ["admin-projects"] });
      // Public Home/Work/related lists and project pages are cached
      // (staleTime) — refresh them too.
      void qc.invalidateQueries({ predicate: isPublicProjectQuery });
      onClose();
    } catch {
      setError("Network error — please try again");
    } finally {
      setDeleting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 flex items-center justify-center p-4"
      style={{ background: "rgba(0,0,0,0.88)", zIndex: 300 }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        className="w-full max-w-md"
        style={{
          background: "rgba(20,20,22,0.98)",
          border: "1px solid rgba(239,68,68,0.25)",
          boxShadow: "0 8px 64px rgba(0,0,0,0.7)",
        }}
      >
        <div className="p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-full bg-destructive/15 flex items-center justify-center shrink-0">
              <Trash2 className="w-4 h-4 text-destructive" />
            </div>
            <div>
              <h2 className="font-display text-lg text-white mb-1">Delete Project</h2>
              <p className="text-sm text-muted-foreground">
                Permanently delete <span className="text-white font-medium">"{project.title}"</span>? This cannot be undone.
              </p>
            </div>
          </div>
          {error && <p className="text-sm text-destructive px-1">{error}</p>}
          <div className="flex gap-3 pt-1">
            <button
              onClick={onClose}
              className="flex-1 px-4 py-2 text-sm border border-white/10 text-muted-foreground hover:text-white hover:border-white/20 transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleDelete}
              disabled={deleting}
              className="flex-1 px-4 py-2 text-sm font-bold bg-destructive text-white hover:bg-destructive/90 transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
            >
              {deleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
              Delete
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

function ProjectsTab({ token, onSessionExpired }: { token: string; onSessionExpired: () => void }) {
  const [editProject, setEditProject] = useState<FullProjectRecord | null>(null);
  const [deleteProject, setDeleteProject] = useState<FullProjectRecord | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [search, setSearch] = useState("");
  const [filterCat, setFilterCat] = useState("all");

  const { data: projects, isLoading } = useQuery<FullProjectRecord[]>({
    queryKey: ["admin-projects"],
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/admin/projects`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) { onSessionExpired(); return []; }
      if (!res.ok) throw new Error("Failed to fetch projects");
      return res.json();
    },
  });

  const filtered = (projects ?? []).filter((p) => {
    const matchCat = filterCat === "all" || p.category === filterCat;
    const q = search.toLowerCase();
    const matchSearch = !q || p.title.toLowerCase().includes(q) || p.client.toLowerCase().includes(q);
    return matchCat && matchSearch;
  });

  return (
    <>
      {showAdd && (
        <ProjectFormModal token={token} onClose={() => setShowAdd(false)} onSessionExpired={onSessionExpired} />
      )}
      {editProject && (
        <ProjectFormModal token={token} project={editProject} onClose={() => setEditProject(null)} onSessionExpired={onSessionExpired} />
      )}
      {deleteProject && (
        <ProjectDeleteConfirm token={token} project={deleteProject} onClose={() => setDeleteProject(null)} onSessionExpired={onSessionExpired} />
      )}

      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by title or client…"
            className="w-full pl-9 pr-4 py-2 text-sm bg-white/5 border border-white/10 text-white placeholder:text-white/30 focus:outline-none focus:border-primary/40 transition-colors"
          />
        </div>
        <select
          value={filterCat}
          onChange={(e) => setFilterCat(e.target.value)}
          className="px-3 py-2 text-sm bg-white/5 border border-white/10 text-white focus:outline-none focus:border-primary/40 transition-colors cursor-pointer"
          style={{ colorScheme: "dark" }}
        >
          <option value="all" style={{ background: "#141416", color: "#fff" }}>All Categories</option>
          {PROJECT_CATEGORIES.map((c) => (
            <option key={c.value} value={c.value} style={{ background: "#141416", color: "#fff" }}>{c.label}</option>
          ))}
        </select>
        <button
          onClick={() => setShowAdd(true)}
          className="flex items-center gap-2 px-5 py-2 text-sm font-bold tracking-widest uppercase bg-primary text-black hover:bg-primary/90 transition-colors shrink-0"
        >
          <Plus className="w-4 h-4" /> Add Project
        </button>
      </div>

      {/* Stats bar */}
      <div className="flex items-center gap-6 mb-5 text-xs text-muted-foreground">
        <span><span className="text-white font-medium">{(projects ?? []).length}</span> total projects</span>
        <span><span className="text-primary font-medium">{(projects ?? []).filter(p => p.is_featured).length}</span> featured</span>
        {search || filterCat !== "all" ? (
          <span><span className="text-white font-medium">{filtered.length}</span> shown</span>
        ) : null}
      </div>

      {isLoading ? (
        <div className="flex justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>
      ) : filtered.length === 0 ? (
        <div className="py-20 text-center text-muted-foreground border border-dashed border-white/10">
          {search || filterCat !== "all" ? "No projects match your filters." : "No projects yet — add one above."}
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((project) => (
            <div
              key={project.id}
              className="flex items-center gap-4 px-5 py-4 border border-white/6 bg-card hover:border-white/10 transition-colors group"
            >
              {/* Client logo / dot */}
              {project.client_logo ? (
                <div className="w-12 h-8 shrink-0 flex items-center justify-center overflow-hidden">
                  <img src={project.client_logo} alt={project.client} className="max-h-8 max-w-[48px] object-contain" />
                </div>
              ) : (
                <div className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />
              )}

              {/* Info */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-sm font-medium text-white truncate">{project.title}</p>
                  {project.is_featured && (
                    <span className="flex items-center gap-1 text-[10px] uppercase tracking-widest text-primary bg-primary/10 px-2 py-0.5 shrink-0">
                      <Star className="w-2.5 h-2.5 fill-primary" /> Featured
                    </span>
                  )}
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {CATEGORY_LABELS[project.category] ?? project.category} &middot; {project.client} &middot; {project.year}
                </p>
                <p className="text-xs text-white/30 mt-0.5 truncate">{project.video_url}</p>
              </div>

              {/* Actions */}
              <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                <button
                  onClick={() => setEditProject(project)}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-primary border border-primary/30 hover:bg-primary/10 transition-colors"
                >
                  <Pencil className="w-3 h-3" /> Edit
                </button>
                <button
                  onClick={() => setDeleteProject(project)}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-destructive border border-destructive/30 hover:bg-destructive/10 transition-colors"
                >
                  <Trash2 className="w-3 h-3" /> Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

const CATEGORY_LABELS: Record<string, string> = {
  film_tv: "Film & TV",
  advertising: "Advertising",
  ai: "Generative AI",
  unreal: "Unreal / Previz",
  web_series: "Web Series",
};

const MAX_FEATURED = 5;

function WorksTab({ token, onSessionExpired }: { token: string; onSessionExpired: () => void }) {
  const qc = useQueryClient();
  const [togglingId, setTogglingId] = useState<number | null>(null);

  const { data: projects, isLoading } = useQuery<ProjectRecord[]>({
    queryKey: ["admin-projects"],
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/admin/projects`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) { onSessionExpired(); return []; }
      if (!res.ok) throw new Error("Failed to fetch projects");
      return res.json();
    },
  });

  const toggleFeatured = async (project: ProjectRecord) => {
    if (!project.is_featured && featuredCount >= MAX_FEATURED) return;
    setTogglingId(project.id);
    try {
      const res = await fetch(`${BASE}/api/admin/projects/${project.id}/featured`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ is_featured: !project.is_featured }),
      });
      if (res.status === 401) { onSessionExpired(); return; }
      if (!res.ok) throw new Error("Failed to update");
      await qc.invalidateQueries({ queryKey: ["admin-projects"] });
      // Public Home/Work/related lists and project pages are cached
      // (staleTime) — refresh them too.
      void qc.invalidateQueries({ predicate: isPublicProjectQuery });
    } finally {
      setTogglingId(null);
    }
  };

  const featuredCount = (projects ?? []).filter((p) => p.is_featured).length;
  const atCap = featuredCount >= MAX_FEATURED;
  const atExact = featuredCount === MAX_FEATURED;

  const byCategory = (projects ?? []).reduce<Record<string, ProjectRecord[]>>((acc, p) => {
    const cat = p.category;
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(p);
    return acc;
  }, {});

  return (
    <>
      <div className="mb-6 space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-muted-foreground text-sm">
            Select exactly <span className="text-white font-medium">5 projects</span> to feature in the homepage Work section. You cannot select more than 5.
          </p>
          <span className={`text-[11px] uppercase tracking-widest px-3 py-1.5 shrink-0 border font-bold ${
            atExact
              ? "text-primary bg-primary/10 border-primary/30"
              : featuredCount > 0
              ? "text-amber-400 bg-amber-500/10 border-amber-500/30"
              : "text-muted-foreground bg-white/5 border-white/10"
          }`}>
            {featuredCount} / {MAX_FEATURED} Selected
          </span>
        </div>

        {/* Progress bar */}
        <div className="w-full h-1 bg-white/8 rounded-full overflow-hidden">
          <div
            className={`h-full transition-all duration-300 ${atExact ? "bg-primary" : "bg-amber-500"}`}
            style={{ width: `${(featuredCount / MAX_FEATURED) * 100}%` }}
          />
        </div>

        {atCap && !atExact && (
          <p className="text-xs text-amber-400 flex items-center gap-1.5">
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
            Maximum reached — uncheck a project before selecting another.
          </p>
        )}
        {atExact && (
          <p className="text-xs text-primary flex items-center gap-1.5">
            <Check className="w-3 h-3 shrink-0" />
            5 projects selected — homepage Work section is ready.
          </p>
        )}
      </div>

      {isLoading ? (
        <div className="flex justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>
      ) : (
        <div className="space-y-8">
          {Object.entries(byCategory).map(([cat, items]) => (
            <div key={cat}>
              <p className="text-[10px] uppercase tracking-widest text-primary font-mono mb-3">
                {CATEGORY_LABELS[cat] ?? cat}
              </p>
              <div className="space-y-2">
                {items.map((project) => {
                  const isFeatured = project.is_featured;
                  const isToggling = togglingId === project.id;
                  const isBlocked = !isFeatured && atCap;
                  return (
                    <div
                      key={project.id}
                      className={`flex items-center gap-4 px-5 py-4 border transition-colors ${
                        isBlocked
                          ? "bg-card border-white/5 opacity-40 cursor-not-allowed"
                          : isFeatured
                          ? "bg-primary/5 border-primary/20 hover:bg-primary/8 cursor-pointer"
                          : "bg-card border-white/5 hover:border-white/10 cursor-pointer"
                      }`}
                      onClick={() => !isToggling && !isBlocked && toggleFeatured(project)}
                      title={isBlocked ? `Uncheck a project first — maximum ${MAX_FEATURED} allowed` : undefined}
                    >
                      {/* Checkbox */}
                      <div className={`w-5 h-5 shrink-0 border-2 flex items-center justify-center transition-colors ${
                        isFeatured ? "border-primary bg-primary" : "border-white/20 bg-transparent"
                      }`}>
                        {isToggling ? (
                          <Loader2 className="w-3 h-3 animate-spin text-black" />
                        ) : isFeatured ? (
                          <Check className="w-3 h-3 text-black font-bold" />
                        ) : null}
                      </div>

                      {/* Info */}
                      <div className="flex-1 min-w-0">
                        <p className={`text-sm font-medium truncate ${isFeatured ? "text-white" : "text-muted-foreground"}`}>
                          {project.title}
                        </p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {project.client} &middot; {project.year}
                        </p>
                      </div>

                      {/* Featured badge */}
                      {isFeatured && (
                        <span className="shrink-0 flex items-center gap-1 text-[10px] uppercase tracking-widest text-primary bg-primary/10 px-2 py-1">
                          <Star className="w-2.5 h-2.5 fill-primary" /> Featured
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

type AuditLogEntry = {
  id: number;
  action: string;
  actor: string;
  ip_address: string | null;
  details: string | null;
  created_at: string;
};

type AuditLogResponse = {
  data: AuditLogEntry[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

const ACTION_CONFIG: Record<string, { label: string; color: string; bgColor: string; borderColor: string; icon: React.ReactNode }> = {
  login_success:           { label: "Login",             color: "text-emerald-400",  bgColor: "bg-emerald-500/10",  borderColor: "border-emerald-500/30",  icon: <LogIn className="w-3.5 h-3.5" /> },
  login_failure:           { label: "Login Failed",      color: "text-red-400",      bgColor: "bg-red-500/10",      borderColor: "border-red-500/30",      icon: <AlertTriangle className="w-3.5 h-3.5" /> },
  password_changed:        { label: "Password Changed",  color: "text-amber-400",    bgColor: "bg-amber-500/10",    borderColor: "border-amber-500/30",    icon: <KeyRound className="w-3.5 h-3.5" /> },
  password_change_failure: { label: "Password Failed",   color: "text-red-400",      bgColor: "bg-red-500/10",      borderColor: "border-red-500/30",      icon: <KeyRound className="w-3.5 h-3.5" /> },
  message_deleted:         { label: "Message Deleted",   color: "text-red-400",      bgColor: "bg-red-500/10",      borderColor: "border-red-500/30",      icon: <Trash className="w-3.5 h-3.5" /> },
  job_deleted:             { label: "Job Deleted",       color: "text-red-400",      bgColor: "bg-red-500/10",      borderColor: "border-red-500/30",      icon: <Trash className="w-3.5 h-3.5" /> },
  project_deleted:         { label: "Project Deleted",   color: "text-red-400",      bgColor: "bg-red-500/10",      borderColor: "border-red-500/30",      icon: <Trash className="w-3.5 h-3.5" /> },
};

const ALL_ACTIONS = Object.keys(ACTION_CONFIG);

function parseDetails(raw: string | null): Record<string, unknown> | null {
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

type AnalyticsData = {
  summary: {
    total_messages: number;
    unread_messages: number;
    total_projects: number;
    total_applications: number;
  };
  messages_by_day: { date: string; count: number }[];
  projects_by_category: { category: string; count: number }[];
  applications_by_week: { week: string; count: number }[];
};

const BAR_FILL = "#4ade80";
const GRID_COLOR = "rgba(255,255,255,0.05)";

const CARD_STYLE: React.CSSProperties = {
  background: "rgba(255,255,255,0.03)",
  border: "1px solid rgba(255,255,255,0.08)",
  borderRadius: 2,
};

function formatDay(dateStr: string): string {
  const d = new Date(dateStr + "T00:00:00Z");
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

function formatWeek(dateStr: string): string {
  const d = new Date(dateStr + "T00:00:00Z");
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

function StatCard({ label, value, sub, accent }: { label: string; value: number; sub?: string; accent?: string }) {
  return (
    <div
      className="flex flex-col gap-2 p-5 relative overflow-hidden"
      style={CARD_STYLE}
    >
      <div
        className="absolute top-0 left-0 right-0 h-[2px]"
        style={{ background: accent ?? BAR_FILL, opacity: 0.6 }}
      />
      <span className="text-[11px] uppercase tracking-widest text-white/35 font-medium pt-1">{label}</span>
      <span className="font-display text-5xl text-white tabular-nums leading-none">{value.toLocaleString()}</span>
      {sub && <span className="text-[11px] text-white/30 mt-auto">{sub}</span>}
    </div>
  );
}

type CustomTooltipProps = {
  active?: boolean;
  payload?: { value: number }[];
  label?: string;
  labelFormatter?: (l: string) => string;
};

function CustomTooltip({ active, payload, label, labelFormatter }: CustomTooltipProps) {
  if (!active || !payload?.length) return null;
  return (
    <div
      className="px-3 py-2 text-xs"
      style={{
        background: "rgba(10,10,10,0.92)",
        border: "1px solid rgba(255,255,255,0.12)",
        borderRadius: 2,
        boxShadow: "0 4px 24px rgba(0,0,0,0.5)",
      }}
    >
      <div className="text-white/40 mb-1 text-[10px] uppercase tracking-wider">
        {labelFormatter ? labelFormatter(label ?? "") : label}
      </div>
      <div className="font-display text-2xl text-white leading-none">{payload[0].value}</div>
    </div>
  );
}

function ChartCard({
  title,
  subtitle,
  empty,
  emptyMessage,
  children,
}: {
  title: string;
  subtitle: string;
  empty: boolean;
  emptyMessage: string;
  children: React.ReactNode;
}) {
  return (
    <div className="p-6" style={CARD_STYLE}>
      <div className="flex items-baseline justify-between mb-6">
        <div>
          <h3 className="font-display text-base text-white tracking-wide">{title}</h3>
          <p className="text-[11px] text-white/30 mt-0.5">{subtitle}</p>
        </div>
      </div>
      {empty ? (
        <div className="flex items-center justify-center h-40 text-xs text-white/25 tracking-widest uppercase">
          {emptyMessage}
        </div>
      ) : (
        children
      )}
    </div>
  );
}

function AnalyticsTab({ token }: { token: string }) {
  const { data, isLoading, error } = useQuery<AnalyticsData>({
    queryKey: ["admin-analytics"],
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/admin/analytics`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Failed to fetch analytics");
      return res.json();
    },
    staleTime: 30_000,
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="w-5 h-5 animate-spin text-white/20" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex items-center justify-center py-24 text-xs text-white/25 uppercase tracking-widest">
        Failed to load analytics.
      </div>
    );
  }

  const { summary, messages_by_day, projects_by_category, applications_by_week } = data;

  const projectChartData = projects_by_category.map((d) => ({
    ...d,
    label: CATEGORY_LABELS[d.category] ?? d.category,
  }));

  const msgsChartData = messages_by_day.map((d) => ({
    ...d,
    label: formatDay(d.date),
  }));

  const appsChartData = applications_by_week.map((d) => ({
    ...d,
    label: formatWeek(d.week),
  }));

  const sharedAxisProps = {
    tick: { fill: "rgba(255,255,255,0.22)", fontSize: 10, fontFamily: "inherit" },
    axisLine: false as const,
    tickLine: false as const,
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">
        <StatCard label="Total Messages" value={summary.total_messages} sub={`${summary.unread_messages} unread`} />
        <StatCard label="Unread" value={summary.unread_messages} accent="rgba(251,191,36,0.9)" />
        <StatCard label="Projects" value={summary.total_projects} accent="rgba(99,179,237,0.9)" />
        <StatCard label="Applications" value={summary.total_applications} accent="rgba(167,139,250,0.9)" />
      </div>

      <ChartCard
        title="Contact Submissions"
        subtitle="Last 30 days"
        empty={msgsChartData.length === 0}
        emptyMessage="No messages in the last 30 days"
      >
        <div style={{ height: 260 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={msgsChartData} margin={{ top: 4, right: 2, left: -20, bottom: 0 }} barCategoryGap="35%">
              <CartesianGrid vertical={false} stroke={GRID_COLOR} />
              <XAxis dataKey="label" {...sharedAxisProps} interval="preserveStartEnd" />
              <YAxis {...sharedAxisProps} allowDecimals={false} width={36} />
              <Tooltip
                cursor={{ fill: "rgba(255,255,255,0.03)", radius: 2 }}
                content={<CustomTooltip />}
              />
              <Bar dataKey="count" radius={[3, 3, 0, 0]} maxBarSize={48}>
                {msgsChartData.map((_, i) => (
                  <Cell key={i} fill={BAR_FILL} fillOpacity={0.8} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <ChartCard
          title="Projects by Category"
          subtitle="All time"
          empty={projectChartData.length === 0}
          emptyMessage="No projects"
        >
          <div style={{ height: 240 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={projectChartData} margin={{ top: 4, right: 2, left: -20, bottom: 0 }} barCategoryGap="30%">
                <CartesianGrid vertical={false} stroke={GRID_COLOR} />
                <XAxis dataKey="label" {...sharedAxisProps} />
                <YAxis {...sharedAxisProps} allowDecimals={false} width={36} />
                <Tooltip
                  cursor={{ fill: "rgba(255,255,255,0.03)", radius: 2 }}
                  content={<CustomTooltip />}
                />
                <Bar dataKey="count" radius={[3, 3, 0, 0]} maxBarSize={56}>
                  {projectChartData.map((_, i) => (
                    <Cell key={i} fill="rgba(99,179,237,0.75)" />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard
          title="Job Applications"
          subtitle="Last 8 weeks"
          empty={appsChartData.length === 0}
          emptyMessage="No applications in the last 8 weeks"
        >
          <div style={{ height: 240 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={appsChartData} margin={{ top: 4, right: 2, left: -20, bottom: 0 }} barCategoryGap="30%">
                <CartesianGrid vertical={false} stroke={GRID_COLOR} />
                <XAxis dataKey="label" {...sharedAxisProps} />
                <YAxis {...sharedAxisProps} allowDecimals={false} width={36} />
                <Tooltip
                  cursor={{ fill: "rgba(255,255,255,0.03)", radius: 2 }}
                  content={<CustomTooltip labelFormatter={(l) => `Week of ${l}`} />}
                />
                <Bar dataKey="count" radius={[3, 3, 0, 0]} maxBarSize={56}>
                  {appsChartData.map((_, i) => (
                    <Cell key={i} fill="rgba(167,139,250,0.75)" />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>
    </div>
  );
}

function AuditLogTab({ token }: { token: string }) {
  const [page, setPage] = useState(1);
  const [filterAction, setFilterAction] = useState<string>("all");
  const LIMIT = 50;

  const { data, isLoading, isFetching } = useQuery<AuditLogResponse>({
    queryKey: ["admin-audit-logs", page, filterAction],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(LIMIT),
      });
      if (filterAction !== "all") params.set("action", filterAction);
      const res = await fetch(`${BASE}/api/admin/audit-logs?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Failed to fetch audit logs");
      return res.json();
    },
    staleTime: 10_000,
  });

  const entries = data?.data ?? [];
  const totalPages = data?.totalPages ?? 1;

  return (
    <div>
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row gap-3 mb-6 items-start sm:items-center justify-between">
        <p className="text-muted-foreground text-sm">
          {data?.total != null ? (
            <><span className="text-white font-medium">{data.total}</span> events recorded</>
          ) : "Loading…"}
        </p>
        <div className="flex items-center gap-2">
          <Filter className="w-3.5 h-3.5 text-white/30 shrink-0" />
          <select
            value={filterAction}
            onChange={(e) => { setFilterAction(e.target.value); setPage(1); }}
            className="px-3 py-1.5 text-xs bg-white/5 border border-white/10 text-white focus:outline-none focus:border-primary/40 transition-colors cursor-pointer"
            style={{ colorScheme: "dark" }}
          >
            <option value="all" style={{ background: "#141416", color: "#fff" }}>All Events</option>
            {ALL_ACTIONS.map((a) => (
              <option key={a} value={a} style={{ background: "#141416", color: "#fff" }}>
                {ACTION_CONFIG[a]?.label ?? a}
              </option>
            ))}
          </select>
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>
      ) : entries.length === 0 ? (
        <div className="text-center py-20 border border-dashed border-white/10">
          <ShieldAlert className="w-12 h-12 text-white/15 mx-auto mb-4" />
          <p className="text-muted-foreground text-sm">No audit events yet.</p>
          <p className="text-white/25 text-xs mt-1">Events are recorded as you use the admin panel.</p>
        </div>
      ) : (
        <>
          <div className={`divide-y divide-white/5 border border-white/8 transition-opacity ${isFetching ? "opacity-60" : "opacity-100"}`}>
            {entries.map((entry) => {
              const cfg = ACTION_CONFIG[entry.action];
              const details = parseDetails(entry.details);
              const date = new Date(entry.created_at);

              return (
                <div key={entry.id} className="flex items-start gap-4 px-5 py-4 hover:bg-white/2 transition-colors">
                  {/* Icon badge */}
                  <div className={`mt-0.5 w-7 h-7 rounded flex items-center justify-center shrink-0 border ${cfg?.bgColor ?? "bg-white/5"} ${cfg?.borderColor ?? "border-white/10"} ${cfg?.color ?? "text-white/50"}`}>
                    {cfg?.icon ?? <ShieldAlert className="w-3.5 h-3.5" />}
                  </div>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`text-xs font-bold uppercase tracking-widest ${cfg?.color ?? "text-muted-foreground"}`}>
                        {cfg?.label ?? entry.action}
                      </span>
                      <span className="text-[10px] text-white/25 font-mono">by {entry.actor}</span>
                      {entry.ip_address && (
                        <span className="text-[10px] text-white/20 font-mono bg-white/5 px-1.5 py-0.5">
                          {entry.ip_address}
                        </span>
                      )}
                    </div>

                    {details && (
                      <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-0.5">
                        {Object.entries(details).map(([k, v]) => (
                          <span key={k} className="text-xs text-white/35 font-mono">
                            <span className="text-white/20">{k}:</span> {String(v)}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Timestamp */}
                  <div className="shrink-0 text-right text-[11px] text-white/25 font-mono tabular-nums">
                    <div>{date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</div>
                    <div className="mt-0.5">{date.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between mt-4 pt-4 border-t border-white/8">
              <p className="text-xs text-white/30">
                Page {page} of {totalPages}
              </p>
              <div className="flex gap-2">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1 || isFetching}
                  className="flex items-center gap-1 px-3 py-1.5 text-xs text-white/50 border border-white/10 hover:text-white hover:border-white/25 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="w-3.5 h-3.5" /> Prev
                </button>
                <button
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page === totalPages || isFetching}
                  className="flex items-center gap-1 px-3 py-1.5 text-xs text-white/50 border border-white/10 hover:text-white hover:border-white/25 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  Next <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function AdminDashboard({ token, onLogout }: { token: string; onLogout: () => void }) {
  const [activeTab, setActiveTab] = useState<Tab>("inbox");
  const [showLogoutWarning, setShowLogoutWarning] = useState(false);

  const { data: inboxData } = useGetAdminMessages(
    { page: 1, limit: 100 },
    { request: { headers: { Authorization: `Bearer ${token}` } } }
  );
  const unreadCount = (inboxData?.data ?? []).filter((m) => !m.is_read).length;

  const { data: applicationsData } = useQuery<JobApplication[]>({
    queryKey: ["admin-applications"],
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/admin/applications`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return [];
      return res.json();
    },
  });
  const unreadAppCount = (applicationsData ?? []).filter((a) => !a.is_read).length;

  React.useEffect(() => {
    const base = "Admin — Openslate VFX";
    const total = unreadCount + unreadAppCount;
    document.title = total > 0 ? `(${total}) ${base}` : base;
    return () => { document.title = "Open Slate VFX"; };
  }, [unreadCount, unreadAppCount]);

  const { data: allProjects } = useQuery<ProjectRecord[]>({
    queryKey: ["admin-projects"],
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/admin/projects`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return [];
      return res.json();
    },
  });
  const featuredCount = (allProjects ?? []).filter((p) => p.is_featured).length;

  const handleLogoutClick = () => {
    if (featuredCount !== MAX_FEATURED) {
      setShowLogoutWarning(true);
      return;
    }
    onLogout();
  };

  const tabs: { id: Tab; label: string; icon: React.ReactNode; badge?: number; badgeVariant?: "primary" | "amber" }[] = [
    { id: "analytics", label: "Analytics", icon: <BarChart2 className="w-4 h-4" /> },
    { id: "inbox", label: "Inbox", icon: <Inbox className="w-4 h-4" />, badge: unreadCount > 0 ? unreadCount : undefined, badgeVariant: "primary" },
    { id: "projects", label: "Projects", icon: <Film className="w-4 h-4" /> },
    { id: "works", label: "Featured Work", icon: <Star className="w-4 h-4" />, badge: featuredCount !== MAX_FEATURED ? featuredCount : undefined, badgeVariant: "amber" },
    { id: "services", label: "Expertise", icon: <Video className="w-4 h-4" /> },
    { id: "jobs", label: "Job Openings", icon: <Briefcase className="w-4 h-4" /> },
    { id: "applications", label: "Applications", icon: <Users className="w-4 h-4" />, badge: unreadAppCount > 0 ? unreadAppCount : undefined, badgeVariant: "primary" },
    { id: "settings", label: "Site Settings", icon: <Settings className="w-4 h-4" /> },
    { id: "audit", label: "Audit Log", icon: <ShieldAlert className="w-4 h-4" /> },
  ];

  return (
    <div className="pt-24 sm:pt-32 pb-16 sm:pb-24 px-4 sm:px-8 max-w-7xl mx-auto min-h-screen">
      {showLogoutWarning && createPortal(
        <div
          className="fixed inset-0 flex items-center justify-center p-4"
          style={{ background: "rgba(0,0,0,0.88)", zIndex: 300 }}
        >
          <div
            className="w-full max-w-md relative"
            style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(245,158,11,0.25)", boxShadow: "0 1px 3px rgba(0,0,0,0.45), 0 8px 40px rgba(0,0,0,0.50), inset 0 1px 0 rgba(255,255,255,0.07)" }}
          >
            <div className="p-8 space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-full bg-amber-500/20 flex items-center justify-center shrink-0 mt-0.5">
                  <Star className="w-4 h-4 text-amber-400" />
                </div>
                <div>
                  <h2 className="font-display text-xl text-white mb-1">Featured Work Incomplete</h2>
                  <p className="text-sm text-muted-foreground">
                    You currently have <span className="text-amber-400 font-semibold">{featuredCount} of {MAX_FEATURED}</span> projects selected. The homepage Work section requires exactly 5 featured projects to display correctly.
                  </p>
                </div>
              </div>
              <div className="p-3 bg-amber-500/8 border border-amber-500/20 text-xs text-amber-300 leading-relaxed">
                Logging out now may leave the homepage with {featuredCount < MAX_FEATURED ? "missing" : "too many"} featured projects. Go to the <strong>Featured Work</strong> tab to fix this first.
              </div>
              <div className="flex gap-3 pt-1">
                <Button
                  variant="outline"
                  className="flex-1 border-white/10 hover:border-white/20"
                  onClick={() => { setShowLogoutWarning(false); setActiveTab("works"); }}
                >
                  Go to Featured Work
                </Button>
                <Button
                  className="flex-1 bg-amber-500/20 text-amber-300 border border-amber-500/30 hover:bg-amber-500/30"
                  onClick={onLogout}
                >
                  <LogOut className="w-4 h-4 mr-2" /> Log Out Anyway
                </Button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      <div className="flex flex-wrap justify-between items-start gap-4 mb-10">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl mb-2">ADMIN PANEL</h1>
          <p className="text-muted-foreground text-sm">Manage your studio operations.</p>
        </div>
        <Button variant="outline" size="sm" onClick={handleLogoutClick} className="border-white/10 shrink-0">
          <LogOut className="w-4 h-4 mr-2" /> Terminate Session
        </Button>
      </div>

      <div className="overflow-x-auto -mx-4 sm:-mx-8 px-4 sm:px-8 mb-8 border-b border-white/8">
        <div className="flex gap-0.5 min-w-max">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-1.5 px-3 sm:px-5 py-3 text-xs sm:text-sm font-medium transition-colors border-b-2 -mb-px whitespace-nowrap ${
                activeTab === tab.id
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-white"
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {tab.badge != null && (
                <span className={`min-w-[18px] h-4.5 px-1 rounded-full text-[10px] font-bold flex items-center justify-center leading-none ${
                  tab.badgeVariant === "amber"
                    ? "bg-amber-500/20 text-amber-400 border border-amber-500/40"
                    : "bg-primary text-black"
                }`}>
                  {tab.badge}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {activeTab === "analytics" && <AnalyticsTab token={token} />}
      {activeTab === "inbox" && <InboxTab token={token} />}
      {activeTab === "projects" && <ProjectsTab token={token} onSessionExpired={onLogout} />}
      {activeTab === "works" && <WorksTab token={token} onSessionExpired={onLogout} />}
      {activeTab === "services" && <ServicesTab token={token} onSessionExpired={onLogout} />}
      {activeTab === "jobs" && <JobsTab token={token} onSessionExpired={onLogout} />}
      {activeTab === "applications" && <ApplicationsTab token={token} onSessionExpired={onLogout} />}
      {activeTab === "settings" && <SettingsTab token={token} onSessionExpired={onLogout} />}
      {activeTab === "audit" && <AuditLogTab token={token} />}
    </div>
  );
}
