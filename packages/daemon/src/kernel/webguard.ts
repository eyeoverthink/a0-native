// webguard.ts — the SSRF law: web.fetch reads the PUBLIC web, never your
// own network. hostname resolution is real — literal-string filtering is
// theater, because evil-IP-in-a-dns-name bypasses it. every resolved
// address must be public, or the fetch refuses.
//
// the honest limit: DNS rebinding (resolve-public-then-serve-private) is a
// race this layer cannot close — documented, not hidden.

import { lookup } from "node:dns/promises";

function isPublicIp(ip: string): boolean {
  if (ip.includes(":")) {
    // ipv6: loopback, link-local, unique-local, unspecified
    const low = ip.toLowerCase();
    if (low === "::1" || low === "::") return false;
    if (low.startsWith("fe80")) return false;
    if (low.startsWith("fc") || low.startsWith("fd")) return false;
    if (low.startsWith("::ffff:")) return isPublicIp(low.slice(7));
    return true;
  }
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((p) => Number.isNaN(p))) return false;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return false; // unspecified, private, loopback
  if (a === 169 && b === 254) return false; // link-local
  if (a === 172 && b >= 16 && b <= 31) return false; // private
  if (a === 192 && b === 168) return false; // private
  if (a === 100 && b >= 64 && b <= 127) return false; // carrier-grade NAT — not public internet
  if (a >= 224) return false; // multicast/reserved
  return true;
}

export async function assertPublicUrl(rawUrl: string): Promise<void> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw Error(`not a URL: ${rawUrl.slice(0, 100)}`);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw Error(`only http(s) — ${parsed.protocol} is not the public web`);
  }
  const host = parsed.hostname;
  if (!host || host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) {
    throw Error(`'${host}' is not the public web — this tool never reads your own network`);
  }
  // real resolution — the dns name is checked, not its spelling
  let addresses: { address: string }[];
  try {
    addresses = await lookup(host, { all: true });
  } catch {
    throw Error(`'${host}' does not resolve — nothing to fetch honestly`);
  }
  for (const { address } of addresses) {
    if (!isPublicIp(address)) {
      throw Error(`'${host}' resolves to a private address (${address}) — refused structurally. web.fetch reads the public web, never your own network`);
    }
  }
}
