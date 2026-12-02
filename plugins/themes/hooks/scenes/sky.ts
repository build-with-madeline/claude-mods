// Sky scenes: a field of stars, stars with the odd meteor, star figures
// joined by fine lines, curtains of aurora, and drifting clouds.

import { Motion, Paint, VIEW, aside, between, field, frame, n, rng } from './kit.js'

// A faint wash of the accent from the top of the box, deeper in dark mode.
function wash(paint: Paint, id: string, turn = 0): { defs: string; body: string } {
  const ink = paint.ink({ turn, light: 0.8, dark: 0.4, chroma: 0.8 })

  return {
    defs:
      `<radialGradient id="${id}" cx="0.5" cy="0" r="1">` +
      `${paint.stop(ink, 0, 0.5)}${paint.stop(ink, 1, 0)}</radialGradient>`,
    body: `<g${paint.alpha(0.08, 0.45)}><rect width="${VIEW}" height="${VIEW}" fill="url(#${id})"/></g>`,
  }
}

// Scattered stars, each fading softly on its own pace.
function stars(paint: Paint, motion: Motion, prefix: string, seed: number, count: number, r: readonly [number, number]): string {
  const rand = rng(seed)
  const twinkles = motion.twinkles(prefix, 8, [6, 12], 0.3, seed + 1)
  let body = ''

  for (let i = 0; i < count; i += 1) {
    body += `<circle class="m ${twinkles[i % twinkles.length]}" cx="${n(rand() * VIEW)}" cy="${n(rand() * VIEW)}" r="${n(between(rand, r))}"/>`
  }

  return body
}

// A four-pointed glint for the brightest stars.
const glint = (x: number, y: number, s: number): string =>
  `<path d="M${n(x)} ${n(y - s)}Q${n(x)} ${n(y)} ${n(x + s)} ${n(y)}Q${n(x)} ${n(y)} ${n(x)} ${n(y + s)}` +
  `Q${n(x)} ${n(y)} ${n(x - s)} ${n(y)}Q${n(x)} ${n(y)} ${n(x)} ${n(y - s)}Z"/>`

export function starfield(hex: string): string {
  const paint = new Paint(hex)
  const motion = new Motion()
  const sky = wash(paint, 'sfw')
  const dim = paint.ink({ turn: 10, light: 0.45, dark: 0.82, chroma: 0.6 })
  const bright = paint.ink({ light: 0.4, dark: 0.95, chroma: 0.4 })
  const twinkles = motion.twinkles('st', 8, [6, 12], 0.3, 5)
  const layer = (prefix: string, seed: number, count: number, seconds: number, r: readonly [number, number]) =>
    field({
      motion,
      prefix,
      seed,
      count,
      seconds,
      toward: 'left',
      part: (rand, i) => {
        const size = n(between(rand, r))
        const shape = size > 2.2 && i % 4 === 0 ? glint(0, 0, size * 3) : `<circle r="${size}"/>`

        return `<g class="m ${twinkles[i % twinkles.length]}">${shape}</g>`
      },
    })

  const body =
    sky.body +
    `<g${paint.alpha(0.55, 0.55)}><g${paint.paint(dim)}>${layer('sf0', 3, 80, 240, [0.9, 1.8])}</g></g>` +
    `<g${paint.alpha(0.7, 0.75)}><g${paint.paint(bright)}>${layer('sf1', 9, 36, 160, [1.6, 3])}</g></g>`

  return frame('starfield', paint, motion, body, sky.defs)
}

export function shootingStars(hex: string): string {
  const paint = new Paint(hex)
  const motion = new Motion()
  const sky = wash(paint, 'ssw', 15)
  const dot = paint.ink({ light: 0.42, dark: 0.9, chroma: 0.5 })
  const trail = paint.ink({ turn: 15, light: 0.45, dark: 0.92, chroma: 0.7 })
  let meteors = ''

  // Each meteor crosses once a cycle, then waits unseen. At rest it hangs,
  // faint, at its spot.
  const spots: [number, number, number][] = [
    [180, 160, 28],
    [760, 120, 32],
    [880, 640, 26],
    [140, 720, 30],
  ]

  spots.forEach(([x, y, angle], i) => {
    const secs = 16 + i * 3.5
    const name = motion.keyframes(
      `ms${i}`,
      `0%{transform:translateX(-420px);opacity:0}2%{opacity:1}9%{transform:translateX(260px);opacity:0}100%{transform:translateX(260px);opacity:0}`,
      secs,
      'ease-out',
      i * 5.3,
    )
    meteors +=
      `<g transform="translate(${x} ${y}) rotate(${angle})"><g class="m ${name}" opacity="0.6">` +
      `<path d="M-150 0L0 0" stroke="url(#mt)" stroke-width="1.6" stroke-linecap="round"/>` +
      `<circle r="1.8"/></g></g>`
  })

  const defs =
    sky.defs +
    `<linearGradient id="mt" x1="-150" y1="0" x2="0" y2="0" gradientUnits="userSpaceOnUse">` +
    `${paint.stop(trail, 0, 0)}${paint.stop(trail, 1, 0.9)}</linearGradient>`
  const body =
    sky.body +
    `<g${paint.alpha(0.6, 0.65)}><g${paint.paint(dot)}>${stars(paint, motion, 'sst', 29, 70, [0.9, 2])}</g></g>` +
    `<g${paint.alpha(0.55, 0.8)}><g${paint.paint(trail)}>${meteors}</g></g>`

  return frame('shooting-stars', paint, motion, body, defs)
}

export function constellations(hex: string): string {
  const paint = new Paint(hex)
  const motion = new Motion()
  const sky = wash(paint, 'csw', -15)
  const dot = paint.ink({ light: 0.4, dark: 0.92, chroma: 0.5 })
  const line = paint.ink({ turn: -15, light: 0.5, dark: 0.75, chroma: 0.7 })
  const rand = rng(53)
  const twinkles = motion.twinkles('cst', 6, [7, 12], 0.35, 54)
  const glows = motion.twinkles('cln', 5, [12, 18], 0.3, 55)
  let lines = ''
  let figures = ''

  // Six small figures, each a walk of four to seven stars from a spot clear
  // of the middle, joined in order with one fine line.
  for (let f = 0; f < 6; f += 1) {
    const [cx, cy] = aside(rand, 0.2)
    const count = 4 + Math.floor(rand() * 4)
    let x = cx
    let y = cy
    let heading = rand() * Math.PI * 2
    let path = ''

    for (let s = 0; s < count; s += 1) {
      if (s > 0) {
        heading += (rand() - 0.5) * 1.8
        const step = between(rand, [40, 85])
        x = Math.min(980, Math.max(20, x + Math.cos(heading) * step))
        y = Math.min(980, Math.max(20, y + Math.sin(heading) * step))
      }

      path += `${s === 0 ? 'M' : 'L'}${n(x)} ${n(y)}`
      const r = n(between(rand, [1.8, 3.2]))
      figures += `<circle class="m ${twinkles[(f + s) % twinkles.length]}" cx="${n(x)}" cy="${n(y)}" r="${r}"/>`
    }

    lines += `<path class="m ${glows[f % glows.length]}" d="${path}"/>`
  }

  const body =
    sky.body +
    `<g${paint.alpha(0.5, 0.5)}><g${paint.paint(dot)}>${stars(paint, motion, 'csb', 71, 60, [0.6, 1.3])}</g></g>` +
    `<g${paint.alpha(0.5, 0.5)}><g${paint.paint(null, line)} stroke-width="1" stroke-linejoin="round">${lines}</g></g>` +
    `<g${paint.alpha(0.75, 0.85)}><g${paint.paint(dot)}>${figures}</g></g>`

  return frame('constellations', paint, motion, body, sky.defs)
}

export function aurora(hex: string): string {
  const paint = new Paint(hex)
  const motion = new Motion()
  const rand = rng(91)
  const turns = [0, 55, -45]
  let defs = ''
  let bands = ''

  turns.forEach((turn, i) => {
    const ink = paint.ink({ turn, light: 0.66, dark: 0.78 })
    const id = `au${i}`
    // Each ray fades out at its top and glows near its foot.
    defs += `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${paint.stop(ink, 0, 0)}${paint.stop(ink, 0.75, 0.8)}${paint.stop(ink, 1, 0)}</linearGradient>`

    // A curtain of soft vertical rays whose feet follow a long, slow wave.
    // It runs wider than the box so its ends stay out of sight as it sways.
    const foot = 380 + i * 70
    const swing = 40 + rand() * 30
    const phase = rand() * Math.PI * 2
    let rays = ''

    for (let x = -260; x < 1260; x += 20) {
      const y = foot + Math.sin(x / 260 + phase) * swing
      const height = between(rand, [110, 240]) * (1 - i * 0.15)
      rays += `<rect x="${x}" y="${n(y - height)}" width="${n(between(rand, [14, 26]))}" height="${n(height)}" opacity="${n(between(rand, [0.25, 0.9]) * 100) / 100}"/>`
    }

    const sway = motion.keyframes(
      `as${i}`,
      `0%,100%{transform:translateX(0px)}50%{transform:translateX(${i % 2 ? -110 : 110}px)}`,
      24 + i * 6,
      'ease-in-out',
      i * 7,
    )
    const glow = motion.keyframes(`ag${i}`, `0%,100%{opacity:1}50%{opacity:0.5}`, 14 + i * 4, 'ease-in-out', i * 3)
    bands += `<g class="m ${sway}"><g class="m ${glow}" fill="url(#${id})">${rays}</g></g>`
  })

  // A few stars that show in dark mode only.
  const star = paint.ink({ light: 0.6, dark: 0.92, chroma: 0.3 })
  let dots = ''

  for (let i = 0; i < 40; i += 1) {
    dots += `<circle cx="${n(rand() * VIEW)}" cy="${n(rand() * VIEW)}" r="${n(between(rand, [0.6, 1.5]))}"/>`
  }

  const body =
    `<g${paint.alpha(0, 0.5)}><g${paint.paint(star)}>${dots}</g></g>` +
    `<g${paint.alpha(0.32, 0.42)}>${bands}</g>`

  return frame('aurora', paint, motion, body, defs)
}

function cloudShape(rand: () => number, width: number): string {
  const puffs = 4 + Math.floor(rand() * 3)
  let shape = `<ellipse cx="0" cy="0" rx="${n(width / 2)}" ry="${n(width * 0.12)}"/>`

  // Round puffs along a flat base, tallest near the middle.
  for (let i = 0; i < puffs; i += 1) {
    const t = (i + 0.5) / puffs
    const x = (t - 0.5) * width * 0.8
    const r = width * (0.12 + 0.14 * Math.sin(t * Math.PI)) * between(rand, [0.85, 1.15])
    shape += `<circle cx="${n(x)}" cy="${n(-r * 0.55)}" r="${n(r)}"/>`
  }

  return shape
}

export function clouds(hex: string): string {
  const paint = new Paint(hex)
  const motion = new Motion()
  const far = paint.ink({ turn: 10, light: 0.82, dark: 0.45, chroma: 0.5 })
  const near = paint.ink({ light: 0.76, dark: 0.52, chroma: 0.55 })
  const layer = (prefix: string, seed: number, count: number, seconds: number, width: readonly [number, number]) =>
    field({
      motion,
      prefix,
      seed,
      count,
      seconds,
      toward: 'right',
      across: [0.1, 0.9],
      sway: { reach: [6, 14], seconds: [14, 22], kinds: 3 },
      part: rand => cloudShape(rand, between(rand, width)),
    })

  const body =
    `<g${paint.alpha(0.2, 0.25)}><g${paint.paint(far)}>${layer('cl0', 12, 6, 220, [120, 190])}</g></g>` +
    `<g${paint.alpha(0.24, 0.3)}><g${paint.paint(near)}>${layer('cl1', 34, 4, 150, [200, 300])}</g></g>`

  return frame('clouds', paint, motion, body)
}
