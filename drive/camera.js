/* Where the camera sits at each point of the drive.
 * az: degrees round the car (180 is straight behind, more is to its left), el: height angle,
 * r: distance, up: how far above the car it looks, ahead: how far in front of the car. */
import { lerp, clamp } from './kit.js';
import { at, heading, lane } from './route.js';

export const PHONE_REACH = 1.42; // tall screens stand further back

export const CAM = [
  { s: -140, az: 203, el: 5, r: 17, up: 2.6, ahead: 7 },
  { s: 80, az: 203, el: 5, r: 17, up: 2.6, ahead: 7 },
  { s: 190, az: 196, el: 11, r: 19, up: 4, ahead: 12 },
  { s: 300, az: 206, el: 13, r: 22, up: 3.4, ahead: 9 },
  { s: 430, az: 218, el: 14, r: 23, up: 3.4, ahead: 9 },
  { s: 560, az: 212, el: 14, r: 22, up: 2.6, ahead: 8 },
  { s: 690, az: 222, el: 11, r: 19, up: 2.2, ahead: 6 },
  { s: 830, az: 200, el: 14, r: 23, up: 4.2, ahead: 12 },
  { s: 960, az: 205, el: 14, r: 23, up: 3.8, ahead: 11 },
  { s: 1130, az: 206, el: 17, r: 26, up: 3.6, ahead: 11 },
  { s: 1290, az: 190, el: 10, r: 21, up: 3.6, ahead: 12 },
  { s: 1430, az: 186, el: 11, r: 22, up: 3.4, ahead: 11 },
  { s: 1550, az: 192, el: 18, r: 26, up: 2, ahead: 12 },
  { s: 1640, az: 210, el: 16, r: 27, up: 3, ahead: 10 },
  { s: 1755, az: 220, el: 12, r: 32, up: 4, ahead: 14 },
  { s: 1830, az: 232, el: 11, r: 44, up: 4, ahead: 4 },
  { s: 1980, az: 242, el: 9, r: 50, up: 4, ahead: 2 },
  { s: 2200, az: 250, el: 12, r: 54, up: 2, ahead: 0 },
  { s: 2400, az: 262, el: 14, r: 66, up: 0, ahead: 0 },
  { s: 2620, az: 285, el: 15, r: 64, up: -1, ahead: 0 },
  { s: 2900, az: 318, el: 11, r: 52, up: 3, ahead: 0 },
  { s: 3050, az: 334, el: 12, r: 46, up: 3, ahead: 4 },
  { s: 3112, az: 318, el: 14, r: 36, up: 3, ahead: 2 },
  { s: 3205, az: 246, el: 15, r: 28, up: 3, ahead: 6 },
  { s: 3300, az: 180, el: 10, r: 25, up: 5, ahead: 14 },
  { s: 3390, az: 160, el: 8, r: 27, up: 5.8, ahead: 12 },
  { s: 3480, az: 170, el: 15, r: 26, up: 3, ahead: 9 },
  { s: 3570, az: 171, el: 15, r: 25, up: 2.8, ahead: 9 },
  { s: 3665, az: 170, el: 9, r: 21, up: 2.8, ahead: 11 },
  { s: 3745, az: 170, el: 14, r: 24, up: 2.8, ahead: 11 },
  { s: 3835, az: 169, el: 14, r: 26, up: 3.2, ahead: 9 },
  { s: 3905, az: 168, el: 15, r: 25, up: 3, ahead: 10 },
  { s: 3975, az: 156, el: 14, r: 26, up: 3.2, ahead: 9 },
  { s: 4070, az: 168, el: 14, r: 24, up: 3, ahead: 10 },
  { s: 4250, az: 178, el: 12, r: 21, up: 3, ahead: 12 },
  { s: 4480, az: 197, el: 8, r: 18, up: 3, ahead: 12 },
  { s: 4800, az: 204, el: 7, r: 17, up: 3, ahead: 12 },
];

/* Between two places the camera glides on at an even pace: a smooth curve through the values above that never
 * swings past them (Fritsch and Carlson, 1980). */
const VIEW = ['az', 'el', 'r', 'up', 'ahead'], GLIDE = VIEW.map(k => {
  const d = CAM.slice(1).map((b, i) => (b[k] - CAM[i][k]) / (b.s - CAM[i].s));
  return CAM.map((_, i) => { const p = d[i - 1] ?? 0, q = d[i] ?? 0; return p * q <= 0 ? 0 : 2 * p * q / (p + q); });
});
export function viewAt(s, out) {
  let i = 1; while (i < CAM.length - 1 && CAM[i].s < s) i++;
  const a = CAM[i - 1], b = CAM[i], h = b.s - a.s, t = clamp((s - a.s) / h), u = t * t * (3 - 2 * t), v = t * (1 - t) * (1 - t) * h, w = t * t * (t - 1) * h;
  VIEW.forEach((k, j) => { out[k] = a[k] + (b[k] - a[k]) * u + GLIDE[j][i - 1] * v + GLIDE[j][i] * w; });
  return out;
}

/** The way the camera faces along, a little ahead of the car and a little behind it. */
export const aimAt = s => heading(s + 16) * .45 + heading(s - 6) * .55;

/** The two keys around s and an eased blend between them. */
export const keyAt = (list, s) => {
  let i = 1; while (i < list.length - 1 && list[i].s < s) i++;
  const a = list[i - 1], b = list[i], t = clamp((s - a.s) / (b.s - a.s));
  return [a, b, t * t * (3 - 2 * t)];
};

/* The lines of sight from camera to car. Nothing leafy is planted inside them. */
const SIGHT = [];
for (let s = -20; s < 4700; s += 4) {
  if (s > 1700 && s < 3096) continue; // on board the plane
  const [a, b, q] = keyAt(CAM, s), aim = aimAt(s), az = (180 - lerp(a.az, b.az, q)) * Math.PI / 180 + aim + Math.PI;
  const c = at(s, lane(s)), r = lerp(a.r, b.r, q) * PHONE_REACH + 3;
  SIGHT.push([s, c.x, c.z, Math.sin(az) * r, Math.cos(az) * r]);
}
export function blocksView(x, z, pad) {
  for (const [, cx, cz, vx, vz] of SIGHT) {
    const dx = x - cx, dz = z - cz; if (dx * dx + dz * dz > 2600) continue;
    const t = clamp((dx * vx + dz * vz) / (vx * vx + vz * vz)), ex = dx - vx * t, ez = dz - vz * t;
    if (ex * ex + ez * ez < pad * pad) return true;
  }
  return false;
}
