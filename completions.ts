import fs from "node:fs";
import path from "node:path";
import type { AutocompleteItem } from "@earendil-works/pi-tui";
import { getBotRoster } from "./bot-messenger.js";
import { type BotRecord, VALID_THINKING_LEVELS, listBots } from "./bot-store.js";
import { HELP_TOPICS } from "./help.js";
import { getUiLocale, tr } from "./i18n.js";
import { parseMemoryFacts } from "./memory-guard.js";
import { listWorkers } from "./worker-manager.js";

export interface CompletionRuntimeDeps {
  getActiveBot: () => BotRecord | null;
  getAvailableModels: () => Array<{ provider: string; id: string }>;
}

interface SubcommandMeta {
  name: string;
  en: string;
  zh: string;
  takesArg: boolean;
}

const SUBCOMMAND_META: readonly SubcommandMeta[] = [
  { name: "create", en: "Create a new bot (create <name> [purpose])", zh: "新建 Bot（create <名称> [简介]）", takesArg: true },
  { name: "use", en: "Switch / activate an existing bot", zh: "切换 / 启用已有 Bot", takesArg: true },
  { name: "config", en: "Configure Bot & Worker default model and thinking", zh: "配置 Bot 与 Worker 的模型和思考强度", takesArg: true },
  { name: "lang", en: "Switch menu language (en / zh)", zh: "切换插件菜单语言（en / zh）", takesArg: true },
  { name: "items", en: "View & reply to Items board (optional --all)", zh: "查看与回复状态看板 Items（可加 --all）", takesArg: false },
  { name: "mail", en: "View bot-to-bot questions & handoffs", zh: "查看 Bot 间提问与交接记录", takesArg: false },
  { name: "workers", en: "View / stop / clean isolated worktree workers", zh: "查看 / 停止 / 清理隔离 Worktree Workers", takesArg: false },
  { name: "status", en: "Show active bot status, model & workload", zh: "查看当前 Bot 状态、模型与负载", takesArg: false },
  { name: "memory", en: "Show active bot's MEMORY.md entries", zh: "查看当前 Bot 的 MEMORY.md 长期记忆", takesArg: false },
  { name: "forget", en: "Explicitly forget a MEMORY.md line", zh: "按规则显式忘却一条 MEMORY.md 记忆", takesArg: true },
  { name: "list", en: "List all bots in ~/.pi/bots", zh: "列出全部 Bot 花名册", takesArg: false },
  { name: "worker-log", en: "Show summary & logs for a worker", zh: "查看指定 Worker 的摘要与日志", takesArg: true },
  { name: "worker-stop", en: "Stop a running worker", zh: "停止运行中的指定 Worker", takesArg: true },
  { name: "worker-clean", en: "Clean up a finished worker worktree & branch", zh: "清理已完成 Worker 的临时 Worktree 与分支", takesArg: true },
  { name: "delete", en: "Delete a bot and all its associated state", zh: "彻底删除指定 Bot 及全部关联数据", takesArg: true },
  { name: "off", en: "Deactivate current bot mode", zh: "退出当前 Bot 模式", takesArg: false },
  { name: "help", en: "Show all subcommands", zh: "显示全部子命令帮助", takesArg: false },
];

interface ConfigKeyMeta {
  name: string;
  en: string;
  zh: string;
  takesValue: boolean;
}

const CONFIG_KEY_META: readonly ConfigKeyMeta[] = [
  { name: "model", en: "Set active bot default model", zh: "设置当前 Bot 自身默认模型", takesValue: true },
  { name: "thinking", en: "Set active bot default thinking level", zh: "设置当前 Bot 自身默认思考强度", takesValue: true },
  { name: "worker-model", en: "Set default model for workers", zh: "设置当前 Bot 派 Worker 的默认模型", takesValue: true },
  { name: "worker-thinking", en: "Set default thinking level for workers", zh: "设置当前 Bot 派 Worker 的默认思考强度", takesValue: true },
  { name: "show", en: "Show current bot & worker config", zh: "查看当前 Bot 完整模型与思考配置", takesValue: false },
  { name: "reset", en: "Reset all to Pi global defaults", zh: "全部恢复沿用 Pi 全局默认", takesValue: false },
];

const THINKING_DESC: Record<string, [string, string]> = {
  off: ["Disable reasoning (fastest)", "关闭思考（最快）"],
  minimal: ["Minimal reasoning", "极简思考"],
  low: ["Low reasoning (light tasks)", "低强度思考（轻量任务）"],
  medium: ["Medium reasoning (balanced)", "中等思考（日常平衡）"],
  high: ["High reasoning (deep work)", "高强度思考（深度推理）"],
  xhigh: ["Extra-high reasoning (hard tasks)", "超高强度思考（复杂攻坚）"],
  max: ["Maximum reasoning", "最高强度思考"],
  default: ["Inherit Pi global default", "恢复沿用 Pi 全局默认"],
};

function matchesQuery(candidate: string, query: string): boolean {
  if (!query) return true;
  const c = candidate.toLowerCase();
  const q = query.toLowerCase();
  return c.startsWith(q) || c.includes(q);
}

function sortByPrefixFirst<T>(items: T[], getText: (item: T) => string, query: string): T[] {
  if (!query) return items;
  const q = query.toLowerCase();
  return [...items].sort((a, b) => {
    const aStarts = getText(a).toLowerCase().startsWith(q) ? 0 : 1;
    const bStarts = getText(b).toLowerCase().startsWith(q) ? 0 : 1;
    return aStarts - bStarts;
  });
}

function buildBotChoiceItems(
  prefixCommand: string,
  query: string,
  options?: { trailingSpace?: boolean }
): AutocompleteItem[] | null {
  const roster = getBotRoster();
  if (roster.length === 0) return null;

  const qLower = query.toLowerCase();
  if (
    qLower &&
    roster.some((r) => r.folder.toLowerCase() === qLower || r.name.toLowerCase() === qLower)
  ) {
    return null;
  }

  const matched = roster.filter(
    (r) => matchesQuery(r.folder, query) || matchesQuery(r.name, query)
  );
  if (matched.length === 0) return null;

  const sorted = sortByPrefixFirst(matched, (r) => `${r.name} ${r.folder}`, query);
  const space = options?.trailingSpace ? " " : "";
  return sorted.map((r) => ({
    value: `${prefixCommand} ${r.folder}${space}`,
    label: `${r.name} (${r.folder})`,
    description: `items:${r.openItems} workers:${r.runningWorkers} · ${r.summary.slice(0, 40)}`,
  }));
}

function buildThinkingChoiceItems(prefixCommand: string, query: string): AutocompleteItem[] | null {
  const locale = getUiLocale();
  const allLevels = [...VALID_THINKING_LEVELS, "default"] as const;
  const qLower = query.toLowerCase();

  if (qLower && (allLevels as readonly string[]).includes(qLower)) {
    return null;
  }

  const matched = allLevels.filter((lvl) => matchesQuery(lvl, query));
  if (matched.length === 0) return null;

  return sortByPrefixFirst(matched, (lvl) => lvl, query).map((lvl) => {
    const pair = THINKING_DESC[lvl];
    return {
      value: `${prefixCommand} ${lvl}`,
      label: lvl,
      description: pair ? tr(pair[0], pair[1], locale) : "",
    };
  });
}

function buildModelChoiceItems(
  prefixCommand: string,
  query: string,
  availableModels: Array<{ provider: string; id: string }>
): AutocompleteItem[] | null {
  const locale = getUiLocale();
  const qLower = query.toLowerCase();
  const seen = new Set<string>();
  const entries: Array<{ fullId: string; id: string; provider: string }> = [];
  for (const m of availableModels) {
    const fullId = `${m.provider}/${m.id}`;
    if (seen.has(fullId)) continue;
    seen.add(fullId);
    entries.push({ fullId, id: m.id, provider: m.provider });
  }
  entries.sort((a, b) => a.fullId.localeCompare(b.fullId));

  if (
    qLower === "default" ||
    (qLower && entries.some((e) => e.fullId.toLowerCase() === qLower))
  ) {
    return null;
  }

  const results: AutocompleteItem[] = [];
  if (matchesQuery("default", query)) {
    results.push({
      value: `${prefixCommand} default`,
      label: "default",
      description: tr("Inherit Pi global default", "恢复沿用 Pi 全局默认", locale),
    });
  }

  const matchedModels = entries.filter(
    (e) => matchesQuery(e.fullId, query) || matchesQuery(e.id, query) || matchesQuery(e.provider, query)
  );
  const sorted = sortByPrefixFirst(matchedModels, (e) => e.id, query).slice(0, 30);
  for (const e of sorted) {
    results.push({
      value: `${prefixCommand} ${e.fullId}`,
      label: e.fullId,
      description: e.provider,
    });
  }

  return results.length > 0 ? results : null;
}

export function getPiBotsArgumentCompletions(
  argumentPrefix: string,
  deps: CompletionRuntimeDeps
): AutocompleteItem[] | null {
  const locale = getUiLocale();
  const leadingTrimmed = argumentPrefix.replace(/^\s+/, "");
  const hasTrailingSpace = /\s$/.test(leadingTrimmed);
  const tokens = leadingTrimmed.trim() ? leadingTrimmed.trim().split(/\s+/) : [];

  // Level 1: selecting subcommand
  if (tokens.length === 0 || (tokens.length === 1 && !hasTrailingSpace)) {
    const query = tokens[0] ?? "";
    const qLower = query.toLowerCase();

    const exactLeaf = SUBCOMMAND_META.find((m) => !m.takesArg && m.name === qLower);
    if (exactLeaf) {
      return null;
    }

    const matched = SUBCOMMAND_META.filter(
      (m) =>
        matchesQuery(m.name, query) ||
        matchesQuery(m.en, query) ||
        matchesQuery(m.zh, query)
    );
    if (matched.length === 0) return null;

    return sortByPrefixFirst(matched, (m) => m.name, query).map((m) => ({
      value: m.takesArg ? `${m.name} ` : m.name,
      label: m.name,
      description: tr(m.en, m.zh, locale),
    }));
  }

  const sub = tokens[0].toLowerCase();
  const arg1 = tokens[1] ?? "";
  const arg2 = tokens[2] ?? "";

  // Level 2 for `lang`
  if (sub === "lang") {
    if (tokens.length === 1 || (tokens.length === 2 && !hasTrailingSpace)) {
      const qLower = arg1.toLowerCase();
      if (qLower === "en" || qLower === "zh") return null;
      const choices = [
        { value: "lang en", label: "en", description: "English (default)" },
        { value: "lang zh", label: "zh", description: "简体中文 (Chinese)" },
      ];
      const matched = choices.filter(
        (c) => matchesQuery(c.label, arg1) || matchesQuery(c.description, arg1)
      );
      return matched.length > 0 ? matched : null;
    }
    return null;
  }

  // Level 2 & 3 for `config`
  if (sub === "config") {
    if (tokens.length === 1 || (tokens.length === 2 && !hasTrailingSpace)) {
      const qLower = arg1.toLowerCase();
      const exactLeafKey = CONFIG_KEY_META.find((k) => !k.takesValue && k.name === qLower);
      if (exactLeafKey) return null;

      const matched = CONFIG_KEY_META.filter(
        (k) =>
          matchesQuery(k.name, arg1) ||
          matchesQuery(k.en, arg1) ||
          matchesQuery(k.zh, arg1)
      );
      if (matched.length === 0) return null;

      return sortByPrefixFirst(matched, (k) => k.name, arg1).map((k) => ({
        value: k.takesValue ? `config ${k.name} ` : `config ${k.name}`,
        label: k.name,
        description: tr(k.en, k.zh, locale),
      }));
    }

    const key = arg1.toLowerCase();
    if (tokens.length === 2 || (tokens.length === 3 && !hasTrailingSpace)) {
      if (key === "thinking" || key === "worker-thinking") {
        return buildThinkingChoiceItems(`config ${key}`, arg2);
      }
      if (key === "model" || key === "worker-model") {
        return buildModelChoiceItems(`config ${key}`, arg2, deps.getAvailableModels());
      }
    }
    return null;
  }

  // `use <bot>`
  if (sub === "use") {
    if (tokens.length === 1 || (tokens.length === 2 && !hasTrailingSpace)) {
      return buildBotChoiceItems("use", arg1);
    }
    return null;
  }

  // `delete <bot> [--force]`
  if (sub === "delete") {
    if (tokens.length === 1 || (tokens.length === 2 && !hasTrailingSpace)) {
      return buildBotChoiceItems("delete", arg1);
    }
    if (tokens.length === 2 || (tokens.length === 3 && !hasTrailingSpace)) {
      if (arg2 === "--force") return null;
      if (matchesQuery("--force", arg2)) {
        return [
          {
            value: `delete ${arg1} --force`,
            label: "--force",
            description: tr(
              "Force stop active runs and delete everything",
              "强制停止运行中任务并彻底删除",
              locale
            ),
          },
        ];
      }
    }
    return null;
  }

  // `help [topic]`
  if (sub === "help") {
    if (tokens.length === 1 || (tokens.length === 2 && !hasTrailingSpace)) {
      const q = arg1.toLowerCase();
      if (q && HELP_TOPICS.some((t) => t.topic === q)) {
        return null;
      }
      const matched = HELP_TOPICS.filter(
        (t) => matchesQuery(t.topic, arg1) || matchesQuery(t.enSummary, arg1) || matchesQuery(t.zhSummary, arg1)
      );
      if (matched.length === 0) return null;
      return sortByPrefixFirst(matched, (t) => t.topic, arg1).map((t) => ({
        value: `help ${t.topic}`,
        label: t.topic,
        description: tr(t.enSummary, t.zhSummary, locale),
      }));
    }
    return null;
  }

  // `items [--all]`
  if (sub === "items") {
    if (tokens.length === 1 || (tokens.length === 2 && !hasTrailingSpace)) {
      if (arg1 === "--all") return null;
      if (matchesQuery("--all", arg1)) {
        return [
          {
            value: "items --all",
            label: "--all",
            description: tr(
              "Include done and cancelled items",
              "包含已完成与已取消的历史事项",
              locale
            ),
          },
        ];
      }
    }
    return null;
  }

  // `forget <fact words | --all>`
  if (sub === "forget") {
    const activeBot = deps.getActiveBot();
    if (!activeBot) return null;
    const memPath = path.join(activeBot.homeDir, "MEMORY.md");
    if (!fs.existsSync(memPath)) return null;
    const facts = parseMemoryFacts(fs.readFileSync(memPath, "utf8"));
    if (facts.length === 0) return null;

    const query = leadingTrimmed.slice("forget".length).trim();
    const lowerQuery = query.toLowerCase();
    if (lowerQuery === "--all" || lowerQuery === "-a") {
      return null;
    }
    if (query && facts.some((f) => f.text.toLowerCase() === lowerQuery)) {
      return null;
    }

    const items: AutocompleteItem[] = [];
    if (matchesQuery("--all", query)) {
      items.push({
        value: "forget --all",
        label: "--all",
        description: tr(
          `Clear all ${facts.length} MEMORY.md entries (with confirmation)`,
          `清空当前 Bot 全部 ${facts.length} 条记忆（含二次确认）`,
          locale
        ),
      });
    }

    const matched = facts.filter((f) => matchesQuery(f.text, query) || matchesQuery(f.raw, query));
    for (const f of matched.slice(0, 15)) {
      const snippet = f.text.length > 48 ? `${f.text.slice(0, 48)}…` : f.text;
      items.push({
        value: `forget ${f.text}`,
        label: snippet,
        description: f.date ?? "MEMORY.md",
      });
    }

    return items.length > 0 ? items : null;
  }

  // `worker-log <id>` / `worker-stop <id>` / `worker-clean <id> [--force]`
  if (sub === "worker-log" || sub === "worker-stop" || sub === "worker-clean") {
    const activeBot = deps.getActiveBot();
    const allWorkers = listWorkers({ botId: activeBot?.config.id });
    const filteredWorkers =
      sub === "worker-stop"
        ? allWorkers.filter((w) => w.status === "running")
        : sub === "worker-clean"
          ? allWorkers.filter((w) => w.status !== "running")
          : allWorkers;

    if (tokens.length === 1 || (tokens.length === 2 && !hasTrailingSpace)) {
      if (arg1 && filteredWorkers.some((w) => w.id.toLowerCase() === arg1.toLowerCase())) {
        return null;
      }
      const matched = filteredWorkers.filter(
        (w) => matchesQuery(w.id, arg1) || matchesQuery(w.taskTitle, arg1) || matchesQuery(w.repoName, arg1)
      );
      if (matched.length === 0) return null;
      return matched.map((w) => ({
        value: `${sub} ${w.id}`,
        label: w.id,
        description: `${w.taskTitle} (${w.repoName} · ${w.status})`,
      }));
    }

    if (sub === "worker-clean" && (tokens.length === 2 || (tokens.length === 3 && !hasTrailingSpace))) {
      if (arg2 === "--force") return null;
      if (matchesQuery("--force", arg2)) {
        return [
          {
            value: `worker-clean ${arg1} --force`,
            label: "--force",
            description: tr(
              "Force remove worktree & branch even with uncommitted changes",
              "强制清理含未提交改动的 Worktree 与分支",
              locale
            ),
          },
        ];
      }
    }
    return null;
  }

  if (sub === "create" && tokens.length === 1 && listBots().length === 0) {
    return null;
  }

  return null;
}
