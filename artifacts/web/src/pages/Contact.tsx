import { useState, useEffect, useRef, useCallback } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ContactInputProjectType } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { PhoneInput } from "@/components/ui/phone-input";
import { Loader2, CheckCircle2 } from "lucide-react";
import { TextReveal } from "@/components/TextReveal";
import { useSEO } from "@/hooks/useSEO";
import { useParallax } from "@/hooks/useParallax";
import { CONTACT_EMAIL, API_BASE } from "@/lib/constants";

const contactSchema = z.object({
  name: z.string().min(2, "Name is required"),
  email: z.string().email("Invalid email address"),
  mobile: z.string().regex(/^\+\d{1,4}[\d\s\-]{4,15}$/, "Include country code, e.g. +91 9876543210"),
  company: z.string().optional(),
  project_type: z.nativeEnum(ContactInputProjectType).optional(),
  message: z.string().min(10, "Message must be at least 10 characters"),
});

type ContactFormValues = z.infer<typeof contactSchema>;

const PROJECT_TYPE_OPTIONS = [
  { value: ContactInputProjectType.film_tv, label: "Film & TV" },
  { value: ContactInputProjectType.web_series, label: "Web Series" },
  { value: ContactInputProjectType.advertising, label: "Advertising & Brand" },
  { value: ContactInputProjectType.unreal, label: "Unreal Previz & Post Viz" },
  { value: ContactInputProjectType.ai, label: "Generative AI" },
];

export default function Contact() {
  useSEO({
    title: "Contact — Open Slate VFX",
    description: "Get in touch with Open Slate VFX. Tell us about your project and let's create something extraordinary together.",
    ogTitle: "Contact Open Slate VFX",
    ogDescription: "Have a project in mind? Reach out to our team in Pune, India and let's create something extraordinary.",
    canonicalPath: "/contact",
  });

  const headingRef = useParallax<HTMLHeadingElement>(0.4);
  const [submitted, setSubmitted] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const formOpenedAt = useRef<number>(Date.now());

  const trapRef = useRef<HTMLInputElement>(null);

  const { register, handleSubmit, formState: { errors }, reset, control } = useForm<ContactFormValues>({
    resolver: zodResolver(contactSchema),
  });

  useEffect(() => {
    if (!submitted) formOpenedAt.current = Date.now();
  }, [submitted]);

  const onSubmit = useCallback(async (data: ContactFormValues) => {
    // Honeypot — silent discard if bot filled the hidden field
    if (trapRef.current?.value) { setSubmitted(true); reset(); return; }

    // Time check — bots submit in milliseconds, humans take seconds
    if (Date.now() - formOpenedAt.current < 3000) {
      await new Promise((r) => setTimeout(r, 3000 - (Date.now() - formOpenedAt.current)));
    }

    setIsPending(true);
    setErrorMessage(null);
    const controller = new AbortController();
    try {
      const res = await fetch(`${API_BASE}/api/contact`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        signal: controller.signal,
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.error ?? "Failed to send message. Please try again.");
      }
      setSubmitted(true);
      reset();
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setErrorMessage(err instanceof Error ? err.message : "Failed to send message. Please try again.");
    } finally {
      setIsPending(false);
    }
  }, [reset]);

  return (
    <div className="flex-1 flex flex-col justify-center px-4 sm:px-8 py-16 md:py-24">
      <div className="max-w-7xl mx-auto w-full grid grid-cols-1 lg:grid-cols-2 gap-8 md:gap-16">
        <div>
          <h1 ref={headingRef} className="font-display text-5xl md:text-8xl mb-6 md:mb-8 leading-[1.05]">
            <TextReveal stagger={0.08}>LET&apos;S</TextReveal>
            {" "}
            <TextReveal className="text-primary" delay={0.1} stagger={0.08}>TALK</TextReveal>
          </h1>
          <p className="mb-8 md:mb-12" style={{ color: "#C5C5C5", fontFamily: "'Poppins', sans-serif", fontSize: "1rem", fontWeight: 400, lineHeight: "1.9", letterSpacing: "0.025em" }}>
            Every frame begins with a conversation. Tell us about your vision — we'll talk scope, pipeline, and what it truly takes to make it extraordinary.
          </p>

          <div className="space-y-6 text-base text-muted-foreground">
            <div>
              <p className="text-white font-bold tracking-widest uppercase mb-1">Pune</p>
              <p style={{ whiteSpace: "pre-line", color: "#C5C5C5" }}>{"5th Floor, Lalani Quantum Building,\nBavdhan, Pune, Maharashtra 411021, India"}</p>
              <a
                href="https://maps.google.com/?q=Lalani+Quantum+Building,Bavdhan,Pune,Maharashtra+411021,India"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 mt-2 text-[13px] text-primary/80 hover:text-primary transition-colors duration-200"
                style={{ fontFamily: "'Poppins', sans-serif", fontWeight: 500, letterSpacing: "0.06em" }}
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z"/><circle cx="12" cy="9" r="2.5"/></svg>
                Get Directions
              </a>
            </div>
            <div>
              <p className="text-white font-bold tracking-widest uppercase mb-1">General Inquiries</p>
              <a href={`mailto:${CONTACT_EMAIL}`} className="text-primary hover:underline transition-all">{CONTACT_EMAIL}</a>
            </div>
          </div>
        </div>

        <div className="glass-card p-8 md:p-12 rounded-2xl">
          {submitted ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-16">
              <CheckCircle2 className="w-16 h-16 text-primary mb-6" />
              <h3 className="font-display text-3xl mb-4">MESSAGE RECEIVED</h3>
              <p className="font-editorial text-sm mb-8" style={{ color: "rgba(255,255,255,0.48)", lineHeight: "1.9", letterSpacing: "0.02em" }}>Your message is in good hands. Expect to hear from our production team shortly.</p>
              <Button onClick={() => setSubmitted(false)} variant="outline">Send Another</Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
              {/* Honeypot — completely hidden, never seen by real users */}
              <input
                ref={trapRef}
                type="text"
                name="_trap"
                tabIndex={-1}
                autoComplete="off"
                aria-hidden="true"
                style={{ position: "absolute", left: "-9999px", width: "1px", height: "1px", opacity: 0 }}
              />

              {errorMessage && (
                <div className="p-4 bg-destructive/10 border border-destructive/20 text-destructive text-sm font-bold">
                  {errorMessage}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <Label htmlFor="name">Full Name *</Label>
                  <Input id="name" {...register("name")} placeholder="Rohit Sharma" className={errors.name ? "border-destructive" : ""} />
                  {errors.name && <p role="alert" className="text-destructive text-xs">{errors.name.message}</p>}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email">Email Address *</Label>
                  <Input id="email" type="email" {...register("email")} placeholder="rohit@example.in" className={errors.email ? "border-destructive" : ""} />
                  {errors.email && <p role="alert" className="text-destructive text-xs">{errors.email.message}</p>}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <Label htmlFor="mobile">Mobile Number *</Label>
                  <Controller
                    name="mobile"
                    control={control}
                    render={({ field }) => (
                      <PhoneInput
                        id="mobile"
                        value={field.value}
                        onChange={field.onChange}
                        onBlur={field.onBlur}
                        error={!!errors.mobile}
                      />
                    )}
                  />
                  {errors.mobile && <p role="alert" className="text-destructive text-xs">{errors.mobile.message}</p>}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="company">Company</Label>
                  <Input id="company" {...register("company")} placeholder="Red Chillies / Dharma Productions" />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="project_type">Project Type</Label>
                <Select id="project_type" {...register("project_type")} options={PROJECT_TYPE_OPTIONS} />
              </div>

              <div className="space-y-2">
                <Label htmlFor="message">Project Details *</Label>
                <Textarea
                  id="message"
                  {...register("message")}
                  placeholder="e.g. Feature film VFX, 200+ shots, release in Q3 — tell us about your project scale, timeline, and requirements..."
                  className={errors.message ? "border-destructive min-h-[150px]" : "min-h-[150px]"}
                />
                {errors.message && <p role="alert" className="text-destructive text-xs">{errors.message.message}</p>}
              </div>

              <Button type="submit" disabled={isPending} className="w-full">
                {isPending ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Sending…
                  </span>
                ) : "Submit Inquiry"}
              </Button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
