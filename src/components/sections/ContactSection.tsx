"use client";

/* =============================================================
 * CONTACT — "Let's make something worth watching"
 *   Left:  studio hotline (phone / WhatsApp, email, location)
 *   Right: enquiry form. "Start a project" saves the message
 *          (admin panel → Inbox). The small phone / WhatsApp icons
 *          next to it also save it, then open the dialer / WhatsApp.
 * ============================================================= */

import { useState } from "react";
import { motion } from "framer-motion";
import { RevealDiv } from "@/components/ui/reveal";
import { Phone, Mail, MapPin, MessageSquare, Check, ArrowRight } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { useSound } from "@/components/fx/SoundProvider";
import { CALL_LINES, STUDIO_NAME, WHATSAPP_NUMBER } from "@/lib/contact-config";
import { sendMessage } from "@/lib/send-lead";
import WhatsAppIcon from "@/components/ui/whatsapp-icon";
import { PROJECT_TYPES } from "../../../shared/messages";

type ProjectType = (typeof PROJECT_TYPES)[number];

/** "+91 78518 06086", shown in the hotline */
const STUDIO_PHONE = CALL_LINES[0]?.display ?? "+91 78518 06086";
const WHATSAPP_HELLO = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(`Hi ${STUDIO_NAME}!`)}`;

export default function ContactSection() {
    const { cart, totalItems } = useCart();
  const { playHoverSound, playShutterSound } = useSound();

  const [formData, setFormData] = useState<{ name: string; email: string; phone: string; projectType: ProjectType; details: string }>({
    name: "",
    email: "",
    phone: "",
    projectType: "Music Video",
    details: "",
  });

  const [isSubmitted, setIsSubmitted] = useState(false);
  const [sentVia, setSentVia] = useState<"form" | "call" | "whatsapp">("form");

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const method = submitter?.value === "call" ? "call" : submitter?.value === "whatsapp" ? "whatsapp" : "form";
    playShutterSound();

    const name = formData.name.trim();
    const details = formData.details.trim();

    // 1. Save it for the studio (admin panel → Inbox), in the background
    void sendMessage({
      source: "project",
      name,
      email: formData.email.trim(),
      phone: formData.phone.trim() || undefined,
      projectType: formData.projectType,
      details: details || undefined,
      method,
      company: (e.currentTarget.elements.namedItem("company") as HTMLInputElement | null)?.value || undefined,
    });

    // 2. Open the phone dialer or WhatsApp with the details filled in
    if (method === "whatsapp") {
      const text =
        `Hi ${STUDIO_NAME}, I'm ${name}.\n` +
        `Project: ${formData.projectType}\n` +
        (details ? `${details}\n` : "") +
        `Email: ${formData.email.trim()}` +
        (formData.phone.trim() ? `\nPhone: ${formData.phone.trim()}` : "");
      window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
    } else if (method === "call" && CALL_LINES[0]) {
      // Only the phone icon opens the dialer; the main button just saves
      window.location.href = `tel:${CALL_LINES[0].tel}`;
    }

    setSentVia(method);
    setIsSubmitted(true);
    import("canvas-confetti")
      .then(({ default: confetti }) =>
        confetti({ particleCount: 90, spread: 75, origin: { y: 0.6 }, zIndex: 400, colors: ["#E1000F", "#FFFFFF", "#8B0000"] }),
      )
      .catch(() => {
        // Confetti is only decoration
      });
  };

  return (
    <section id="contact" className="relative py-10 sm:py-24 md:py-32 px-4 sm:px-8 lg:px-12 bg-grain text-white overflow-hidden">
      <div className="max-w-7xl mx-auto">
        {/* Cinematic Ending Headline */}
        <RevealDiv
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ type: "spring", stiffness: 90, damping: 25, mass: 0.8, restDelta: 0.001 }}
                    className="max-w-4xl mx-auto text-center mb-8 md:mb-20 space-y-3 md:space-y-6"
        >

          <h2 className="font-display text-[1.7rem] min-[400px]:text-[2.04rem] sm:text-7xl lg:text-8xl text-white leading-[0.9]">
            Let&apos;s make <br />
            something worth <br />
            <span className="serif-em">watching.</span>
          </h2>

          <p className="text-neutral-300 font-sans text-[13px] sm:text-lg max-w-xl mx-auto font-light leading-relaxed">
            Have a music video concept, EP visualizer, or camera rental inquiry? Connect with our studio team below.
          </p>
        </RevealDiv>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-12 items-start">
          {/* Studio Hotline Details (Enters from Left) */}
          <RevealDiv
            initial={{ opacity: 0, x: -80 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, margin: "-80px" }}
            transition={{ type: "spring", stiffness: 90, damping: 25, mass: 0.8, restDelta: 0.001 }}
                        className="lg:col-span-5 space-y-4 sm:space-y-8"
          >
            <div className="bg-gradient-to-br from-neutral-900 to-black p-4 sm:p-8 lg:p-10 rounded-2xl border border-neutral-800 shadow-[0_0_50px_rgba(220,38,38,0.1)] space-y-4 sm:space-y-8">
              <h3 className="font-display text-xl sm:text-3xl text-white">
                Studio <span className="serif-em">hotline</span>
              </h3>

              <div className="space-y-4 sm:space-y-6 font-sans">
                <div className="flex items-start gap-3 sm:gap-4">
                  <div className="p-2 sm:p-3 bg-white/5 rounded-full text-[#E1000F] shrink-0">
                    <Phone className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-neutral-400 text-[10px] sm:text-xs uppercase tracking-wider font-semibold block mb-0.5 sm:mb-1">PHONE / WHATSAPP</span>
                    <a
                      href={WHATSAPP_HELLO}
                      target="_blank"
                      rel="noreferrer"
                      className="text-white hover:text-[#E1000F] font-semibold transition-colors text-[13px] sm:text-base break-words"
                    >
                      {STUDIO_PHONE}
                    </a>
                  </div>
                </div>

                <div className="flex items-start gap-3 sm:gap-4">
                  <div className="p-2 sm:p-3 bg-white/5 rounded-full text-[#E1000F] shrink-0">
                    <Mail className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-neutral-400 text-[10px] sm:text-xs uppercase tracking-wider font-semibold block mb-0.5 sm:mb-1">EMAIL INQUIRIES</span>
                    <a
                      href="mailto:create@onsetproduction.com"
                      className="text-white hover:text-[#E1000F] font-semibold transition-colors text-[13px] sm:text-base break-words"
                    >
                      create@onsetproduction.com
                    </a>
                  </div>
                </div>

                <div className="flex items-start gap-3 sm:gap-4">
                  <div className="p-2 sm:p-3 bg-white/5 rounded-full text-[#E1000F] shrink-0">
                    <MapPin className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-neutral-400 text-[10px] sm:text-xs uppercase tracking-wider font-semibold block mb-0.5 sm:mb-1">LOCATION</span>
                    <p className="text-neutral-200 font-medium text-[13px] sm:text-sm tracking-wide">
                      UDAIPUR, RAJASTHAN
                    </p>
                  </div>
                </div>
              </div>

              <a
                href={WHATSAPP_HELLO}
                target="_blank"
                rel="noreferrer"
                onMouseEnter={playHoverSound}
                className="w-full py-3 sm:py-4 px-4 sm:px-6 rounded-full bg-emerald-950/40 hover:bg-emerald-900/50 border border-emerald-500/30 text-emerald-400 font-sans font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all"
              >
                <MessageSquare className="w-4 h-4" />
                <span>INSTANT WHATSAPP CHAT</span>
              </a>
            </div>

            {cart.length > 0 && (
              <div className="bg-gradient-to-br from-neutral-900 to-black p-4 sm:p-6 rounded-2xl border border-neutral-800 font-sans text-xs space-y-3">
                <div className="flex justify-between items-center text-[#E1000F] font-bold text-xs uppercase tracking-wider border-b border-white/10 pb-2">
                  <span>YOUR RENTAL CART</span>
                  <span>{totalItems} ITEM{totalItems === 1 ? "" : "S"}</span>
                </div>
                {cart.map((i) => (
                  <div key={i.id} className="flex justify-between text-neutral-200 text-sm font-medium">
                    <span>{i.name} × {i.quantity}</span>
                    <span className="text-neutral-400">
                      {i.unit === "hour" ? `${i.hours} hour${i.hours === 1 ? "" : "s"}` : `${i.days} day${i.days === 1 ? "" : "s"}`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </RevealDiv>

          {/* Minimal Production Inquiry Form (Enters from Right) */}
          <RevealDiv
            initial={{ opacity: 0, x: 80 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, margin: "-80px" }}
            transition={{ type: "spring", stiffness: 90, damping: 25, mass: 0.8, restDelta: 0.001 }}
                        className="lg:col-span-7 bg-gradient-to-br from-neutral-900 to-black p-4 sm:p-10 rounded-2xl border border-neutral-800"
          >
            {isSubmitted ? (
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ type: "spring", stiffness: 90, damping: 25, mass: 0.8, restDelta: 0.001 }}
                                className="py-8 sm:py-12 text-center space-y-5 sm:space-y-6"
              >
                <div className="w-16 h-16 rounded-full bg-[#E1000F] text-white mx-auto flex items-center justify-center">
                  <Check className="w-8 h-8 stroke-[3]" />
                </div>
                <h3 className="font-display text-3xl sm:text-4xl text-white">
                  ENQUIRY SENT
                </h3>
                <p className="text-neutral-300 font-sans text-sm max-w-md mx-auto font-light leading-relaxed">
                  {sentVia === "whatsapp"
                    ? "We've saved your enquiry and opened WhatsApp. Send the message there and our team will reply shortly."
                    : sentVia === "call"
                      ? `We've saved your enquiry. If the call didn't start, ring us on ${STUDIO_PHONE}.`
                      : "Our team has received your enquiry and will get back to you shortly."}
                </p>
                <button
                  onClick={() => setIsSubmitted(false)}
                  className="px-6 py-3 rounded-full bg-white/5 border border-white/10 text-neutral-300 hover:text-white font-sans font-semibold text-xs uppercase tracking-wider"
                >
                  SUBMIT ANOTHER INQUIRY
                </button>
              </motion.div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-6 font-sans text-sm">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
                  <div className="space-y-1 sm:space-y-2">
                    <label htmlFor="contact-name" className="block text-neutral-300 text-[10.5px] sm:text-xs uppercase tracking-wider font-semibold">
                      YOUR NAME / ARTIST NAME *
                    </label>
                    <input
                      id="contact-name"
                      type="text"
                      required
                      placeholder="e.g. Travis Scott / Management"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      className="w-full py-2 sm:py-3 bg-transparent border-b border-neutral-700 rounded-none text-white font-sans text-base sm:text-sm placeholder-neutral-500 focus:outline-none focus:border-[#E1000F] px-0 transition-colors"
                    />
                  </div>

                  <div className="space-y-1 sm:space-y-2">
                    <label htmlFor="contact-email" className="block text-neutral-300 text-[10.5px] sm:text-xs uppercase tracking-wider font-semibold">
                      EMAIL ADDRESS *
                    </label>
                    <input
                      id="contact-email"
                      type="email"
                      required
                      placeholder="artist@recordlabel.com"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      className="w-full py-2 sm:py-3 bg-transparent border-b border-neutral-700 rounded-none text-white font-sans text-base sm:text-sm placeholder-neutral-500 focus:outline-none focus:border-[#E1000F] px-0 transition-colors"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
                  <div className="space-y-1 sm:space-y-2">
                    <label htmlFor="contact-phone" className="block text-neutral-300 text-[10.5px] sm:text-xs uppercase tracking-wider font-semibold">
                      PHONE / WHATSAPP
                    </label>
                    <input
                      id="contact-phone"
                      type="tel"
                      placeholder="Your mobile number"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      className="w-full py-2 sm:py-3 bg-transparent border-b border-neutral-700 rounded-none text-white font-sans text-base sm:text-sm placeholder-neutral-500 focus:outline-none focus:border-[#E1000F] px-0 transition-colors"
                    />
                  </div>

                  <div className="space-y-1 sm:space-y-2">
                    <label htmlFor="contact-project-type" className="block text-neutral-300 text-[10.5px] sm:text-xs uppercase tracking-wider font-semibold">
                      PROJECT TYPE
                    </label>
                    <select
                      id="contact-project-type"
                      aria-label="Select production project type"
                      value={formData.projectType}
                      onChange={(e) => setFormData({ ...formData, projectType: e.target.value as ProjectType })}
                      className="w-full py-2 sm:py-3 bg-transparent border-b border-neutral-700 rounded-none text-white font-sans text-base sm:text-sm focus:outline-none focus:border-[#E1000F] px-0 transition-colors cursor-pointer"
                    >
                      <option value="Music Video" className="bg-neutral-900 text-white">Music Video Production</option>
                      <option value="EP Visualizer" className="bg-neutral-900 text-white">EP Visualizer Series</option>
                      <option value="Equipment Rental" className="bg-neutral-900 text-white">Equipment Rental Dispatch</option>
                      <option value="Full On-Set Crewing" className="bg-neutral-900 text-white">Full On-Set Crewing</option>
                      <option value="Commercial" className="bg-neutral-900 text-white">Commercial / Brand Shoot</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1 sm:space-y-2">
                  <label htmlFor="contact-details" className="block text-neutral-300 text-[10.5px] sm:text-xs uppercase tracking-wider font-semibold">
                    PROJECT VISION & DETAILS
                  </label>
                  <textarea
                    id="contact-details"
                    rows={3}
                    placeholder="Tell us about your song concept, target dates, location, or gear needs..."
                    value={formData.details}
                    onChange={(e) => setFormData({ ...formData, details: e.target.value })}
                    className="w-full py-2 sm:py-3 bg-transparent border-b border-neutral-700 rounded-none text-white font-sans text-base sm:text-sm placeholder-neutral-500 focus:outline-none focus:border-[#E1000F] px-0 transition-colors resize-none"
                  />
                </div>

                {/* Spam trap: hidden from people, bots fill it in */}
                <input type="text" name="company" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />

                <div className="flex items-center gap-2.5 sm:gap-3">
                  <button
                    type="submit"
                    name="method"
                    value="form"
                    onMouseEnter={playHoverSound}
                    className="flex-1 py-3 sm:py-4 px-6 sm:px-8 rounded-full bg-[#EDE6DA] hover:bg-[#F6F2EB] text-[#0B0A0A] font-sans font-bold text-xs uppercase tracking-wider sm:tracking-widest flex items-center justify-center gap-2 transition-all"
                  >
                    <span>START A PROJECT</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <IconSubmit kind="call" onHover={playHoverSound} />
                  <IconSubmit kind="whatsapp" onHover={playHoverSound} />
                </div>
              </form>
            )}
          </RevealDiv>
        </div>
      </div>
    </section>
  );
}
/* Small round phone / WhatsApp buttons next to the main button.
   They also submit the form (so the message is saved), then open the call / chat. */
export function IconSubmit({ kind, onHover }: { kind: "call" | "whatsapp"; onHover?: () => void }) {
  const isCall = kind === "call";
  return (
    <button
      type="submit"
      name="method"
      value={kind}
      onMouseEnter={onHover}
      aria-label={isCall ? "Save and call us" : "Save and WhatsApp us"}
      title={isCall ? "Call us" : "WhatsApp us"}
      className={`flex h-11 w-11 sm:h-[52px] sm:w-[52px] shrink-0 items-center justify-center rounded-full border transition-all duration-300 hover:-translate-y-0.5 ${
        isCall
          ? "border-[#E1000F]/40 bg-[#E1000F]/10 text-[#ff4d57] hover:border-[#E1000F] hover:bg-[#E1000F] hover:text-white"
          : "border-[#25D366]/35 bg-[#25D366]/10 text-[#5BE38C] hover:border-[#25D366] hover:bg-[#25D366] hover:text-[#0B0A0A]"
      }`}
    >
      {isCall ? <Phone className="h-[18px] w-[18px]" /> : <WhatsAppIcon className="h-[18px] w-[18px]" />}
    </button>
  );
}
