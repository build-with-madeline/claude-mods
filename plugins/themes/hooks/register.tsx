import type { Register, ThemeSetArgs } from 'claude-code'

import { LOOK_NAMES, LOOKS } from './looks.js'
import type { LookName } from './looks.js'
import { SCENE_ALT, SCENES } from './scenes.js'
import type { SceneName } from './scenes.js'

const COMMAND = 'themes'
const KEY = 'current'
const SCENE_KEY = 'scene'
const CHOICES = `${LOOK_NAMES.join(', ')}, off, scene on, scene off`

const isLook = (value: unknown): value is LookName =>
  typeof value === 'string' && (LOOK_NAMES as readonly string[]).includes(value)

// The look's colors, with its moving scene only when the scene is on.
const lookFor = (name: LookName, isSceneOn: boolean): ThemeSetArgs =>
  isSceneOn ? LOOKS[name] : { colors: LOOKS[name].colors }

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: COMMAND,
      description: `Pick a look: ${CHOICES}`,
    })

    const saved = await $.store.get(KEY)

    if (isLook(saved)) {
      const scene = await $.store.get(SCENE_KEY)
      await $.theme.set(lookFor(saved, scene !== 'off'))
    }

    return next(e)
  })

  on('command.run', { command: COMMAND }, async ($, e) => {
    const name = e.args.trim().toLowerCase()

    if (name === 'off') {
      await $.theme.clear()
      await $.store.delete(KEY)

      return { text: 'Theme cleared.' }
    }

    if (name === 'scene on' || name === 'scene off') {
      const isSceneOn = name === 'scene on'
      await $.store.set(SCENE_KEY, isSceneOn ? 'on' : 'off')
      const current = await $.store.get(KEY)

      if (!isLook(current)) {
        return { text: `Scene ${isSceneOn ? 'on' : 'off'}. Pick a look to see it.` }
      }

      await $.theme.set(lookFor(current, isSceneOn))

      return { text: `Scene ${isSceneOn ? 'on' : 'off'} for ${current}.` }
    }

    if (!isLook(name)) {
      return { text: `Pick one of: ${CHOICES}.` }
    }

    const scene = await $.store.get(SCENE_KEY)
    const set = await $.theme.set(lookFor(name, scene !== 'off'))
    await $.store.set(KEY, name)

    return {
      text: set.isDrawn
        ? `Theme set to ${name}.`
        : `Theme ${name} saved. ${set.reason}`,
    }
  })

  on('ui.render', { component: 'Backdrop' }, ($, e, next) => {
    if (e.surface !== 'desktop' && e.surface !== 'mobile') {
      return next(e)
    }

    const scene = e.props.scene as string
    const { Svg } = $.ui.resolve(e)

    if (!(scene in SCENES)) {
      return next(e)
    }

    const key = scene as SceneName

    return <Svg source={SCENES[key]} alt={SCENE_ALT[key]} isInteractive />
  })
}
