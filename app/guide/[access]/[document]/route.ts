import { createDecipheriv, createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Readable } from "node:stream";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// This preview carries only encrypted client documents. The private link is
// supplied to the presenter separately. No session or backend is required.
const fingerprint = "cf73e97f1d4dd0f312b105e42120ff5dff2b7daed6043a5edb3f72962b1f92e1";
type Context = { params: Promise<{ access: string; document: string }> };
const headers = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Referrer-Policy": "no-referrer",
};
function missing() {
  return new Response(null, { status: 404, headers });
}

export async function GET(request: Request, ctx: Context) {
  const { access, document } = await ctx.params;
  if (!/^[a-zA-Z0-9_-]{43}$/.test(access)) return missing();
  if (createHash("sha256").update(access).digest("hex") !== fingerprint) return missing();
  const tour = document === "Getaway-walkthrough.html";
  if (!tour && document !== "Getaway.pdf" && document !== "Getaway-Mobile.pdf") return missing();
  const file = tour ? "tour.dat" : document === "Getaway.pdf" ? "full.dat" : "mobile.dat";
  const encoded = await readFile(join(process.cwd(), "guide-files", file));
  const aes = createDecipheriv("aes-256-gcm", Buffer.from(access, "base64url"), encoded.subarray(0,12));
  aes.setAuthTag(encoded.subarray(12,28));
  const data = Buffer.concat([aes.update(encoded.subarray(28)), aes.final()]);
  const range = request.headers.get("range");
  let first = 0;
  let last = data.byteLength - 1;
  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (m) {
      first = m[1] ? Number(m[1]) : Math.max(0, data.byteLength - Number(m[2]));
      if (m[1] && m[2]) last = Math.min(last, Number(m[2]));
    }
    if (!m || first > last || !Number.isSafeInteger(first)) {
      return new Response(null, { status: 416, headers: {...headers, "Content-Range": "bytes */"+data.byteLength} });
    }
  }
  const disposition = new URL(request.url).searchParams.has("view") ? "inline" : "attachment";
  const out = new Headers({...headers, "Content-Type": tour ? "text/html; charset=utf-8" : "application/pdf",
    "Content-Disposition": disposition+'; filename="'+document+'"',
    "Content-Length": String(last-first+1), "Accept-Ranges": "bytes" });
  if (tour) {
    out.set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; font-src data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
  }
  if (range) out.set("Content-Range", "bytes "+first+"-"+last+"/"+data.byteLength);
  function* chunks() {
    for (let pos=first;pos<=last;pos+=65536) yield data.subarray(pos,Math.min(pos+65536,last+1));
  }
  const body=Readable.toWeb(Readable.from(chunks(), {objectMode:false})) as ReadableStream<Uint8Array>;
  return new Response(request.method === "HEAD" ? null : body, {status:range?206:200, headers:out});
}

export const HEAD = GET;

