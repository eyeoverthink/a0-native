// ————————————————————————————————————————————————————————————————
// ssrfshield.ts — the network membrane, extracted VERBATIM from
// fraymus-logic-agent/server/media/webhookSecurity.js. ssrf defense
// in arithmetic: ipv6 parsing with embedded-ipv4 conversion, every
// tunneling evasion covered — v4-mapped, v4-compatible, v4-translated,
// 6to4 — loopback and private-range classification, timing-safe secret
// comparison. webhooks never reach internal infrastructure because
// the math says no.
// ————————————————————————————————————————————————————————————————

import net from "node:net";
import crypto from "node:crypto";

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "metadata.google.internal",
  "metadata.goog",
  "metadata",
  "instance-data",
]);

function ipv4ToInt(ip) {
  const parts = String(ip || "").split(".").map((n) => Number.parseInt(n, 10));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return null;
  }
  return ((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3];
}

function isPrivateOrReservedIpv4Int(n) {
  if (n === null) return true;
  const a = n >>> 24;
  const b = (n >>> 16) & 0xff;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8 (RFC1918)
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
  if (a === 127) return true; // 127.0.0.0/8 (loopback)
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local / cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 (RFC1918)
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 (RFC1918)
  if (a === 192 && b === 0 && ((n >>> 8) & 0xff) === 0) return true; // 192.0.0.0/24
  if (a >= 224) return true; // multicast & reserved
  return false;
}

function parseIpv6ToHextets(rawIp) {
  const cleaned = String(rawIp || "").trim().toLowerCase().replace(/^\[|\]$/g, "").split("%")[0];
  if (!cleaned || net.isIP(cleaned) !== 6) return null;

  let work = cleaned;
  // Convert trailing embedded IPv4 (e.g. ::ffff:169.254.169.254 or 64:ff9b::169.254.169.254)
  const lastColon = work.lastIndexOf(":");
  if (lastColon !== -1 && work.slice(lastColon + 1).includes(".")) {
    const v4Int = ipv4ToInt(work.slice(lastColon + 1));
    if (v4Int === null) return null;
    const hi = ((v4Int >>> 16) & 0xffff).toString(16);
    const lo = (v4Int & 0xffff).toString(16);
    work = `${work.slice(0, lastColon)}:${hi}:${lo}`;
  }

  const sides = work.split("::");
  if (sides.length > 2) return null;
  const parseGroup = (part) => (part ? part.split(":").map((h) => Number.parseInt(h || "0", 16)) : []);

  if (sides.length === 2) {
    const left = parseGroup(sides[0]);
    const right = parseGroup(sides[1]);
    const missing = 8 - (left.length + right.length);
    if (missing < 1) return null;
    const full = [...left, ...new Array(missing).fill(0), ...right];
    if (full.length !== 8 || full.some((h) => !Number.isInteger(h) || h < 0 || h > 0xffff)) return null;
    return full;
  }

  const full = parseGroup(work);
  if (full.length !== 8 || full.some((h) => !Number.isInteger(h) || h < 0 || h > 0xffff)) return null;
  return full;
}

function isLoopbackIp(ip) {
  const s = String(ip || "").trim().toLowerCase().replace(/^\[|\]$/g, "").split("%")[0];
  const v4 = ipv4ToInt(s);
  if (v4 !== null) return (v4 >>> 24) === 127;

  const h = parseIpv6ToHextets(s);
  if (!h) return false;
  // Canonical ::1 (0000:...:0001)
  if (h[0] === 0 && h[1] === 0 && h[2] === 0 && h[3] === 0 && h[4] === 0 && h[5] === 0 && h[6] === 0 && h[7] === 1) {
    return true;
  }
  // IPv4-mapped ::ffff:127.0.0.0/104
  if (h[0] === 0 && h[1] === 0 && h[2] === 0 && h[3] === 0 && h[4] === 0 && h[5] === 0xffff) {
    return ((h[6] >>> 8) & 0xff) === 127;
  }
  return false;
}

function isPrivateOrReservedIp(ip) {
  const raw = String(ip || "").trim().toLowerCase().replace(/^\[|\]$/g, "").split("%")[0];
  if (!raw) return true;

  const ver = net.isIP(raw);
  if (ver === 4) {
    return isPrivateOrReservedIpv4Int(ipv4ToInt(raw));
  }

  if (ver === 6) {
    const h = parseIpv6ToHextets(raw);
    if (!h) return true;

    const allZero = h.every((x) => x === 0);
    if (allZero || isLoopbackIp(raw)) return true;

    // IPv4-mapped ::ffff:0:0/96 (both compressed and expanded 0:0:0:0:0:ffff:xxxx:xxxx)
    if (h[0] === 0 && h[1] === 0 && h[2] === 0 && h[3] === 0 && h[4] === 0 && h[5] === 0xffff) {
      const embeddedV4 = (((h[6] << 16) >>> 0) | h[7]) >>> 0;
      return isPrivateOrReservedIpv4Int(embeddedV4);
    }
    // Deprecated IPv4-compatible ::0.0.0.0/96 (e.g. ::169.254.169.254, ::127.0.0.1)
    if (h[0] === 0 && h[1] === 0 && h[2] === 0 && h[3] === 0 && h[4] === 0 && h[5] === 0) {
      const embeddedV4 = (((h[6] << 16) >>> 0) | h[7]) >>> 0;
      return isPrivateOrReservedIpv4Int(embeddedV4);
    }
    // IPv4-translated ::ffff:0:0:0/96
    if (h[0] === 0 && h[1] === 0 && h[2] === 0 && h[3] === 0 && h[4] === 0xffff && h[5] === 0) {
      const embeddedV4 = (((h[6] << 16) >>> 0) | h[7]) >>> 0;
      return isPrivateOrReservedIpv4Int(embeddedV4);
    }
    // Deprecated 6to4 prefix 2002::/16 (embeds arbitrary IPv4 in h[1..2], e.g. 2002:a9fe:a9fe::1)
    if (h[0] === 0x2002) {
      return true;
    }
    // RFC 6052 NAT64 well-known 64:ff9b::/96 (blocks NAT64-wrapped private IPv4 targets)
    if (h[0] === 0x0064 && h[1] === 0xff9b && h[2] === 0 && h[3] === 0 && h[4] === 0 && h[5] === 0) {
      return true;
    }
    // RFC 8215 NAT64 local-use 64:ff9b:1::/48
    if (h[0] === 0x0064 && h[1] === 0xff9b && h[2] === 0x0001) {
      return true;
    }
    // 100::/64 Discard prefix
    if (h[0] === 0x0100 && h[1] === 0 && h[2] === 0 && h[3] === 0) return true;
    // 2001:db8::/32 Documentation prefix
    if (h[0] === 0x2001 && h[1] === 0x0db8) return true;
    // fc00::/7 Unique Local
    if ((h[0] & 0xfe00) === 0xfc00) return true;
    // fe80::/10 Link-Local
    if ((h[0] & 0xffc0) === 0xfe80) return true;
    // ff00::/8 Multicast
    if ((h[0] & 0xff00) === 0xff00) return true;
    return false;
  }

  return true;
}

function safeSecretEqual(supplied, expected) {
  const aStr = String(supplied || "").trim();
  const bStr = String(expected || "").trim();
  if (!aStr || !bStr) return false;
  const a = Buffer.from(aStr, "utf8");
  const b = Buffer.from(bStr, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// ———————————————————————————— the lattice surfaces ————————————————————————————
export function ipClassify(opts: unknown): unknown {
  const ip = String(typeof opts === "string" ? opts : (opts as any)?.ip ?? "");
  return { ok: true, ip, loopback: isLoopbackIp(ip), private_or_reserved: isPrivateOrReservedIp(ip) };
}
export function ipv6Parse(opts: unknown): unknown {
  const out = parseIpv6ToHextets(String(typeof opts === "string" ? opts : (opts as any)?.ip ?? ""));
  return { ok: out !== null, hextets: out };
}
export function secretCompare(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return { ok: true, equal: safeSecretEqual(String(o?.a ?? ""), String(o?.b ?? "")) };
}
