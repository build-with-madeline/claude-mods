// Scenes of small things that fall, rise or drift across the box: petals,
// snow, rain, leaves, confetti, hearts, bubbles and dandelion seeds.

import { Motion, Paint, between, field, frame, n } from './kit.js'

type Layer = {
  count: number
  seconds: number
  size: readonly [number, number]
  alpha: readonly [number, number]
}

// Far layers are smaller, fainter and slower, so the field has depth.
const DEPTH: readonly Layer[] = [
  { count: 9, seconds: 52, size: [0.6, 0.8], alpha: [0.45, 0.35] },
  { count: 8, seconds: 40, size: [0.8, 1], alpha: [0.6, 0.45] },
  { count: 6, seconds: 31, size: [1, 1.25], alpha: [0.7, 0.55] },
]

function petalShape(size: number, turn: number): string {
  const w = n(size * 0.55)
  const h = n(size)

  return (
    `<path transform="rotate(${turn})" d="M0 ${-h}C${w} ${n(-h * 0.5)} ${w} ${n(h * 0.5)} 0 ${h}` +
    `C${n(-w * 0.6)} ${n(h * 0.6)} ${n(-w * 1.1)} ${n(-h * 0.2)} 0 ${-h}Z"/>`
  )
}

export function petals(hex: string): string {
  const paint = new Paint(hex)
  const motion = new Motion()
  const inks = [
    paint.ink({ light: 0.72, dark: 0.8, chroma: 0.9 }),
    paint.ink({ turn: 12, light: 0.8, dark: 0.86, chroma: 0.7 }),
    paint.ink({ turn: -10, light: 0.66, dark: 0.74 }),
  ]
  let body = ''

  DEPTH.forEach((layer, i) => {
    const ink = inks[i] ?? inks[0]!
    body +=
      `<g${paint.alpha(layer.alpha[0], layer.alpha[1])}><g${paint.paint(ink)}>` +
      field({
        motion,
        prefix: `p${i}`,
        seed: 7 + i * 31,
        count: layer.count + 2,
        seconds: layer.seconds,
        toward: 'down',
        slant: 140,
        sway: { reach: [30, 80], seconds: [7, 12] },
        spin: { seconds: [9, 18] },
        part: rand => petalShape(n(between(rand, [10, 16]) * between(rand, layer.size)), Math.round(rand() * 360)),
      }) +
      `</g></g>`
  })

  return frame('petals', paint, motion, body)
}

export function snow(hex: string): string {
  const paint = new Paint(hex)
  const motion = new Motion()
  const ink = paint.ink({ light: 0.58, dark: 0.95, chroma: 0.6 })
  const layers = [
    { count: 34, seconds: 70, r: [2, 3], alpha: [0.6, 0.45] },
    { count: 24, seconds: 52, r: [3, 4.4], alpha: [0.7, 0.6] },
    { count: 14, seconds: 38, r: [4.4, 6.2], alpha: [0.8, 0.7] },
  ] as const
  let body = `<g${paint.paint(ink)}>`

  layers.forEach((layer, i) => {
    body +=
      `<g${paint.alpha(layer.alpha[0], layer.alpha[1])}>` +
      field({
        motion,
        prefix: `s${i}`,
        seed: 23 + i * 17,
        count: layer.count,
        seconds: layer.seconds,
        toward: 'down',
        slant: 40,
        sway: { reach: [12, 36], seconds: [8, 14] },
        part: rand => `<circle r="${n(between(rand, layer.r))}"/>`,
      }) +
      `</g>`
  })

  return frame('snow', paint, motion, `${body}</g>`)
}

export function rain(hex: string): string {
  const paint = new Paint(hex)
  const motion = new Motion()
  const ink = paint.ink({ light: 0.5, dark: 0.82, chroma: 0.5 })
  const slant = -120
  const layers = [
    { count: 36, seconds: 11, len: [12, 18], width: 1.2, alpha: [0.35, 0.32] },
    { count: 28, seconds: 8.5, len: [18, 26], width: 1.5, alpha: [0.45, 0.4] },
    { count: 18, seconds: 6.5, len: [26, 36], width: 1.8, alpha: [0.55, 0.48] },
  ] as const
  let body = `<g${paint.paint(null, ink)} stroke-linecap="round">`

  layers.forEach((layer, i) => {
    body +=
      `<g${paint.alpha(layer.alpha[0], layer.alpha[1])} stroke-width="${layer.width}">` +
      field({
        motion,
        prefix: `r${i}`,
        seed: 41 + i * 13,
        count: layer.count,
        seconds: layer.seconds,
        toward: 'down',
        slant,
        part: rand => {
          const len = n(between(rand, layer.len))

          return `<path d="M0 0l${n((len * slant) / 1000)} ${len}"/>`
        },
      }) +
      `</g>`
  })

  return frame('rain', paint, motion, `${body}</g>`)
}

function leafShape(size: number, turn: number): string {
  const w = n(size * 0.5)
  const h = n(size)

  // A pointed leaf with a short stem.
  return (
    `<path transform="rotate(${turn})" d="M0 ${-h}C${w} ${n(-h * 0.55)} ${n(w * 1.1)} ${n(h * 0.35)} 0 ${n(h * 0.8)}` +
    `C${n(-w * 1.1)} ${n(h * 0.35)} ${-w} ${n(-h * 0.55)} 0 ${-h}Z` +
    `M-0.6 ${n(h * 0.7)}h1.2v${n(h * 0.45)}h-1.2Z"/>`
  )
}

export function leaves(hex: string): string {
  const paint = new Paint(hex)
  const motion = new Motion()
  const inks = [
    paint.ink({ turn: 25, light: 0.7, dark: 0.72, chroma: 0.9 }),
    paint.ink({ light: 0.62, dark: 0.66 }),
    paint.ink({ turn: -25, light: 0.56, dark: 0.6, chroma: 0.9 }),
  ]
  let body = ''

  DEPTH.forEach((layer, i) => {
    const ink = inks[i] ?? inks[0]!
    body +=
      `<g${paint.alpha(layer.alpha[0], layer.alpha[1])}><g${paint.paint(ink)}>` +
      field({
        motion,
        prefix: `l${i}`,
        seed: 61 + i * 19,
        count: layer.count,
        seconds: layer.seconds + 6,
        toward: 'down',
        slant: -180,
        sway: { reach: [40, 110], seconds: [8, 14] },
        spin: { seconds: [10, 20] },
        part: rand => leafShape(n(between(rand, [13, 20]) * between(rand, layer.size)), Math.round(rand() * 360)),
      }) +
      `</g></g>`
  })

  return frame('leaves', paint, motion, body)
}

export function confetti(hex: string): string {
  const paint = new Paint(hex)
  const motion = new Motion()
  const turns = [0, 35, -35, 180]
  let body = `<g${paint.alpha(0.55, 0.5)}>`

  // A flutter: each piece turns and flattens, as paper does when it falls.
  const flutters = [0, 1, 2, 3, 4].map(k =>
    motion.keyframes(
      `cf${k}`,
      `0%,100%{transform:rotate(0deg) scaleX(1)}50%{transform:rotate(${k % 2 ? 180 : -180}deg) scaleX(0.35)}`,
      6 + k * 1.3,
      'ease-in-out',
      k * 1.7,
    ),
  )

  turns.forEach((turn, i) => {
    const ink = paint.ink({ turn, light: 0.66, dark: 0.74, chroma: turn === 180 ? 0.8 : 1 })
    body +=
      `<g${paint.paint(ink)}>` +
      field({
        motion,
        prefix: `c${i}`,
        seed: 83 + i * 23,
        count: 11,
        seconds: 30 + i * 5,
        toward: 'down',
        slant: i % 2 ? 90 : -90,
        sway: { reach: [20, 60], seconds: [7, 11], kinds: 4 },
        part: (rand, index) => {
          const w = n(between(rand, [6, 8]))
          const h = n(between(rand, [11, 16]))
          const shape =
            index % 3 === 2
              ? `<circle r="${n(w * 0.7)}"/>`
              : `<rect x="${n(-w / 2)}" y="${n(-h / 2)}" width="${w}" height="${h}" rx="1" transform="rotate(${Math.round(rand() * 180)})"/>`

          return `<g class="m ${flutters[index % flutters.length]}">${shape}</g>`
        },
      }) +
      `</g>`
  })

  return frame('confetti', paint, motion, `${body}</g>`)
}

function heartShape(size: number, turn: number): string {
  const s = size

  return (
    `<path transform="rotate(${turn})" d="M0 ${n(s * 0.9)}C${n(-s * 1.5)} ${n(-s * 0.05)} ${n(-s * 0.75)} ${n(-s * 1.15)} 0 ${n(-s * 0.4)}` +
    `C${n(s * 0.75)} ${n(-s * 1.15)} ${n(s * 1.5)} ${n(-s * 0.05)} 0 ${n(s * 0.9)}Z"/>`
  )
}

export function hearts(hex: string): string {
  const paint = new Paint(hex)
  const motion = new Motion()
  const inks = [
    paint.ink({ turn: 10, light: 0.78, dark: 0.78, chroma: 0.8 }),
    paint.ink({ light: 0.7, dark: 0.72 }),
    paint.ink({ turn: -10, light: 0.64, dark: 0.68 }),
  ]
  let body = ''

  DEPTH.forEach((layer, i) => {
    const ink = inks[i] ?? inks[0]!
    body +=
      `<g${paint.alpha(layer.alpha[0] * 0.85, layer.alpha[1] * 0.9)}><g${paint.paint(ink)}>` +
      field({
        motion,
        prefix: `h${i}`,
        seed: 101 + i * 29,
        count: layer.count - 1,
        seconds: layer.seconds + 10,
        toward: 'up',
        sway: { reach: [20, 50], seconds: [8, 13] },
        part: rand => heartShape(n(between(rand, [9, 14]) * between(rand, layer.size)), Math.round((rand() - 0.5) * 40)),
      }) +
      `</g></g>`
  })

  return frame('hearts', paint, motion, body)
}

export function bubbles(hex: string): string {
  const paint = new Paint(hex)
  const motion = new Motion()
  const rim = paint.ink({ light: 0.55, dark: 0.8, chroma: 0.9 })
  const shine = paint.ink({ turn: 20, light: 0.9, dark: 0.96, chroma: 0.3 })
  let body = ''

  DEPTH.forEach((layer, i) => {
    body +=
      `<g${paint.alpha(n(layer.alpha[0] + 0.15), n(layer.alpha[1] + 0.2))}>` +
      field({
        motion,
        prefix: `b${i}`,
        seed: 131 + i * 37,
        count: layer.count,
        seconds: layer.seconds - 4,
        toward: 'up',
        sway: { reach: [14, 40], seconds: [6, 10] },
        part: rand => {
          const r = n(between(rand, [10, 22]) * between(rand, layer.size))
          const hi = n(r * 0.6)

          return (
            `<g${paint.paint(rim, rim)} stroke-width="1.4"><circle r="${r}" fill-opacity="0.12"/></g>` +
            `<g${paint.paint(null, shine)} stroke-width="1.6" stroke-linecap="round">` +
            `<path d="M${-hi} ${n(-r * 0.25)}A${hi} ${hi} 0 0 1 ${n(-r * 0.25)} ${-hi}"/></g>`
          )
        },
      }) +
      `</g>`
  })

  return frame('bubbles', paint, motion, body)
}

function seedShape(size: number, turn: number): string {
  const s = size
  let rays = ''

  // A fan of fine hairs over a short stalk.
  for (let k = -3; k <= 3; k += 1) {
    const angle = (k * 24 * Math.PI) / 180
    const x = n(Math.sin(angle) * s)
    const y = n(-Math.cos(angle) * s)
    rays += `M0 0L${x} ${y}`
  }

  return `<g transform="rotate(${turn})"><path d="${rays}M0 0v${n(s * 1.3)}"/></g>`
}

export function dandelions(hex: string): string {
  const paint = new Paint(hex)
  const motion = new Motion()
  const ink = paint.ink({ turn: 30, light: 0.45, dark: 0.9, chroma: 0.35 })
  let body = `<g${paint.paint(null, ink)} stroke-linecap="round" stroke-width="1.3">`

  DEPTH.forEach((layer, i) => {
    body +=
      `<g${paint.alpha(n(layer.alpha[0] + 0.2), n(layer.alpha[1] + 0.15))}>` +
      field({
        motion,
        prefix: `d${i}`,
        seed: 151 + i * 41,
        count: layer.count - 1,
        seconds: layer.seconds + 18,
        toward: 'up',
        slant: 320,
        sway: { reach: [25, 60], seconds: [9, 15] },
        spin: { seconds: [24, 40] },
        part: rand => seedShape(n(between(rand, [13, 19]) * between(rand, layer.size)), Math.round((rand() - 0.5) * 60)),
      }) +
      `</g>`
  })

  return frame('dandelions', paint, motion, `${body}</g>`)
}
