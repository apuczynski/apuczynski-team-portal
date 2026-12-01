import type { NextConfig } from "next";

// The site is plain static files (all logins and data go straight to Supabase),
// so it can be hosted anywhere: GitHub Pages, Vercel, Netlify...
// On GitHub Pages it lives under /<repo-name>, set via NEXT_PUBLIC_BASE_PATH.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  basePath,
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
