# Themes mod: design

## What it is
- One theme for the Claude desktop and mobile apps, built from one color you pick.
- A pane to pick the color, preview it, try it on the app and save it as a preset.
- The pick is remembered across sessions on that machine.
- Lives in the same GitHub repository as the PR tracker. Installs the same way on every Mac.

## What the color changes
- Accent, the same shade in light and dark mode:
  - Buttons
  - Links
  - Focus rings
  - Selected items
  - Toggles
  - Code keywords
- Light mode:
  - Page, cards and sidebar: a pale tint of the color
  - Text: a deep shade of the color
- Dark mode: the app's own slate surfaces and text stay as they are.
- Your message bubble:
  - Background: a tint of the color in each mode
  - Text: light or dark, whichever reads better on that bubble color
- Text on accent buttons: light or dark, whichever reads better on the accent.

## What stays the app's own
- Red, green and amber for errors, success and warnings
- Merged, closed and diff colors
- Dark mode surfaces and text
- Permission prompts, questions, code blocks and the message box

## Pane
- `/themes` opens a "Theme" pane.
- Preview card:
  - A small drawing of the app, light and dark side by side
  - Background, scene, an accent button, a link and a message bubble with its text
  - Updates as soon as you change the color or scene
  - Changes nothing in the app
- Color:
  - A grid of 12 hues from red and a gray column, 5 shades from light to deep. A press loads the color into the pane, not the app.
  - A swatch row of presets
  - A hex field for any color, such as `#c93a6b`
  - An invalid hex leaves the preview as it was and says why
- Scene: a button for None and each of the 18 scenes, the chosen one marked. The scene draws in the picked color.
- Buttons:
  - Try: applies the look to the app, then shows Keep and Undo. With no answer in 20 seconds, the app goes back to the theme it had.
  - Apply: sets the look and remembers it.
  - Save preset: asks for a name and stores the color and scene.
  - Off: back to the app's default look.
- Saved presets list: press one to load it into the pane, delete with a button beside it.

## Built-in presets
- Cherry: cherry pink, petals
- Christmas: berry red, lights
- Winter: frost blue, snow
- Built-in presets can't be deleted or overwritten.

## Commands
- `/themes`: opens the pane
- `/themes <preset>`: applies a built-in or saved preset by name
- `/themes off`: back to the app's default look

## Upgrading
- A machine that had `cherry`, `christmas` or `winter` set keeps that look, as the matching preset.
- A scene turned off before stays off.

## Limits
- Themes show in the desktop and mobile apps, not the terminal. In the terminal, `/themes` says so.
- Scenes stay slow and light so they don't stutter or get paused by the app.
- A very light or very dark pick still has to be readable. The color is nudged until text passes contrast, and the pane says when it was nudged.

## Non-goals
- Separate pickers per surface
- Sound
- Message shapes, fonts and tilt
- Copying art, textures or blocks from any game

## Approaches
- One color drives everything (picked): one choice, every surface stays in step, presets are tiny.
- A picker per surface: more control, more ways to make an unreadable theme.
- Fixed themes only: no picker, no presets.
