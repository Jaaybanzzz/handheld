// node make-icons.mjs — draws icon-180.png / icon-512.png (iOS needs PNG home-screen icons).
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = b => { let c = ~0; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
function png(S) {
  const px = (x, y) => { // in 0..1 units
    const u = x / S, v = y / S;
    if (u > .17 && u < .83 && v > .12 && v < .5) return (u > .23 && u < .77 && v > .17 && v < .45) ? [155, 188, 15] : [14, 15, 19];
    const cx = u - .3, cy = v - .7;
    if ((Math.abs(cx) < .045 && Math.abs(cy) < .13) || (Math.abs(cy) < .045 && Math.abs(cx) < .13)) return [58, 62, 80];
    if (Math.hypot(u - .7, v - .65) < .065 || Math.hypot(u - .58, v - .74) < .065) return [139, 45, 79];
    return [107, 92, 255];
  };
  const raw = Buffer.alloc(S * (S * 3 + 1));
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) raw.set(px(x, y), y * (S * 3 + 1) + 1 + x * 3);
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(S, 0); ihdr.writeUInt32BE(S, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
for (const s of [180, 512]) writeFileSync(new URL(`icon-${s}.png`, import.meta.url), png(s));
