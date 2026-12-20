"use client";

/* =============================================================
 * NAVBAR  (thinkcompany.com style)
 *
 *  - Fixed bar with NO background: big stacked logo on the left,
 *    sound + cart + a red round burger button on the right
 *    (burger on desktop AND mobile).
 *  - Phones: once you scroll down, only the sound + burger buttons
 *    stay; the logo and cart come back at the top of the page.
 *  - Burger opens a full-screen menu that slides up from the
 *    bottom, with our links in big type. Esc / X closes it.
 * ============================================================= */

import { useEffect, useState } from "react";
import { useSound } from "@/components/fx/SoundProvider";
import { useCart } from "@/context/CartContext";
import { lockScroll } from "@/lib/scroll-lock";
import { motion, AnimatePresence } from "framer-motion";
import { Volume2, VolumeX, ShoppingBag, X } from "lucide-react";

interface NavbarProps {
  hidden?: boolean;
}

const NAV_LINKS = [
  { label: "Work", href: "#work" },
  // { label: "Services", href: "#services" },
  { label: "Equipment", href: "#equipment" },
  { label: "About", href: "#about" },
  { label: "Contact", href: "#contact" },
];

const EASE: [number, number, number, number] = [0.76, 0, 0.24, 1];

/* ---------- Big stacked logo (like "Think / Company") ---------- */
// Heavy "bold shadow" look: a thin outline in the same colour thickens the letters,
// a tight dark drop + a soft dark halo lift them off any background,
// and PRODUCTION gets a faint red glow.
const LOGO_SHADOW = "0 2px 0 rgba(0,0,0,0.45), 0 4px 14px rgba(0,0,0,0.85), 0 0 34px rgba(0,0,0,0.6)";

function Logo() {
  return (
    <span className="font-logo block uppercase leading-[0.88] text-white">
      <span
        className="block text-[1.75rem] sm:text-[2.1rem] lg:text-[2.45rem]"
        style={{ textShadow: LOGO_SHADOW, WebkitTextStroke: "0.6px currentColor" }}
      >
        Onset
      </span>
      <span
        className="block text-[1.75rem] text-[#E1000F] sm:text-[2.1rem] lg:text-[2.45rem]"
        style={{
          textShadow: `${LOGO_SHADOW}, 0 0 22px rgba(225,0,15,0.35)`,
          WebkitTextStroke: "0.6px currentColor",
        }}
      >
        Production
      </span>
    </span>
  );
}

export default function Navbar({ hidden = false }: NavbarProps) {
  const { soundEnabled, toggleSound, playHoverSound, playBeepSound } = useSound();
  const { isCartOpen, setIsCartOpen, totalItems } = useCart();
  const [menuOpen, setMenuOpen] = useState(false);
  const isOpen = menuOpen && !hidden;
  // Scrolled away from the top? (phones then hide the logo + cart)
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Phones only (< 768px), while scrolled:
  //  - logo fades out (it's on the left, so nothing shifts)
  //  - cart is removed completely, so the burger moves right next to the sound button
  const mobileHide = `transition-opacity duration-300 ${
    scrolled ? "max-md:pointer-events-none max-md:opacity-0" : "opacity-100"
  }`;
  const mobileRemove = scrolled ? "max-md:hidden" : "";

  // Lock page scroll + close on Esc while the menu is open
  useEffect(() => {
    if (!isOpen) return;
    const unlock = lockScroll();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      unlock();
      window.removeEventListener("keydown", onKey);
    };
  }, [isOpen]);

  // Close the menu, then scroll to the section
  const goTo = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    e.preventDefault();
    setMenuOpen(false);
    window.setTimeout(() => {
      document.querySelector(href)?.scrollIntoView({ behavior: "smooth" });
      history.replaceState(null, "", href);
    }, 80);
  };

  return (
    <>
      {/* ---------- BAR (no background) ---------- */}
      <header
        data-site-nav
        aria-hidden={hidden}
        className={`fixed left-0 right-0 top-0 z-50 border-0 bg-transparent shadow-none transition-[transform,opacity] duration-[400ms] ease-in-out ${
          hidden ? "pointer-events-none -translate-y-full opacity-0" : "translate-y-0 opacity-100"
        }`}
      >
        <div className="flex items-start justify-between px-5 pt-5 sm:px-10 sm:pt-8 lg:px-[60px] lg:pt-11">
          <a
            href="#"
            onMouseEnter={playHoverSound}
            aria-label="Onset Production home"
            className={`drop-shadow-[0_2px_10px_rgba(0,0,0,0.5)] ${mobileHide}`}
          >
            <Logo />
          </a>

          <div className="flex items-center gap-1 sm:gap-3">
            {/* Sound effects on / off */}
            <button
              onClick={() => {
                toggleSound();
                playBeepSound();
              }}
              className="cursor-pointer p-2 text-neutral-300 transition-colors hover:text-white"
              title={soundEnabled ? "Mute On-Set Audio" : "Enable Audio"}
              aria-label={soundEnabled ? "Mute sound effects" : "Enable sound effects"}
            >
              {soundEnabled ? <Volume2 className="h-5 w-5 text-[#E1000F]" /> : <VolumeX className="h-5 w-5" />}
            </button>

            {/* Rental cart (removed on phones while scrolled, so no gap is left) */}
            <button
              onClick={() => {
                playHoverSound();
                setIsCartOpen(!isCartOpen);
              }}
              className={`relative cursor-pointer p-2 text-neutral-300 transition-colors hover:text-white ${mobileRemove}`}
              title="Rental Cart"
              aria-label={`Open rental cart with ${totalItems} items`}
            >
              <ShoppingBag className="h-5 w-5" />
              {totalItems > 0 && (
                <span className="absolute -right-1 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#E1000F] font-mono text-[11px] font-bold text-white">
                  {totalItems}
                </span>
              )}
            </button>

            {/* Burger (desktop + mobile): bright red gradient, white lines, red glow */}
            <button
              onClick={() => {
                playHoverSound();
                setMenuOpen(true);
              }}
              onMouseEnter={playHoverSound}
              className="group ml-1 flex h-12 w-12 cursor-pointer flex-col items-center justify-center gap-[5px] rounded-full bg-[linear-gradient(145deg,#C8000E_0%,#A3000B_55%,#76000A_100%)] shadow-[0_0_0_1px_rgba(255,255,255,0.08)_inset,0_4px_14px_rgba(0,0,0,0.85),0_0_22px_rgba(225,0,15,0.22)] transition-all duration-300 hover:scale-105 hover:bg-[linear-gradient(145deg,#D6000F_0%,#B0000C_55%,#82000B_100%)] hover:shadow-[0_0_0_1px_rgba(255,255,255,0.12)_inset,0_6px_18px_rgba(0,0,0,0.9),0_0_26px_rgba(225,0,15,0.3)] sm:ml-3 sm:h-[66px] sm:w-[66px] sm:gap-[6px]"
              aria-label="Open menu"
              aria-expanded={isOpen}
            >
              <span className="block h-[2px] w-5 bg-white transition-all group-hover:w-6 sm:w-6" />
              <span className="block h-[2px] w-5 bg-white sm:w-6" />
              <span className="block h-[2px] w-5 bg-white transition-all group-hover:w-4 sm:w-6" />
            </button>
          </div>
        </div>
      </header>

      {/* ---------- FULL-SCREEN MENU (slides up from the bottom) ---------- */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            key="menu"
            role="dialog"
            aria-modal="true"
            aria-label="Site menu"
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ duration: 0.8, ease: EASE }}
            className="fixed inset-0 z-[90] flex h-[100dvh] flex-col overflow-hidden bg-[#0B0A0A]"
          >
            {/* Background: the site's noise texture only */}
            <div aria-hidden className="bg-grain pointer-events-none absolute inset-0" />

            {/* Top row: logo + close */}
            <div className="relative z-10 flex shrink-0 items-start justify-between px-5 pt-5 sm:px-10 sm:pt-8 lg:px-[60px] lg:pt-11">
              <a href="#" onClick={(e) => goTo(e, "#home")} aria-label="Onset Production home">
                <Logo />
              </a>
              <motion.button
                initial={{ opacity: 0, rotate: -90 }}
                animate={{ opacity: 1, rotate: 0 }}
                transition={{ delay: 0.45, duration: 0.5 }}
                onClick={() => setMenuOpen(false)}
                onMouseEnter={playHoverSound}
                className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-full bg-[#EDE6DA] text-[#0B0A0A] transition-transform hover:scale-105 sm:h-[66px] sm:w-[66px]"
                aria-label="Close menu"
                autoFocus
              >
                <X className="h-6 w-6 sm:h-7 sm:w-7" strokeWidth={1.75} />
              </motion.button>
            </div>

            {/* Links: fill the space under the logo, centred vertically */}
            <nav className="relative z-10 flex min-h-0 flex-1 flex-col justify-center px-5 py-10 sm:px-10 lg:px-[60px]">
              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.5 }}
                className="mb-5 font-mono text-[11px] uppercase tracking-[0.3em] text-[#E1000F] sm:mb-7 sm:text-[13px]"
              >
                Explore
              </motion.p>
              <ul className="space-y-1 sm:space-y-2">
                {NAV_LINKS.map((link, i) => (
                  <li key={link.href} className="overflow-hidden">
                    <motion.a
                      href={link.href}
                      onClick={(e) => goTo(e, link.href)}
                      onMouseEnter={playHoverSound}
                      initial={{ y: "110%" }}
                      animate={{ y: 0 }}
                      transition={{ delay: 0.35 + i * 0.07, duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                      className="group inline-flex items-center font-display text-[clamp(2.6rem,min(6vw,8.5svh),5.25rem)] leading-[1.08] text-[#EDE6DA] transition-colors duration-300 hover:text-[#FF3B45]"
                    >
                      {/* Red dash slides in on hover */}
                      <span className="mr-0 block h-[3px] w-0 rounded-full bg-[#FF3B45] transition-all duration-300 group-hover:mr-4 group-hover:w-8 sm:group-hover:mr-5 sm:group-hover:w-12" />
                      {link.label}
                    </motion.a>
                  </li>
                ))}
              </ul>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}