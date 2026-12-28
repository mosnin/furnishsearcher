import {
  SITE_DESCRIPTION,
  SITE_NAME,
  absoluteUrl,
  serializeJsonLd,
  siteUrl,
} from "@/lib/seo/site";

/** schema.org `Organization` and `WebSite` (with a search action) for the whole site. */
export function siteJsonLd() {
  const url = siteUrl();
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${url}/#organization`,
        name: SITE_NAME,
        url,
        logo: absoluteUrl("/brand/getaway-mark.svg"),
      },
      {
        "@type": "WebSite",
        "@id": `${url}/#website`,
        name: SITE_NAME,
        url,
        description: SITE_DESCRIPTION,
        publisher: { "@id": `${url}/#organization` },
        potentialAction: {
          "@type": "SearchAction",
          target: {
            "@type": "EntryPoint",
            urlTemplate: `${url}/search?location={search_term_string}`,
          },
          "query-input": "required name=search_term_string",
        },
      },
    ],
  };
}

/**
 * Site-wide structured data. Area F mounts it once in `app/layout.tsx`, inside
 * `<body>`: `<SiteJsonLd />`.
 */
export function SiteJsonLd() {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(siteJsonLd()) }}
    />
  );
}
