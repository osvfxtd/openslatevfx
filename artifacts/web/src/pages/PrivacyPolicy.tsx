import { useEffect, useRef } from "react";
import gsap from "gsap";
import { usePageTransition } from "@/components/PageTransition";
import { useSEO } from "@/hooks/useSEO";
import { CONTACT_EMAIL, COMPANY_URL, COMPANY_ADDRESS } from "@/lib/constants";

const SECTIONS = [
  {
    title: "1. Who We Are",
    body: `Open Slate VFX ("we", "our", "us") is a visual effects production company based in Pune, India. This Privacy Policy explains how we collect, use, and protect information when you visit our website at ${COMPANY_URL} (the "Site") or contact us through it.\n\nIf you have questions about this policy, contact us at: ${CONTACT_EMAIL}`,
  },
  {
    title: "2. Information We Collect",
    body: `We only collect information you voluntarily provide to us. This may include:\n\n• Contact form submissions: your name, email address, company name, and the message you send.\n• Career applications: your name, email, phone number, CV/portfolio links, and any other information you choose to include.\n• Technical data: IP address, browser type, device type, pages visited, and time spent — collected automatically via standard web server logs and analytics tools.\n\nWe do not collect sensitive personal data such as financial information, government IDs, or health data through this Site.`,
  },
  {
    title: "3. How We Use Your Information",
    body: `We use the information we collect to:\n\n• Respond to your enquiries, project briefs, or job applications.\n• Improve the performance, usability, and content of our Site.\n• Understand how visitors navigate our Site (aggregated, anonymised analytics).\n• Comply with applicable legal obligations.\n\nWe will never sell, rent, or trade your personal information to third parties for marketing purposes.`,
  },
  {
    title: "4. Legal Basis for Processing (GDPR)",
    body: `If you are located in the European Economic Area (EEA), we process your personal data under the following legal bases:\n\n• Legitimate interest — to respond to business enquiries and improve our Site.\n• Consent — where you have explicitly provided information through a form.\n• Legal obligation — where processing is required by law.\n\nYou may withdraw your consent at any time by contacting us at ${CONTACT_EMAIL}.`,
  },
  {
    title: "5. Cookies & Tracking",
    body: `Our Site may use essential cookies to ensure basic functionality. We may also use analytics tools (such as anonymised traffic analysis) to understand visitor behaviour in aggregate.\n\nWe do not use third-party advertising cookies or cross-site tracking technologies. You can control cookies through your browser settings. Disabling non-essential cookies will not affect your ability to use this Site.`,
  },
  {
    title: "6. Third-Party Services",
    body: `Our Site may embed content or link to third-party platforms including:\n\n• YouTube and Vimeo — for showreel and project video playback.\n• Instagram, LinkedIn, Facebook, YouTube — social media links.\n\nThese services operate under their own privacy policies. When you interact with embedded content, those platforms may collect data according to their own terms. We encourage you to review their privacy policies independently.`,
  },
  {
    title: "7. Data Sharing",
    body: `We do not share your personal data with third parties except:\n\n• Service providers who help us operate the Site (e.g., hosting, email delivery) — bound by confidentiality and data processing agreements.\n• Legal authorities, if required to comply with applicable law or protect our rights.\n\nAll service providers are instructed to handle your data securely and only for the purposes we specify.`,
  },
  {
    title: "8. Data Retention",
    body: `We retain personal data only for as long as necessary to fulfil the purpose for which it was collected or as required by law:\n\n• Contact form enquiries: up to 24 months from last interaction.\n• Job applications: up to 12 months if not progressed, or as long as relevant to an active hiring process.\n• Analytics data: aggregated and anonymised; no personal data is retained beyond 26 months.\n\nYou may request deletion of your data at any time (see Section 9).`,
  },
  {
    title: "9. Your Rights",
    body: `Depending on your jurisdiction, you may have the right to:\n\n• Access the personal data we hold about you.\n• Request correction of inaccurate data.\n• Request deletion ("right to be forgotten") of your personal data.\n• Restrict or object to our processing of your data.\n• Data portability — request your data in a machine-readable format.\n• Lodge a complaint with your local data protection authority.\n\nTo exercise any of these rights, email us at ${CONTACT_EMAIL}. We will respond within 30 days.`,
  },
  {
    title: "10. Data Security",
    body: `We take reasonable technical and organisational measures to protect your personal data from unauthorised access, loss, or disclosure. Our Site is served over HTTPS, and access to collected data is restricted to authorised personnel only.\n\nHowever, no method of transmission over the internet or electronic storage is 100% secure. We cannot guarantee absolute security, but we are committed to addressing any breach promptly and in accordance with applicable law.`,
  },
  {
    title: "11. Children's Privacy",
    body: `This Site is not directed at children under the age of 13. We do not knowingly collect personal data from children. If you believe we have inadvertently collected data from a child, please contact us immediately at ${CONTACT_EMAIL} and we will delete it.`,
  },
  {
    title: "12. Changes to This Policy",
    body: `We may update this Privacy Policy from time to time to reflect changes in our practices or applicable law. Any updates will be posted on this page with a revised effective date. We encourage you to review this page periodically. Your continued use of the Site after changes constitutes acceptance of the revised policy.`,
  },
  {
    title: "13. Contact & Complaints",
    body: `For any privacy-related questions, requests, or complaints:\n\nOpen Slate VFX\n${COMPANY_ADDRESS}\nEmail: ${CONTACT_EMAIL}\n\nIf you are not satisfied with our response, you have the right to contact the relevant data protection authority in your jurisdiction.`,
  },
];

export default function PrivacyPolicy() {
  useSEO({
    title: "Privacy Policy — Open Slate VFX",
    description: "Learn how Open Slate VFX collects, uses, and protects your personal information. Your privacy is important to us.",
    canonicalPath: "/privacy-policy",
  });

  const heroRef    = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const { navigateTo } = usePageTransition();

  useEffect(() => {
    const heroChildren = heroRef.current ? Array.from(heroRef.current.children) : [];
    const contentChildren = contentRef.current ? Array.from(contentRef.current.children) : [];
    if (!heroChildren.length && !contentChildren.length) return;

    const tl = gsap.timeline({ delay: 0.1 });
    if (heroChildren.length) {
      tl.from(heroChildren, { opacity: 0, y: 28, stagger: 0.1, duration: 0.75, ease: "power3.out", clearProps: "all" });
    }
    if (contentChildren.length) {
      tl.from(contentChildren, { opacity: 0, y: 20, stagger: 0.06, duration: 0.55, ease: "power2.out", clearProps: "all" }, "-=0.3");
    }
    return () => { tl.kill(); };
  }, []);

  return (
    <div className="min-h-screen pt-24 pb-20 px-6 sm:px-10 lg:px-16 max-w-4xl mx-auto">

      {/* Hero */}
      <div ref={heroRef} className="mb-14">
        <p
          className="text-[9px] tracking-[0.5em] uppercase mb-4"
          style={{ color: "rgba(74,222,128,0.6)", fontFamily: "'Poppins', sans-serif", fontWeight: 500 }}
        >
          Legal · Open Slate VFX
        </p>
        <h1
          className="font-display text-4xl sm:text-5xl md:text-7xl tracking-[0.1em] text-white mb-6"
          style={{ textShadow: "0 0 60px rgba(74,222,128,0.08)" }}
        >
          PRIVACY POLICY
        </h1>
        <div className="flex items-center gap-4">
          <div className="flex-1 h-px" style={{ background: "linear-gradient(90deg, rgba(74,222,128,0.4), transparent)" }} />
          <p className="font-sans text-[10px] tracking-[0.35em] uppercase text-white/30 shrink-0">
            Effective: May 2026
          </p>
        </div>
        <p className="mt-5 text-white/45 text-sm leading-relaxed max-w-2xl"
          style={{ fontFamily: "'Poppins', sans-serif", fontWeight: 300 }}>
          Your privacy matters to us. This policy describes what data we collect, why we collect it, and how we keep it safe. We do not sell your data — ever.
        </p>
      </div>

      {/* Sections */}
      <div ref={contentRef} className="flex flex-col gap-8">
        {SECTIONS.map((s) => (
          <div
            key={s.title}
            className="rounded-xl p-6 sm:p-8"
            style={{
              background: "rgba(255,255,255,0.025)",
              border: "1px solid rgba(255,255,255,0.07)",
            }}
          >
            <h2
              className="font-display text-lg sm:text-xl tracking-[0.1em] mb-4"
              style={{ color: "rgba(255,255,255,0.9)" }}
            >
              {s.title}
            </h2>
            <div className="w-8 h-px mb-4" style={{ background: "rgba(74,222,128,0.45)" }} />
            <p
              className="text-sm leading-[1.9] whitespace-pre-line"
              style={{
                fontFamily: "'Poppins', sans-serif",
                fontWeight: 300,
                color: "rgba(255,255,255,0.5)",
              }}
            >
              {s.body}
            </p>
          </div>
        ))}
      </div>

      {/* Footer nav */}
      <div className="mt-14 pt-8 border-t border-white/8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <p className="font-sans text-[9px] tracking-[0.4em] uppercase text-white/20">
          © {new Date().getFullYear()} Open Slate VFX
        </p>
        <div className="flex items-center gap-6">
          <button
            onClick={() => navigateTo("/terms-of-use")}
            className="font-sans text-[9px] tracking-[0.35em] uppercase transition-colors duration-200 hover:text-white"
            style={{ color: "rgba(74,222,128,0.55)" }}
          >
            Terms of Use →
          </button>
          <button
            onClick={() => navigateTo("/")}
            className="font-sans text-[9px] tracking-[0.35em] uppercase text-white/25 hover:text-white transition-colors duration-200"
          >
            Back to Home
          </button>
        </div>
      </div>
    </div>
  );
}
