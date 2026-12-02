// Shared parts for the scenes: a seeded generator, colors drawn from the
// picked accent, and the loops and twinkles every scene is built from.
//
// Every scene follows the same rules. Each moving part rests in plain markup
// where it should sit, with its resting opacity, so a still drawing (reduced
// motion, no GPU) shows a finished picture. Motion is CSS in the scene's own
// style, slow: no cycle under 6 seconds. Light-mode colors sit in the markup;
// dark mode swaps them from a prefers-color-scheme rule.

export const VIEW = 1000

/** A small seeded generator, so a scene is identical from run to run. */
export function rng(seed: number): () => number {
  let state = seed

  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296

    return state / 4294967296
  }
}

/** One decimal place keeps the markup short. */
export const n = (value: number): number => Math.round(value * 10) / 10

/** A number between two bounds. */
export const between = (rand: () => number, [lo, hi]: readonly [number, number]): number => lo + rand() * (hi - lo)

// OKLCH math, as in palette.ts, kept here so the scenes stand alone.
const channels = (hex: string): [number, number, number] => [
  parseInt(hex.slice(1, 3), 16) / 255,
  parseInt(hex.slice(3, 5), 16) / 255,
  parseInt(hex.slice(5, 7), 16) / 255,
]

const toLinear = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const fromLinear = (c: number): number => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)

function toOklch(hex: string): [number, number, number] {
  const [r, g, b] = channels(hex).map(toLinear) as [number, number, number]
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s

  return [L, Math.hypot(A, B), ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360]
}

function oklchToRgb(L: number, C: number, H: number): [number, number, number] {
  const a = C * Math.cos((H * Math.PI) / 180)
  const b = C * Math.sin((H * Math.PI) / 180)
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3

  return [
    fromLinear(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    fromLinear(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    fromLinear(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ]
}

const toHex = (rgb: readonly number[]): string =>
  `#${rgb.map(c => Math.round(Math.min(1, Math.max(0, c)) * 255).toString(16).padStart(2, '0')).join('')}`

/** The color at this lightness and hue, with chroma lowered until it fits sRGB. */
export function oklchHex(L: number, C: number, H: number): string {
  for (let c = C; c > 0; c -= 0.004) {
    const rgb = oklchToRgb(L, c, H)

    if (rgb.every(v => v >= -1e-4 && v <= 1 + 1e-4)) {
      return toHex(rgb)
    }
  }

  return toHex(oklchToRgb(L, 0, H))
}

/** A color for both modes: `light` sits in the markup, `dark` comes from a rule. */
export type Ink = { id: string; light: string; dark: string }

export type InkSpec = {
  /** Hue turn from the pick, in degrees. */
  turn?: number
  /** OKLCH lightness in light mode and in dark mode. */
  light: number
  dark: number
  /** Share of the scene's chroma, 1 by default. */
  chroma?: number
}

/**
 * The colors of one scene, drawn from the picked accent. Its hue leads, and
 * its chroma is held to a calm range; a gray pick stays gray.
 */
export class Paint {
  readonly hue: number
  readonly chroma: number
  private inks: Ink[] = []
  private alphas: { id: string; dark: number }[] = []

  constructor(hex: string) {
    const [, c, h] = toOklch(hex)
    this.hue = h
    this.chroma = c < 0.03 ? 0 : Math.min(Math.max(c, 0.07), 0.16)
  }

  ink(spec: InkSpec): Ink {
    const chroma = this.chroma * (spec.chroma ?? 1)
    const hue = this.hue + (spec.turn ?? 0)
    const ink = {
      id: `k${this.inks.length}`,
      light: oklchHex(spec.light, chroma, hue),
      dark: oklchHex(spec.dark, chroma, hue),
    }
    this.inks.push(ink)

    return ink
  }

  /** Attributes for a group whose children take this fill, this stroke, or both. */
  paint(fill: Ink | null, stroke: Ink | null = null): string {
    const classes: string[] = []
    let attrs = ''

    if (fill) {
      attrs += ` fill="${fill.light}"`
      classes.push(fill.id)
    } else {
      attrs += ' fill="none"'
    }

    if (stroke) {
      attrs += ` stroke="${stroke.light}"`
      classes.push(`${stroke.id}s`)
    }

    return `${attrs}${classes.length ? ` class="${classes.join(' ')}"` : ''}`
  }

  /** A gradient stop in this ink. */
  stop(ink: Ink, offset: number, opacity: number): string {
    return `<stop offset="${offset}" stop-color="${ink.light}" stop-opacity="${opacity}" class="${ink.id}g"/>`
  }

  /** Attributes for a group seen at one opacity in light mode and another in dark. */
  alpha(light: number, dark: number): string {
    const id = `a${this.alphas.length}`
    this.alphas.push({ id, dark })

    return ` opacity="${light}" class="${id}"`
  }

  /** The dark-mode rules for every ink and opacity used. */
  darkCss(): string {
    let css = ''

    for (const ink of this.inks) {
      css += `.${ink.id}{fill:${ink.dark}}.${ink.id}s{stroke:${ink.dark}}.${ink.id}g{stop-color:${ink.dark}}`
    }

    for (const alpha of this.alphas) {
      css += `.${alpha.id}{opacity:${alpha.dark}}`
    }

    return css
  }
}

/** Motion rules for one scene, gathered as the parts are drawn. */
export class Motion {
  private css = ''

  add(rule: string): void {
    this.css += rule
  }

  /** A class with its own keyframes, never faster than 6 seconds a cycle. */
  keyframes(name: string, frames: string, seconds: number, timing: string, delay = 0): string {
    const secs = n(Math.max(6, seconds))
    const wait = delay > 0 ? `;animation-delay:-${n(delay)}s` : ''
    this.add(`@keyframes ${name}{${frames}}.${name}{animation:${name} ${secs}s ${timing} infinite${wait}}`)

    return name
  }

  /**
   * Classes that fade a part between full and `low` opacity and back, each
   * with its own pace, so a field of them never pulses together.
   */
  twinkles(prefix: string, kinds: number, seconds: readonly [number, number], low: number, seed: number): string[] {
    const rand = rng(seed)
    const names: string[] = []

    for (let k = 0; k < kinds; k += 1) {
      const secs = between(rand, seconds)
      names.push(
        this.keyframes(`${prefix}${k}`, `0%,100%{opacity:1}50%{opacity:${low}}`, secs, 'ease-in-out', rand() * secs),
      )
    }

    return names
  }

  text(): string {
    return this.css
  }
}

/** A whole scene: the root svg, its style and its parts. */
export function frame(name: string, paint: Paint, motion: Motion, body: string, defs = ''): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VIEW} ${VIEW}" preserveAspectRatio="xMidYMid slice">` +
    `<!-- ${name} -->` +
    `<style>${motion.text()}` +
    `@media (prefers-color-scheme: dark){${paint.darkCss()}}` +
    `@media (prefers-reduced-motion: reduce){.m{animation:none}}</style>` +
    (defs ? `<defs>${defs}</defs>` : '') +
    `${body}</svg>`
  )
}

export type FieldOptions = {
  motion: Motion
  prefix: string
  seed: number
  count: number
  /** Seconds for the field to travel one whole box. */
  seconds: number
  /** Which way it travels: down, up, left or right. */
  toward: 'down' | 'up' | 'left' | 'right'
  /** Sideways drift over one trip, in viewBox units. */
  slant?: number
  /** Side-to-side sway of each part: reach and seconds a sway. */
  sway?: { reach: readonly [number, number]; seconds: readonly [number, number]; kinds?: number }
  /** Turning of each part: seconds a turn. */
  spin?: { seconds: readonly [number, number]; kinds?: number }
  /** Where parts rest across the travel, as a share of the box, 0 to 1. */
  across?: readonly [number, number]
  /** One part, drawn around 0,0. */
  part: (rand: () => number, index: number) => string
}

/**
 * A field of parts that travels one box length and loops seamlessly: each part
 * is drawn twice, one box apart, so as one copy leaves the other arrives where
 * it started. At rest, the first copies sit on screen and the second ones off.
 */
export function field(options: FieldOptions): string {
  const { motion, prefix } = options
  const rand = rng(options.seed)
  const slant = options.slant ?? 0
  const isVertical = options.toward === 'down' || options.toward === 'up'
  const sign = options.toward === 'down' || options.toward === 'right' ? 1 : -1
  const travel = isVertical ? [slant, sign * VIEW] : [sign * VIEW, slant]
  motion.keyframes(prefix, `to{transform:translate(${travel[0]}px,${travel[1]}px)}`, options.seconds, 'linear')

  const sways: string[] = []
  const swayKinds = options.sway?.kinds ?? 6

  for (let k = 0; options.sway && k < swayKinds; k += 1) {
    const reach = n(between(rand, options.sway.reach))
    const secs = between(rand, options.sway.seconds)
    const axis = isVertical ? 'X' : 'Y'
    sways.push(
      motion.keyframes(
        `${prefix}w${k}`,
        `0%,50%,100%{transform:translate${axis}(0px)}25%{transform:translate${axis}(${reach}px)}75%{transform:translate${axis}(${-reach}px)}`,
        secs,
        'ease-in-out',
        rand() * secs,
      ),
    )
  }

  const spins: string[] = []
  const spinKinds = options.spin?.kinds ?? 4

  for (let k = 0; options.spin && k < spinKinds; k += 1) {
    const secs = between(rand, options.spin.seconds)
    const turn = k % 2 === 0 ? 360 : -360
    spins.push(motion.keyframes(`${prefix}s${k}`, `to{transform:rotate(${turn}deg)}`, secs, 'linear', rand() * secs))
  }

  // Widen the spread across the travel by the slant, so no gap opens at an edge.
  const reach = Math.abs(slant)
  const [lo, hi] = options.across ?? [0, 1]
  let body = ''

  for (let i = 0; i < options.count; i += 1) {
    const along = rand() * VIEW
    const side = -reach + rand() * (VIEW * (hi - lo) + 2 * reach) + VIEW * lo
    const [x, y] = isVertical ? [side, along] : [along, side]
    let inner = options.part(rand, i)

    if (spins.length) {
      inner = `<g class="m ${spins[i % spins.length]}">${inner}</g>`
    }

    if (sways.length) {
      inner = `<g class="m ${sways[(i * 7) % sways.length]}">${inner}</g>`
    }

    body +=
      `<g transform="translate(${n(x)} ${n(y)})">${inner}</g>` +
      `<g transform="translate(${n(x - (travel[0] ?? 0))} ${n(y - (travel[1] ?? 0))})">${inner}</g>`
  }

  return `<g class="m ${prefix}">${body}</g>`
}

/** A spot away from the middle of the box, where the words sit. */
export function aside(rand: () => number, keep = 0.22): [number, number] {
  for (let tries = 0; tries < 40; tries += 1) {
    const x = rand() * VIEW
    const y = rand() * VIEW

    if (Math.abs(x - VIEW / 2) > VIEW * keep || Math.abs(y - VIEW / 2) > VIEW * keep) {
      return [x, y]
    }
  }

  return [rand() * VIEW * 0.2, rand() * VIEW]
}
