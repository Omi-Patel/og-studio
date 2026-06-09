import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Ensure bundled fonts are traced into the serverless function for /og.
  outputFileTracingIncludes: {
    "/og": ["./assets/fonts/**"],
  },
};

export default nextConfig;
