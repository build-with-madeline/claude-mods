/** A scene in the library. `hooks/scenes.ts` lists them in picker order. */
export type SceneName =
  | 'petals'
  | 'snow'
  | 'lights'
  | 'fireflies'
  | 'aurora'
  | 'rain'
  | 'bubbles'
  | 'starfield'
  | 'shooting-stars'
  | 'leaves'
  | 'waves'
  | 'clouds'
  | 'lava'
  | 'confetti'
  | 'hearts'
  | 'sparkles'
  | 'dandelions'
  | 'constellations'

/** A scene from the library, or none. */
export type SceneChoice = SceneName | 'none'

/** One color and a scene: everything a look is built from. */
export type ThemePick = { hex: string; scene: SceneChoice }

/** What the pane shows: the pick being edited, before it touches the app. */
export type Draft = ThemePick & {
  /** True while the pane asks for a preset name. */
  isNaming: boolean
}

/** A look on the app for 20 seconds, waiting for Keep or Undo. */
export type Trial = {
  /** What is being tried. */
  pick: ThemePick
  /** What the app had before, or null for the app's own look. */
  previous: ThemePick | null
}

declare module 'claude-code' {
  interface PluginState {
    themes: {
      draft: Shaped<Draft>
      /** The text drawn in the color field. It changes only when the pane sets it, never under typing. */
      field: Shaped<string>
      trial: Shaped<Trial | null>
      message: Shaped<string | null>
    }
  }
}
