"use client";

import ShowreelScrollReveal from "@/components/ui/showreel-scroll-reveal";
import WorkTimeline from "@/components/sections/WorkTimeline";

interface PortfolioSectionProps {
  onFullscreenChange?: (hidden: boolean) => void;
}

export default function PortfolioSection({ onFullscreenChange }: PortfolioSectionProps) {
  return (
    <section id="work" className="relative bg-[#09080A] text-white">
      {/* Pinned scroll reveal: small frame over the headline grows to a full-screen showreel */}
      <ShowreelScrollReveal
        videoSrc="/showcase_video.mp4"
        mobileVideoSrc="/showcase_video_vertical.mp4"
        posterSrc="/showcase_poster.jpg"
        mobilePosterSrc="/showcase_poster_vertical.jpg"
        onFullscreenChange={onFullscreenChange}
      />

      {/* Scroll timeline: 4 categories, each links to /work/<slug> */}
      <WorkTimeline />
    </section>
  );
}