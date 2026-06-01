import { useEffect, useRef } from "react";
import gsap from "gsap";
import { usePageTransition } from "@/components/PageTransition";
import { useSEO } from "@/hooks/useSEO";
import { CONTACT_EMAIL, COMPANY_URL, COMPANY_ADDRESS } from "@/lib/constants";

const SECTIONS = [
  {
    title: "1. Acceptance of Terms",
    body: `By accessing or using the Open Slate VFX website (the "Site"), you agree to be bound by these Terms of Use. If you do not agree to these terms, please do not use this Site. These terms apply to all visitors, users, and others who access or use the Site.`,
  },
  {
    title: "2. Use of the Site",
    body: `This Site is provided solely for informational and portfolio purposes. You may browse, view, and share content for personal, non-commercial use. You agree not to:\n• Copy, reproduce, or redistribute any content without prior written consent from Open Slate VFX.\n• Use automated tools, scrapers, or bots to access or index the Site.\n• Attempt to gain unauthorised access to any part of the Site or its underlying infrastructure.\n• Use the Site in any way that is unlawful, harmful, or that could damage, disable, overburden, or impair the Site.`,
  },
  {
    title: "3. Intellectual Property",
    body: `All content on this Site — including but not limited to text, graphics, logos, images, video clips, showreel footage, project stills, and design elements — is the exclusive property of Open Slate VFX or its respective rights holders and is protected under applicable copyright, trademark, and intellectual property laws.\n\nClient brand names, logos, and project references are used for portfolio identification purposes only and remain the property of their respective owners. Use of client names does not imply endorsement.`,
  },
  {
    title: "4. Portfolio & Client Content",
    body: `Project showcases and showreel materials are published with the consent of relevant clients or as permitted under standard industry portfolio agreements. If you are a rights holder and have concerns regarding any content displayed, please contact us at ${CONTACT_EMAIL} and we will address your concern promptly.`,
  },
  {
    title: "5. Contact Form & Communications",
    body: `When you submit an enquiry through our contact form, you consent to Open Slate VFX collecting and using that information to respond to your enquiry. We will not use your contact details for unsolicited marketing without your explicit consent. All communications are handled in accordance with our Privacy Policy.`,
  },
  {
    title: "6. Third-Party Links",
    body: `The Site may contain links to third-party websites such as Vimeo, YouTube, Instagram, or LinkedIn for reference and social purposes. Open Slate VFX has no control over the content, privacy practices, or availability of these external sites and accepts no responsibility for them. Accessing third-party links is at your own risk.`,
  },
  {
    title: "7. Disclaimer of Warranties",
    body: `The Site and its content are provided on an "as is" and "as available" basis without warranties of any kind, either express or implied. Open Slate VFX does not warrant that the Site will be uninterrupted, error-free, or free of viruses or other harmful components. We reserve the right to modify or discontinue any part of the Site at any time without notice.`,
  },
  {
    title: "8. Limitation of Liability",
    body: `To the fullest extent permitted by applicable law, Open Slate VFX shall not be liable for any indirect, incidental, special, consequential, or punitive damages arising from your use of, or inability to use, this Site or its content — even if advised of the possibility of such damages.`,
  },
  {
    title: "9. Governing Law",
    body: `These Terms of Use shall be governed by and construed in accordance with the laws of India. Any disputes arising from these terms or your use of the Site shall be subject to the exclusive jurisdiction of the courts located in Pune, Maharashtra, India.`,
  },
  {
    title: "10. Changes to These Terms",
    body: `We reserve the right to update or modify these Terms of Use at any time. Changes will be effective immediately upon posting to this page with a revised effective date. Your continued use of the Site after any changes constitutes your acceptance of the updated terms. We encourage you to review this page periodically.`,
  },
  {
    title: "11. Contact Us",
    body: `If you have any questions about these Terms of Use, please reach out to us:\n\nOpen Slate VFX\n${COMPANY_ADDRESS}\nEmail: ${CONTACT_EMAIL}`,
  },
];

export default function TermsOfUse() {
  useSEO({
    title: "Terms of Use — Open Slate VFX",
    description: "Read the Terms of Use for the Open Slate VFX website. Understand your rights and responsibilities when using our services.",
    canonicalPath: "/terms-of-use",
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
          TERMS OF USE
        </h1>
        <div className="flex items-center gap-4">
          <div className="flex-1 h-px" style={{ background: "linear-gradient(90deg, rgba(74,222,128,0.4), transparent)" }} />
          <p className="font-sans text-[10px] tracking-[0.35em] uppercase text-white/30 shrink-0">
            Effective: May 2026
          </p>
        </div>
        <p className="mt-5 text-white/45 text-sm leading-relaxed max-w-2xl"
          style={{ fontFamily: "'Poppins', sans-serif", fontWeight: 300 }}>
          Please read these terms carefully before using our website. By accessing {COMPANY_URL} you confirm that you have read, understood, and agree to be bound by these terms.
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
              className="font-display text-lg sm:text-xl tracking-[0.1em] text-white mb-4"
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
            onClick={() => navigateTo("/privacy-policy")}
            className="font-sans text-[9px] tracking-[0.35em] uppercase transition-colors duration-200 hover:text-white"
            style={{ color: "rgba(74,222,128,0.55)" }}
          >
            Privacy Policy →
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
