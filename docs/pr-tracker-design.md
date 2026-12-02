# PR tracker mod: design

## Why
- See every open PR at a glance: what's failing, how long it's been open, who it's waiting on.
- Steer one PR to merge without leaving the chat.

## What it shows

### Icon strip beside the message box
- One small icon per open PR.
- Color = CI state: green passing, red failing, yellow running, grey none.
- Dot on the icon = changes requested or new comments.
- Click an icon to open the pane on that PR.

### Side pane, list view
- Open section: one row per open PR, newest activity first.
- Row: repo#number, title, CI icon, review state, open for, Auto-fix badge when on.
- Click a row to open the deep view.

#### Merged and closed
- A second section under the open rows: "Merged and closed · last 7 days".
- One row per PR that merged or was closed without merging in the last 7 days, newest first.
- Row: a Merged badge (green) or Closed badge (grey), repo#number, title, and how long ago it merged or closed ("merged 3h ago", "closed 2d ago").
- Click a row to open the deep view.
- Hidden when there are none.
- If this part can't load, the open PRs still show, with a line saying merged pull requests couldn't be loaded.
- Deep view of a merged or closed PR:
  - The header says "Merged 3h ago" or "Closed without merging 2d ago".
  - The Session line stays; the switches are hidden.
  - No Blacksmith section.
- The icon strip beside the message box shows open PRs only, and so do the Auto-fix badge and the attention dot.

### Side pane, deep view (one PR)
- Header: title, repo#number, branch, draft or ready, mergeable or conflicts.
- Time: open for, last commit, waiting on review since.
- CI: each check with its state; failing checks first, linked to their logs.
- Reviewers: each with approved, changes requested, commented, or pending.
- Commits: latest 10, message and age.
- Comments: latest 5, author, age, first line.
- Merge state: mergeable, blocked, behind, conflicts, in merge queue.
- Check counts: passing, failing, running, skipped.
- Unresolved review comments count.
- Session: the Claude session working this PR, or "No session".
- Switches, read from the app for every PR tied to a session:
  - Auto-fix (on or off)
  - Merge when ready (on or off)
  - Archive session when merged (on or off)
- Switch controls:
  - PR of the session the pane is open in: toggle in place. The app asks you to approve each change.
  - PR of another session: the toggle sends that session a request to switch. The approval shows in that session.
  - PR with no session: switches shown as unavailable.
- Greptile:
  - Review state and summary line from its latest review.
  - Count of its open inline comments, each with file, line and first line of text.
  - Shown apart from human reviewers.
- Blacksmith:
  - Which checks ran on Blacksmith runners.
  - Each run's duration and queue time.
  - Link to the job's logs.
- "Open on GitHub" link.
- Back to list.

## Install and sharing
- The mod lives in its own GitHub repository, installable with one line.
- Installs the same way on every Mac.
- Nothing personal is hard-coded: GitHub accounts and refresh time are settings each person fills in at install.
- Works for anyone with `gh` signed in. App switches (Auto-fix and the rest) appear only in the Claude desktop app.

## Data
- `gh` CLI, run by the mod.
- PRs authored by the GitHub accounts set at install (one or several), each queried with its own GitHub login.
- Per account: all open PRs, plus one search for PRs closed or merged in the last 7 days (the 20 most recently updated).
- The app's own PR status, for each session with a PR: checks, merge state, review decision, Auto-fix and merge switches.
- Refresh every 2 minutes, plus a refresh button.
- The mod loads in every session, so the pane is there wherever you are.

## Goals
- Answer "what's failing and what's it waiting on" in one look.

## Non-goals
- Merging, re-running CI, or commenting from the pane. ("Merge when ready" is a switch, not a merge.)
- Changing the app's session sidebar icons (mods can't reach the sidebar).

## Anti-goals
- Showing a token or login detail anywhere.
- Slowing the app: one fetch per refresh, no polling per PR.

## Approaches
- Side pane + icon strip (picked): covers checking in and steering, stays beside the chat.
- Session-PR-only deep view: misses the "everything open" view.
- Web dashboard page: not beside the chat.

## Left to the builder
- Exact icons and spacing.
- How the `gh` calls are batched.
