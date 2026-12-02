// Scenes of soft light and slow water: string lights, fireflies, sparkles,
// a lava lamp's rising blobs, and rolling waves.

import { Motion, Paint, VIEW, aside, between, frame, n, rng } from './kit.js'

export function lights(hex: string): string {
  const paint = new Paint(hex)
  const motion = new Motion()
  const wire = paint.ink({ light: 0.45, dark: 0.55, chroma: 0.3 })
  const cap = paint.ink({ light: 0.5, dark: 0.6, chroma: 0.2 })
  const bulbs = [0, 45, 180, -45].map(turn => paint.ink({ turn, light: 0.68, dark: 0.78, chroma: turn === 180 ? 0.8 : 1 }))
  const twinkles = motion.twinkles('lt', 7, [6, 10], 0.5, 11)
  let defs = ''
  let wires = ''
  let glows = ''

  bulbs.forEach((ink, i) => {
    defs += `<radialGradient id="lg${i}">${paint.stop(ink, 0, 0.9)}${paint.stop(ink, 0.35, 0.4)}${paint.stop(ink, 1, 0)}</radialGradient>`
  })

  // Two swags across the upper part of the box, each a curve with bulbs on it.
  const swags: [number, number][] = [
    [230, 90],
    [300, 130],
  ]
  let index = 0

  swags.forEach(([baseY, drop]) => {
    const x0 = -20
    const x1 = 1020
    const mid = (x0 + x1) / 2
    const ctrlY = baseY + drop * 2
    wires += `<path d="M${x0} ${baseY}Q${mid} ${ctrlY} ${x1} ${baseY}"/>`

    for (let i = 0; i <= 14; i += 1) {
      const t = i / 14
      const px = n((1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * mid + t * t * x1)
      const py = n((1 - t) * (1 - t) * baseY + 2 * (1 - t) * t * ctrlY + t * t * baseY)
      const slot = index % bulbs.length
      const ink = bulbs[slot] ?? bulbs[0]!
      glows +=
        `<g transform="translate(${px} ${py})"><g class="m ${twinkles[index % twinkles.length]}">` +
        `<circle r="26" fill="url(#lg${slot})"/>` +
        `<g${paint.paint(ink)}><ellipse cy="5" rx="5" ry="8"/></g>` +
        `<g${paint.paint(cap)}><rect x="-3" y="-6" width="6" height="5"/></g></g></g>`
      index += 1
    }
  })

  const body =
    `<g${paint.alpha(0.6, 0.55)}><g${paint.paint(null, wire)} stroke-width="2">${wires}</g></g>` +
    `<g${paint.alpha(0.75, 0.85)}>${glows}</g>`

  return frame('lights', paint, motion, body, defs)
}

export function fireflies(hex: string): string {
  const paint = new Paint(hex)
  const motion = new Motion()
  const glow = paint.ink({ turn: 20, light: 0.6, dark: 0.85, chroma: 1 })
  const core = paint.ink({ turn: 20, light: 0.45, dark: 0.97, chroma: 0.6 })
  const rand = rng(19)
  const pulses = motion.twinkles('fp', 8, [6, 11], 0.15, 20)
  const wanders: string[] = []

  // Each kind of path is a slow loop of three turns, so flies never fly
  // in step.
  for (let k = 0; k < 10; k += 1) {
    const hop = () => `${n((rand() - 0.5) * 140)}px,${n((rand() - 0.5) * 100)}px`
    const secs = between(rand, [16, 28])
    wanders.push(
      motion.keyframes(
        `fw${k}`,
        `0%,100%{transform:translate(0px,0px)}33%{transform:translate(${hop()})}66%{transform:translate(${hop()})}`,
        secs,
        'ease-in-out',
        rand() * secs,
      ),
    )
  }

  let flies = ''

  for (let i = 0; i < 28; i += 1) {
    const x = n(rand() * VIEW)
    const y = n(200 + rand() * 800)
    flies +=
      `<g transform="translate(${x} ${y})"><g class="m ${wanders[i % wanders.length]}">` +
      `<g class="m ${pulses[(i * 3) % pulses.length]}"><circle r="16" fill="url(#ffg)"/><circle r="${n(between(rand, [1.6, 2.6]))}"/></g></g></g>`
  }

  const defs = `<radialGradient id="ffg">${paint.stop(glow, 0, 0.8)}${paint.stop(glow, 0.4, 0.3)}${paint.stop(glow, 1, 0)}</radialGradient>`
  const body = `<g${paint.alpha(0.9, 0.85)}><g${paint.paint(core)}>${flies}</g></g>`

  return frame('fireflies', paint, motion, body, defs)
}

export function sparkles(hex: string): string {
  const paint = new Paint(hex)
  const motion = new Motion()
  const inks = [
    paint.ink({ light: 0.58, dark: 0.85, chroma: 0.9 }),
    paint.ink({ turn: 35, light: 0.64, dark: 0.9, chroma: 0.7 }),
    paint.ink({ turn: -25, light: 0.52, dark: 0.8 }),
  ]
  const rand = rng(37)
  const blooms: string[] = []

  // A sparkle grows, turns a little and fades, then rests small and faint.
  for (let k = 0; k < 8; k += 1) {
    const secs = between(rand, [7, 13])
    blooms.push(
      motion.keyframes(
        `sp${k}`,
        `0%,100%{transform:scale(0.55) rotate(0deg);opacity:0.35}50%{transform:scale(1) rotate(30deg);opacity:1}`,
        secs,
        'ease-in-out',
        rand() * secs,
      ),
    )
  }

  const groups = inks.map(() => '')

  for (let i = 0; i < 36; i += 1) {
    const [x, y] = aside(rand, 0.16)
    const s = n(between(rand, [8, 20]))
    const shape =
      i % 3 === 0
        ? `<circle r="${n(s * 0.25)}"/>`
        : `<path d="M0 ${-s}Q0 0 ${s} 0Q0 0 0 ${s}Q0 0 ${-s} 0Q0 0 0 ${-s}Z"/>`
    const slot = i % inks.length
    groups[slot] += `<g transform="translate(${n(x)} ${n(y)})"><g class="m ${blooms[i % blooms.length]}">${shape}</g></g>`
  }

  const body = inks.map((ink, i) => `<g${paint.paint(ink)}>${groups[i]}</g>`).join('')

  return frame('sparkles', paint, motion, `<g${paint.alpha(0.7, 0.65)}>${body}</g>`)
}

export function lava(hex: string): string {
  const paint = new Paint(hex)
  const motion = new Motion()
  const rand = rng(73)
  const inks = [0, 22, -22].map(turn => paint.ink({ turn, light: 0.72, dark: 0.6 }))
  let defs = ''
  let blobs = ''

  inks.forEach((ink, i) => {
    defs += `<radialGradient id="lv${i}">${paint.stop(ink, 0, 0.75)}${paint.stop(ink, 0.6, 0.45)}${paint.stop(ink, 1, 0)}</radialGradient>`
  })

  // Blobs rise and sink slowly, swelling as they go, each on its own pace.
  for (let i = 0; i < 9; i += 1) {
    const x = n(60 + rand() * 880)
    const y = n(150 + rand() * 700)
    const r = n(between(rand, [70, 150]))
    const rise = n(between(rand, [160, 320]) * (y > 500 ? -1 : 1))
    const secs = between(rand, [24, 42])
    const name = motion.keyframes(
      `lb${i}`,
      `0%,100%{transform:translate(0px,0px) scale(1)}50%{transform:translate(${n((rand() - 0.5) * 60)}px,${rise}px) scale(${n(between(rand, [0.75, 1.2]) * 100) / 100})}`,
      secs,
      'ease-in-out',
      rand() * secs,
    )
    blobs += `<g transform="translate(${x} ${y})"><g class="m ${name}"><circle r="${r}" fill="url(#lv${i % inks.length})"/></g></g>`
  }

  return frame('lava', paint, motion, `<g${paint.alpha(0.38, 0.45)}>${blobs}</g>`, defs)
}

export function waves(hex: string): string {
  const paint = new Paint(hex)
  const motion = new Motion()
  const rand = rng(97)
  const rows = [
    { top: 560, light: 0.82, dark: 0.42, seconds: 34 },
    { top: 640, light: 0.76, dark: 0.48, seconds: 28 },
    { top: 720, light: 0.7, dark: 0.54, seconds: 22 },
    { top: 800, light: 0.64, dark: 0.6, seconds: 18 },
  ]
  let body = ''

  // Each row is a wave train twice the box wide that slides one wavelength a
  // cycle, so the loop is seamless, and bobs gently as it goes.
  rows.forEach((row, i) => {
    const ink = paint.ink({ turn: (i - 1.5) * 8, light: row.light, dark: row.dark })
    const length = 250 + i * 50
    const height = 14 + i * 4
    let d = `M${-length * 2} ${row.top}`

    for (let x = -length * 2; x < VIEW + length * 2; x += length) {
      d += `q${length / 4} ${-height} ${length / 2} 0t${length / 2} 0`
    }

    d += `V${VIEW + 40}H${-length * 2}Z`
    const slide = motion.keyframes(
      `ws${i}`,
      `to{transform:translateX(${i % 2 ? -length : length}px)}`,
      row.seconds,
      'linear',
    )
    const bob = motion.keyframes(
      `wb${i}`,
      `0%,100%{transform:translateY(0px)}50%{transform:translateY(${n(6 + rand() * 6)}px)}`,
      9 + i * 1.5,
      'ease-in-out',
      rand() * 9,
    )
    body += `<g class="m ${bob}"><g${paint.paint(ink)}><path class="m ${slide}" d="${d}"/></g></g>`
  })

  return frame('waves', paint, motion, `<g${paint.alpha(0.16, 0.26)}>${body}</g>`)
}
