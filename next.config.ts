import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // dev-only "N" badge: keep it out of the bottom-left titles on the work pages
  devIndicators: { position: "bottom-right" },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
    ],
  },
};

export default nextConfig;