// Only set in the isolated Vercel preview. Ordinary builds keep their
// configured billing, ID checks and external notification integrations.
export const previewOnly = process.env.NEXT_PUBLIC_GLOBE_PREVIEW === "1";
