import type { NextConfig } from "next";

/**
 * Las imágenes administrables viven en Supabase Storage. Solo se
 * permite optimizar imágenes públicas del bucket del propio proyecto.
 */
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/^(["'])(.*)\1$/, "$2").replace(/\/$/, "") || undefined;
const remotePatterns = supabaseUrl
  ? ["media", "storefront-media"].map((bucket) => new URL(`/storage/v1/object/public/${bucket}/**`, supabaseUrl))
  : [];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    remotePatterns,
    formats: ["image/avif", "image/webp"],
    // Las rutas de Storage son únicas por archivo (uuid): se pueden cachear mucho tiempo.
    minimumCacheTTL: 60 * 60 * 24 * 30,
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
