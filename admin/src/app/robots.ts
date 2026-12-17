import type { MetadataRoute } from "next";

/** The admin panel is private: no crawler should visit any of it. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", disallow: "/" } };
}
