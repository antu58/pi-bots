import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, it } from "bun:test";

import { deleteBotCompletely } from "../bot-lifecycle.ts";
import { getBotRoster, sendBotMail } from "../bot-messenger.ts";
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
  });

  afterEach(() => {
    delete process.env.PI_BOTS_DIR;
    delete process.env.PI_BOTS_STATE_DIR;
    delete process.env.PI_WORKTREES_DIR;
    delete process.env.PI_BOTS_HOP_DEPTH;
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it("creates Orca-compatible bot home and repairs managed files without touching SOUL/MEMORY", () => {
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
});
