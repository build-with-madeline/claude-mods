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

  return `<g class="motif">${body}</g>`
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
