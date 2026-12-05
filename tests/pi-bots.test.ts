import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, it } from "bun:test";

import { deleteBotCompletely } from "../bot-lifecycle.ts";
import { getBotRoster, sendBotMail } from "../bot-messenger.ts";
import { getPiBotsArgumentCompletions } from "../completions.ts";
import { HELP_TOPICS, formatHelpOverview, formatHelpTopic } from "../help.ts";
import { getUiLocale, setUiLocale } from "../i18n.ts";
import {
  createBot,
  detectBotFromCwd,
  listBots,
  readBotFromDir,
  resolveBot,
  syncManagedBotFiles,
  updateBotModelConfig,
} from "../bot-store.ts";
import {
  addItem,
  cancelItem,
  commentItem,
  countNeedsYouItems,
  doneItem,
  getItem,
  listItems,
  updateItem,
} from "../items-store.ts";
import {
  clearAllMemoryFacts,
  forgetMemoryFact,
  reconcileMemoryProtection,
  rememberMemoryFact,
  searchBotMemory,
} from "../memory-guard.ts";
import { buildBotSystemPromptSection, readBotPromptSnapshot } from "../prompt-builder.ts";

describe("@antu58/pi-bots unit tests", () => {
  let tmpRoot: string;
  let botsRoot: string;
  let stateDir: string;
  let worktreesDir: string;

  beforeEach(() => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "pi-bots-pkg-test-"));
    botsRoot = path.join(tmpRoot, "bots");
    stateDir = path.join(tmpRoot, "state");
    worktreesDir = path.join(tmpRoot, "worktrees");
    process.env.PI_BOTS_DIR = botsRoot;
    process.env.PI_BOTS_STATE_DIR = stateDir;
    process.env.PI_WORKTREES_DIR = worktreesDir;
    delete process.env.PI_BOTS_LANG;
  });

  afterEach(() => {
    delete process.env.PI_BOTS_DIR;
    delete process.env.PI_BOTS_STATE_DIR;
    delete process.env.PI_WORKTREES_DIR;
    delete process.env.PI_BOTS_HOP_DEPTH;
    delete process.env.PI_BOTS_LANG;
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it("creates structured bot home and repairs managed files without touching SOUL/MEMORY", () => {
    const bot = createBot({ name: "开发橙", purpose: "负责全栈研发" });
    assert.ok(fs.existsSync(path.join(bot.homeDir, "bot.json")));
    assert.ok(fs.existsSync(path.join(bot.homeDir, "AGENTS.md")));
    assert.ok(fs.existsSync(path.join(bot.homeDir, "CLAUDE.md")));
    assert.ok(fs.existsSync(path.join(bot.homeDir, "SOUL.md")));
    assert.ok(fs.existsSync(path.join(bot.homeDir, "MEMORY.md")));
    assert.ok(fs.existsSync(path.join(bot.homeDir, "memory", "journal")));
    assert.ok(fs.existsSync(path.join(bot.homeDir, "skills")));

    fs.writeFileSync(path.join(bot.homeDir, "AGENTS.md"), "tampered", "utf8");
    fs.writeFileSync(path.join(bot.homeDir, "SOUL.md"), "# 开发橙\n\nCustom soul\n", "utf8");
    const repaired = syncManagedBotFiles(bot);
    assert.deepEqual(repaired, ["AGENTS.md"]);
    assert.match(fs.readFileSync(path.join(bot.homeDir, "SOUL.md"), "utf8"), /Custom soul/);
    assert.equal(resolveBot("开发橙")?.config.id, bot.config.id);
    assert.equal(detectBotFromCwd(path.join(bot.homeDir, "memory"))?.config.id, bot.config.id);
  });

  it("enforces secret rejection, direct-deletion put-back guard, explicit forget, and search", () => {
    const bot = createBot({ name: "运维橙", purpose: "负责运维排查" });
    assert.equal(
      rememberMemoryFact(bot.homeDir, bot.config.id, "key sk-proj-1234567890abcdefghijklmnop").ok,
      false
    );

    assert.equal(
      rememberMemoryFact(bot.homeDir, bot.config.id, "端口是 2299", { date: "2026-12-04" }).ok,
      true
    );
    assert.equal(
      rememberMemoryFact(bot.homeDir, bot.config.id, "临时条目 ABC-123", { date: "2026-12-05" }).ok,
      true
    );

    const memPath = path.join(bot.homeDir, "MEMORY.md");
    const tampered = fs
      .readFileSync(memPath, "utf8")
      .split("\n")
      .filter((l) => !l.includes("ABC-123"))
      .join("\n");
    fs.writeFileSync(memPath, tampered, "utf8");

    const rec = reconcileMemoryProtection(bot.homeDir, bot.config.id);
    assert.equal(rec.restored.length, 1);
    assert.match(fs.readFileSync(memPath, "utf8"), /ABC-123/);

    const forgot = forgetMemoryFact(bot.homeDir, bot.config.id, "ABC-123");
    assert.equal(forgot.ok, true);
    assert.equal(reconcileMemoryProtection(bot.homeDir, bot.config.id).restored.length, 0);
    assert.doesNotMatch(fs.readFileSync(memPath, "utf8"), /ABC-123/);

    const hits = searchBotMemory(bot.homeDir, "2299");
    assert.equal(hits.length, 1);

    const prompt = buildBotSystemPromptSection(bot, readBotPromptSnapshot(bot));
    assert.match(prompt, /You are 运维橙/);
    assert.match(prompt, /2299/);

    // Clear all memory facts cleanly without triggering put-back
    rememberMemoryFact(bot.homeDir, bot.config.id, "额外事实 XYZ", { date: "2026-12-05" });
    const cleared = clearAllMemoryFacts(bot.homeDir, bot.config.id);
    assert.equal(cleared.ok, true);
    assert.equal(cleared.removed.length, 2);
    assert.equal(reconcileMemoryProtection(bot.homeDir, bot.config.id).restored.length, 0);
    assert.match(fs.readFileSync(memPath, "utf8"), /^# Memory/);
    assert.doesNotMatch(fs.readFileSync(memPath, "utf8"), /2299|XYZ/);
  });

  it("manages items board, roster, hop guard, and clean bot deletion", () => {
    const dev = createBot({ name: "开发橙", purpose: "全栈研发", folder: "dev" });
    const ops = createBot({ name: "运维橙", purpose: "运维排查", folder: "ops" });

    const item = addItem({
      ownerBotId: dev.config.id,
      ownerBotName: dev.config.name,
      title: "演示事项",
      doneMeans: "验证通过",
    });
    assert.throws(() => updateItem(item.number, { expectedVersion: 9, status: "in-progress" }), /版本冲突/);

    updateItem(item.number, {
      expectedVersion: 1,
      status: "needs-you",
      ask: "选 A 还是 B？",
      options: ["A", "B"],
      recommended: 1,
    });
    assert.equal(countNeedsYouItems(dev.config.id), 1);

    commentItem(item.number, { author: "Owner", text: "选 A", reopenFromNeedsYou: true });
    assert.equal(getItem(item.number)?.status, "in-progress");
    assert.equal(getBotRoster().find((r) => r.folder === "dev")?.openItems, 1);

    doneItem(item.number, { note: "已完成" });
    assert.equal(listItems({ ownerBotId: dev.config.id }).length, 0);

    const item2 = addItem({
      ownerBotId: ops.config.id,
      ownerBotName: ops.config.name,
      title: "待取消",
      doneMeans: "无",
    });
    cancelItem(item2.number, { reason: "不需要了" });
    assert.equal(getItem(item2.number)?.status, "cancelled");

    process.env.PI_BOTS_HOP_DEPTH = "2";
    assert.throws(
      () =>
        sendBotMail({
          fromBotId: dev.config.id,
          fromBotName: dev.config.name,
          to: "运维橙",
          type: "question",
          subject: "loop",
          body: "ping",
        }),
      /防循环护栏/
    );

    deleteBotCompletely("开发橙", { force: true });
    deleteBotCompletely("运维橙", { force: true });
    assert.equal(listBots().length, 0);
    assert.equal(listItems({ includeClosed: true }).length, 0);
    assert.deepEqual(fs.readdirSync(botsRoot), []);
    assert.deepEqual(fs.readdirSync(stateDir), []);
  });

  it("persists independent Bot and Worker model/thinking defaults and supports reset to global", () => {
    const moto = createBot({ name: "摩托橙", purpose: "探索开发摩托车软件", folder: "moto" });
    assert.equal(moto.config.model, null);
    assert.equal(moto.config.thinking, null);
    assert.equal(moto.config.workerModel, null);
    assert.equal(moto.config.workerThinking, null);

    const updated = updateBotModelConfig("摩托橙", {
      model: "openai-codex/gpt-6.2-sol",
      thinking: "medium",
      workerModel: "openai-codex/gpt-6.2-sol",
      workerThinking: "high",
    });
    assert.equal(updated.config.model, "openai-codex/gpt-6.2-sol");
    assert.equal(updated.config.thinking, "medium");
    assert.equal(updated.config.workerModel, "openai-codex/gpt-6.2-sol");
    assert.equal(updated.config.workerThinking, "high");

    // Survives disk reload and appears in roster + prompt
    const reloaded = readBotFromDir(moto.homeDir);
    assert.equal(reloaded?.config.workerThinking, "high");
    const rosterEntry = getBotRoster().find((r) => r.folder === "moto");
    assert.equal(rosterEntry?.model, "openai-codex/gpt-6.2-sol");
    assert.equal(rosterEntry?.workerThinking, "high");

    const prompt = buildBotSystemPromptSection(reloaded!, readBotPromptSnapshot(reloaded!));
    assert.match(prompt, /thinking=`high`/);

    // Invalid thinking level throws clear error
    assert.throws(() => updateBotModelConfig("摩托橙", { thinking: "ultra" }), /无效的思考强度/);

    // Reset back to inherit global default
    const reset = updateBotModelConfig("摩托橙", {
      model: "default",
      thinking: "default",
      workerModel: null,
      workerThinking: "default",
    });
    assert.equal(reset.config.model, null);
    assert.equal(reset.config.thinking, null);
    assert.equal(reset.config.workerModel, null);
    assert.equal(reset.config.workerThinking, null);
  });

  it("provides full multi-level argument completions with default English and instant Chinese switching", () => {
    assert.equal(getUiLocale(), "en");
    const moto = createBot({ name: "摩托橙", purpose: "探索摩托车软件", folder: "moto" });
    rememberMemoryFact(moto.homeDir, moto.config.id, "26 款本田 NS150GX 仪表投屏", { date: "2026-12-05" });

    const deps = {
      getActiveBot: () => moto,
      getAvailableModels: () => [
        { provider: "openai-codex", id: "gpt-6.2-sol" },
        { provider: "anthropic", id: "claude-sonnet-4" },
      ],
    };

    // Level 1: empty -> all subcommands with English descriptions by default
    const lv1 = getPiBotsArgumentCompletions("", deps);
    assert.ok(lv1 && lv1.length >= 15);
    assert.ok(lv1.every((it) => Boolean(it.description)));
    const configItemEn = lv1.find((it) => it.label === "config");
    assert.match(configItemEn?.description ?? "", /Configure Bot/);

    // Switch to Chinese -> descriptions update immediately & persist in state dir
    setUiLocale("zh");
    assert.equal(getUiLocale(), "zh");
    const lv1Zh = getPiBotsArgumentCompletions("", deps);
    const configItemZh = lv1Zh?.find((it) => it.label === "config");
    assert.match(configItemZh?.description ?? "", /配置/);

    // /pi-bots lang completions
    const langChoices = getPiBotsArgumentCompletions("lang ", deps);
    assert.ok(langChoices?.some((it) => it.label === "en" && it.value === "lang en"));
    assert.ok(langChoices?.some((it) => it.label === "zh" && it.value === "lang zh"));
    assert.equal(getPiBotsArgumentCompletions("lang en", deps), null);
    assert.equal(getPiBotsArgumentCompletions("lang zh", deps), null);

    // Switch back to English for remaining checks
    setUiLocale("en");
    assert.equal(getUiLocale(), "en");

    // Typing 'c' -> config & create with trailing space
    const lv1c = getPiBotsArgumentCompletions("c", deps);
    assert.ok(lv1c?.some((it) => it.label === "config" && it.value === "config "));

    // Leaf subcommand typed completely -> null so Enter executes immediately
    assert.equal(getPiBotsArgumentCompletions("list", deps), null);
    assert.equal(getPiBotsArgumentCompletions("status", deps), null);

    // Level 2: 'config w' -> worker-model & worker-thinking with trailing space
    const lv2w = getPiBotsArgumentCompletions("config w", deps);
    assert.ok(lv2w?.some((it) => it.label === "worker-thinking" && it.value === "config worker-thinking "));
    assert.ok(lv2w?.some((it) => it.label === "worker-model" && it.value === "config worker-model "));
    // Leaf config key -> null so Enter executes
    assert.equal(getPiBotsArgumentCompletions("config show", deps), null);
    assert.equal(getPiBotsArgumentCompletions("config reset", deps), null);

    // Level 3: 'config worker-thinking ' -> all thinking levels + default
    const lv3t = getPiBotsArgumentCompletions("config worker-thinking ", deps);
    assert.ok(lv3t?.some((it) => it.label === "medium" && it.value === "config worker-thinking medium"));
    assert.ok(lv3t?.some((it) => it.label === "high" && Boolean(it.description)));
    // Exact final value -> null so Enter executes immediately
    assert.equal(getPiBotsArgumentCompletions("config worker-thinking medium", deps), null);

    // Level 3: 'config worker-model gpt' -> fuzzy filters available models
    const lv3m = getPiBotsArgumentCompletions("config worker-model gpt", deps);
    assert.equal(lv3m?.length, 1);
    assert.equal(lv3m?.[0].value, "config worker-model openai-codex/gpt-6.2-sol");
    assert.equal(getPiBotsArgumentCompletions("config worker-model openai-codex/gpt-6.2-sol", deps), null);

    // Bot choices: use & delete (plus --force on level 3)
    const useItems = getPiBotsArgumentCompletions("use 摩", deps);
    assert.equal(useItems?.[0].value, "use moto");
    assert.equal(getPiBotsArgumentCompletions("use moto", deps), null);
    const delForce = getPiBotsArgumentCompletions("delete moto ", deps);
    assert.equal(delForce?.[0].value, "delete moto --force");

    // Memory forget live suggestions & --all clear option
    const forgetAllChoices = getPiBotsArgumentCompletions("forget ", deps);
    assert.equal(forgetAllChoices?.[0].label, "--all");
    assert.equal(forgetAllChoices?.[0].value, "forget --all");
    assert.equal(getPiBotsArgumentCompletions("forget --all", deps), null);
    const forgetItems = getPiBotsArgumentCompletions("forget NS150", deps);
    assert.ok(forgetItems && forgetItems.length === 1);
    assert.match(forgetItems[0].value, /NS150GX/);

    // items --all
    const itemsFlag = getPiBotsArgumentCompletions("items ", deps);
    assert.equal(itemsFlag?.[0].value, "items --all");

    // help overview & topic completions + bilingual details
    assert.equal(getPiBotsArgumentCompletions("help", deps), null);
    const helpTopics = getPiBotsArgumentCompletions("help ", deps);
    assert.ok(helpTopics && helpTopics.length >= HELP_TOPICS.length);
    assert.ok(helpTopics.some((it) => it.label === "config" && it.value === "help config"));
    assert.ok(helpTopics.some((it) => it.label === "flags" && it.value === "help flags"));
    assert.equal(getPiBotsArgumentCompletions("help config", deps), null);

    assert.match(formatHelpOverview("en"), /pi --bots/);
    assert.match(formatHelpOverview("zh"), /启动直接弹出 Bot 选择菜单/);
    assert.match(formatHelpTopic("forget", "en") ?? "", /--all/);
    assert.match(formatHelpTopic("flags", "zh") ?? "", /pi --bots/);
    assert.equal(formatHelpTopic("nonexistent", "en"), null);

    // Bundled self-help skill exists with valid frontmatter
    const guideSkill = path.resolve(import.meta.dir, "../skills/pi-bots-guide/SKILL.md");
    assert.ok(fs.existsSync(guideSkill));
    const guideText = fs.readFileSync(guideSkill, "utf8");
    assert.match(guideText, /name: pi-bots-guide/);
    assert.match(guideText, /pi --bots/);
    assert.match(guideText, /\/pi-bots forget/);
  });
});
