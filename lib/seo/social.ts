import type { Metadata } from "next";
import { absoluteUrl, SITE_DESCRIPTION, SITE_NAME, SITE_TITLE } from "./site";

export const socialImage = {
  url: absoluteUrl("/brand/getaway-clouds.png"),
  width: 1200,
  height: 630,
  type: "image/png",
  alt: "The white Getaway wordmark against a blue sky with sunlit clouds",
};

export const siteOpenGraph = {
  siteName: SITE_NAME,
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  type: "website",
  locale: "en_US",
  images: [socialImage],
} satisfies Metadata["openGraph"];
