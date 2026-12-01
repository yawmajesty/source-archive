import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      // The old /for-brands marketing site sold the platform as a SaaS
      // subscription, with its own about, how-it-works and pricing pages.
      // The agency landing page at / replaced the whole thing. These are
      // 308s so that anything already linked, bookmarked or indexed lands
      // on the real page and passes its ranking on, rather than 404ing.
      { source: "/for-brands", destination: "/", permanent: true },
      { source: "/for-brands/:path*", destination: "/", permanent: true },
    ];
  },
};

export default nextConfig;
