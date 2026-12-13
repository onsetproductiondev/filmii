"use client";

import { useState } from "react";
import { useSound } from "@/components/fx/SoundProvider";
import { useCart } from "@/context/CartContext";
import { motion, AnimatePresence } from "framer-motion";
import { Volume2, VolumeX, ShoppingBag, Menu, X } from "lucide-react";

interface NavbarProps {
  hidden?: boolean;
}

export default function Navbar({ hidden = false }: NavbarProps) {
  const { soundEnabled, toggleSound, playHoverSound, playBeepSound } = useSound();
  const { isCartOpen, setIsCartOpen, totalItems } = useCart();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const isMenuOpen = mobileMenuOpen && !hidden;

  const navLinks = [
    { label: "WORK", href: "#work" },
    // { label: "SERVICES", href: "#services" },
    { label: "EQUIPMENT", href: "#equipment" },
    { label: "ABOUT", href: "#about" },
    { label: "CONTACT", href: "#contact" },
  ];

  return (
    <header
      data-site-nav
      aria-hidden={hidden}
      // Fixed (sticks while scrolling) with NO background, border or shadow:
      // whatever is behind it shows through.
      className={`fixed left-0 right-0 top-0 z-50 border-0 bg-transparent py-3 shadow-none transition-[transform,opacity] duration-[400ms] ease-in-out sm:py-5 ${
        hidden ? "pointer-events-none -translate-y-full opacity-0" : "translate-y-0 opacity-100"
      }`}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between px-3.5 sm:px-8 lg:px-12">
        {/* Studio Brand Mark (bigger on phones) */}
        <a href="#" onMouseEnter={playHoverSound} className="group flex items-center gap-3">
          <span className="whitespace-nowrap font-display text-[1.75rem] font-normal uppercase leading-none tracking-wide text-white drop-shadow-[0_1px_8px_rgba(0,0,0,0.6)] transition-colors group-hover:text-neutral-300 sm:text-3xl sm:tracking-widest">
            ONSET <span className="text-[#E50914]">PRODUCTION</span>
          </span>
        </a>

        {/* Nav Links (desktop) */}
        <nav className="hidden items-center space-x-8 md:flex">
          {navLinks.map((link) => (
            <a
              key={link.label}
              href={link.href}
              onMouseEnter={playHoverSound}
              className="group relative py-1 font-mono text-[11px] tracking-widest text-neutral-300 drop-shadow-[0_1px_6px_rgba(0,0,0,0.7)] transition-colors hover:text-white sm:text-[13px]"
            >
              {link.label}
              <span className="absolute bottom-0 left-0 h-[1px] w-0 bg-[#E50914] transition-all duration-300 group-hover:w-full" />
            </a>
          ))}
        </nav>

        {/* Studio Controls */}
        <div className="flex items-center gap-0.5 sm:gap-4">
          {/* Mute / Sound SFX Toggle */}
          <button
            onClick={() => {
              toggleSound();
              playBeepSound();
            }}
            className="cursor-pointer p-2 text-neutral-300 transition-colors hover:text-white"
            title={soundEnabled ? "Mute On-Set Audio" : "Enable Audio"}
            aria-label={soundEnabled ? "Mute sound effects" : "Enable sound effects"}
          >
            {soundEnabled ? <Volume2 className="h-4 w-4 text-[#E50914]" /> : <VolumeX className="h-4 w-4" />}
          </button>

          {/* Rental Cart Trigger */}
          <button
            onClick={() => {
              playHoverSound();
              setIsCartOpen(!isCartOpen);
            }}
            className="relative cursor-pointer p-2 text-neutral-300 transition-colors hover:text-white"
            title="Rental Cart"
            aria-label={`Open rental cart with ${totalItems} items`}
          >
            <ShoppingBag className="h-4 w-4" />
            {totalItems > 0 && (
              <span className="absolute -right-1.5 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#E50914] font-mono text-[11px] font-bold text-white">
                {totalItems}
              </span>
            )}
          </button>

          {/* Mobile Burger Button (red circle, like thinkcompany.com) */}
          <button
            onClick={() => setMobileMenuOpen(!isMenuOpen)}
            className="ml-1 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-[#E50914] text-white shadow-[0_6px_24px_rgba(229,9,20,0.35)] transition-transform hover:scale-105 md:hidden"
            aria-label={isMenuOpen ? "Close navigation menu" : "Open navigation menu"}
          >
            {isMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-[22px] w-[22px]" strokeWidth={2.25} />}
          </button>
        </div>
      </div>

      {/* Mobile Menu Drawer (glass, so the page still shows through) */}
      <AnimatePresence>
        {isMenuOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ type: "spring", stiffness: 90, damping: 25, mass: 0.8, restDelta: 0.001 }}
            className="mx-3.5 mt-2 overflow-hidden rounded-2xl border border-white/10 bg-black/40 backdrop-blur-xl md:hidden"
          >
            <div className="space-y-3 px-5 py-5">
              {navLinks.map((link) => (
                <a
                  key={link.label}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="block py-1 font-mono text-[13px] tracking-wider text-neutral-200 hover:text-[#E50914]"
                >
                  {link.label}
                </a>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}