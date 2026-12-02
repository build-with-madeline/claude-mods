import type { ThemeSetArgs } from 'claude-code'

import { makeColors } from './make-colors.js'

// Colors are inspired by cherry blossoms, holly and frost. No game art.

const cherry = makeColors({
  label: 'Cherry blossom',
  roles: {
    accent: '#c93a6b',
    danger: '#b3392f',
    success: '#4f8a45',
    warning: '#a86f14',
    pro: '#7a4f94',
  },
  light: {
    gray: {
      anchors: {
        'surface-0': '#fbe4ec',
        'surface-1': '#fdeef3',
        'surface-2': '#fff6f9',
        'surface-3': '#fff6f9',
        'text-primary': '#4a1226',
        'text-secondary': '#6e2c47',
        'text-muted': '#85405a',
      },
    },
  },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#2a1920',
        'surface-1': '#30202a',
        'surface-2': '#362630',
        'surface-3': '#392933',
        'text-primary': '#fde4ec',
        'text-secondary': '#e8c3d1',
        'text-muted': '#cba1b3',
      },
    },
    roles: { accent: '#f08aac', danger: '#ee7b70', success: '#8cc57f', warning: '#e0b04d', pro: '#c49ae0' },
  },
})

const christmas = makeColors({
  label: 'Christmas',
  roles: {
    accent: '#1f6b45',
    danger: '#a8232f',
    success: '#3f7d3a',
    warning: '#98680c',
    pro: '#7a4f94',
  },
  light: {
    gray: {
      anchors: {
        'surface-0': '#f4ecd8',
        'surface-1': '#f9f2e2',
        'surface-2': '#fffaee',
        'surface-3': '#fffaee',
        'text-primary': '#1c2b20',
        'text-secondary': '#394c3c',
        'text-muted': '#4f604e',
      },
    },
  },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#0f241a',
        'surface-1': '#132b1d',
        'surface-2': '#173222',
        'surface-3': '#193524',
        'text-primary': '#f6efd8',
        'text-secondary': '#d6d2b6',
        'text-muted': '#b6b89c',
      },
    },
    roles: { accent: '#e2574d', danger: '#f27a70', success: '#8cc57f', warning: '#e6b94c', pro: '#c49ae0' },
  },
})

const winter = makeColors({
  label: 'Winter',
  roles: {
    accent: '#2c6ba6',
    danger: '#b3392f',
    success: '#3f7d52',
    warning: '#a06b14',
    pro: '#6d5a9e',
  },
  light: {
    gray: {
      anchors: {
        'surface-0': '#e6f0f8',
        'surface-1': '#eff6fb',
        'surface-2': '#f8fbfe',
        'surface-3': '#f8fbfe',
        'text-primary': '#1a2838',
        'text-secondary': '#394c61',
        'text-muted': '#4e6177',
      },
    },
  },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#0b1630',
        'surface-1': '#0f1c3a',
        'surface-2': '#132345',
        'surface-3': '#152649',
        'text-primary': '#e6f2fb',
        'text-secondary': '#bdd2e6',
        'text-muted': '#9db7d0',
      },
    },
    roles: { accent: '#74b8ec', danger: '#ee7b70', success: '#7fc59a', warning: '#e0b04d', pro: '#b3a0e6' },
  },
})

export type LookName = 'cherry' | 'christmas' | 'winter'

export const LOOK_NAMES: readonly LookName[] = ['cherry', 'christmas', 'winter']

export const LOOK_PROBLEMS: Record<LookName, readonly string[]> = {
  cherry: cherry.problems,
  christmas: christmas.problems,
  winter: winter.problems,
}

export const LOOKS: Record<LookName, ThemeSetArgs> = {
  cherry: { colors: cherry.theme, backdrop: { scene: 'petals' } },
  christmas: { colors: christmas.theme, backdrop: { scene: 'lights' } },
  winter: { colors: winter.theme, backdrop: { scene: 'snow' } },
}
