import type { ThemeColorInputs, ThemeSetArgs } from 'claude-code'

import { checkColors, makeColors } from './make-colors.js'
import { encodeScene } from './scenes.js'
import type { SceneName } from './scenes.js'

// One picked color becomes a whole look. The accent is the pick itself in both
// modes. Light mode takes pale tints of its hue for surfaces and a deep shade
// for text. Dark mode, and the red, green, amber, pro, tooltip and git colors,
// stay the app's own: their keys are left out so the app paints its own.

export type Look = {
  args: ThemeSetArgs
  /** The accent the look uses: the pick, or the pick nudged until it reads. */
  accent: string
  nudged: boolean
  problems: string[]
}

type Hex = `#${string}`
type Lch = [number, number, number]

const LIGHT_TEXT = '#1a1a1a'
const WHITE = '#ffffff'
const READABLE = 4.5
// A button has to stand out from the page it sits on.
const FILL_ON_PAGE = 2
// How far, in OKLCH lightness, the hover fill sits from the fill.
const HOVER_STEP = 0.04
const KEPT_APP_COLORS = /^role-(danger|success|warning|pro|tooltip)-|-git-/

// Light anchors, as OKLCH lightness. Chroma is capped so surfaces stay pale.
const LIGHT_ANCHORS = {
  'surface-0': { l: 0.955, c: 0.03 },
  'surface-1': { l: 0.97, c: 0.024 },
  'surface-2': { l: 0.985, c: 0.018 },
  'surface-3': { l: 0.985, c: 0.018 },
  'text-primary': { l: 0.24, c: 0.06 },
  'text-secondary': { l: 0.38, c: 0.06 },
  'text-muted': { l: 0.47, c: 0.048 },
} as const

const BUBBLE = {
  light: { l: 0.9, c: 0.07, step: 0.01 },
  dark: { l: 0.38, c: 0.09, step: -0.01 },
} as const

/** `#rrggbb` in lowercase, from `c93a6b`, `#C93A6B` or `#c3a`; null for anything else. */
export function normalizeHex(input: string): string | null {
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(input.trim())

  if (!match?.[1]) {
    return null
  }

  const digits = match[1].toLowerCase()

  return digits.length === 3
    ? `#${[...digits].map(digit => digit + digit).join('')}`
    : `#${digits}`
}

const channels = (hex: string): [number, number, number] => [
  parseInt(hex.slice(1, 3), 16) / 255,
  parseInt(hex.slice(3, 5), 16) / 255,
  parseInt(hex.slice(5, 7), 16) / 255,
]

const toLinear = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const fromLinear = (c: number): number => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)

const luminance = (hex: string): number => {
  const [r, g, b] = channels(hex).map(toLinear) as [number, number, number]

  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG contrast ratio of two `#rrggbb` colors, 1 to 21. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]

  return (hi + 0.05) / (lo + 0.05)
}

function toOklch(hex: string): Lch {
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

const toHex = (rgb: readonly number[]): Hex =>
  `#${rgb
    .map(c => Math.round(Math.min(1, Math.max(0, c)) * 255).toString(16).padStart(2, '0'))
    .join('')}`

// The color at this lightness and hue, with chroma lowered until it fits sRGB.
function oklchHex(L: number, C: number, H: number): Hex {
  for (let c = C; c > 0; c -= 0.002) {
    const rgb = oklchToRgb(L, c, H)

    if (rgb.every(v => v >= -1e-4 && v <= 1 + 1e-4)) {
      return toHex(rgb)
    }
  }

  return toHex(oklchToRgb(L, 0, H))
}

export type SwatchCell = {
  /** The button key's tail, such as `red-1` (lightest) to `red-5` (deepest). */
  key: string
  hue: string
  /** 1 (light) to 5 (deep). */
  shade: number
  hex: Hex
}

// Twelve hues 30 degrees apart in OKLCH, from red, then gray. Each column holds
// one chroma and steps lightness down, so a row reads as one shade across the
// wheel. Out of gamut, oklchHex lowers the chroma until it fits.
const SWATCH_HUES = ['Red', 'Orange', 'Gold', 'Yellow', 'Lime', 'Green', 'Teal', 'Cyan', 'Blue', 'Indigo', 'Purple', 'Pink']
const SWATCH_START = 25
const SWATCH_CHROMA = 0.15
const SWATCH_SHADES = [0.84, 0.73, 0.62, 0.51, 0.4]

/** The pane's color grid: 5 rows of shades, light to deep, by 13 columns. */
export const SWATCH_GRID: readonly (readonly SwatchCell[])[] = SWATCH_SHADES.map((l, row) => [
  ...SWATCH_HUES.map((hue, column) => ({
    key: `${hue.toLowerCase()}-${row + 1}`,
    hue,
    shade: row + 1,
    hex: oklchHex(l, SWATCH_CHROMA, SWATCH_START + column * 30),
  })),
  { key: `gray-${row + 1}`, hue: 'Gray', shade: row + 1, hex: oklchHex(l, 0, 0) },
])

const lightAnchors = ([, c, h]: Lch) =>
  Object.fromEntries(
    Object.entries(LIGHT_ANCHORS).map(([name, spot]) => [name, oklchHex(spot.l, Math.min(c, spot.c), h)]),
  ) as { 'surface-0': Hex; 'text-primary': Hex } & Record<string, Hex>

type Made = ReturnType<typeof makeColors>

const build = (accent: string, lch: Lch): Made =>
  withButtonInk(
    makeColors({
      label: `Theme ${accent}`,
      roles: { accent: { seed: accent, stops: { 450: accent } } },
      light: { gray: { anchors: lightAnchors(lch) } },
    }),
  )

const refuses = (problems: readonly string[]) => problems.some(line => line.startsWith("Desktop won't paint"))

// Text on the accent: light or dark, whichever reads better on that fill.
const inkOn = (fill: string): Hex => (contrast(WHITE, fill) >= contrast(LIGHT_TEXT, fill) ? WHITE : LIGHT_TEXT)

// Hover is the fill a little darker, or a little lighter when darker would
// stop the button text reading.
function hoverOf(fill: string, on: string): Hex {
  const [l, c, h] = toOklch(fill)
  const darker = oklchHex(Math.max(0, l - HOVER_STEP), c, h)

  return contrast(on, darker) >= READABLE ? darker : oklchHex(Math.min(1, l + HOVER_STEP), c, h)
}

// makeColors picks light button text whenever it can; set the text, and the
// hover fill it sits on, to whichever of light or dark reads better.
function withButtonInk(made: Made): Made {
  const { light, dark } = made.theme.inputs
  const fix = (half: ThemeColorInputs | undefined): ThemeColorInputs | undefined => {
    const fill = half?.['role-accent-fill']

    if (!half || !fill) {
      return half
    }

    const on = inkOn(fill)

    return { ...half, 'role-accent-on': on, 'role-accent-fill-hover': hoverOf(fill, on) }
  }
  const theme = { ...made.theme, inputs: { ...made.theme.inputs, light: fix(light), dark: fix(dark) } }

  return { theme, problems: checkColors(theme) }
}

// Light page is gray-20, dark page gray-900 (surface-0 in each mode).
function reads(made: Made): boolean {
  const { light, dark } = made.theme.inputs

  if (!light || !dark || refuses(made.problems)) {
    return false
  }

  return [
    [light, light['gray-20']],
    [dark, dark['gray-900']],
  ].every(([half, page]) => {
    const inputs = half as ThemeColorInputs
    const fill = inputs['role-accent-fill'] ?? ''
    const on = inputs['role-accent-on'] ?? ''

    return (
      contrast(on, fill) >= READABLE &&
      contrast(on, inputs['role-accent-fill-hover'] ?? '') >= READABLE &&
      contrast(fill, (page as string | undefined) ?? '') >= FILL_ON_PAGE
    )
  })
}

// Lightness candidates nearest the pick first, so a nudge moves it the least.
function nudges(L: number): number[] {
  const steps: number[] = []

  for (let l = 0.2; l <= 0.9001; l += 0.01) {
    steps.push(Math.round(l * 100) / 100)
  }

  return steps.sort((a, b) => Math.abs(a - L) - Math.abs(b - L))
}

// A tint of the accent for the person's bubble, moved away from mid-gray until
// its text reads.
function bubble(mode: 'light' | 'dark', [, c, h]: Lch): { bg: Hex; text: Hex } {
  const spot = BUBBLE[mode]

  for (let l = spot.l; l > 0 && l < 1; l += spot.step) {
    const bg = oklchHex(l, Math.min(c, spot.c), h)
    const text = inkOn(bg)

    if (contrast(text, bg) >= READABLE) {
      return { bg, text }
    }
  }

  return mode === 'light' ? { bg: WHITE, text: LIGHT_TEXT } : { bg: LIGHT_TEXT, text: WHITE }
}

const strip = (inputs: ThemeColorInputs | undefined, isDark: boolean): ThemeColorInputs =>
  Object.fromEntries(
    Object.entries(inputs ?? {}).filter(
      ([key]) => !KEPT_APP_COLORS.test(key) && !(isDark && key.startsWith('gray-')),
    ),
  )

/** The whole look for one picked color and a scene, or `'none'` for no scene. */
export function lookFromColor(hex: string, scene: SceneName | 'none'): Look {
  const picked = normalizeHex(hex)

  if (picked === null) {
    throw Error(`lookFromColor takes a hex color such as #c93a6b; got "${hex}".`)
  }

  const lch = toOklch(picked)
  let accent = picked
  let made = build(accent, lch)

  if (!reads(made)) {
    for (const l of nudges(lch[0])) {
      const candidate = oklchHex(l, lch[1], lch[2])
      const tried = build(candidate, lch)

      if (reads(tried)) {
        accent = candidate
        made = tried
        break
      }
    }
  }

  const light = bubble('light', lch)
  const dark = bubble('dark', lch)
  const colors = {
    ...made.theme,
    inputs: {
      light: {
        ...strip(made.theme.inputs.light, false),
        'bg-user-message': light.bg,
        'text-user-message': light.text,
      },
      dark: {
        ...strip(made.theme.inputs.dark, true),
        'bg-user-message': dark.bg,
        'text-user-message': dark.text,
      },
    },
  }
  // The scene is drawn in the pick itself, carried as `petals_c93a6b`.
  const args: ThemeSetArgs = scene === 'none' ? { colors } : { colors, backdrop: { scene: encodeScene(scene, picked) } }

  return { args, accent, nudged: accent !== picked, problems: checkColors(colors) }
}
