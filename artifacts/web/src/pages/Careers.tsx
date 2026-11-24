import { useState, useEffect, useRef, useCallback } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { MapPin, Clock, Building2, ChevronDown, ChevronUp, X, Loader2, CheckCircle2, Upload, Briefcase } from "lucide-react";
import { TextReveal } from "@/components/TextReveal";
import { useSEO } from "@/hooks/useSEO";
import { useParallax } from "@/hooks/useParallax";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PhoneInput } from "@/components/ui/phone-input";
import { JOBS_EMAIL, API_BASE } from "@/lib/constants";
import { useQuery } from "@tanstack/react-query";
import type { JobOpening } from "@/lib/types";

function useJobs() {
  return useQuery<JobOpening[]>({
    queryKey: ["careers"],
    queryFn: async () => {
      const controller = new AbortController();
      const id = setTimeout(() => controller.abort(), 10_000);
      try {
        const res = await fetch(`${API_BASE}/api/careers`, { signal: controller.signal });
        if (!res.ok) throw new Error("Failed to fetch jobs");
        return res.json();
      } finally {
        clearTimeout(id);
      }
    },
    /* Openings change rarely — don't refetch on every visit to /careers */
    staleTime: 5 * 60 * 1000,
  });
}

const applySchema = z.object({
  name: z.string().min(1, "Name is required"),
  email: z.string().email("Valid email is required"),
  phone: z.string().regex(/^\+\d{1,4}[\d\s\-]{4,15}$/, "Valid phone number required"),
  showreel_link: z.string().url("Must be a valid URL").optional().or(z.literal("")),
  notice_period: z.string().optional(),
});

type ApplyFormData = z.infer<typeof applySchema>;

function ApplyModal({ job, onClose }: { job: JobOpening; onClose: () => void }) {
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [resumeError, setResumeError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);

  const { register, handleSubmit, formState: { errors }, control } = useForm<ApplyFormData>({
    resolver: zodResolver(applySchema),
  });

  const onSubmit = async (data: ApplyFormData) => {
    if (!resumeFile) {
      setResumeError("Resume is required");
      return;
    }
    setResumeError(null);
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const formData = new FormData();
      formData.append("name", data.name);
      formData.append("email", data.email);
      formData.append("phone", data.phone);
      if (data.showreel_link) formData.append("showreel_link", data.showreel_link);
      if (data.notice_period) formData.append("notice_period", data.notice_period);
      if (resumeFile) formData.append("resume", resumeFile);

      const res = await fetch(`${API_BASE}/api/careers/${job.id}/apply`, {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        let message = "Submission failed";
        try {
          const err = await res.json();
          message = err.error ?? message;
        } catch {}
        throw new Error(message);
      }

      setSubmitted(true);
    } catch (e: any) {
      setSubmitError(e.message ?? "Something went wrong. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const [isMobile] = useState(() => typeof window !== "undefined" && (document.documentElement.clientWidth || window.innerWidth) < 768);
  const [isVisible, setIsVisible] = useState(false);
  const [dragOffset, setDragOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const touchStartY = useRef(0);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = setTimeout(() => setIsVisible(true), 16);
    return () => clearTimeout(t);
  }, []);

  const handleClose = useCallback(() => {
    if (isMobile) {
      setIsVisible(false);
      setTimeout(onClose, 320);
    } else {
      onClose();
    }
  }, [isMobile, onClose]);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartY.current = e.touches[0].clientY;
    setIsDragging(true);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const scrollTop = scrollRef.current?.scrollTop ?? 0;
    const delta = e.touches[0].clientY - touchStartY.current;
    if (delta > 0 && scrollTop === 0) {
      setDragOffset(delta);
    }
  };

  const handleTouchEnd = () => {
    setIsDragging(false);
    if (dragOffset > 90) {
      setIsVisible(false);
      setTimeout(onClose, 320);
    } else {
      setDragOffset(0);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") handleClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handleClose, isVisible, dragOffset]);

  const sheetStyle: React.CSSProperties = {
    background: "linear-gradient(160deg, rgba(255,255,255,0.13) 0%, rgba(255,255,255,0.07) 60%, rgba(160,185,255,0.04) 100%)",
    backdropFilter: "blur(28px) saturate(1.5)",
    WebkitBackdropFilter: "blur(28px) saturate(1.5)",
    border: "1px solid rgba(255,255,255,0.16)",
    boxShadow: "0 -8px 40px rgba(0,0,0,0.55), 0 0 0 1px rgba(255,255,255,0.06) inset",
  };

  const formContent = (
    <>
      {submitted ? (
        <div className="text-center py-8">
          <CheckCircle2 className="w-16 h-16 text-primary mx-auto mb-6" />
          <h2 className="font-display text-3xl mb-3 text-white">APPLICATION SENT</h2>
          <p className="text-muted-foreground mb-2">Thanks for applying for <span className="text-primary">{job.title}</span>.</p>
          <p className="text-muted-foreground text-sm">We'll review your application and get back to you soon.</p>
          <Button onClick={handleClose} className="mt-8">Close</Button>
        </div>
      ) : (
        <>
          <div className="mb-6 pb-6 border-b border-white/8">
            <p className="text-primary text-xs font-mono tracking-widest mb-2 uppercase">{job.department}</p>
            <h2 className="font-subheading text-2xl text-white mb-1">{job.title}</h2>
            <div className="flex gap-4 text-xs text-muted-foreground">
              <span className="flex items-center gap-1"><MapPin className="w-3 h-3" />{job.location}</span>
              <span className="flex items-center gap-1"><Clock className="w-3 h-3" />{job.type}</span>
            </div>
          </div>

          {submitError && (
            <div className="mb-4 p-3 bg-destructive/10 border border-destructive/20 text-destructive text-xs">
              {submitError}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="name">Full Name <span className="text-primary">*</span></Label>
                <Input id="name" placeholder="Priya Mehta" {...register("name")} className={errors.name ? "border-destructive" : ""} />
                {errors.name && <p className="text-destructive text-xs">{errors.name.message}</p>}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="email">Email Address <span className="text-primary">*</span></Label>
                <Input id="email" type="email" placeholder="priya@studio.in" {...register("email")} className={errors.email ? "border-destructive" : ""} />
                {errors.email && <p className="text-destructive text-xs">{errors.email.message}</p>}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="phone">Phone Number <span className="text-primary">*</span></Label>
                <Controller
                  name="phone"
                  control={control}
                  render={({ field }) => (
                    <PhoneInput
                      id="phone"
                      value={field.value}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      error={!!errors.phone}
                      placeholder="99876 54321"
                    />
                  )}
                />
                {errors.phone && <p className="text-destructive text-xs">{errors.phone.message}</p>}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="notice_period">Notice Period</Label>
                <Input id="notice_period" placeholder="e.g. 2 weeks, Immediate" {...register("notice_period")} />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="showreel_link">Showreel / Portfolio Link</Label>
              <Input id="showreel_link" type="url" placeholder="https://vimeo.com/yourwork" {...register("showreel_link")} className={errors.showreel_link ? "border-destructive" : ""} />
              {errors.showreel_link && <p className="text-destructive text-xs">{errors.showreel_link.message}</p>}
            </div>

            <div className="space-y-1.5">
              <Label>Resume / CV <span className="text-primary">*</span></Label>
              <label
                className="flex flex-col items-center justify-center w-full h-28 cursor-pointer transition-colors duration-200 hover:border-primary/50"
                style={{
                  border: resumeError ? "1px dashed rgba(239,68,68,0.6)" : "1px dashed rgba(255,255,255,0.15)",
                  background: "rgba(0,0,0,0.2)",
                }}
              >
                <input
                  type="file"
                  accept=".pdf,.doc,.docx"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0] ?? null;
                    if (file) {
                      if (file.size > 10 * 1024 * 1024) {
                        setResumeError("File is too large — maximum size is 10 MB");
                        setResumeFile(null);
                        e.target.value = "";
                        return;
                      }
                      setResumeError(null);
                    }
                    setResumeFile(file);
                  }}
                />
                {resumeFile ? (
                  <div className="text-center">
                    <CheckCircle2 className="w-6 h-6 text-primary mx-auto mb-1" />
                    <p className="text-sm text-white">{resumeFile.name}</p>
                    <p className="text-xs text-muted-foreground">{(resumeFile.size / 1024).toFixed(0)} KB</p>
                  </div>
                ) : (
                  <div className="text-center">
                    <Upload className={`w-6 h-6 mx-auto mb-1 ${resumeError ? "text-destructive" : "text-muted-foreground"}`} />
                    <p className="text-sm text-muted-foreground">Drop your resume or <span className="text-primary">browse</span></p>
                    <p className="text-xs text-muted-foreground/60 mt-0.5">PDF, DOC, DOCX — max 10MB</p>
                  </div>
                )}
              </label>
              {resumeError && <p className="text-destructive text-xs mt-1">{resumeError}</p>}
            </div>

            <Button type="submit" className="w-full mt-2" disabled={isSubmitting}>
              {isSubmitting ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Submitting...</> : "Submit Application"}
            </Button>
          </form>
        </>
      )}
    </>
  );

  /* ── Mobile: bottom sheet ── */
  if (isMobile) {
    const overlayAlpha = Math.max(0, 0.75 - dragOffset / 350);
    return (
      <div
        className="fixed inset-0"
        style={{ zIndex: 9999, background: `rgba(0,0,0,${overlayAlpha})`, transition: isDragging ? "none" : "background 0.32s" }}
        onClick={handleClose}
      >
        <div
          className="absolute inset-x-0 bottom-0 flex flex-col"
          style={{
            maxHeight: "92dvh",
            borderRadius: "20px 20px 0 0",
            transform: isVisible ? `translateY(${dragOffset}px)` : `translateY(100%)`,
            transition: isDragging ? "none" : "transform 0.32s cubic-bezier(0.32,0.72,0,1)",
            ...sheetStyle,
          }}
          onClick={(e) => e.stopPropagation()}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          {/* Drag handle — visual cue to swipe down */}
          <div className="flex justify-center pt-3 pb-1 flex-shrink-0 select-none touch-none">
            <div className="w-10 h-[5px] rounded-full bg-white/25" />
          </div>

          {/* Header row — close button */}
          <div className="flex items-center justify-between px-5 pt-2 pb-3 flex-shrink-0 border-b border-white/8">
            <span className="text-white/40 text-[10px] tracking-widest uppercase font-medium">Apply Now</span>
            <button
              onClick={handleClose}
              className="w-9 h-9 flex items-center justify-center rounded-full bg-white/10 active:bg-white/20 transition-colors"
            >
              <X className="w-5 h-5 text-white" />
            </button>
          </div>

          {/* Scrollable form — momentum scroll on iOS */}
          <div
            ref={scrollRef}
            className="overflow-y-auto flex-1 pb-safe"
            style={{ overscrollBehavior: "contain", WebkitOverflowScrolling: "touch" as any }}
          >
            <div className="p-5 pb-8">
              {formContent}
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* ── Desktop: centred dialog ── */
  return (
    <div
      className="fixed inset-0 flex items-center justify-center p-4"
      style={{ zIndex: 9999, background: "rgba(0,0,0,0.78)" }}
      onClick={handleClose}
    >
      <div
        className="w-full max-w-xl max-h-[90vh] overflow-y-auto relative rounded-2xl"
        style={{ background: "linear-gradient(145deg, rgba(255,255,255,0.12) 0%, rgba(255,255,255,0.07) 60%, rgba(160,185,255,0.04) 100%)", backdropFilter: "blur(28px) saturate(1.5)", WebkitBackdropFilter: "blur(28px) saturate(1.5)", border: "1px solid rgba(255,255,255,0.18)", boxShadow: "0 6px 24px rgba(0,0,0,0.55), 0 24px 64px rgba(0,0,0,0.50), inset 0 1px 0 rgba(255,255,255,0.24)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={handleClose}
          className="absolute top-4 right-4 text-muted-foreground hover:text-white transition-colors z-10"
        >
          <X className="w-5 h-5" />
        </button>
        <div className="p-6 sm:p-8">
          {formContent}
        </div>
      </div>
    </div>
  );
}

function JobCard({ job }: { job: JobOpening }) {
  const [expanded, setExpanded] = useState(false);
  const [applying, setApplying] = useState(false);

  return (
    <>
      {applying && <ApplyModal job={job} onClose={() => setApplying(false)} />}

      <div
        className="glass-card rounded-2xl group transition-all duration-500 overflow-hidden cursor-pointer"
        role="button"
        tabIndex={0}
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setExpanded(!expanded); } }}
      >
        <div className="p-6 sm:p-8 md:p-10">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
            <div className="flex-1 min-w-0">
              <p className="text-primary font-mono text-xs tracking-widest mb-3 uppercase">{job.department}</p>
              <h2 className="font-subheading text-[21px] sm:text-[27px] md:text-[33px] mb-4 group-hover:text-primary transition-colors duration-300 break-words">{job.title}</h2>
              <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
                <span className="flex items-center gap-1.5"><MapPin className="w-4 h-4 text-primary/70" />{job.location}</span>
                <span className="flex items-center gap-1.5"><Clock className="w-4 h-4 text-primary/70" />{job.type}</span>
                <span className="flex items-center gap-1.5"><Building2 className="w-4 h-4 text-primary/70" />{job.department}</span>
              </div>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0 items-center">
              <button
                onClick={(e) => { e.stopPropagation(); setExpanded(!expanded); }}
                className="group flex items-center gap-2 text-sm font-medium text-white/60 hover:text-white transition-all duration-300 px-5 py-2"
                style={{
                  borderRadius: "999px",
                  background: "rgba(255,255,255,0.04)",
                  border: "1px solid rgba(255,255,255,0.12)",
                  backdropFilter: "blur(8px)",
                  WebkitBackdropFilter: "blur(8px)",
                }}
                onMouseEnter={e => {
                  (e.currentTarget as HTMLButtonElement).style.background = "rgba(255,255,255,0.08)";
                  (e.currentTarget as HTMLButtonElement).style.borderColor = "rgba(255,255,255,0.22)";
                }}
                onMouseLeave={e => {
                  (e.currentTarget as HTMLButtonElement).style.background = "rgba(255,255,255,0.04)";
                  (e.currentTarget as HTMLButtonElement).style.borderColor = "rgba(255,255,255,0.12)";
                }}
              >
                {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                {expanded ? "Hide Details" : "View Details"}
              </button>
              <button
                onClick={(e) => { e.stopPropagation(); setApplying(true); }}
                className="text-sm font-semibold tracking-wide transition-all duration-300 active:scale-95"
                style={{
                  borderRadius: "999px",
                  background: "linear-gradient(135deg, #4ade80 0%, #22c55e 50%, #16a34a 100%)",
                  color: "#000",
                  padding: "8px 22px",
                  boxShadow: "0 0 18px rgba(74,222,128,0.25), 0 2px 8px rgba(0,0,0,0.4)",
                  border: "1px solid rgba(74,222,128,0.4)",
                  letterSpacing: "0.04em",
                }}
                onMouseEnter={e => {
                  (e.currentTarget as HTMLButtonElement).style.boxShadow = "0 0 28px rgba(74,222,128,0.45), 0 4px 16px rgba(0,0,0,0.4)";
                  (e.currentTarget as HTMLButtonElement).style.transform = "translateY(-1px)";
                }}
                onMouseLeave={e => {
                  (e.currentTarget as HTMLButtonElement).style.boxShadow = "0 0 18px rgba(74,222,128,0.25), 0 2px 8px rgba(0,0,0,0.4)";
                  (e.currentTarget as HTMLButtonElement).style.transform = "translateY(0)";
                }}
              >
                Apply Now
              </button>
            </div>
          </div>

          {expanded && (
            <div className="mt-8 pt-8 border-t border-white/8 space-y-6">
              <div>
                <h3 className="text-xs font-mono uppercase tracking-widest text-primary mb-3">About the Role</h3>
                <p className="text-muted-foreground leading-relaxed whitespace-pre-line">{job.description}</p>
              </div>
              {job.responsibilities && job.responsibilities.length > 0 && (
                <div>
                  <h3 className="text-xs font-mono uppercase tracking-widest text-primary mb-3">Roles & Responsibilities</h3>
                  <ul className="space-y-2">
                    {job.responsibilities.map((r, i) => (
                      <li key={i} className="flex items-start gap-2 text-muted-foreground text-sm">
                        <span className="text-primary mt-1 shrink-0">—</span>
                        {r}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {job.skills_required && job.skills_required.length > 0 && (
                <div>
                  <h3 className="text-xs font-mono uppercase tracking-widest text-primary mb-3">Skills Required</h3>
                  <ul className="space-y-2">
                    {job.skills_required.map((s, i) => (
                      <li key={i} className="flex items-start gap-2 text-muted-foreground text-sm">
                        <span className="text-primary mt-1 shrink-0">—</span>
                        {s}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <button
                onClick={(e) => { e.stopPropagation(); setApplying(true); }}
                className="mt-2 text-sm font-semibold tracking-wide transition-all duration-300 active:scale-95"
                style={{
                  borderRadius: "999px",
                  background: "linear-gradient(135deg, #4ade80 0%, #22c55e 50%, #16a34a 100%)",
                  color: "#000",
                  padding: "10px 28px",
                  boxShadow: "0 0 18px rgba(74,222,128,0.25), 0 2px 8px rgba(0,0,0,0.4)",
                  border: "1px solid rgba(74,222,128,0.4)",
                  letterSpacing: "0.04em",
                }}
                onMouseEnter={e => {
                  (e.currentTarget as HTMLButtonElement).style.boxShadow = "0 0 28px rgba(74,222,128,0.45), 0 4px 16px rgba(0,0,0,0.4)";
                  (e.currentTarget as HTMLButtonElement).style.transform = "translateY(-1px)";
                }}
                onMouseLeave={e => {
                  (e.currentTarget as HTMLButtonElement).style.boxShadow = "0 0 18px rgba(74,222,128,0.25), 0 2px 8px rgba(0,0,0,0.4)";
                  (e.currentTarget as HTMLButtonElement).style.transform = "translateY(0)";
                }}
              >
                Apply for This Role
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

export default function Careers() {
  useSEO({
    title: "Careers — Open Slate VFX",
    description: "Join the Open Slate VFX team. We're looking for talented VFX artists, compositors, and technologists to help us craft worlds from light.",
    ogTitle: "Join Open Slate VFX — Careers",
    ogDescription: "We're hiring! Explore open roles at Open Slate VFX studio in Pune, India and craft worlds from light with us.",
    canonicalPath: "/careers",
  });

  const { data: jobs, isLoading } = useJobs();
  const headingRef = useParallax<HTMLHeadingElement>(0.4);

  return (
    <div className="pt-20 md:pt-32 pb-12 md:pb-24 px-4 sm:px-8 max-w-7xl mx-auto">
      <div className="mb-10 md:mb-20 max-w-3xl">
        <h1 ref={headingRef} className="font-display text-5xl md:text-8xl mb-6 md:mb-8 leading-[1.05]">
          <TextReveal stagger={0.08}>JOIN </TextReveal>
          <TextReveal className="text-primary" delay={0.08} stagger={0.08}>THE TEAM</TextReveal>
        </h1>
        <p style={{ color: "#C5C5C5", fontFamily: "'Poppins', sans-serif", fontSize: "1rem", fontWeight: 400, lineHeight: "1.9", letterSpacing: "0.025em" }}>
          We don't hire roles. We recruit perspectives. If you're driven to redefine what's visually possible, we want to hear from you.
        </p>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-20">
          <Loader2 className="w-8 h-8 text-primary animate-spin" />
        </div>
      ) : jobs && jobs.length > 0 ? (
        <div className="space-y-5">
          {jobs.map((job) => (
            <JobCard key={job.id} job={job} />
          ))}
        </div>
      ) : (
        <div className="text-center py-24 rounded-2xl" style={{ background: "linear-gradient(145deg, rgba(255,255,255,0.10) 0%, rgba(160,185,255,0.04) 100%)", backdropFilter: "blur(22px) saturate(1.4)", WebkitBackdropFilter: "blur(22px) saturate(1.4)", border: "1px solid rgba(255,255,255,0.16)", boxShadow: "0 4px 16px rgba(0,0,0,0.50), 0 16px 48px rgba(0,0,0,0.36), inset 0 1px 0 rgba(255,255,255,0.20)" }}>
          <Briefcase className="w-16 h-16 text-muted-foreground/30 mx-auto mb-6" />
          <h2 className="font-display text-3xl mb-3 text-muted-foreground">No Open Positions</h2>
          <p className="font-editorial text-sm max-w-md mx-auto" style={{ color: "rgba(255,255,255,0.36)", lineHeight: "1.9", letterSpacing: "0.02em" }}>
            No open positions at the moment. But exceptional talent never goes unnoticed — send your resume to{" "}
            <a
              href={`mailto:${JOBS_EMAIL}?subject=Resume%20Submission`}
              className="text-primary hover:text-primary/80 transition-colors underline underline-offset-4 decoration-primary/40 hover:decoration-primary"
            >
              {JOBS_EMAIL}
            </a>{" "}
            and we'll reach out when the right role opens up.
          </p>
        </div>
      )}
    </div>
  );
}
