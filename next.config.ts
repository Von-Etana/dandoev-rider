import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Small build machines (Render starter): build with one CPU so it doesn't run out of memory.
  ...(process.env.EBIKE_LOW_RESOURCE_BUILD === '1' ? { experimental: { cpus: 1 } } : {}),
};

// The installed Sentry package does not export withSentryConfig.
// Keep instrumentation in the Sentry runtime config files.
export default nextConfig;
