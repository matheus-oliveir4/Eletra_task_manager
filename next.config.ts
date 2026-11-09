import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  agentRules: false,
  // Referer só com a origem (strict-origin): o token não vaza e o POST nativo sem JS mantém Origin válida.
  async headers() {
    const referrerPolicy = [{ key: "Referrer-Policy", value: "strict-origin" }];
    return [
      { source: "/convite/:path*", headers: referrerPolicy },
      { source: "/redefinir-senha/:path*", headers: referrerPolicy },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
