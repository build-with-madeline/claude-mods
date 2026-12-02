// The library of moving backdrops. Each scene is drawn in colors taken from
// the picked accent, for light and dark mode, and rests as a finished picture
// when motion is off. The drawing lives in ./scenes/; this file names the
// scenes and carries a scene and its color through `backdrop.scene`.

import type { SceneName } from '../types/index.js'

import { normalizeHex } from './palette.js'
import { bubbles, confetti, dandelions, hearts, leaves, petals, rain, snow } from './scenes/drifting.js'
import { fireflies, lava, lights, sparkles, waves } from './scenes/glow.js'
import { aurora, clouds, constellations, shootingStars, starfield } from './scenes/sky.js'

export const SCENE_NAMES = [
  'petals',
  'snow',
  'lights',
  'fireflies',
  'aurora',
  'rain',
  'bubbles',
  'starfield',
  'shooting-stars',
  'leaves',
  'waves',
  'clouds',
  'lava',
  'confetti',
  'hearts',
  'sparkles',
  'dandelions',
  'constellations',
] as const satisfies readonly SceneName[]

export type { SceneName }

export const SCENE_LABELS: Record<SceneName, string> = {
  petals: 'Petals',
  snow: 'Snow',
  lights: 'String lights',
  fireflies: 'Fireflies',
  aurora: 'Aurora',
  rain: 'Rain',
  bubbles: 'Bubbles',
  starfield: 'Starfield',
  'shooting-stars': 'Shooting stars',
  leaves: 'Leaves',
  waves: 'Waves',
  clouds: 'Clouds',
  lava: 'Lava lamp',
  confetti: 'Confetti',
  hearts: 'Hearts',
  sparkles: 'Sparkles',
  dandelions: 'Dandelion seeds',
  constellations: 'Constellations',
}

export const SCENE_ALT: Record<SceneName, string> = {
  petals: 'Blossom petals drifting down',
  snow: 'Light snow falling',
  lights: 'A string of softly twinkling lights',
  fireflies: 'Fireflies glowing and wandering',
  aurora: 'Ribbons of aurora swaying across the sky',
  rain: 'A light rain falling at a slant',
  bubbles: 'Bubbles rising slowly',
  starfield: 'A field of stars drifting and twinkling',
  'shooting-stars': 'A starry sky with an occasional shooting star',
  leaves: 'Leaves tumbling down',
  waves: 'Waves rolling along the bottom',
  clouds: 'Soft clouds drifting by',
  lava: 'Glowing blobs rising and sinking like a lava lamp',
  confetti: 'Confetti fluttering down',
  hearts: 'Small hearts floating upward',
  sparkles: 'Sparkles glinting on and off',
  dandelions: 'Dandelion seeds floating on the breeze',
  constellations: 'Star figures joined by faint lines',
}

/** The color each scene takes when its name comes with none. */
export const SCENE_DEFAULT_HEX: Record<SceneName, string> = {
  petals: '#c93a6b',
  snow: '#2c6ba6',
  lights: '#a8232f',
  fireflies: '#b59a2a',
  aurora: '#2f9e7a',
  rain: '#4a6f9c',
  bubbles: '#2f8fb0',
  starfield: '#4b5fa8',
  'shooting-stars': '#5a4fb0',
  leaves: '#c0632b',
  waves: '#2a7fa0',
  clouds: '#6f8fb5',
  lava: '#d0532f',
  confetti: '#8a4fc9',
  hearts: '#d6336c',
  sparkles: '#c9a23a',
  dandelions: '#7f9a3a',
  constellations: '#3f5fb0',
}

const DRAW: Record<SceneName, (hex: string) => string> = {
  petals,
  snow,
  lights,
  fireflies,
  aurora,
  rain,
  bubbles,
  starfield,
  'shooting-stars': shootingStars,
  leaves,
  waves,
  clouds,
  lava,
  confetti,
  hearts,
  sparkles,
  dandelions,
  constellations,
}

/** True for a scene in the library; `'none'` and anything else are false. */
export const isSceneName = (value: string): value is SceneName => Object.hasOwn(DRAW, value)

// Drawn scenes, newest last, so a pane switching between a few picks redraws none.
const drawn = new Map<string, string>()
const KEEP = 48

/** The scene as an SVG string, drawn in colors taken from `hex`. */
export function sceneSvg(name: SceneName, hex: string): string {
  const picked = normalizeHex(hex)

  if (picked === null) {
    throw Error(`sceneSvg takes a hex color such as #c93a6b; got "${hex}".`)
  }

  if (!isSceneName(name)) {
    throw Error(`sceneSvg takes a scene from SCENE_NAMES; got "${String(name)}".`)
  }

  const key = `${name}~${picked}`
  let svg = drawn.get(key)

  if (svg === undefined) {
    svg = DRAW[name](picked)
  } else {
    drawn.delete(key)
  }

  drawn.set(key, svg)

  if (drawn.size > KEEP) {
    const oldest = drawn.keys().next().value

    if (oldest !== undefined) {
      drawn.delete(oldest)
    }
  }

  return svg
}

/**
 * The value for `backdrop.scene`: the name and its color, as `petals_c93a6b`.
 * The host takes only letters, digits, `_` and `-` there, and names use `-`.
 */
export function encodeScene(name: SceneName, hex: string): string {
  const picked = normalizeHex(hex)

  if (picked === null || !isSceneName(name)) {
    throw Error(`encodeScene takes a scene name and a hex color; got "${String(name)}" and "${hex}".`)
  }

  return `${name}_${picked.slice(1)}`
}

/**
 * The scene and color in a `backdrop.scene` value, or null if it names no
 * scene. A bare name, such as the older `petals`, takes its default color.
 */
export function decodeScene(value: string): { name: SceneName; hex: string } | null {
  const [name = '', color, ...rest] = value.trim().split('_')

  if (rest.length > 0 || !isSceneName(name)) {
    return null
  }

  if (color === undefined) {
    return { name, hex: SCENE_DEFAULT_HEX[name] }
  }

  const hex = normalizeHex(color)

  return hex === null ? null : { name, hex }
}

/**
 * Each scene in its default color, for callers that name a scene with no
 * color. Drawn on first read.
 */
export const SCENES = {} as Record<SceneName, string>

for (const name of SCENE_NAMES) {
  Object.defineProperty(SCENES, name, { enumerable: true, get: () => sceneSvg(name, SCENE_DEFAULT_HEX[name]) })
}
