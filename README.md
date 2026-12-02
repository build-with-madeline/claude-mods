# claude-mods

Two mods for Claude Code.

## pr-tracker

- Shows your open pull requests beside the chat.
- A strip of one icon per PR next to the message box. Color is CI state. A dot means changes requested or new comments.
- A side pane with a list and a deep view per PR: checks, reviewers, commits, comments, Greptile and Blacksmith.
- In the Claude desktop app, switches for Auto-fix, Merge when ready and Archive session when merged.
- Command: `/prs` opens the pane. `/prs refresh` fetches again.

## themes

- Cherry blossom, Christmas and winter looks for the Claude desktop and mobile apps.
- Each look has light and dark colors and a slow vector scene.
- Command: `/themes cherry`, `/themes christmas`, `/themes winter`, `/themes off`.
- `/themes scene off` keeps the colors and drops the moving scene. `/themes scene on` brings it back.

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
