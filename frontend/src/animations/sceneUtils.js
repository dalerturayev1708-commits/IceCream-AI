// Helpers shared by the shop scene.

export const RAIN_LEVEL = { None: 0, Light: 1, Moderate: 2, Heavy: 3, Extreme: 4 }

const hexToRgb = (h) => {
  const n = parseInt(h.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
const rgbToHex = (r, g, b) => `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`

export function mix(a, b, t) {
  const A = hexToRgb(a)
  const B = hexToRgb(b)
  return rgbToHex(...A.map((v, i) => v + (B[i] - v) * t))
}

/** Interpolate along [[temp, hex], ...] stops. */
export function ramp(stops, t) {
  if (t <= stops[0][0]) return stops[0][1]
  for (let i = 1; i < stops.length; i++) {
    if (t <= stops[i][0]) {
      const [t0, c0] = stops[i - 1]
      const [t1, c1] = stops[i]
      return mix(c0, c1, (t - t0) / (t1 - t0))
    }
  }
  return stops[stops.length - 1][1]
}

export const SKY_TOP = [[-5, '#bccbcb'], [8, '#d9dfd3'], [18, '#f1e2c2'], [28, '#ffd3a1'], [40, '#ffb67e']]
export const SKY_BOTTOM = [[-5, '#eceee8'], [8, '#f3efe2'], [18, '#f8efdb'], [28, '#fbe5c6'], [40, '#fcd9b0']]

/** Deterministic pseudo random generator so scenes are stable between renders. */
export function seeded(seed) {
  let s = seed % 2147483647
  if (s <= 0) s += 2147483646
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}

const SKIN = ['#f1c9a5', '#e3ae86', '#c98b63', '#a86f4c', '#7a4b31', '#5c3a26']
const HAIR = ['#2b1d14', '#5a3a22', '#b98a4f', '#1b1b1b', '#7d6a5a', '#3a2418']
const PANTS = ['#26302b', '#3b3f4a', '#5a4636', '#1f2a24', '#6b6255', '#2f3a52']
const COAT_COLD = ['#2f5d4a', '#3c4a63', '#7a3b4b', '#5c4a3a', '#2b2f36', '#46615a', '#8c5a3c']
const COAT_MILD = ['#c9b48a', '#2f5d4a', '#a3485e', '#d08a3a', '#5c6b5e', '#3c4a63', '#e2d3b5']
const COAT_HOT = ['#f4ead5', '#e7b7c9', '#9cc3b0', '#f0c27a', '#c3d0e8', '#ffffff', '#d98f6c']
const SCARF = ['#ff3ea5', '#f4ead5', '#c98216', '#9fb8a6']

let uid = 0
export function makeCustomer(rand, temperature, spawnX) {
  const pick = (arr) => arr[Math.floor(rand() * arr.length)]
  const coats = temperature < 8 ? COAT_COLD : temperature > 26 ? COAT_HOT : COAT_MILD
  uid += 1
  return {
    id: `c${uid}`,
    status: 'queue',
    spawnX,
    scale: 0.92 + rand() * 0.14,
    look: {
      skin: pick(SKIN),
      hair: pick(HAIR),
      hairStyle: Math.floor(rand() * 4),
      coat: pick(coats),
      pants: pick(PANTS),
      shoes: '#1a1f1c',
      scarf: pick(SCARF),
      bag: rand() > 0.7,
      hat: temperature < 6 ? rand() > 0.35 : temperature > 30 ? rand() > 0.6 : false,
      shades: temperature > 27 && rand() > 0.5,
    },
    gait: 0.52 + rand() * 0.12,
  }
}

export const DEMAND_PROFILE = {
  IDLE: { target: 3, spawnEvery: 2600, serveDelay: 1900, speed: 150 },
  LOW: { target: 2, spawnEvery: 2800, serveDelay: 2300, speed: 150 },
  MODERATE: { target: 4, spawnEvery: 1400, serveDelay: 1500, speed: 175 },
  HIGH: { target: 7, spawnEvery: 700, serveDelay: 950, speed: 200 },
}
