# Changelog

## [0.1.0] - 2026-12-05

- Initial public release of `@antu58/pi-bots` for Pi coding agent (`>= 1.8.0`).
- **Persistent Bot Homes (`~/.pi/bots/`)**: Orca-style directory layout (`bot.json`, `AGENTS.md`, `CLAUDE.md`, `SOUL.md`, `MEMORY.md`, `memory/journal/`, `skills/`) with managed-file self-healing.
- **Protected Memory Rules**: Dated newest-first facts, automatic secret rejection, explicit `bot_memory_forget` / `/pi-bots forget`, and automatic put-back restoration on unauthorized direct deletions.
- **Isolated Git Worktree Workers**: Background persistent Pi workers under `~/.pi/worktrees/<repo>/<task>/` on `pi-worker/*` branches, automatic completion wakeup, same-session follow-ups (`bot_worker_send`), log inspection, and cleanup.
- **Multi-Bot Collaboration**: On-demand bot roster (`bot_list`), async `question` / `handoff` messaging with on-demand wakeup and 2-hop loop protection, and support for `Bot → Bot → Worker` handoff chains.
- **Items Status Board & Full Cleanup**: Public items board (`planned`, `in-progress`, `waiting`, `needs-you`, `done`, `cancelled`) with interactive confirmation and `/pi-bots delete` complete bot teardown.
