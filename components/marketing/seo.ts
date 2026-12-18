import type { Metadata } from "next";
import { SITE, absoluteUrl } from "@/lib/site";

/** Title, description, canonical URL and Open Graph/Twitter for a marketing page. */
export function pageMetadata({
  path,
  title,
  description,
  type = "website",
  noindex = false,
}: {
  path: string;
  title: string;
  description: string;
  type?: "website" | "article";
  noindex?: boolean;
}): Metadata {
  const full = `${title} | ${SITE.name}`;
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { type, title: full, description, url: absoluteUrl(path), siteName: SITE.name },
    twitter: { card: "summary_large_image", title: full, description },
    ...(noindex ? { robots: { index: false, follow: true } } : {}),
  };
}
