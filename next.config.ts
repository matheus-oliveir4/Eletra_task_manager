import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  agentRules: false,
  // Impede que o token das páginas de convite/redefinição vaze pelo cabeçalho Referer.
  async headers() {
    const noReferrer = [{ key: "Referrer-Policy", value: "no-referrer" }];
    return [
      { source: "/convite/:path*", headers: noReferrer },
      { source: "/redefinir-senha/:path*", headers: noReferrer },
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
