import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, ThemeSetArgs } from 'claude-code'

import type { Draft, ThemePick, Trial } from '../types/index.js'
import { lookFromColor, normalizeHex } from './palette.js'
import type { Look } from './palette.js'
import {
  clearCurrent,
  deletePreset,
  findPreset,
  listPresets,
  loadCurrent,
  savePreset,
  saveCurrent,
} from './presets.js'
import type { Preset } from './presets.js'
import { previewSvg } from './preview.js'
import { SCENE_ALT, decodeScene, isSceneName, sceneSvg } from './scenes.js'
import { TRY_SECONDS, paneView } from './ui.js'
import type { Handlers, UI } from './ui.js'

type Engine = EngineInterface

const PLUGIN = 'themes'
const COMMAND = 'themes'
const PANE = 'theme'
const TITLE = 'Theme'
const TRY_MS = TRY_SECONDS * 1000
const NOT_HERE = 'Themes show in the Claude desktop and mobile apps, not the terminal.'
const FIRST_DRAFT: Draft = { hex: '#c93a6b', scene: 'petals', isNaming: false }

// Change a tag when that value's fields change: it declines what an earlier version stored.
const draftAtom = atom({ plugin: 'themes', key: 'draft' } as const, FIRST_DRAFT, { shape: 'draft-1' })
const fieldAtom = atom({ plugin: 'themes', key: 'field' } as const, FIRST_DRAFT.hex, { shape: 'field-1' })
const trialAtom = atom({ plugin: 'themes', key: 'trial' } as const, null, { shape: 'trial-1' })
const messageAtom = atom({ plugin: 'themes', key: 'message' } as const, null, { shape: 'message-1' })

// lookFromColor and previewSvg take a few ms to tens of ms, and a pane redraws
// often, so keep the last few.
const MEMO_SIZE = 16
const memo = new Map<string, { look: Look; preview: string }>()

function built(pick: ThemePick): { look: Look; preview: string } {
  const id = `${pick.hex}|${pick.scene}`
  let entry = memo.get(id)

  if (!entry) {
    entry = { look: lookFromColor(pick.hex, pick.scene), preview: previewSvg(pick.hex, pick.scene) }
    memo.set(id, entry)

    if (memo.size > MEMO_SIZE) {
      memo.delete(memo.keys().next().value as string)
    }
  }

  return entry
}

const argsOf = (pick: ThemePick): ThemeSetArgs => built(pick).look.args

const pickOf = (from: ThemePick): ThemePick => ({ hex: from.hex, scene: from.scene })

async function setMessage($: Engine, text: string | null): Promise<void> {
  await update($, messageAtom, () => text)
}

const showsThemes = (surfaces: readonly string[]) => surfaces.some(s => s === 'desktop' || s === 'mobile')

// The 20 second trial, held in memory beside its copy in state. Try, Keep,
// Undo, Apply, Off and a revert run one at a time (`inTurn`), so the second
// sees what the first did. Each claims the trial before its first await:
// `claimTrial` hands it over once and moves `id`. A theme set by someone else
// claims it outside the turn, so an action checks `id` after each await and
// stops once it moved.
const trialClock: { trial: Trial | null; pending: { cancel: () => void } | null; id: number } = {
  trial: null,
  pending: null,
  id: 0,
}

function claimTrial(): Trial | null {
  const trial = trialClock.trial
  trialClock.id += 1
  trialClock.pending?.cancel()
  trialClock.pending = null
  trialClock.trial = null

  return trial
}

let turn: Promise<unknown> = Promise.resolve()

function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const done = turn.then(work, work)
  turn = done.catch(() => {})

  return done
}

async function stopTrial($: Engine): Promise<void> {
  claimTrial()
  await update($, trialAtom, () => null)
}

// Back to what the app had before a claimed trial; the app's own look if nothing.
async function revert($: Engine, trial: Trial): Promise<void> {
  const id = trialClock.id
  await update($, trialAtom, () => null)

  if (id !== trialClock.id) {
    return
  }

  if (trial.previous) {
    await $.theme.set(argsOf(trial.previous))
  } else {
    await $.theme.clear()
  }

  if (id !== trialClock.id) {
    return
  }

  await setMessage($, 'Back to the theme you had.')
}

// Someone else set or cleared the theme during a trial: their look stands, so
// the trial ends here with nothing to go back to.
function dropTrialFor($: Engine, caller: string): void {
  if (caller === PLUGIN) {
    return
  }

  if (claimTrial()) {
    void inTurn(() => update($, trialAtom, () => null)).catch(() => {})
  }
}

const tryIt = ($: Engine) => inTurn(() => tryNow($))

async function tryNow($: Engine): Promise<void> {
  const running = claimTrial()
  const id = trialClock.id
  const draft = await read($, draftAtom)
  // A second Try keeps the first one's "before", so Undo still goes all the way back.
  const previous = running ? running.previous : await loadCurrent($)

  if (id !== trialClock.id) {
    return
  }

  const trial: Trial = { pick: pickOf(draft), previous }
  trialClock.trial = trial
  trialClock.pending = $.clock.after(TRY_MS, () => {
    void inTurn(async () => {
      const due = id === trialClock.id ? claimTrial() : null

      if (due) {
        await revert($, due)
      }
    }).catch(() => {})
  })
  await $.theme.set(argsOf(draft))

  if (id !== trialClock.id) {
    return
  }

  await update($, trialAtom, () => trial)

  if (id !== trialClock.id) {
    return
  }

  await setMessage($, null)
}

const keep = ($: Engine) =>
  inTurn(async () => {
    const trial = claimTrial()

    if (!trial) {
      return
    }

    await update($, trialAtom, () => null)
    await saveCurrent($, trial.pick)
    await setMessage($, 'Kept.')
  })

const undo = ($: Engine) =>
  inTurn(async () => {
    const trial = claimTrial()

    if (trial) {
      await revert($, trial)
    }
  })

const apply = ($: Engine, pick: ThemePick, name: string) =>
  inTurn(async () => {
    await stopTrial($)
    const set = await $.theme.set(argsOf(pick))
    await saveCurrent($, pick)

    return set.isDrawn ? `${name} set.` : `${name} saved. ${set.reason}`
  })

const off = ($: Engine) =>
  inTurn(async () => {
    await stopTrial($)
    await $.theme.clear()
    await clearCurrent($)

    return "Back to the app's own look."
  })

// Sets the pick being edited and draws its hex in the color field.
async function setPick($: Engine, pick: ThemePick): Promise<void> {
  await update($, draftAtom, d => ({ ...d, ...pickOf(pick) }))
  await update($, fieldAtom, () => pick.hex)
}

async function openPane($: Engine): Promise<void> {
  // During a trial the pane starts from the look on screen, not the stored one.
  const trial = await read($, trialAtom)
  const current = trial ? trial.pick : await loadCurrent($)
  await setPick($, current ?? FIRST_DRAFT)
  await update($, draftAtom, d => ({ ...d, isNaming: false }))
  await setMessage($, null)
  await $.ui.open({ id: PANE, title: TITLE })
}

async function choices($: Engine): Promise<string> {
  return `${(await listPresets($)).map(preset => preset.name).join(', ')}, or off`
}

async function themesCommand($: Engine, name: string): Promise<{ text: string }> {
  if (name === '') {
    if (!showsThemes(await $.session.surfaces())) {
      return { text: NOT_HERE }
    }

    await openPane($)

    return { text: 'Theme pane opened.' }
  }

  if (name.toLowerCase() === 'off') {
    return { text: await off($) }
  }

  const preset = await findPreset($, name)

  if (!preset) {
    return { text: `No preset named "${name}". Pick one of: ${await choices($)}.` }
  }

  return { text: await apply($, preset, preset.name) }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: COMMAND,
      description: 'Pick a theme color, or apply a preset by name',
      argumentHint: '[preset|off]',
    })
    // A trial's revert timer dies with the old copy, but the trial survives in
    // state. The person's Try asked for a timed return, so finish it as one:
    // back to the look before it, or cleared if there was none.
    const kept = await read($, trialAtom)

    if (kept) {
      await inTurn(async () => {
        claimTrial()
        await revert($, kept)
      })
    } else {
      // Reapply the stored pick. Never clear here: only a person's ask clears.
      const current = await loadCurrent($)

      if (current) {
        await $.theme.set(argsOf(current))
      }
    }

    return next(e)
  })

  on('theme.set', ($, e, next) => {
    dropTrialFor($, next.origin.plugin)

    return next(e)
  })

  on('theme.clear', ($, e, next) => {
    dropTrialFor($, next.origin.plugin)

    return next(e)
  })

  on('command.run', { command: COMMAND }, ($, e) => themesCommand($, e.args.trim())).catch(() => ({
    text: 'Could not change the theme. Try again.',
  }))

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const ui = $.ui.resolve(e) as unknown as UI
    const draft = await read($, draftAtom)
    const field = await read($, fieldAtom)
    const trial = await read($, trialAtom)
    const message = await read($, messageAtom)
    const presets = await listPresets($)
    const { look, preview } = built(draft)

    const run = (work: () => Promise<unknown>) => {
      void work().catch(() => setMessage($, 'Something went wrong. Try again.').catch(() => {}))
    }
    const editDraft = (change: Partial<Draft>, text: string | null = null) =>
      run(async () => {
        await update($, draftAtom, d => ({ ...d, ...change }))
        await setMessage($, text)
      })

    const handlers: Handlers = {
      setHex: text => {
        const hex = normalizeHex(text)

        if (hex === null) {
          run(() => setMessage($, `"${text.trim()}" isn't a hex color. Use one like #c93a6b.`))
        } else {
          run(async () => {
            await update($, draftAtom, d => ({ ...d, hex }))
            await update($, fieldAtom, () => hex)
            await setMessage($, null)
          })
        }
      },
      pickColor: hex =>
        run(async () => {
          await update($, draftAtom, d => ({ ...d, hex }))
          await update($, fieldAtom, () => hex)
          await setMessage($, null)
        }),
      // Live preview while typing: a whole hex redraws it, anything else waits for Enter.
      typeHex: text => {
        const hex = normalizeHex(text)

        if (hex !== null) {
          run(() => update($, draftAtom, d => ({ ...d, hex })))
        }
      },
      setScene: scene => {
        if (scene === 'none' || isSceneName(scene)) {
          editDraft({ scene: scene as Draft['scene'] })
        }
      },
      load: (preset: Preset) =>
        run(async () => {
          await setPick($, preset)
          await setMessage($, `${preset.name} loaded.`)
        }),
      tryIt: () => run(() => tryIt($)),
      keep: () => run(() => keep($)),
      undo: () => run(() => undo($)),
      apply: () =>
        run(async () => {
          const d = await read($, draftAtom)
          await setMessage($, await apply($, pickOf(d), 'Theme'))
        }),
      off: () => run(async () => setMessage($, await off($))),
      askName: () => editDraft({ isNaming: true }),
      cancelName: () => editDraft({ isNaming: false }),
      saveAs: name =>
        run(async () => {
          const d = await read($, draftAtom)
          const problem = await savePreset($, name, pickOf(d))

          if (problem) {
            await setMessage($, problem)
          } else {
            await update($, draftAtom, x => ({ ...x, isNaming: false }))
            await setMessage($, `Saved ${name.trim()}.`)
          }
        }),
      remove: (preset: Preset) =>
        run(async () => {
          const problem = await deletePreset($, preset.name)
          await setMessage($, problem ?? `Deleted ${preset.name}.`)
        }),
    }

    return paneView(
      ui,
      { draft, field, trial, message, presets, preview, accent: look.accent, nudged: look.nudged },
      handlers,
    )
  })

  on('ui.render', { component: 'Backdrop' }, ($, e, next) => {
    if (e.surface !== 'desktop' && e.surface !== 'mobile') {
      return next(e)
    }

    // `petals_c93a6b` draws petals in that color; an older bare `petals` its own.
    const scene = decodeScene(String(e.props.scene))

    if (!scene) {
      return next(e)
    }

    const { Svg } = $.ui.resolve(e)

    return <Svg source={sceneSvg(scene.name, scene.hex)} alt={SCENE_ALT[scene.name]} isInteractive />
  })
}
