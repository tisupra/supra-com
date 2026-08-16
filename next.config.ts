import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["better-sqlite3"],
  async redirects() {
    return [
      // Old bookmarks from the first version of the app.
      { source: "/dashboard", destination: "/revenue", permanent: false },
      { source: "/channels", destination: "/settings?tab=channels", permanent: false },
    ];
  },
};

export default nextConfig;
