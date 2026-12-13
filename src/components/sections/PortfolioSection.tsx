"use client";

import WorkTimeline from "@/components/sections/WorkTimeline";

// The showreel reveal now lives inside the hero (HeroSection.tsx).
export default function PortfolioSection() {
  return (
    <section id="work" className="relative bg-grain text-white">
      {/* Scroll timeline: 4 categories, each links to /work/<slug> */}
      <WorkTimeline />
    </section>
  );
}