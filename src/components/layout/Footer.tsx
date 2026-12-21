"use client";

import { ArrowUp } from "lucide-react";
import { useSound } from "@/components/fx/SoundProvider";

export default function Footer() {
  const { playHoverSound, playShutterSound } = useSound();

  const scrollToTop = () => {
    playShutterSound();
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <>
      <style>{WORDMARK_CSS}</style>
      <footer className="relative bg-grain border-t border-white/10 text-white pt-10 pb-6 md:pt-20 md:pb-10 px-4 sm:px-8 lg:px-12 overflow-hidden">
        <div className="max-w-7xl mx-auto space-y-8 sm:space-y-16">
          {/* Top Grid */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-10 items-start">
            {/* Brand Info */}
            <div className="md:col-span-6 space-y-4">
              <span className="font-logo uppercase text-xl sm:text-3xl text-white block whitespace-nowrap">
                Onset <span className="text-[#E1000F]">Production</span>
              </span>
              <p className="text-neutral-400 font-sans text-sm sm:text-base max-w-md font-normal leading-relaxed">
                Premium film production studio & cinema equipment rental platform for music videos, EP visualizers, and commercial crewing worldwide.
              </p>
            </div>

            {/* Navigation Links */}
            <div className="md:col-span-3 font-sans text-[14px] sm:text-[15px] space-y-3">
              <span className="text-[#E1000F] font-bold block text-[15px] sm:text-[16px] tracking-tight">
                Navigation
              </span>
              <ul className="space-y-2 text-neutral-400">
                <li>
                  <a href="#work" onMouseEnter={playHoverSound} className="hover:text-white transition-colors">
                    Selected work
                  </a>
                </li>
                {/* <li>
                  <a href="#services" onMouseEnter={playHoverSound} className="hover:text-white transition-colors">
                    Studio services
                  </a>
                </li> */}
                <li>
                  <a href="#equipment" onMouseEnter={playHoverSound} className="hover:text-white transition-colors">
                    Equipment rentals
                  </a>
                </li>
                <li>
                  <a href="#calculator" onMouseEnter={playHoverSound} className="hover:text-white transition-colors">
                    Rate calculator
                  </a>
                </li>
                <li>
                  <a href="#about" onMouseEnter={playHoverSound} className="hover:text-white transition-colors">
                    Studio manifesto
                  </a>
                </li>
              </ul>
            </div>

            {/* Socials & Dispatch Hubs */}
            <div className="md:col-span-3 font-sans text-[14px] sm:text-[15px] space-y-3">
              <span className="text-[#E1000F] font-bold block text-[15px] sm:text-[16px] tracking-tight">
                Studio hubs
              </span>
              <p className="text-neutral-400">Los Angeles • New York • London</p>
              <p className="text-neutral-400">create@onsetproduction.com</p>

              <div className="pt-2 flex flex-wrap gap-x-4 gap-y-2 text-neutral-400">
                <a href="#" aria-label="Onset Production on Instagram" onMouseEnter={playHoverSound} className="hover:text-white transition-colors">
                  Instagram
                </a>
                <a href="#" aria-label="Onset Production on YouTube" onMouseEnter={playHoverSound} className="hover:text-white transition-colors">
                  YouTube
                </a>
                <a href="#" aria-label="Onset Production on Vimeo" onMouseEnter={playHoverSound} className="hover:text-white transition-colors">
                  Vimeo
                </a>
              </div>
            </div>
          </div>

          {/* Oversized studio wordmark: one line, light sweep left → right, colour on hover */}
          <div className="py-6 sm:py-8 border-t border-b border-white/5 overflow-hidden select-none">
            <h2
              aria-label="Onset Production"
              className="footer-wordmark group relative mx-auto w-fit cursor-default whitespace-nowrap text-center font-logo leading-none text-[7.4vw] lg:text-[6.6rem]"
            >
              {/* Base (dim) text */}
              <span className="block text-white/[0.07]">ONSET PRODUCTION</span>
              {/* Light sweep */}
              <span aria-hidden className="footer-wordmark-flash absolute inset-0 block">
                ONSET PRODUCTION
              </span>
              {/* Colour on hover */}
              <span
                aria-hidden
                className="footer-wordmark-color absolute inset-0 block opacity-0 transition-opacity duration-500 group-hover:opacity-100"
              >
                ONSET PRODUCTION
              </span>
            </h2>
          </div>

          {/* Bottom Bar & Scroll Back to Top */}
          <div className="flex flex-col sm:flex-row justify-between items-center gap-3 sm:gap-4 text-center sm:text-left font-sans text-[13px] sm:text-[14px] text-neutral-400">
            <div>
              © {new Date().getFullYear()} Onset Production. All rights reserved.
            </div>

            <button
              onClick={scrollToTop}
              onMouseEnter={playHoverSound}
              aria-label="Scroll back to top of page"
              className="flex items-center gap-2 text-neutral-400 hover:text-white transition-colors py-2 px-4 rounded-full bg-white/5 border border-white/10 cursor-pointer"
            >
              <span className="font-medium">Back to top</span>
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </footer>
    </>
  );
}

/* Keyframes for the footer wordmark (flash sweep + moving colour) */
const WORDMARK_CSS = `
.footer-wordmark-flash,
.footer-wordmark-color {
  color: transparent;
  -webkit-background-clip: text;
  background-clip: text;
  background-repeat: no-repeat;
}
.footer-wordmark-flash {
  background-image: linear-gradient(100deg, transparent 42%, rgba(237, 230, 218, 0.55) 50%, transparent 58%);
  background-size: 300% 100%;
  animation: footer-flash 4.5s cubic-bezier(0.45, 0, 0.25, 1) infinite;
}
.footer-wordmark-color {
  background-image: linear-gradient(90deg, #ff3b3b, #ff9f1c, #ffe03b, #3bff9d, #3bc8ff, #8a5cff, #ff4fd8, #ff3b3b);
  background-size: 200% 100%;
  background-repeat: repeat;
  animation: footer-hue 6s linear infinite;
}
.footer-wordmark:hover .footer-wordmark-flash { opacity: 0; }
@keyframes footer-flash {
  0% { background-position: 100% 0; }
  60%, 100% { background-position: 0% 0; }
}
@keyframes footer-hue {
  to { background-position: 200% 0; }
}
@media (prefers-reduced-motion: reduce) {
  .footer-wordmark-flash { animation: none; opacity: 0; }
  .footer-wordmark-color { animation: none; }
}
`;