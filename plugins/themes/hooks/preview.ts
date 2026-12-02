import type { ThemeColorInputs } from 'claude-code'

import { makeColors } from './make-colors.js'
import { lookFromColor } from './palette.js'
import type { SceneName } from './scenes.js'

// A still drawing of the app in the picked look: light and dark side by side,
// each with its page, sidebar, an accent button, a link, the person's bubble
// and a small mark for the scene. Words are drawn as bars, so no fonts. It
// changes nothing in the app.

const FRAME = { width: 300, height: 210, gap: 20, pad: 10 }

type Part = {
  page: string
  sidebar: string
  text: string
  muted: string
  accent: string
  onAccent: string
  link: string
  bubble: string
  bubbleText: string
  motif: string
}

// The app's own dark grays, which a look leaves in place.
let stockDark: ThemeColorInputs | undefined

function darkGrays(): ThemeColorInputs {
  stockDark ??= makeColors({ label: 'Stock', roles: {} }).theme.inputs.dark ?? {}

  return stockDark
}

const color = (inputs: ThemeColorInputs, key: string, fallback: string): string => inputs[key] ?? fallback

function parts(hex: string): { light: Part; dark: Part; accent: string } {
  const look = lookFromColor(hex, 'none')
  const light = look.args.colors?.inputs.light ?? {}
  const dark = { ...darkGrays(), ...(look.args.colors?.inputs.dark ?? {}) }

  return {
    accent: look.accent,
    light: {
      page: color(light, 'gray-20', '#f9f9f7'),
      sidebar: color(light, 'gray-10', '#fbfbfa'),
      text: color(light, 'gray-900', '#0b0b0b'),
      muted: color(light, 'gray-400', '#73726c'),
      accent: color(light, 'role-accent-fill', look.accent),
      onAccent: color(light, 'role-accent-on', '#ffffff'),
      link: color(light, 'role-accent-600', look.accent),
      bubble: color(light, 'bg-user-message', '#ffffff'),
      bubbleText: color(light, 'text-user-message', '#1a1a1a'),
      motif: color(light, 'role-accent-300', look.accent),
    },
    dark: {
      page: color(dark, 'gray-900', '#0b0b0b'),
      sidebar: color(dark, 'gray-850', '#151515'),
      text: color(dark, 'gray-50', '#f0efec'),
      muted: color(dark, 'gray-400', '#9c9a92'),
      accent: color(dark, 'role-accent-fill', look.accent),
      onAccent: color(dark, 'role-accent-on', '#ffffff'),
      link: color(dark, 'role-accent-300', look.accent),
      bubble: color(dark, 'bg-user-message', '#2a2a2a'),
      bubbleText: color(dark, 'text-user-message', '#ffffff'),
      motif: color(dark, 'role-accent-300', look.accent),
    },
  }
}

const rect = (x: number, y: number, w: number, h: number, fill: string, r = 0) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`

// A line of words, drawn as a rounded bar.
const words = (x: number, y: number, w: number, fill: string, h = 6) => rect(x, y, w, h, fill, h / 2)

function motif(scene: SceneName, x: number, y: number, part: Part): string {
  let body = ''

  if (scene === 'petals') {
    const spots: [number, number, number][] = [[0, 6, 20], [22, 0, -30], [40, 14, 60], [12, 24, 10], [54, 2, -50]]

    for (const [dx, dy, turn] of spots) {
      body += `<ellipse cx="${x + dx}" cy="${y + dy}" rx="6" ry="3.5" fill="${part.motif}" transform="rotate(${turn} ${x + dx} ${y + dy})"/>`
    }
  }

  if (scene === 'lights') {
    const bulbs = ['#e2574d', '#3f9d5a', '#e6b94c', '#4f8fd8', '#e2574d']
    body += `<path d="M${x - 4} ${y} Q${x + 30} ${y + 22} ${x + 64} ${y}" stroke="${part.muted}" stroke-width="1.5" fill="none"/>`
    bulbs.forEach((bulb, i) => {
      const t = (i + 0.5) / bulbs.length
      const bx = x - 4 + t * 68
      const by = y + 2 * t * (1 - t) * 22 + 4
      body += `<circle cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" r="4" fill="${bulb}"/>`
    })
  }

  if (scene === 'snow') {
    const flakes: [number, number, number][] = [[0, 4, 3], [18, 16, 2], [34, 2, 3.5], [48, 20, 2.5], [62, 8, 3], [8, 26, 2]]

    for (const [dx, dy, r] of flakes) {
      body += `<circle cx="${x + dx}" cy="${y + dy}" r="${r}" fill="${part.motif}"/>`
    }
  }

  body += MARKS[scene]?.(x, y, part.motif) ?? ''

  return `<g class="motif">${body}</g>`
}

type Spot = [number, number, number]

const circles = (x: number, y: number, spots: Spot[], paint: string) =>
  spots.map(([dx, dy, r]) => `<circle cx="${x + dx}" cy="${y + dy}" r="${r}" ${paint}/>`).join('')

const star4 = (px: number, py: number, s: number, fill: string) =>
  `<path d="M${px} ${py - s}Q${px} ${py} ${px + s} ${py}Q${px} ${py} ${px} ${py + s}Q${px} ${py} ${px - s} ${py}Q${px} ${py} ${px} ${py - s}Z" fill="${fill}"/>`

const heart = (cx: number, cy: number, s: number, fill: string) =>
  `<path d="M${cx} ${cy + s}C${cx - s * 1.6} ${cy} ${cx - s * 0.7} ${cy - s * 1.2} ${cx} ${cy - s * 0.4}` +
  `C${cx + s * 0.7} ${cy - s * 1.2} ${cx + s * 1.6} ${cy} ${cx} ${cy + s}Z" fill="${fill}"/>`

const tilted = (tag: string, x: number, y: number, spots: Spot[], size: (cx: number, cy: number) => string, fill: string) =>
  spots
    .map(([dx, dy, turn]) => `<${tag} ${size(x + dx, y + dy)} fill="${fill}" transform="rotate(${turn} ${x + dx} ${y + dy})"/>`)
    .join('')

// Small still marks for the rest of the scene library, each about 66 by 26.
const MARKS: Partial<Record<SceneName, (x: number, y: number, fill: string) => string>> = {
  fireflies: (x, y, fill) =>
    circles(x, y, [[4, 18, 6], [38, 20, 6]], `fill="${fill}" fill-opacity="0.25"`) +
    circles(x, y, [[4, 18, 2.5], [22, 6, 2], [38, 20, 2.5], [58, 10, 2]], `fill="${fill}"`),
  aurora: (x, y, fill) =>
    `<path d="M${x - 2} ${y + 18}C${x + 18} ${y + 4} ${x + 40} ${y + 26} ${x + 66} ${y + 10}" stroke="${fill}" stroke-width="6" stroke-opacity="0.6" fill="none"/>`,
  rain: (x, y, fill) =>
    [0, 14, 28, 42, 56].map((dx, i) => `<path d="M${x + dx + 4} ${y + (i % 2) * 6}l-3 14" stroke="${fill}" stroke-width="1.5"/>`).join(''),
  bubbles: (x, y, fill) => circles(x, y, [[6, 16, 5], [26, 6, 4], [44, 18, 6], [60, 6, 3]], `stroke="${fill}" stroke-width="1.2" fill="none"`),
  starfield: (x, y, fill) => circles(x, y, [[2, 4, 1.5], [14, 20, 1], [26, 8, 2], [40, 24, 1.2], [52, 2, 1.5], [62, 16, 1]], `fill="${fill}"`),
  'shooting-stars': (x, y, fill) =>
    `<path d="M${x + 6} ${y + 2}L${x + 50} ${y + 20}" stroke="${fill}" stroke-width="1.5" stroke-opacity="0.7"/>` +
    circles(x, y, [[50, 20, 2.5], [14, 22, 1.2], [62, 4, 1.2]], `fill="${fill}"`),
  leaves: (x, y, fill) =>
    tilted('ellipse', x, y, [[4, 10, 30], [26, 2, -40], [44, 16, 70], [60, 4, -10]], (cx, cy) => `cx="${cx}" cy="${cy}" rx="7" ry="3"`, fill),
  waves: (x, y, fill) =>
    `<path d="M${x - 2} ${y + 14}q8 -8 16 0t16 0t16 0t16 0" stroke="${fill}" stroke-width="2.5" fill="none"/>` +
    `<path d="M${x + 6} ${y + 24}q8 -8 16 0t16 0t16 0" stroke="${fill}" stroke-width="2" stroke-opacity="0.6" fill="none"/>`,
  clouds: (x, y, fill) =>
    circles(x, y, [[14, 16, 8], [26, 10, 10], [38, 16, 8]], `fill="${fill}"`) +
    `<rect x="${x + 6}" y="${y + 16}" width="40" height="8" rx="4" fill="${fill}"/>`,
  lava: (x, y, fill) => circles(x, y, [[10, 16, 9], [36, 8, 7], [56, 20, 5]], `fill="${fill}" fill-opacity="0.7"`),
  confetti: (x, y, fill) =>
    tilted('rect', x, y, [[4, 4, 20], [20, 16, -30], [36, 2, 60], [50, 18, 10], [62, 6, -50]], (cx, cy) => `x="${cx}" y="${cy}" width="4" height="8"`, fill),
  hearts: (x, y, fill) => heart(x + 8, y + 14, 6, fill) + heart(x + 30, y + 6, 4, fill) + heart(x + 50, y + 16, 5, fill),
  sparkles: (x, y, fill) => star4(x + 8, y + 12, 7, fill) + star4(x + 32, y + 6, 5, fill) + star4(x + 54, y + 16, 8, fill),
  dandelions: (x, y, fill) =>
    [[10, 12], [40, 6]]
      .map(([dx = 0, dy = 0]) => {
        const [px, py] = [x + dx, y + dy]
        const rays = [-60, -30, 0, 30, 60]
          .map(a => `M${px} ${py}l${(Math.sin((a * Math.PI) / 180) * 8).toFixed(1)} ${(-Math.cos((a * Math.PI) / 180) * 8).toFixed(1)}`)
          .join('')

        return `<path d="${rays}M${px} ${py}v10" stroke="${fill}" stroke-width="1.2" fill="none"/>`
      })
      .join(''),
  constellations: (x, y, fill) =>
    `<path d="M${x + 2} ${y + 20}L${x + 18} ${y + 6}L${x + 36} ${y + 14}L${x + 60} ${y + 2}" stroke="${fill}" stroke-width="1" stroke-opacity="0.6" fill="none"/>` +
    circles(x, y, [[2, 20, 2], [18, 6, 2.5], [36, 14, 2], [60, 2, 2.5]], `fill="${fill}"`),
}

function frame(left: number, top: number, part: Part, scene: SceneName | 'none'): string {
  const { width, height, pad } = FRAME
  const side = 70
  const body = left + side + pad * 1.5
  const room = width - side - pad * 3
  let svg = rect(left, top, width, height, part.page, 10)

  // Sidebar with a few chat names.
  svg += rect(left, top, side, height, part.sidebar, 10)
  svg += rect(left + side - 10, top, 10, height, part.sidebar)
  svg += words(left + pad, top + 16, 44, part.text)
  svg += words(left + pad, top + 32, 36, part.muted)
  svg += words(left + pad, top + 46, 40, part.muted)
  svg += words(left + pad, top + 60, 30, part.muted)

  // The reply: a heading, words, and a link underlined. The first lines stop
  // short of the scene's mark in the corner.
  svg += words(body, top + 16, 90, part.text, 8)
  svg += words(body, top + 34, room - 80, part.text)
  svg += words(body, top + 46, room - 60, part.text)
  svg += words(body, top + 60, 70, part.link)
  svg += rect(body, top + 68, 70, 1.5, part.link)

  // An accent button with its words.
  svg += rect(body, top + 82, 76, 24, part.accent, 6)
  svg += words(body + 16, top + 91, 44, part.onAccent)

  // The person's bubble, on the right.
  const bubbleWidth = 120
  const bubbleLeft = left + width - pad - bubbleWidth
  svg += rect(bubbleLeft, top + 120, bubbleWidth, 40, part.bubble, 12)
  svg += words(bubbleLeft + 12, top + 131, bubbleWidth - 24, part.bubbleText)
  svg += words(bubbleLeft + 12, top + 145, bubbleWidth - 50, part.bubbleText)

  // The message box at the foot.
  svg += rect(body, top + height - 34, room, 24, part.sidebar, 8)
  svg += words(body + 10, top + height - 25, 60, part.muted)

  if (scene !== 'none') {
    svg += motif(scene, left + width - pad - 66, top + 14, part)
  }

  return svg
}

/** A still drawing of the look for this color and scene, light beside dark. */
export function previewSvg(hex: string, scene: SceneName | 'none'): string {
  const { light, dark } = parts(hex)
  const { width, height, gap } = FRAME
  const total = width * 2 + gap

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${height}" preserveAspectRatio="xMidYMid meet">` +
    frame(0, 0, light, scene) +
    frame(width + gap, 0, dark, scene) +
    '</svg>'
  )
}
