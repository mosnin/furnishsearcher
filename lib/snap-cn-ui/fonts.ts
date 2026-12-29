// These scenes run in the app's Player. Reuse the locally available UI face,
// avoiding remote font downloads during the short shot sequence.
export const SANS = '-apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif';
export const FONTS: Record<string, string> = { Getaway: SANS };
export const FONT_NAMES = ["Default", "Getaway"];
export const resolveFont = (name?: string) =>
  !name || name === "Default" ? undefined : FONTS[name] ?? name;
