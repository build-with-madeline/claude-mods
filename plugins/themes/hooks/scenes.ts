// Slow, pure-vector backdrops. Each moving part rests in plain markup where it
// should sit, so a surface that draws the scene still (reduced motion, no GPU)
// shows a finished picture. Motion is CSS inside the scene's own style.

export type SceneName = 'petals' | 'lights' | 'snow'

const VIEW = 1000

// A small seeded generator keeps every scene identical from run to run.
function rng(seed: number): () => number {
  let state = seed

  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296

    return state / 4294967296
  }
}

const n = (value: number): number => Math.round(value * 10) / 10

function frame(body: string, style: string): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VIEW} ${VIEW}" preserveAspectRatio="xMidYMid slice">` +
    `<style>${style}@media (prefers-reduced-motion: reduce) { .m { animation: none; } }</style>` +
    `${body}</svg>`
  )
}

// Falling pieces: outer group sits at its resting spot, inner group drifts.
function falling(options: {
  count: number
  seed: number
  prefix: string
  shape: (size: number, tone: number) => string
  size: [number, number]
  seconds: [number, number]
  sway: number
  spin: number
}): { body: string; style: string } {
  const rand = rng(options.seed)
  let body = ''
  let style = ''

  for (let i = 0; i < options.count; i += 1) {
    const x = n(rand() * VIEW)
    const y = n(rand() * VIEW)
    const size = n(options.size[0] + rand() * (options.size[1] - options.size[0]))
    const seconds = n(options.seconds[0] + rand() * (options.seconds[1] - options.seconds[0]))
    const sway = n((rand() - 0.5) * 2 * options.sway)
    const spin = Math.round((rand() - 0.5) * 2 * options.spin)
    const name = `${options.prefix}${i}`
    const tone = Math.floor(rand() * 3)

    // Travel runs from just above the top edge to just below the bottom edge.
    style +=
      `@keyframes ${name} { from { transform: translate(0px, ${n(-60 - y)}px) rotate(0deg); } ` +
      `to { transform: translate(${sway}px, ${n(VIEW + 60 - y)}px) rotate(${spin}deg); } } ` +
      `.${name} { animation: ${name} ${seconds}s linear infinite; animation-delay: -${n(rand() * seconds)}s; } `
    body += `<g transform="translate(${x} ${y})"><g class="m ${name}">${options.shape(size, tone)}</g></g>`
  }

  return { body, style }
}

const PETAL_TONES = ['#f7b6cb', '#f9cdda', '#f2a1bb']

function petalShape(size: number, tone: number): string {
  const w = n(size * 0.5)
  const h = n(size)
  const fill = PETAL_TONES[tone] ?? '#f7b6cb'

  return (
    `<path d="M0 ${n(-h)} C ${w} ${n(-h * 0.6)} ${w} ${n(h * 0.4)} 0 ${h} C ${n(-w)} ${n(h * 0.4)} ${n(-w)} ${n(-h * 0.6)} 0 ${n(-h)} Z" ` +
    `fill="${fill}" fill-opacity="0.8"/>` +
    `<path d="M0 ${n(-h * 0.7)} L 0 ${n(h * 0.7)}" stroke="#e98aa9" stroke-opacity="0.45" stroke-width="1"/>`
  )
}

function petals(): string {
  const { body, style } = falling({
    count: 26,
    seed: 7,
    prefix: 'p',
    shape: petalShape,
    size: [9, 17],
    seconds: [26, 44],
    sway: 160,
    spin: 540,
  })

  return frame(body, style)
}

const BULB_COLORS = ['#e2574d', '#f2c14e', '#4fae6b', '#f6efd8']

function lights(): string {
  const rand = rng(11)
  let defs = ''
  let wires = ''
  let bulbs = ''
  let style = ''

  BULB_COLORS.forEach((color, i) => {
    defs +=
      `<radialGradient id="g${i}"><stop offset="0" stop-color="${color}" stop-opacity="0.95"/>` +
      `<stop offset="0.35" stop-color="${color}" stop-opacity="0.45"/>` +
      `<stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`
  })

  // Two swags along the top edge, each a quadratic curve with bulbs on it.
  const swags: Array<[number, number, number]> = [
    [-20, 1020, 70],
    [-20, 1020, 150],
  ]
  let index = 0

  swags.forEach(([x0, x1, drop], row) => {
    const mid = (x0 + x1) / 2
    const baseY = row === 0 ? 10 : 60
    const ctrlY = baseY + drop * 2
    wires += `<path d="M${x0} ${baseY} Q ${mid} ${ctrlY} ${x1} ${baseY}" fill="none" stroke="#2c4a36" stroke-opacity="0.7" stroke-width="2"/>`
    const count = 14

    for (let i = 0; i <= count; i += 1) {
      const t = i / count
      const px = n((1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * mid + t * t * x1)
      const py = n((1 - t) * (1 - t) * baseY + 2 * (1 - t) * t * ctrlY + t * t * baseY)
      const slot = index % BULB_COLORS.length
      const seconds = n(4 + rand() * 4)
      const name = `b${index}`
      style +=
        `@keyframes ${name} { 0% { opacity: 1; } 50% { opacity: 0.55; } 100% { opacity: 1; } } ` +
        `.${name} { animation: ${name} ${seconds}s ease-in-out infinite; animation-delay: -${n(rand() * seconds)}s; } `
      bulbs +=
        `<g transform="translate(${px} ${py})"><g class="m ${name}">` +
        `<circle r="26" fill="url(#g${slot})"/>` +
        `<ellipse cx="0" cy="5" rx="5" ry="8" fill="${BULB_COLORS[slot]}"/>` +
        `<rect x="-3" y="-6" width="6" height="5" fill="#4a5a4c"/>` +
        `</g></g>`
      index += 1
    }
  })

  return frame(`<defs>${defs}</defs>${wires}${bulbs}`, style)
}

function flakeShape(size: number, tone: number): string {
  const opacity = tone === 0 ? 0.9 : tone === 1 ? 0.7 : 0.5

  return `<circle r="${n(size)}" fill="#ffffff" fill-opacity="${opacity}"/>`
}

function snow(): string {
  const { body, style } = falling({
    count: 56,
    seed: 23,
    prefix: 's',
    shape: flakeShape,
    size: [1.6, 4.2],
    seconds: [22, 46],
    sway: 70,
    spin: 0,
  })

  return frame(body, style)
}

export const SCENES: Record<SceneName, string> = {
  petals: petals(),
  lights: lights(),
  snow: snow(),
}

export const SCENE_ALT: Record<SceneName, string> = {
  petals: 'Cherry blossom petals drifting down',
  lights: 'A string of softly twinkling lights',
  snow: 'Light snow falling',
}
