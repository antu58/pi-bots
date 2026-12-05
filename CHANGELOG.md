# Changelog

## [0.4.0] - 2026-12-05

- **Interactive Startup Picker (`pi --bots`)**: Launch Pi with `pi --bots` to immediately open a bot selection menu (`↑`/`↓` + `Enter` to pick, `Esc` for plain Pi) without memorizing bot names.
- **Detailed Bilingual `/pi-bots help [topic]`**: Run `/pi-bots help` for a categorized overview, or `/pi-bots help <subcommand|flags|shortcuts|env>` (with autocomplete & main-menu entry) for full arguments, examples, and notes.
- **Bundled Self-Help Guide Skill (`skills/pi-bots-guide/SKILL.md`)**: Automatically discovered by Pi so asking any bot (or plain Pi) how to use `@antu58/pi-bots` returns exact commands, flags, shortcuts, and troubleshooting without guessing—while keeping idle context overhead near zero.

## [0.3.0] - 2026-12-05

- **Full Multi-Level Command Autocomplete**: Context-aware completions across all `/pi-bots` subcommands, live bots, available models, thinking levels, flags, and `MEMORY.md` facts, with immediate `Enter` execution on leaf commands.
- **Bilingual UI (English Default + Chinese Toggle)**: Menus, prompts, and completion descriptions default to English (`en`) and can be switched to Simplified Chinese (`zh`) anytime via `/pi-bots lang [en|zh]` or the main menu (`PI_BOTS_LANG` override supported).
- **Clear All Bot Memory (`/pi-bots forget --all`)**: Clear all `MEMORY.md` entries of the active bot with interactive confirmation while keeping `MEMORY.md` header and `memory/<topic>.md` files intact (and updating the protection baseline cleanly).
- **Standalone Docs & Metadata**: Cleaned up package metadata, README, prompts, and UI copy so `@antu58/pi-bots` describes its own capabilities accurately without misleading third-party comparisons.

## [0.2.0] - 2026-12-05

- **Per-Bot & Per-Worker Model / Thinking Defaults**: Each bot's `bot.json` now supports independent optional `model`, `thinking`, `workerModel`, and `workerThinking` settings (unset fields inherit Pi's global defaults).
- **Automatic Runtime Switching**: Activating a bot (`/pi-bots use`, `--bot`, or session restore) automatically applies that bot's default model and thinking level; incoming async `bot_send` mail runs inherit the target bot's `model`/`thinking`, and `bot_worker_start` inherits the active bot's `workerModel`/`workerThinking` (explicit per-call overrides still take top precedence).
- **Interactive `/pi-bots config` Command**: Configure bot & worker model/thinking interactively or via CLI (`/pi-bots config model|thinking|worker-model|worker-thinking|show|reset`) without hand-editing `bot.json`.

## [0.1.0] - 2026-12-05

- Initial public release of `@antu58/pi-bots` for Pi coding agent (`>= 1.8.0`).
- **Persistent Bot Homes (`~/.pi/bots/`)**: Structured per-bot directory layout (`bot.json`, `AGENTS.md`, `CLAUDE.md`, `SOUL.md`, `MEMORY.md`, `memory/journal/`, `skills/`) with managed-file self-healing.
- **Protected Memory Rules**: Dated newest-first facts, automatic secret rejection, explicit `bot_memory_forget` / `/pi-bots forget`, and automatic put-back restoration on unauthorized direct deletions.
- **Isolated Git Worktree Workers**: Background persistent Pi workers under `~/.pi/worktrees/<repo>/<task>/` on `pi-worker/*` branches, automatic completion wakeup, same-session follow-ups (`bot_worker_send`), log inspection, and cleanup.
- **Multi-Bot Collaboration**: On-demand bot roster (`bot_list`), async `question` / `handoff` messaging with on-demand wakeup and 2-hop loop protection, and support for `Bot → Bot → Worker` handoff chains.
- **Items Status Board & Full Cleanup**: Public items board (`planned`, `in-progress`, `waiting`, `needs-you`, `done`, `cancelled`) with interactive confirmation and `/pi-bots delete` complete bot teardown.
