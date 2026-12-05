---
name: pi-bots-guide
description: Authoritative user guide and complete command reference for the @antu58/pi-bots extension. Load this skill whenever the user asks how to use pi-bots, what /pi-bots commands or CLI flags exist, how to configure bot/worker models or thinking levels, how to manage or clear bot memory, how to switch UI language, how to use items/mail/worktree workers, or how to troubleshoot pi-bots.
---

# `@antu58/pi-bots` Complete User Guide & Command Reference

Use this guide to answer any question about `@antu58/pi-bots` accurately—**never guess command names, flags, or behaviors**. Respond in the user's language (concise, direct, with copy-pasteable commands).

## 1. CLI Startup Flags

| Command | Behavior |
|---|---|
| `pi --bots` | Launches Pi and immediately opens an interactive bot picker menu (`↑`/`↓` + `Enter` to pick, `Esc` for plain Pi). |
| `pi --bot <name-or-folder>` | Launches Pi directly inside the specified bot. Running `/new` inside this session stays in the same bot. |
| `pi --bot <name> --no-session -p "..."` | Runs a one-shot non-interactive prompt as that bot. |

## 2. All `/pi-bots` Slash Commands

Typing `/pi-bots ` opens **multi-level autocomplete** across all subcommands, bot names, available models, thinking levels, memory lines, and flags (`↑`/`↓` select, `Tab`/`Enter` complete, `Enter` on a leaf executes immediately, `Esc` / `Ctrl+C` closes menus).

| Command | Arguments / Flags | What it does |
|---|---|---|
| `/pi-bots` | *(none)* | Opens the interactive main menu (`Esc` or `Ctrl+C` closes without changing anything). |
| `/pi-bots create` | `[name] [purpose]` | Creates a bot home under `~/.pi/bots/<folder>` (`bot.json`, `AGENTS.md`, `CLAUDE.md`, `SOUL.md`, `MEMORY.md`, `memory/journal/`, `skills/`) and activates it. Without args, launches an interactive wizard. |
| `/pi-bots use` | `[name\|folder]` | Activates/switches to an existing bot in the current session and applies its default model/thinking. Without args, opens a bot picker. |
| `/pi-bots off` | *(none)* | Exits active bot mode back to plain Pi (does **not** delete any bot files). |
| `/pi-bots list` | *(none)* | Lists all bots in `~/.pi/bots/` with active marker, open items, running workers, and `SOUL.md` summary. |
| `/pi-bots status` | *(none)* | Shows active bot home path, Bot & Worker default model/thinking, memory fact count, open/needs-you items, workers, and active mails. |
| `/pi-bots config` | `[model\|thinking\|worker-model\|worker-thinking\|show\|reset] [value\|default]` | Configures independent defaults for the active bot and its spawned workers. Pass `default` to inherit Pi's global default, `show` to inspect, or `reset` to clear all four fields. Per-call overrides requested in chat still override worker defaults. Thinking levels: `off`, `minimal`, `low`, `medium`, `high`, `xhigh`. |
| `/pi-bots lang` | `[en\|zh]` | Switches UI menus, dialogs, and completion descriptions immediately (persisted in `~/.pi/agent/pi-bots-state/preferences.json`). Default is English (`en`). |
| `/pi-bots memory` | *(none)* | Reconciles memory protection and displays the active bot's `MEMORY.md` entries (dated, newest first). |
| `/pi-bots forget` | `<keywords>` or `--all` (`-a`) | Sanctioned way to remove entries from `MEMORY.md` and update the protection baseline. `--all` prompts for interactive confirmation and clears all `MEMORY.md` entries while keeping the file header and `memory/<topic>.md` topic files intact. |
| `/pi-bots items` | `[--all]` | Opens the shared Items status board (`planned`, `in-progress`, `waiting`, `needs-you`, `done`, `cancelled`). Lets the user answer `needs-you` confirmation cards, view comments/links, or close/cancel items. `--all` includes closed history. |
| `/pi-bots mail` | *(none)* | Lists async bot-to-bot `question` and `handoff` records, views replies, and stops running mail tasks. |
| `/pi-bots workers` | *(none)* | Lists background Git worktree workers (`~/.pi/worktrees/<repo>/<task>/` on `pi-worker/*` branches) to inspect logs, stop, or clean up. |
| `/pi-bots worker-log` | `<workerId>` | Shows status, branch, worktree path, last reply, and recent output log of a worker. |
| `/pi-bots worker-stop` | `<workerId>` | Stops a running background worker (keeps its worktree for inspection). |
| `/pi-bots worker-clean` | `<workerId> [--force]` | Removes a finished worker's temporary Git worktree and `pi-worker/*` branch (`--force` / `-f` overrides uncommitted/unmerged checks). |
| `/pi-bots delete` | `[name] [--force]` | Permanently deletes a bot's home directory, memory protection state, owned items, mail records, and temporary worktrees/branches. Prompts for confirmation unless `--force` is passed. |
| `/pi-bots help` | `[topic]` | Shows the categorized command overview, or detailed usage & examples for a specific subcommand or special topic (`flags`, `shortcuts`, `env`). |

## 3. Built-in Bot Tools (Used Automatically by Active Bots)

Users do not need to type these tool names—simply ask the bot in natural language:
- **Memory**: `bot_memory_remember`, `bot_memory_forget`, `bot_memory_search`
- **Isolated Worktree Workers**: `bot_worker_start` (supports per-call `model`/`thinking` override), `bot_worker_send` (continue same worker session for follow-ups), `bot_worker_list`, `bot_worker_read`, `bot_worker_stop`, `bot_worker_cleanup`
- **Multi-Bot Collaboration**: `bot_list` (on-demand roster), `bot_send` (`question` or `handoff`, async with automatic wakeup and 2-hop loop guard), `bot_mail_list`, `bot_mail_read`, `bot_mail_stop`
- **Items Status Board**: `bot_item_add`, `bot_item_update` (supports `needs-you` with `ask` & `options`), `bot_item_comment`, `bot_item_list`, `bot_item_show`, `bot_item_done`, `bot_item_cancel`

## 4. Directory Layout & Environment Variables

- **Bot homes**: `~/.pi/bots/<folder>/` (override: `PI_BOTS_DIR`)
  - Managed by pi-bots (auto-repaired): `bot.json`, `AGENTS.md`, `CLAUDE.md`
  - Owned by user/bot (never overwritten): `SOUL.md`, `MEMORY.md`, `memory/<topic>.md`, `memory/journal/`, `skills/<name>/SKILL.md`
- **Worker worktrees**: `~/.pi/worktrees/<repo>/<task>/` (override: `PI_WORKTREES_DIR`)
- **Plugin runtime state** (protection baselines, items, mail, language preference): `~/.pi/agent/pi-bots-state/` (override: `PI_BOTS_STATE_DIR`)
- **UI language override**: `PI_BOTS_LANG=en|zh` (default: `en`)

## 5. Pi Shortcuts & Common Q&A

- **How do I exit any menu or autocomplete popup?** Press `Esc` or `Ctrl+C`. (Note: `Exit bot mode` in the main menu exits the active bot role, not just the menu.)
- **Why did a line I manually deleted from `MEMORY.md` come back?** That is the built-in put-back guard preventing accidental memory loss. Always delete lines via `/pi-bots forget <keywords>`, `/pi-bots forget --all`, or by asking the bot to forget it (`bot_memory_forget`).
- **How do I change the global default model (for bots without a custom model)?** Run `/model` in Pi (or edit `defaultProvider`/`defaultModel` in `~/.pi/agent/settings.json`).
- **How do I start a fresh conversation inside a bot?** If launched with `pi --bot <name>`, run `/new` and it stays in that bot. If switched via `/pi-bots use <name>` inside plain Pi, run `/new` then `/pi-bots use <name>` (or launch via `pi --bots`).
- **How do I add new info without interrupting a running task?** Press `Enter` while busy for **Steering** (injected before next tool/turn), `Option/Alt + Enter` for **Follow-up queue** (runs after current task finishes), and `Option/Alt + Up` to pull queued messages back into the editor.
- **How do I reload after installing or updating?** Run `/reload` in Pi.
