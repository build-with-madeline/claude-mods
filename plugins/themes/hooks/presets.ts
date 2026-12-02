import type { EngineInterface } from 'claude-code'

import { normalizeHex } from './palette.js'
import type { SceneName } from './scenes.js'

// What is picked now and the saved presets, kept in the plugin's store under
// `current` and `presets`. Built-in presets live here in code, never in the
// store, so they can't be deleted or overwritten.

export type SceneChoice = SceneName | 'none'

export type ThemePick = { hex: string; scene: SceneChoice }

export type Preset = { name: string; hex: string; scene: SceneChoice; builtIn: boolean }

export type StoreHolder = Pick<EngineInterface, 'store'>

const CURRENT = 'current'
const PRESETS = 'presets'
// 0.1.x kept the scene choice apart, as 'on' or 'off'.
const LEGACY_SCENE = 'scene'
const SCENES: readonly SceneChoice[] = ['none', 'petals', 'lights', 'snow']
// `/themes off` is a command, so no preset may take that name.
const RESERVED = ['off']
const MAX_NAME = 40

export const BUILT_INS: readonly Preset[] = [
  { name: 'Cherry', hex: '#c93a6b', scene: 'petals', builtIn: true },
  { name: 'Christmas', hex: '#a8232f', scene: 'lights', builtIn: true },
  { name: 'Winter', hex: '#2c6ba6', scene: 'snow', builtIn: true },
]

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

const builtIn = (name: string) => BUILT_INS.find(preset => same(preset.name, name))

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isScene = (value: unknown): value is SceneChoice =>
  typeof value === 'string' && (SCENES as readonly string[]).includes(value)

function readPick(value: unknown): ThemePick | null {
  if (!isRecord(value) || typeof value.hex !== 'string' || !isScene(value.scene)) {
    return null
  }

  const hex = normalizeHex(value.hex)

  return hex === null ? null : { hex, scene: value.scene }
}

async function read($: StoreHolder, key: string): Promise<unknown> {
  try {
    return await $.store.get(key)
  } catch {
    return undefined
  }
}

/** The stored pick, or null. A 0.1.x look name loads as its preset. */
export async function loadCurrent($: StoreHolder): Promise<ThemePick | null> {
  const stored = await read($, CURRENT)

  if (typeof stored === 'string') {
    const preset = builtIn(stored)

    if (!preset) {
      return null
    }

    const isSceneOff = (await read($, LEGACY_SCENE)) === 'off'
    const pick: ThemePick = { hex: preset.hex, scene: isSceneOff ? 'none' : preset.scene }

    // Rewrite it in the new shape once. A failed write only means the next
    // load migrates again.
    try {
      await saveCurrent($, pick)
      await $.store.delete(LEGACY_SCENE)
    } catch {
      // Keep the migrated pick for this session.
    }

    return pick
  }

  return readPick(stored)
}

export async function saveCurrent($: StoreHolder, pick: ThemePick): Promise<void> {
  await $.store.set(CURRENT, { hex: pick.hex, scene: pick.scene })
}

export async function clearCurrent($: StoreHolder): Promise<void> {
  await $.store.delete(CURRENT)
}

async function savedPresets($: StoreHolder): Promise<Preset[]> {
  const stored = await read($, PRESETS)

  if (!Array.isArray(stored)) {
    return []
  }

  return stored.flatMap((entry: unknown) => {
    const pick = readPick(entry)
    const name = isRecord(entry) ? entry.name : undefined

    return pick && typeof name === 'string' && name.trim() !== '' && !builtIn(name)
      ? [{ name: name.trim(), ...pick, builtIn: false }]
      : []
  })
}

const toStore = (presets: readonly Preset[]) =>
  presets.map(({ name, hex, scene }) => ({ name, hex, scene }))

/** Built-in presets first, then saved ones in the order saved. */
export async function listPresets($: StoreHolder): Promise<Preset[]> {
  return [...BUILT_INS, ...(await savedPresets($))]
}

/** A preset by name, any case. */
export async function findPreset($: StoreHolder, name: string): Promise<Preset | undefined> {
  return (await listPresets($)).find(preset => same(preset.name, name))
}

/** Saves or replaces a preset. Returns what's wrong, or null once saved. */
export async function savePreset($: StoreHolder, name: string, pick: ThemePick): Promise<string | null> {
  const trimmed = name.trim()

  if (trimmed === '') {
    return 'Give the preset a name.'
  }

  if (trimmed.length > MAX_NAME) {
    return `Keep the name to ${MAX_NAME} characters.`
  }

  const taken = builtIn(trimmed)

  if (taken) {
    return `${taken.name} is a built-in preset. Pick another name.`
  }

  if (RESERVED.some(word => same(word, trimmed))) {
    return `"${trimmed}" is a command. Pick another name.`
  }

  const hex = normalizeHex(pick.hex)

  if (hex === null) {
    return `${pick.hex} isn't a hex color. Use one like #c93a6b.`
  }

  if (!isScene(pick.scene)) {
    return `Pick a scene: ${SCENES.join(', ')}.`
  }

  const kept = (await savedPresets($)).filter(preset => !same(preset.name, trimmed))
  await $.store.set(PRESETS, toStore([...kept, { name: trimmed, hex, scene: pick.scene, builtIn: false }]))

  return null
}

/** Deletes a saved preset. Returns what's wrong, or null once deleted. */
export async function deletePreset($: StoreHolder, name: string): Promise<string | null> {
  const taken = builtIn(name)

  if (taken) {
    return `${taken.name} is a built-in preset and can't be deleted.`
  }

  const saved = await savedPresets($)
  const kept = saved.filter(preset => !same(preset.name, name))

  if (kept.length === saved.length) {
    return `No preset named ${name.trim()}.`
  }

  await $.store.set(PRESETS, toStore(kept))

  return null
}
