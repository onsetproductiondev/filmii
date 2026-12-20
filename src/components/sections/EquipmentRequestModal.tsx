"use client";

/* =============================================================
 * "Request equipment" popup (Equipment section).
 * "Send request" saves it (admin panel → Inbox). The small phone /
 * WhatsApp icons next to it also save it, then open the call / chat.
 * ============================================================= */

import { useEffect, useState } from "react";
import { lockScroll } from "@/lib/scroll-lock";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Send, X } from "lucide-react";
import { useSound } from "@/components/fx/SoundProvider";
import { CALL_LINES, STUDIO_NAME, WHATSAPP_NUMBER } from "@/lib/contact-config";
import { sendMessage } from "@/lib/send-lead";
import { IconSubmit } from "@/components/sections/ContactSection";

interface EquipmentRequestModalProps {
  open: boolean;
  kit: string | null; // e.g. "CAMERAS" – pre-fills the "gear needed" field
  onClose: () => void;
}

const fieldClass =
  "w-full py-3 bg-transparent border-b border-neutral-700 rounded-none text-white font-sans text-sm placeholder-neutral-500 focus:outline-none focus:border-[#E1000F] px-0 transition-colors";
const labelClass = "block text-neutral-300 text-xs uppercase tracking-wider font-semibold";

export default function EquipmentRequestModal({ open, kit, onClose }: EquipmentRequestModalProps) {
  // The dialog only exists while open, so its form starts fresh (and pre-filled) every time
  return <AnimatePresence>{open && <RequestDialog kit={kit} onClose={onClose} />}</AnimatePresence>;
}

function RequestDialog({ kit, onClose }: { kit: string | null; onClose: () => void }) {
  const { playHoverSound, playShutterSound } = useSound();
  const [form, setForm] = useState({ name: "", phone: "", email: "", gear: kit ?? "", dates: "", details: "" });
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [sentVia, setSentVia] = useState<"form" | "call" | "whatsapp">("form");

  // Lock page scroll while open + close on Escape
  useEffect(() => {
    const unlock = lockScroll();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      unlock();
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const method = submitter?.value === "call" ? "call" : submitter?.value === "whatsapp" ? "whatsapp" : "form";
    playShutterSound();

    const f = {
      name: form.name.trim(),
      phone: form.phone.trim(),
      email: form.email.trim(),
      gear: form.gear.trim(),
      dates: form.dates.trim(),
      details: form.details.trim(),
    };

    // 1. Save it for the studio (admin panel → Inbox), in the background
    void sendMessage({
      source: "equipment",
      name: f.name,
      email: f.email,
      phone: f.phone,
      gear: f.gear || undefined,
      dates: f.dates || undefined,
      details: f.details || undefined,
      method,
      company: (e.currentTarget.elements.namedItem("company") as HTMLInputElement | null)?.value || undefined,
    });

    // 2. Open the phone dialer or WhatsApp with the details filled in
    if (method === "whatsapp") {
      const text =
        `Hi ${STUDIO_NAME}, I'd like to rent equipment.\n` +
        (f.gear ? `Gear: ${f.gear}\n` : "") +
        (f.dates ? `Dates: ${f.dates}\n` : "") +
        (f.details ? `${f.details}\n` : "") +
        `\nName: ${f.name}\nPhone: ${f.phone}\nEmail: ${f.email}`;
      window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
    } else if (method === "call" && CALL_LINES[0]) {
      // Only the phone icon opens the dialer; the main button just saves
      window.location.href = `tel:${CALL_LINES[0].tel}`;
    }

    setSentVia(method);
    setIsSubmitted(true);
    // Red + white confetti, above the popup
    import("canvas-confetti")
      .then(({ default: confetti }) =>
        confetti({ particleCount: 90, spread: 75, origin: { y: 0.55 }, zIndex: 400, colors: ["#E1000F", "#FFFFFF", "#8B0000"] }),
      )
      .catch(() => {
        // Confetti is only decoration
      });
  };

  return (
    <div
      className="fixed inset-0 z-[110] flex items-end md:items-center justify-center md:p-8"
      role="dialog"
      aria-modal="true"
      aria-label="Equipment request form"
    >
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.3 }}
        onClick={onClose}
        className="absolute inset-0 bg-black/70 backdrop-blur-md"
      />

      <motion.div
        initial={{ opacity: 0, y: 40, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 40, scale: 0.96 }}
        transition={{ type: "spring", stiffness: 260, damping: 30, mass: 0.9 }}
        className="relative z-10 w-full md:max-w-xl max-h-[92dvh] overflow-y-auto overscroll-contain bg-[#131115] border border-white/10 rounded-t-3xl md:rounded-2xl p-5 sm:p-8 pb-[calc(1.25rem+env(safe-area-inset-bottom))]"
      >
        <button
          type="button"
          onClick={() => {
            playHoverSound();
            onClose();
          }}
          aria-label="Close"
          className="absolute top-4 right-4 w-9 h-9 flex items-center justify-center rounded-full bg-black/60 border border-white/15 text-white hover:text-[#E1000F] hover:border-[#E1000F]/50 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        {isSubmitted ? (
          <div className="py-10 text-center space-y-5">
            <div className="w-16 h-16 rounded-full bg-[#E1000F] text-white mx-auto flex items-center justify-center">
              <Check className="w-8 h-8 stroke-[3]" />
            </div>
            <h3 className="font-display text-3xl text-white">REQUEST SENT</h3>
            <p className="text-neutral-300 font-sans text-sm max-w-sm mx-auto font-light leading-relaxed">
              {sentVia === "whatsapp"
                ? "We've saved your request and opened WhatsApp. Send the message there and we'll reply with availability and rates."
                : sentVia === "call"
                  ? `We've saved your request. If the call didn't start, ring us on ${CALL_LINES[0]?.display ?? ""}.`
                  : "Thanks! Our team will get back to you shortly with availability and rental rates."}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-3 rounded-full bg-white/5 border border-white/10 text-neutral-300 hover:text-white font-sans font-semibold text-xs uppercase tracking-wider"
            >
              CLOSE
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5 font-sans text-sm">
            <div className="pr-10">
              <span className="text-[11px] font-mono text-[#E1000F] uppercase tracking-[0.12em] sm:tracking-[0.2em] font-semibold block mb-1">
                EQUIPMENT / REQUEST
              </span>
              <h3 className="font-display text-2xl sm:text-4xl text-white leading-none">
                REQUEST EQUIPMENT
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="space-y-1">
                <label htmlFor="eq-name" className={labelClass}>YOUR NAME *</label>
                <input id="eq-name" required type="text" placeholder="Your name" value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })} className={fieldClass} />
              </div>
              <div className="space-y-1">
                <label htmlFor="eq-phone" className={labelClass}>PHONE / WHATSAPP *</label>
                <input id="eq-phone" required type="tel" placeholder="Your mobile number" value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })} className={fieldClass} />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="eq-email" className={labelClass}>EMAIL ADDRESS *</label>
              <input id="eq-email" required type="email" placeholder="you@example.com" value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })} className={fieldClass} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="space-y-1">
                <label htmlFor="eq-gear" className={labelClass}>GEAR NEEDED</label>
                <input id="eq-gear" type="text" placeholder="e.g. ARRI Alexa Mini LF + Cooke S4" value={form.gear}
                  onChange={(e) => setForm({ ...form, gear: e.target.value })} className={fieldClass} />
              </div>
              <div className="space-y-1">
                <label htmlFor="eq-dates" className={labelClass}>RENTAL DATES</label>
                <input id="eq-dates" type="text" placeholder="e.g. 12 – 15 Dec" value={form.dates}
                  onChange={(e) => setForm({ ...form, dates: e.target.value })} className={fieldClass} />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="eq-details" className={labelClass}>PROJECT DETAILS</label>
              <textarea id="eq-details" rows={3} placeholder="Tell us what you're shooting, location, crew size..."
                value={form.details} onChange={(e) => setForm({ ...form, details: e.target.value })}
                className={`${fieldClass} resize-none`} />
            </div>

            {/* Spam trap: hidden from people, bots fill it in */}
            <input type="text" name="company" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />

            <div className="flex items-center gap-2.5 sm:gap-3">
              <button
                type="submit"
                name="method"
                value="form"
                onMouseEnter={playHoverSound}
                className="flex-1 py-3.5 sm:py-4 px-5 sm:px-8 rounded-full bg-[#EDE6DA] hover:bg-[#F6F2EB] text-[#0B0A0A] font-mono text-[11px] sm:text-[13px] font-bold uppercase tracking-wider sm:tracking-widest flex items-center justify-center gap-2 transition-colors"
              >
                <span>SEND REQUEST</span>
                <Send className="w-4 h-4" />
              </button>
              <IconSubmit kind="call" onHover={playHoverSound} />
              <IconSubmit kind="whatsapp" onHover={playHoverSound} />
            </div>
          </form>
        )}
      </motion.div>
    </div>
  );
}