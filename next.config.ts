import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Static export for Cloudflare Pages: builds the site into the "out" folder
  output: "export",
  trailingSlash: true,

  // dev-only "N" badge: keep it out of the bottom-left titles on the work pages
  devIndicators: { position: "bottom-right" },

  images: {
    // Static export can't use Next.js image optimization, so images are served as-is
    unoptimized: true,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
    ],
  },
};

export default nextConfig;