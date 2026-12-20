"use client";

/* =============================================================
 * CART POP-UP  (round floating button, top-right)
 *
 * Appears as soon as something is in the rental cart and stays on
 * screen the whole time (even while scrolling or inside the gear
 * viewer).
 *
 *  - Round button with the item count badge.
 *  - Gently floats in place, with a soft red pulse ring.
 *  - After "Rent to cart" it wiggles and a small label slides out
 *    to its left: "✓ Sony FX3 added".
 *  - Click → the cart sidebar opens and this button hides.
 *    Close the sidebar → the button comes back.
 *
 * Rendered into <body> (portal) so nothing on the page can cover it.
 * ============================================================= */

import { AnimatePresence, motion } from "framer-motion";
import { Check, ShoppingBag } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useCart } from "@/context/CartContext";
import { useSound } from "@/components/fx/SoundProvider";

const FLASH_MS = 2600;

export default function CartPopup({ hidden = false }: { hidden?: boolean }) {
  const { totalItems, isCartOpen, setIsCartOpen, lastAdded } = useCart();
  const { playHoverSound, playShutterSound } = useSound();

  // "Added" label shows for a moment after each add
  const [expiredAt, setExpiredAt] = useState<number | null>(null);
  const flashing = !!lastAdded && expiredAt !== lastAdded.at;

  useEffect(() => {
    if (!lastAdded) return;
    const t = window.setTimeout(() => setExpiredAt(lastAdded.at), FLASH_MS);
    return () => window.clearTimeout(t);
  }, [lastAdded]);

  const visible = totalItems > 0 && !isCartOpen && !hidden;

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {visible && (
        <motion.div
          key="cart-popup"
          initial={{ opacity: 0, scale: 0.4, y: -20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.4, y: -20 }}
          transition={{ type: "spring", stiffness: 380, damping: 24 }}
          className="fixed right-4 top-[calc(4.5rem+env(safe-area-inset-top))] z-[220] flex items-center gap-3 md:right-8 md:top-28"
        >
          {/* "Sony FX3 added" label (slides out to the left) */}
          <AnimatePresence>
            {flashing && lastAdded && (
              <motion.span
                key={lastAdded.at}
                initial={{ opacity: 0, x: 24, scale: 0.9 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: 24, scale: 0.9 }}
                transition={{ type: "spring", stiffness: 320, damping: 26 }}
                className="pointer-events-none flex max-w-[60vw] items-center gap-1.5 rounded-full border border-white/15 bg-[#0d0d0d]/90 py-2 pl-3 pr-4 text-xs font-semibold text-white shadow-[0_10px_30px_-8px_rgba(0,0,0,0.9)] backdrop-blur-xl md:max-w-xs md:text-sm"
              >
                <Check size={14} strokeWidth={3} className="shrink-0 text-emerald-400" />
                <span className="truncate">{lastAdded.name}</span>
                <span className="shrink-0 text-white/50">added</span>
              </motion.span>
            )}
          </AnimatePresence>

          {/* Gentle float, always moving in place */}
          <motion.div
            animate={{ y: [0, -6, 0] }}
            transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut" }}
            className="relative"
          >
            <motion.button
              type="button"
              // Re-mounts on every add, so it wiggles each time
              key={lastAdded?.at ?? "idle"}
              initial={lastAdded ? { scale: 0.75, rotate: -14 } : false}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: "spring", stiffness: 520, damping: 11 }}
              whileHover={{ scale: 1.08 }}
              whileTap={{ scale: 0.92 }}
              onMouseEnter={playHoverSound}
              onClick={() => {
                playShutterSound();
                setIsCartOpen(true);
              }}
              aria-label={`Open rental cart, ${totalItems} item${totalItems === 1 ? "" : "s"}`}
              // Deep red like the logo: dark drop shadow + faint red glow (no pulsing light)
              className="relative flex h-14 w-14 items-center justify-center rounded-full border border-white/10 bg-[linear-gradient(145deg,#C8000E_0%,#A3000B_55%,#76000A_100%)] text-white shadow-[0_0_0_1px_rgba(255,255,255,0.08)_inset,0_4px_14px_rgba(0,0,0,0.85),0_0_22px_rgba(225,0,15,0.22)] md:h-16 md:w-16"
            >
              <ShoppingBag className="h-6 w-6 md:h-7 md:w-7" />

              {/* Count badge */}
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={totalItems}
                  initial={{ scale: 0, y: -6 }}
                  animate={{ scale: 1, y: 0 }}
                  exit={{ scale: 0, opacity: 0 }}
                  transition={{ type: "spring", stiffness: 600, damping: 20 }}
                  className="absolute -right-1 -top-1 flex h-6 min-w-6 items-center justify-center rounded-full border-2 border-[#131115] bg-white px-1.5 font-mono text-[11px] font-bold text-black"
                >
                  {totalItems > 99 ? "99+" : totalItems}
                </motion.span>
              </AnimatePresence>
            </motion.button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}