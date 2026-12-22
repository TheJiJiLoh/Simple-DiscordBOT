import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

const baseConfig: NextConfig = {
  images: { unoptimized: true },
  turbopack: {
    root: process.cwd(),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default function config(phase: string): NextConfig {
  if (phase === PHASE_DEVELOPMENT_SERVER) {
    // `next dev` proxies API calls to the locally running bot (PORT, default 3000).
    return {
      ...baseConfig,
      async rewrites() {
        return [
          {
            source: "/api/:path*",
            destination: `${process.env.BOT_API_ORIGIN ?? "http://localhost:3000"}/api/:path*`,
          },
        ];
      },
    };
  }

  // Production: static export served by the bot's Express server at `/`.
  return {
    ...baseConfig,
    output: "export",
    trailingSlash: true,
  };
}
