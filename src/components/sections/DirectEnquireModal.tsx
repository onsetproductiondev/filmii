"use client";

/* =============================================================
 * DIRECTLY ENQUIRE
 *
 * Opens from "Directly enquire" in the gear viewer. Shows the
 * studio's phone number(s); tapping one starts the call straight
 * away. No form, nothing is sent or stored.
 *
 *  - Phones: sheet that slides up from the bottom.
 *  - Desktop: small centred box (with "Copy number", since many
 *    computers can't place calls).
 * ============================================================= */

import { AnimatePresence, motion } from "framer-motion";
import { Check, Copy, Phone, X } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useSound } from "@/components/fx/SoundProvider";
import { CALL_LINES, type CallLine } from "@/lib/contact-config";
import { lockScroll } from "@/lib/scroll-lock";

export interface EnquireGear {
  name: string;
  family: string;
  image: string;
}

export default function DirectEnquireModal({ gear, onClose }: { gear: EnquireGear | null; onClose: () => void }) {
  // Rendered into <body> so it sits above the gear viewer AND the cart pop-up
  if (typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>{gear && <Sheet key="direct-enquire" gear={gear} onClose={onClose} />}</AnimatePresence>,
    document.body,
  );
}

function Sheet({ gear, onClose }: { gear: EnquireGear; onClose: () => void }) {
  const { playHoverSound, playShutterSound } = useSound();
  const firstRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    const unlock = lockScroll();
    firstRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation(); // close only this box, not the gear viewer behind it
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      unlock();
      window.removeEventListener("keydown", onKey, true);
    };
  }, [onClose]);

  return (
    <motion.div
      className="fixed inset-0 z-[250] flex items-end justify-center md:items-center md:p-8"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
    >
      <button type="button" aria-label="Close" onClick={onClose} className="absolute inset-0 bg-black/75 backdrop-blur-sm" />

      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={`Call about ${gear.name}`}
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        exit={{ y: "100%" }}
        transition={{ type: "spring", stiffness: 300, damping: 32 }}
        drag="y"
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.6 }}
        onDragEnd={(_, info) => {
          if (info.offset.y > 90 || info.velocity.y > 500) onClose();
        }}
        className="relative w-full overflow-hidden rounded-t-[26px] border border-white/10 bg-[linear-gradient(180deg,#160b0c,#131115)] px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-3 text-white shadow-[0_-20px_60px_rgba(0,0,0,0.8)] md:max-w-md md:rounded-[26px] md:p-7"
      >
        {/* Drag handle (phones) */}
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-white/30 md:hidden" />

        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-black/50 transition-colors hover:border-[#F8F3F3] hover:bg-[#F8F3F3] hover:text-[#09080A]"
        >
          <X size={16} />
        </button>

        {/* Gear */}
        <div className="flex items-center gap-4 pr-10">
          <span className="relative h-16 w-16 shrink-0 overflow-hidden rounded-2xl border border-white/10 bg-[radial-gradient(circle,rgba(229,9,20,0.135),#0A0A0A_70%)]">
            <Image src={gear.image} alt="" fill sizes="64px" className="object-contain p-1.5" />
          </span>
          <div className="min-w-0">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-[#E50914]">Directly enquire</p>
            <h3 className="truncate font-display text-3xl uppercase leading-none tracking-wide">{gear.name}</h3>
            <p className="mt-1 truncate text-xs text-neutral-400">{gear.family}</p>
          </div>
        </div>

        <p className="mt-5 text-sm font-light text-neutral-300">
          Talk to the studio now about dates, rates and availability.
        </p>

        {/* Numbers */}
        <div className="mt-4 space-y-2.5">
          {CALL_LINES.map((line, i) => (
            <CallRow
              key={line.tel}
              line={line}
              linkRef={i === 0 ? firstRef : undefined}
              onCall={playShutterSound}
              onHover={playHoverSound}
            />
          ))}
        </div>

        <p className="mt-4 text-center font-mono text-[10px] uppercase tracking-[0.18em] text-neutral-500">
          Tap a number to call
        </p>
      </motion.div>
    </motion.div>
  );
}

function CallRow({
  line,
  linkRef,
  onCall,
  onHover,
}: {
  line: CallLine;
  linkRef?: React.Ref<HTMLAnchorElement>;
  onCall: () => void;
  onHover: () => void;
}) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(line.display);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard blocked: the number is visible anyway
    }
  };

  return (
    <div className="flex items-stretch gap-2">
      <a
        ref={linkRef}
        href={`tel:${line.tel}`}
        onClick={onCall}
        onMouseEnter={onHover}
        className="group flex flex-1 items-center gap-3 rounded-2xl bg-[#E50914] px-4 py-3.5 transition-colors hover:bg-red-700"
      >
        <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15">
          <span className="absolute inset-0 animate-ping rounded-full bg-white/20" />
          <Phone size={17} className="relative" />
        </span>
        <span className="min-w-0">
          <span className="block font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/75">
            Call · {line.label}
          </span>
          <span className="block truncate text-lg font-semibold tracking-wide">{line.display}</span>
        </span>
      </a>

      {/* Copy (desktop only: phones just tap to call) */}
      <button
        type="button"
        onClick={copy}
        aria-label={`Copy ${line.display}`}
        className="hidden w-14 shrink-0 items-center justify-center rounded-2xl border border-white/15 text-white/80 transition-colors hover:border-white hover:text-white md:flex"
      >
        {copied ? <Check size={17} className="text-emerald-400" /> : <Copy size={17} />}
      </button>
    </div>
  );
}