"use client";

import { useCallback, useState } from "react";
import dynamic from "next/dynamic";
import { SoundProvider } from "@/components/fx/SoundProvider";
import { CartProvider } from "@/context/CartContext";
import { ContentProvider } from "@/content/ContentProvider";
import FilmGrain from "@/components/fx/FilmGrain";
import RedSpotlight from "@/components/fx/RedSpotlight";
import CustomCursor from "@/components/fx/CustomCursor";
import SmoothScroll from "@/components/fx/SmoothScroll";
import LoadingScreen from "@/components/fx/LoadingScreen";
import Navbar from "@/components/layout/Navbar";
import HeroSection from "@/components/sections/HeroSection";
// import ServicesSection from "@/components/sections/ServicesSection";
import PortfolioSection from "@/components/sections/PortfolioSection";
import ScrollToHash from "@/components/ui/scroll-to-hash";
import SiteAnalytics from "@/components/fx/SiteAnalytics";

// Sections above "Our work" are imported normally so page height is final on the first render
// (needed to return to the right scroll position without a visible scroll).
// Sections below it stay lazy-loaded.
const CartDrawer = dynamic(() => import("@/components/layout/CartDrawer"), { ssr: false });
const CartPopup = dynamic(() => import("@/components/layout/CartPopup"), { ssr: false });
const EquipmentSection = dynamic(() => import("@/components/sections/EquipmentSection"));
const RateCalculator = dynamic(() => import("@/components/sections/RateCalculator"));
const AboutSection = dynamic(() => import("@/components/sections/AboutSection"));
const ContactSection = dynamic(() => import("@/components/sections/ContactSection"));
const Footer = dynamic(() => import("@/components/layout/Footer"));

export default function Home() {
  const [navHidden, setNavHidden] = useState(false);
  // Hero entrance waits for the loading screen to finish
  const [introDone, setIntroDone] = useState(false);
  const handleIntroDone = useCallback(() => setIntroDone(true), []);

  return (
    <SoundProvider>
      {/* Gear, prices etc. from the database (updates live) */}
      <ContentProvider>
      <CartProvider>
        {/* Initial Film Slate Loader */}
        <LoadingScreen onComplete={handleIntroDone} />
        <ScrollToHash />
        {/* Counts visits + "Rent to cart" presses for the admin dashboard */}
        <SiteAnalytics />
        {/* Heavy, weighted smooth scrolling (desktop wheel) */}
        <SmoothScroll />

        {/* Global Film Grain Overlay & Red Spotlight */}
        <FilmGrain />
        <RedSpotlight />
        <CustomCursor />

        <div className="relative min-h-screen bg-black font-sans text-neutral-100">
          {/* Header Navigation */}
          <Navbar hidden={navHidden} />

          {/* Slide-out Rental Cart Drawer */}
          <CartDrawer />
          {/* Floating "items in cart" pop-up (hidden while the showreel is full screen) */}
          <CartPopup hidden={navHidden} />

          {/* Page Sections */}
          <main>
            {/* Hero + showreel reveal (video grows to full screen on scroll) */}
            <HeroSection ready={introDone} onFullscreenChange={setNavHidden} />
            {/* <ServicesSection /> */}
            <PortfolioSection />
            <EquipmentSection />
            <RateCalculator />
            <AboutSection />
            <ContactSection />
          </main>

          {/* Footer */}
          <Footer />
        </div>
      </CartProvider>
      </ContentProvider>
    </SoundProvider>
  );
}