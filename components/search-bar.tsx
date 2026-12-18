"use client";

import { IntentSearch, type IntentSearchProps } from "@/components/search/intent-search";

/**
 * Compatibility wrapper: the homepage hero and other areas import SearchBar.
 * It is the intent search input (hero variant by default), which navigates to
 * /search with the parsed intent as URL params.
 */
export function SearchBar(props: IntentSearchProps) {
  return <IntentSearch variant="hero" {...props} />;
}

export default SearchBar;
