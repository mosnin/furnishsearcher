import { readFile } from "node:fs/promises";
import { notFound } from "next/navigation";
import { localPreviewEnabled, reservedPreviewEmail } from "@/lib/local-preview";
import { LocalPreviewEntry } from "./preview-entry";

export default async function LocalPreviewPage() {
  if (!localPreviewEnabled(process.env)) notFound();
  let email: unknown;
  try {
    email = JSON.parse(
      await readFile(process.env.LOCAL_PREVIEW_ACCOUNT_FILE!, "utf8"),
    ).email;
  } catch {
    notFound();
  }
  if (!reservedPreviewEmail(email)) notFound();
  return <LocalPreviewEntry expectedEmail={email} />;
}
