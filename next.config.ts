import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactCompiler: {
    compilationMode: "annotation",
  },
  serverExternalPackages: [
    "better-sqlite3",
    "@precisionutilityguild/liquid-shadow",
  ],
};

export default nextConfig;
