/**
 * Official Cloudflare IP ranges for CDN/reverse-proxy use.
 * Source: https://www.cloudflare.com/ips-v4 and https://www.cloudflare.com/ips-v6
 * These IPs are anycast — any CF IP can terminate TLS for any CF domain.
 */

const CLOUDFLARE_IPS_V4 = [
  "173.245.48.0/20",
  "103.21.244.0/22",
  "103.22.200.0/22",
  "103.31.4.0/22",
  "141.101.64.0/18",
  "108.162.192.0/18",
  "190.93.240.0/20",
  "188.114.96.0/20",
  "197.234.240.0/22",
  "198.41.128.0/17",
  "162.158.0.0/15",
  "104.16.0.0/13",
  "104.24.0.0/14",
  "172.64.0.0/13",
  "131.0.72.0/22",
];

const CLOUDFLARE_IPS_V6 = [
  "2400:cb00::/32",
  "2606:4700::/32",
  "2803:f800::/32",
  "2405:b500::/32",
  "2405:8100::/32",
  "2a06:98c0::/29",
  "2c0f:f248::/32",
];

/**
 * Expand abbreviated IPv6 address (with ::) to full 8-group form.
 */
function expandIPv6(ip) {
  const parts = ip.split("::");
  if (parts.length === 1) return parts[0];
  const left = parts[0] ? parts[0].split(":").filter(Boolean) : [];
  const right = parts[1] ? parts[1].split(":").filter(Boolean) : [];
  const missing = 8 - left.length - right.length;
  const middle = Array(missing).fill("0000");
  return [...left, ...middle, ...right].join(":");
}

/**
 * Parse a CIDR notation string into structured data.
 * Returns { ip, prefix, isV6 } for IPv6; { ip, num, prefix, isV6 } for IPv4.
 */
function parseCIDR(cidr) {
  const [ip, prefix] = cidr.split("/");
  const prefixNum = parseInt(prefix, 10);

  if (ip.includes(":")) {
    const fullIP = expandIPv6(ip);
    return { ip: fullIP, prefix: prefixNum, isV6: true };
  }

  const octets = ip.split(".").map(Number);
  const num = (octets[0] << 24) | (octets[1] << 16) | (octets[2] << 8) | octets[3];
  return { ip: octets.join("."), num, prefix: prefixNum, isV6: false };
}

/**
 * Pick a random IP address from within a CIDR range.
 */
function randomIPFromCIDR(cidr) {
  const parsed = parseCIDR(cidr);

  if (parsed.isV6) {
    const groups = parsed.ip.split(":").map((g) => parseInt(g || "0", 16));
    const prefixGroups = Math.floor(parsed.prefix / 16);
    const remainingBits = parsed.prefix % 16;

    if (remainingBits > 0) {
      const mask = (1 << (16 - remainingBits)) - 1;
      groups[prefixGroups] = (groups[prefixGroups] & ~mask) | (Math.floor(Math.random() * (mask + 1)) & mask);
    }
    for (let i = prefixGroups + 1; i < 8; i++) {
      groups[i] = Math.floor(Math.random() * 65536);
    }
    return groups.map((g) => g.toString(16).padStart(4, "0")).join(":");
  }

  const randomNum = parsed.num + Math.floor(Math.random() * Math.pow(2, 32 - parsed.prefix));
  const octets = [
    (randomNum >> 24) & 255,
    (randomNum >> 16) & 255,
    (randomNum >> 8) & 255,
    randomNum & 255,
  ];
  return octets.join(".");
}

/**
 * Get a random Cloudflare CDN IP from the official IP pools.
 * Picks a random CIDR range first, then a random IP within it.
 */
export function getRandomCloudflareIP() {
  const allCIDRs = [...CLOUDFLARE_IPS_V4, ...CLOUDFLARE_IPS_V6];
  const randomCIDR = allCIDRs[Math.floor(Math.random() * allCIDRs.length)];
  return randomIPFromCIDR(randomCIDR);
}

export { CLOUDFLARE_IPS_V4, CLOUDFLARE_IPS_V6, expandIPv6, parseCIDR, randomIPFromCIDR };
