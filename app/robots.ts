import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/seo/site";
import { robotsRules } from "@/lib/seo/robots";

export default function robots(): MetadataRoute.Robots {
  return robotsRules(siteUrl());
}
