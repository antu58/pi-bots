import { type UiLocale, getUiLocale, tr } from "./i18n.js";

export interface HelpTopicEntry {
  topic: string;
  enSummary: string;
  zhSummary: string;
  enDetail: string;
  zhDetail: string;
}

export const HELP_TOPICS: HelpTopicEntry[] = [
  {
    topic: "create",
    enSummary: "Create a new bot under ~/.pi/bots",
    zhSummary: "在 ~/.pi/bots 下新建 Bot",
    enDetail: [
      "Command: /pi-bots create [name] [purpose]",
      "Creates a persistent bot home with bot.json, AGENTS.md, CLAUDE.md, SOUL.md, MEMORY.md, memory/journal/, and skills/, then activates it.",
      "Examples:",
      "  /pi-bots create                     (interactive wizard)",
      "  /pi-bots create dev Full-stack bot  (direct creation)",
    ].join("\n"),
    zhDetail: [
      "命令：/pi-bots create [名称] [职责简介]",
      "在 ~/.pi/bots/ 下创建独立 Bot 目录（含 bot.json、AGENTS.md、CLAUDE.md、SOUL.md、MEMORY.md、memory/journal/、skills/）并自动切换启用。",
      "示例：",
      "  /pi-bots create                       （打开交互式创建向导）",
      "  /pi-bots create 开发橙 负责全栈研发      （直接创建并启用）",
    ].join("\n"),
  },
  {
    topic: "use",
    enSummary: "Switch to / activate an existing bot",
    zhSummary: "切换或启用已有 Bot",
    enDetail: [
      "Command: /pi-bots use [name|folder]",
      "Activates a bot in the current session, reloads its SOUL.md & MEMORY.md, and applies its configured default model/thinking.",
      "Examples:",
      "  /pi-bots use            (interactive bot picker)",
      "  /pi-bots use dev        (activate by folder or name)",
    ].join("\n"),
    zhDetail: [
      "命令：/pi-bots use [名称或目录名]",
      "在当前会话启用指定 Bot，自动加载其 SOUL.md 与 MEMORY.md，并应用该 Bot 专属的默认模型与思考强度。",
      "示例：",
      "  /pi-bots use            （弹出 Bot 选择菜单）",
      "  /pi-bots use 摩托橙      （按名称或目录名直接切换）",
    ].join("\n"),
  },
  {
    topic: "config",
    enSummary: "Configure bot & worker default model/thinking",
    zhSummary: "配置 Bot 与 Worker 独立模型和思考强度",
    enDetail: [
      "Command: /pi-bots config [key] [value]",
      "Keys:",
      "  model <provider/id|default>           Bot default model (default = inherit Pi global)",
      "  thinking <off|minimal|low|medium|high|xhigh|default>  Bot default thinking",
      "  worker-model <provider/id|default>    Default model for spawned workers",
      "  worker-thinking <level|default>       Default thinking for spawned workers",
      "  show                                  Show current bot & worker model config",
      "  reset                                 Reset all four fields to Pi global default",
      "Note: Per-call overrides requested in chat still take precedence over worker defaults.",
      "Examples:",
      "  /pi-bots config                                   (interactive menu)",
      "  /pi-bots config worker-thinking high",
      "  /pi-bots config model openai-codex/gpt-6.2-sol",
      "  /pi-bots config reset",
    ].join("\n"),
    zhDetail: [
      "命令：/pi-bots config [配置项] [值]",
      "支持的配置项：",
      "  model <provider/id|default>           Bot 自身默认模型（default 表示沿用 Pi 全局）",
      "  thinking <off|minimal|low|medium|high|xhigh|default>  Bot 自身默认思考强度",
      "  worker-model <provider/id|default>    该 Bot 派出的 Worker 默认模型",
      "  worker-thinking <档位|default>        该 Bot 派出的 Worker 默认思考强度",
      "  show                                  查看当前 Bot 与 Worker 模型配置",
      "  reset                                 全部重置为沿用 Pi 全局默认",
      "提示：对话里临时要求某次任务使用特定强度或模型时，单次覆盖优先于默认值。",
      "示例：",
      "  /pi-bots config                                   （打开交互式配置菜单）",
      "  /pi-bots config worker-thinking high",
      "  /pi-bots config model openai-codex/gpt-6.2-sol",
      "  /pi-bots config reset",
    ].join("\n"),
  },
  {
    topic: "lang",
    enSummary: "Switch UI & completion language (en / zh)",
    zhSummary: "切换菜单与补全提示语言（默认英文 en，可切中文 zh）",
    enDetail: [
      "Command: /pi-bots lang [en|zh]",
      "Switches all /pi-bots menus, prompts, and completion descriptions immediately and persists the preference.",
      "Default is English (en). You can also override via PI_BOTS_LANG=en|zh.",
      "Examples:",
      "  /pi-bots lang           (interactive language picker)",
      "  /pi-bots lang zh        (switch to Simplified Chinese)",
      "  /pi-bots lang en        (switch back to English)",
    ].join("\n"),
    zhDetail: [
      "命令：/pi-bots lang [en|zh]",
      "即时切换所有 /pi-bots 菜单、弹窗和补全说明的语言，并持久保存（默认英文 en；也支持环境变量 PI_BOTS_LANG 覆盖）。",
      "示例：",
      "  /pi-bots lang           （打开语言选择菜单）",
      "  /pi-bots lang zh        （切换为简体中文）",
      "  /pi-bots lang en        （切回英文）",
    ].join("\n"),
  },
  {
    topic: "memory",
    enSummary: "View active bot MEMORY.md entries",
    zhSummary: "查看当前 Bot 的长期记忆（MEMORY.md）",
    enDetail: [
      "Command: /pi-bots memory",
      "Reconciles memory protection and previews the active bot's MEMORY.md entries (dated, newest first).",
      "Note: Direct manual deletions from MEMORY.md are automatically put back; always remove entries via /pi-bots forget or bot_memory_forget.",
    ].join("\n"),
    zhDetail: [
      "命令：/pi-bots memory",
      "触发防误删校验并展示当前 Bot 的 MEMORY.md 条目（按日期倒序）。",
      "提示：直接手动编辑删除 MEMORY.md 的行会被自动补回；删除记忆请始终使用 /pi-bots forget 或让 Bot 调用 bot_memory_forget。",
    ].join("\n"),
  },
  {
    topic: "forget",
    enSummary: "Forget one memory line or clear all (--all)",
    zhSummary: "忘却单条记忆或带确认清空全部（--all）",
    enDetail: [
      "Command: /pi-bots forget <keywords|--all>",
      "Removes a matching fact line from MEMORY.md and updates the protection baseline so it will not be put back.",
      "Pass --all (or -a) to clear ALL MEMORY.md entries with interactive confirmation (memory/<topic>.md files are kept).",
      "Examples:",
      "  /pi-bots forget staging-port",
      "  /pi-bots forget --all",
    ].join("\n"),
    zhDetail: [
      "命令：/pi-bots forget <关键词|--all>",
      "合规删除 MEMORY.md 中匹配的记忆条目并同步更新保护基线（不会被自动补回）。",
      "传入 --all（或 -a）会弹出二次确认框，确认后一键清空当前 Bot 的全部 MEMORY.md 条目（不影响 memory/<topic>.md 主题笔记）。",
      "示例：",
      "  /pi-bots forget 测试端口",
      "  /pi-bots forget --all",
    ].join("\n"),
  },
  {
    topic: "items",
    enSummary: "View, reply to needs-you, or close Items board",
    zhSummary: "查看、回复待确认（needs-you）或关闭状态看板",
    enDetail: [
      "Command: /pi-bots items [--all]",
      "Opens the public Items board across bots (planned, in-progress, waiting, needs-you, done, cancelled).",
      "Use it to answer needs-you confirmation cards, inspect comments/links, or close/cancel items.",
      "Examples:",
      "  /pi-bots items          (open items only)",
      "  /pi-bots items --all    (include done & cancelled items)",
    ].join("\n"),
    zhDetail: [
      "命令：/pi-bots items [--all]",
      "打开所有 Bot 共享的状态看板，可查看详情、回复「待你确认（needs-you）」问题、添加备注或关闭/取消事项。",
      "示例：",
      "  /pi-bots items          （仅看进行中/待确认事项）",
      "  /pi-bots items --all    （包含已完成与已取消历史事项）",
    ].join("\n"),
  },
  {
    topic: "mail",
    enSummary: "Inspect async bot-to-bot questions & handoffs",
    zhSummary: "查看 Bot 间的异步提问与交接记录",
    enDetail: [
      "Command: /pi-bots mail",
      "Lists async bot-to-bot question/handoff records, shows replies, and lets you stop still-running mail tasks.",
    ].join("\n"),
    zhDetail: [
      "命令：/pi-bots mail",
      "查看跨 Bot 异步传话（question 提问 / handoff 交接）的状态、完整回复，并可停止仍在运行的传话任务。",
    ].join("\n"),
  },
  {
    topic: "workers",
    enSummary: "Manage isolated Git worktree workers",
    zhSummary: "管理隔离 Git Worktree Workers",
    enDetail: [
      "Command: /pi-bots workers",
      "Lists isolated background Pi workers (~/.pi/worktrees/<repo>/<task>/ on pi-worker/* branches).",
      "Select a worker to view details/logs, stop a running worker, or clean up its worktree & branch.",
      "Direct CLI shortcuts: /pi-bots worker-log <id>, /pi-bots worker-stop <id>, /pi-bots worker-clean <id> [--force].",
    ].join("\n"),
    zhDetail: [
      "命令：/pi-bots workers",
      "列出所有后台隔离 Git Worktree Worker（位于 ~/.pi/worktrees/<项目>/<任务>/，独立 pi-worker/* 分支），可交互查看日志、停止运行或清理 Worktree 与分支。",
      "快捷直达子命令：/pi-bots worker-log <id>、/pi-bots worker-stop <id>、/pi-bots worker-clean <id> [--force]。",
    ].join("\n"),
  },
  {
    topic: "worker-log",
    enSummary: "Show details and recent output of a worker",
    zhSummary: "查看指定 Worker 的详情与最近日志",
    enDetail: [
      "Command: /pi-bots worker-log <workerId>",
      "Prints status, branch, worktree path, last reply, and recent output log of a worker (supports ID autocomplete).",
    ].join("\n"),
    zhDetail: [
      "命令：/pi-bots worker-log <workerId>",
      "直接查看指定 Worker 的状态、分支、Worktree 路径、最新回复与日志（输入空格后自动补全 Worker ID）。",
    ].join("\n"),
  },
  {
    topic: "worker-stop",
    enSummary: "Stop a running background worker",
    zhSummary: "停止运行中的指定 Worker",
    enDetail: [
      "Command: /pi-bots worker-stop <workerId>",
      "Stops a currently running background Pi worker while keeping its worktree intact for inspection or cleanup.",
    ].join("\n"),
    zhDetail: [
      "命令：/pi-bots worker-stop <workerId>",
      "终止正在运行的后台 Worker 进程（保留其 Worktree 目录供查看或后续清理）。",
    ].join("\n"),
  },
  {
    topic: "worker-clean",
    enSummary: "Remove a worker's worktree and branch",
    zhSummary: "清理指定 Worker 的临时 Worktree 与分支",
    enDetail: [
      "Command: /pi-bots worker-clean <workerId> [--force]",
      "Removes a finished worker's temporary Git worktree and pi-worker/* branch.",
      "Add --force (or -f) if the worktree contains uncommitted changes or an unmerged branch.",
    ].join("\n"),
    zhDetail: [
      "命令：/pi-bots worker-clean <workerId> [--force]",
      "删除已结束 Worker 的临时 Git Worktree 与 pi-worker/* 分支；如果里面有未提交改动或未合并分支，需附加 --force（或 -f）。",
    ].join("\n"),
  },
  {
    topic: "list",
    enSummary: "List all bots in the roster",
    zhSummary: "列出全部 Bot 花名册",
    enDetail: [
      "Command: /pi-bots list",
      "Shows all bots under ~/.pi/bots/ with active indicator, open item count, running worker count, and SOUL.md summary.",
    ].join("\n"),
    zhDetail: [
      "命令：/pi-bots list",
      "列出 ~/.pi/bots/ 下所有 Bot，显示当前启用标记、待办事项数、运行中 Worker 数以及 SOUL.md 职责简介。",
    ].join("\n"),
  },
  {
    topic: "status",
    enSummary: "Show active bot status and runtime config",
    zhSummary: "查看当前启用 Bot 的状态与模型配置",
    enDetail: [
      "Command: /pi-bots status",
      "Displays active bot home path, Bot & Worker default model/thinking, memory fact count, open/needs-you items, workers, and active mails.",
    ].join("\n"),
    zhDetail: [
      "命令：/pi-bots status",
      "显示当前 Bot 的目录路径、Bot 与 Worker 默认模型/思考强度、记忆条数、看板事项数、Worker 数与传话数。",
    ].join("\n"),
  },
  {
    topic: "delete",
    enSummary: "Permanently delete a bot and all related state",
    zhSummary: "彻底删除 Bot 及其全部关联数据",
    enDetail: [
      "Command: /pi-bots delete [name] [--force]",
      "Permanently removes a bot's home directory (~/.pi/bots/<folder>), memory protection state, owned items, mail records, and temporary worktrees/branches.",
      "Interactive confirmation is required unless --force is explicitly passed.",
    ].join("\n"),
    zhDetail: [
      "命令：/pi-bots delete [名称] [--force]",
      "彻底删除 Bot 目录（~/.pi/bots/<目录>）、记忆保护状态、所属事项、传话记录及关联的临时 Worktree/分支。默认弹出二次确认，传 --force 可强制停止运行中任务并清理。",
    ].join("\n"),
  },
  {
    topic: "off",
    enSummary: "Exit active bot mode back to plain Pi",
    zhSummary: "退出当前 Bot 模式回到普通 Pi",
    enDetail: [
      "Command: /pi-bots off",
      "Deactivates the active bot in this session and returns to plain Pi mode (does not delete the bot).",
    ].join("\n"),
    zhDetail: [
      "命令：/pi-bots off",
      "在当前会话退出 Bot 模式、回到普通 Pi（不会删除 Bot 文件）。",
    ].join("\n"),
  },
  {
    topic: "flags",
    enSummary: "Pi CLI startup flags (--bots, --bot <name>)",
    zhSummary: "命令行启动参数（pi --bots / pi --bot <名>）",
    enDetail: [
      "Startup CLI flags:",
      "  pi --bots            Start Pi and open an interactive bot picker menu immediately (Esc for plain Pi)",
      "  pi --bot <name>      Start Pi directly inside the specified bot (persists across /new)",
      "  pi --bot <name> -p \"...\"   Run a non-interactive one-shot prompt as that bot",
    ].join("\n"),
    zhDetail: [
      "命令行启动参数：",
      "  pi --bots                  启动后自动弹出 Bot 选择菜单（按 Esc 进入普通模式）",
      "  pi --bot <名称或目录>       启动时直接进入指定 Bot（在其中执行 /new 会继续留在该 Bot）",
      "  pi --bot <名称> -p \"...\"   以该 Bot 身份执行单次非交互提问",
    ].join("\n"),
  },
  {
    topic: "shortcuts",
    enSummary: "Menus, steering, follow-up queue & Pi hotkeys",
    zhSummary: "菜单退出、引导/队列发送与常用快捷键",
    enDetail: [
      "Key shortcuts in Pi:",
      "  Esc / Ctrl+C         Close or cancel any menu / autocomplete dropdown",
      "  Tab / ↑ / ↓ / Enter  Navigate & confirm multi-level /pi-bots completions (Enter executes on leaf)",
      "  Enter (while busy)   Steering mode: inject new guidance before the next tool/turn without killing current tool",
      "  Alt/Option + Enter   Follow-up queue: queue next message to run after current task finishes",
      "  Alt/Option + Up      Pull queued steering/follow-up messages back to the editor",
      "  Shift + Tab          Cycle thinking level  |  Ctrl + P  Cycle model  |  Ctrl + T  Toggle thinking view",
      "  /reload              Reload extensions & skills  |  /new  Start fresh session  |  /model  Pick default model",
    ].join("\n"),
    zhDetail: [
      "Pi 常用快捷键：",
      "  Esc / Ctrl+C         退出或取消任意交互菜单 / 收起输入补全下拉框",
      "  Tab / ↑ / ↓ / Enter  浏览并补全 /pi-bots 多级命令（到达最后一级回车直接执行）",
      "  Enter（运行中）       引导模式（Steering）：不强杀当前工具，在下一步前插入新指令纠偏",
      "  Option + Enter       队列模式（Follow-up）：等当前任务彻底完成后按顺序执行排队消息",
      "  Option + ↑           把尚未发出的引导/队列消息撤回输入框修改",
      "  Shift + Tab          切换思考强度  |  Ctrl + P  切模型  |  Ctrl + T  折叠/展开思考过程",
      "  /reload              重载插件与技能  |  /new  开启新会话  |  /model  选择模型",
    ].join("\n"),
  },
  {
    topic: "env",
    enSummary: "Environment variables & storage paths",
    zhSummary: "环境变量与目录结构说明",
    enDetail: [
      "Environment variables (optional):",
      "  PI_BOTS_DIR          Override bot homes root (default: ~/.pi/bots)",
      "  PI_WORKTREES_DIR     Override worker worktrees root (default: ~/.pi/worktrees)",
      "  PI_BOTS_STATE_DIR    Override state/items/mail/preferences dir (default: ~/.pi/agent/pi-bots-state)",
      "  PI_BOTS_LANG         Override UI language: en or zh (default: en)",
    ].join("\n"),
    zhDetail: [
      "可选环境变量：",
      "  PI_BOTS_DIR          覆盖 Bot 根目录（默认 ~/.pi/bots）",
      "  PI_WORKTREES_DIR     覆盖 Worker 隔离 Worktree 目录（默认 ~/.pi/worktrees）",
      "  PI_BOTS_STATE_DIR    覆盖状态/看板/传话/语言偏好目录（默认 ~/.pi/agent/pi-bots-state）",
      "  PI_BOTS_LANG         覆盖界面语言：en 或 zh（默认 en）",
    ].join("\n"),
  },
];

export function formatHelpOverview(locale: UiLocale = getUiLocale()): string {
  if (locale === "zh") {
    return [
      "@antu58/pi-bots 命令与使用速查（输入 /pi-bots help <主题> 看详细参数与示例）",
      "",
      "【启动与切换】",
      "  pi --bots                           启动直接弹出 Bot 选择菜单",
      "  pi --bot <名称>                     启动直达指定 Bot",
      "  /pi-bots                            打开交互主菜单（按 Esc 退出）",
      "  /pi-bots create [名] [简介]          新建 Bot",
      "  /pi-bots use [名]                   切换 / 启用 Bot",
      "  /pi-bots off                        退出当前 Bot 模式",
      "  /pi-bots list / status              查看花名册 / 当前 Bot 状态",
      "",
      "【模型配置与语言】",
      "  /pi-bots config [key] [val]         配置 Bot 与 Worker 模型/思考强度（show / reset）",
      "  /pi-bots lang [en|zh]               切换菜单语言（默认英文 en）",
      "",
      "【记忆管理】",
      "  /pi-bots memory                     查看 MEMORY.md 长期记忆",
      "  /pi-bots forget <关键词|--all>       忘却单条记忆 / 二次确认清空全部",
      "",
      "【协作与隔离 Worker】",
      "  /pi-bots items [--all]              状态看板（查看 / 回复 needs-you / 关闭）",
      "  /pi-bots mail                       查看 Bot 间异步提问与交接记录",
      "  /pi-bots workers                    管理隔离 Worktree Workers",
      "  /pi-bots worker-log|stop|clean <id> 查看日志 / 停止 / 清理 Worktree（可加 --force）",
      "  /pi-bots delete [名] [--force]       彻底删除 Bot 及全部关联状态",
      "",
      "【更多主题】/pi-bots help flags | shortcuts | env  （也可直接向任意 Bot 提问用法）",
    ].join("\n");
  }

  return [
    "@antu58/pi-bots Command Reference (run /pi-bots help <topic> for detailed options & examples)",
    "",
    "[Startup & Switching]",
    "  pi --bots                           Launch Pi with interactive bot picker menu",
    "  pi --bot <name>                     Launch Pi directly inside a bot",
    "  /pi-bots                            Open interactive main menu (Esc to close)",
    "  /pi-bots create [name] [purpose]    Create a bot under ~/.pi/bots",
    "  /pi-bots use [name]                 Activate / switch bot",
    "  /pi-bots off                        Exit bot mode back to plain Pi",
    "  /pi-bots list / status              Show bot roster / active bot status",
    "",
    "[Model Config & Language]",
    "  /pi-bots config [key] [val]         Configure Bot & Worker model/thinking (show / reset)",
    "  /pi-bots lang [en|zh]               Switch UI language (default: en)",
    "",
    "[Memory]",
    "  /pi-bots memory                     View MEMORY.md facts",
    "  /pi-bots forget <words|--all>       Forget one line or clear all (with confirmation)",
    "",
    "[Collaboration & Worktree Workers]",
    "  /pi-bots items [--all]              View / answer needs-you / close Items board",
    "  /pi-bots mail                       Inspect bot-to-bot questions & handoffs",
    "  /pi-bots workers                    Manage isolated Git worktree workers",
    "  /pi-bots worker-log|stop|clean <id> Inspect / stop / clean worker (--force supported)",
    "  /pi-bots delete [name] [--force]    Permanently delete bot & all related state",
    "",
    "[More topics] /pi-bots help flags | shortcuts | env  (or ask any bot directly in chat)",
  ].join("\n");
}

export function formatHelpTopic(topicRaw: string, locale: UiLocale = getUiLocale()): string | null {
  const key = topicRaw.trim().toLowerCase();
  if (!key) return formatHelpOverview(locale);
  const found = HELP_TOPICS.find((t) => t.topic === key);
  if (!found) return null;
  return tr(found.enDetail, found.zhDetail, locale);
}
