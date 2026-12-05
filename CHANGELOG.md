# Changelog

## [0.2.0] - 2026-12-05

- **Per-Bot & Per-Worker Model / Thinking Defaults**: Each bot's `bot.json` now supports independent optional `model`, `thinking`, `workerModel`, and `workerThinking` settings (unset fields inherit Pi's global defaults).
- **Automatic Runtime Switching**: Activating a bot (`/pi-bots use`, `--bot`, or session restore) automatically applies that bot's default model and thinking level; incoming async `bot_send` mail runs inherit the target bot's `model`/`thinking`, and `bot_worker_start` inherits the active bot's `workerModel`/`workerThinking` (explicit per-call overrides still take top precedence).
- **Interactive `/pi-bots config` Command**: Configure bot & worker model/thinking interactively or via CLI (`/pi-bots config model|thinking|worker-model|worker-thinking|show|reset`) without hand-editing `bot.json`.

## [0.1.0] - 2026-12-05

- Initial public release of `@antu58/pi-bots` for Pi coding agent (`>= 1.8.0`).
- **Persistent Bot Homes (`~/.pi/bots/`)**: Orca-style directory layout (`bot.json`, `AGENTS.md`, `CLAUDE.md`, `SOUL.md`, `MEMORY.md`, `memory/journal/`, `skills/`) with managed-file self-healing.
- **Protected Memory Rules**: Dated newest-first facts, automatic secret rejection, explicit `bot_memory_forget` / `/pi-bots forget`, and automatic put-back restoration on unauthorized direct deletions.
- **Isolated Git Worktree Workers**: Background persistent Pi workers under `~/.pi/worktrees/<repo>/<task>/` on `pi-worker/*` branches, automatic completion wakeup, same-session follow-ups (`bot_worker_send`), log inspection, and cleanup.
- **Multi-Bot Collaboration**: On-demand bot roster (`bot_list`), async `question` / `handoff` messaging with on-demand wakeup and 2-hop loop protection, and support for `Bot → Bot → Worker` handoff chains.
- **Items Status Board & Full Cleanup**: Public items board (`planned`, `in-progress`, `waiting`, `needs-you`, `done`, `cancelled`) with interactive confirmation and `/pi-bots delete` complete bot teardown.
