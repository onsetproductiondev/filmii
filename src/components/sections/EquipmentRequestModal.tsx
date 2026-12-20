"use client";

/* =============================================================
 * "Request equipment" popup (Equipment section).
 * CALL or WHATSAPP first saves the request (admin panel → Inbox),
 * then opens the dialer / WhatsApp with the details filled in.
 * ============================================================= */

import { useEffect, useState } from "react";
import { lockScroll } from "@/lib/scroll-lock";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Phone, X } from "lucide-react";
import { useSound } from "@/components/fx/SoundProvider";
import { CALL_LINES, STUDIO_NAME, WHATSAPP_NUMBER } from "@/lib/contact-config";
import { sendMessage } from "@/lib/send-lead";
import WhatsAppIcon from "@/components/ui/whatsapp-icon";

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
  const [sentVia, setSentVia] = useState<"call" | "whatsapp">("whatsapp");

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
    const method = submitter?.value === "call" ? "call" : "whatsapp";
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
    } else if (CALL_LINES[0]) {
      window.location.href = `tel:${CALL_LINES[0].tel}`;
    }

    setSentVia(method);
    setIsSubmitted(true);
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
                : `We've saved your request. If the call didn't start, ring us on ${CALL_LINES[0]?.display ?? ""}.`}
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

            <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
              <button
                type="submit"
                name="method"
                value="call"
                onMouseEnter={playHoverSound}
                className="group relative flex items-center justify-center gap-2.5 overflow-hidden rounded-2xl bg-gradient-to-b from-[#F0151F] to-[#B8000C] px-4 py-3.5 sm:py-4 font-mono text-[11px] sm:text-[11.5px] font-bold uppercase tracking-[0.12em] sm:tracking-[0.14em] text-white shadow-[0_10px_30px_-8px_rgba(225,0,15,0.65),inset_0_1px_0_rgba(255,255,255,0.25)] transition-all duration-300 hover:-translate-y-0.5 active:translate-y-0"
              >
                <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
                <Phone className="relative h-4 w-4" />
                <span className="relative">Call to book</span>
              </button>
              <button
                type="submit"
                name="method"
                value="whatsapp"
                onMouseEnter={playHoverSound}
                className="flex items-center justify-center gap-2.5 rounded-2xl border border-[#25D366]/30 bg-[#25D366]/[0.08] px-4 py-3.5 sm:py-4 font-mono text-[11px] sm:text-[11.5px] font-bold uppercase tracking-[0.12em] sm:tracking-[0.14em] text-[#5BE38C] transition-all duration-300 hover:-translate-y-0.5 hover:border-[#25D366] hover:bg-[#25D366] hover:text-[#0B0A0A] active:translate-y-0"
              >
                <WhatsAppIcon />
                WhatsApp
              </button>
            </div>
          </form>
        )}
      </motion.div>
    </div>
  );
}