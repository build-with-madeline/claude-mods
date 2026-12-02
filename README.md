# claude-mods

Two mods for Claude Code.

## pr-tracker

- Shows your open pull requests beside the chat.
- A strip of one icon per PR next to the message box. Color is CI state. A dot means changes requested or new comments.
- A side pane with a list and a deep view per PR: checks, reviewers, commits, comments, Greptile and Blacksmith.
- In the Claude desktop app, switches for Auto-fix, Merge when ready and Archive session when merged.
- Command: `/prs` opens the pane. `/prs refresh` fetches again.

## themes

- One theme for the Claude desktop and mobile apps, built from one color you pick.
- The color sets buttons, links, focus rings and selected items in both modes.
- Light mode gets pale tints of the color for the page and cards, and a deep shade for text. Dark mode keeps the app's own surfaces and text.
- Your message bubble takes a tint of the color, with light or dark text, whichever reads better.
- Red, green and amber for errors, success and warnings stay the app's own.
- A very light or very dark color is adjusted until text is readable. The pane says when.

### The Theme pane

- `/themes` opens it.
- Preview: a small drawing of the app in light and dark, updated as you change the color or scene.
- Color: a grid of 12 hues and a gray column, 5 shades each from light to deep. Press one to preview it. The presets sit in a row below, and a hex field takes any color, such as `#c93a6b`.
- Scene: press one, or None. The scene moves behind the conversation in your color.
- Try: puts the look on the app for 20 seconds. Press Keep to keep it, or Undo to go back. With no answer it goes back by itself.
- Apply: sets the look and remembers it.
- Save preset: asks for a name and saves the color and scene.
- Off: back to the app's own look.
- Saved presets: press one to load it, or Delete beside it.

### Scenes

- Petals
- Snow
- String lights
- Fireflies
- Aurora
- Rain
- Bubbles
- Starfield
- Shooting stars
- Leaves
- Waves
- Clouds
- Lava lamp
- Confetti
- Hearts
- Sparkles
- Dandelion seeds
- Constellations

### Presets

- Built in: Cherry (cherry pink, petals), Christmas (berry red, lights), Winter (frost blue, snow). They can't be deleted or overwritten.
- Saved presets stay on that machine.

### Commands

- `/themes`: opens the pane
- `/themes <preset>`: applies a built-in or saved preset by name, such as `/themes winter`
- `/themes off`: back to the app's own look

A machine that had `cherry`, `christmas` or `winter` set keeps that look as the matching preset. A scene turned off before stays off.

## Requirements

- Claude Code 2.1.334 or newer. On an older version the prompt strip is skipped and the rest keeps working.
- pr-tracker: the GitHub CLI (`gh`), signed in for each account you list.

## Install

```sh
claude plugin marketplace add build-with-madeline/claude-mods
claude plugin install pr-tracker@claude-mods
claude plugin install themes@claude-mods
```

Then set the GitHub accounts for pr-tracker: run `/config` and fill in `accounts` with comma-separated GitHub logins. Optionally set `refreshSeconds` (default 120).

## Notes

- pr-tracker shares one GitHub fetch between sessions on a machine, so many open sessions do not multiply the calls.
- `plugins/themes/hooks/make-colors.js` is a generated helper from the Claude Code mod authoring skill, kept with its original header.
- Themes show in the desktop and mobile apps, not the terminal.

## License

MIT
