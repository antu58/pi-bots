import { type ChildProcess, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { StringDecoder } from "node:string_decoder";
import {
  type BotRecord,
  getBotStateDir,
  listBots,
  resolveBot,
  syncManagedBotFiles,
} from "./bot-store.js";
import { listItems } from "./items-store.js";
import { reconcileMemoryProtection } from "./memory-guard.js";
import { countRunningWorkers } from "./worker-manager.js";

export type BotMailType = "question" | "handoff";
export type BotMailStatus = "running" | "replied" | "failed" | "cancelled";

export const MAX_BOT_HOP_DEPTH = 2;

export interface BotRosterEntry {
  id: string;
  name: string;
  folder: string;
  homeDir: string;
  summary: string;
  model: string | null;
  thinking: string | null;
  workerModel: string | null;
  workerThinking: string | null;
  openItems: number;
  runningWorkers: number;
}

export interface BotMailRecord {
  id: string;
  type: BotMailType;
  fromBotId: string;
  fromBotName: string;
  toBotId: string;
  toBotName: string;
  toBotFolder: string;
  subject: string;
  body: string;
  itemNumber: number | null;
  newChat: boolean;
  sessionDir: string;
  sessionId: string;
  hopDepth: number;
  status: BotMailStatus;
  pid: number | null;
  startedAt: string;
  updatedAt: string;
  finishedAt: string | null;
  exitCode: number | null;
  reply: string;
  error: string | null;
  eventsLogPath: string;
  stderrLogPath: string;
}

export interface SendBotMailOptions {
  fromBotId: string;
  fromBotName: string;
  to: string;
  type: BotMailType;
  subject: string;
  body: string;
  itemNumber?: number;
  newChat?: boolean;
  model?: string;
  thinking?: string;
  onSettled?: (record: BotMailRecord) => void;
}

interface ActiveMailProc {
  child: ChildProcess;
  cancelled: boolean;
}

const activeMails = new Map<string, ActiveMailProc>();
const STARTER_SOUL_LINE =
  /^Describe .+ here: what it is for, how it talks, and what it must never do\.$/;

function extractSoulSummary(bot: BotRecord): string {
  const soulPath = path.join(bot.homeDir, "SOUL.md");
  if (fs.existsSync(soulPath)) {
    const raw = fs.readFileSync(soulPath, "utf8").replace(/\r\n/g, "\n").trim();
    const paragraphs = raw
      .split(/\n\s*\n/)
      .map((p) => p.replace(/\s*\n\s*/g, " ").trim())
      .filter(Boolean);
    const first = paragraphs.find((p) => !p.startsWith("#") && !STARTER_SOUL_LINE.test(p));
    if (first) {
      return first.slice(0, 160);
    }
  }
  return bot.config.purpose || "(未填写职责简介)";
}

/**
 * Orca-style on-demand bot roster: returns active bots with SOUL.md summaries and live work counts.
 */
export function getBotRoster(): BotRosterEntry[] {
  const bots = listBots();
  return bots.map((bot) => ({
    id: bot.config.id,
    name: bot.config.name,
    folder: bot.folder,
    homeDir: bot.homeDir,
    summary: extractSoulSummary(bot),
    model: bot.config.model ?? null,
    thinking: bot.config.thinking ?? null,
    workerModel: bot.config.workerModel ?? null,
    workerThinking: bot.config.workerThinking ?? null,
    openItems: listItems({ ownerBotId: bot.config.id }).length,
    runningWorkers: countRunningWorkers(bot.config.id),
  }));
}

export function getMailStateRoot(): string {
  return path.join(getBotStateDir(), "mail");
}

function mailDir(mailId: string): string {
  return path.join(getMailStateRoot(), mailId);
}

function mailRecordPath(mailId: string): string {
  return path.join(mailDir(mailId), "mail.json");
}

function saveMailRecord(record: BotMailRecord): void {
  const dir = mailDir(record.id);
  fs.mkdirSync(dir, { recursive: true });
  const target = mailRecordPath(record.id);
  const tmp = `${target}.${process.pid}.tmp`;
  record.updatedAt = new Date().toISOString();
  fs.writeFileSync(tmp, `${JSON.stringify(record, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
  fs.renameSync(tmp, target);
}

function isPidAlive(pid: number | null): boolean {
  if (!pid || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export function getBotMail(mailId: string): BotMailRecord | null {
  const filePath = mailRecordPath(mailId);
  if (!fs.existsSync(filePath)) return null;
  try {
    const rec = JSON.parse(fs.readFileSync(filePath, "utf8")) as BotMailRecord;
    if (rec.status === "running" && !activeMails.has(rec.id) && !isPidAlive(rec.pid)) {
      rec.status = "failed";
      rec.finishedAt = rec.finishedAt ?? new Date().toISOString();
      rec.error = rec.error ?? "目标 Bot 进程已退出（可能因上一次 Pi 会话关闭而中断）";
      saveMailRecord(rec);
    }
    return rec;
  } catch {
    return null;
  }
}

export function listBotMails(filter?: { botId?: string; limit?: number }): BotMailRecord[] {
  const root = getMailStateRoot();
  if (!fs.existsSync(root)) return [];
  const entries = fs.readdirSync(root, { withFileTypes: true });
  const records: BotMailRecord[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const rec = getBotMail(entry.name);
    if (!rec) continue;
    if (filter?.botId && rec.fromBotId !== filter.botId && rec.toBotId !== filter.botId) continue;
    records.push(rec);
  }
  records.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  return filter?.limit ? records.slice(0, filter.limit) : records;
}

export function countRunningMails(botId?: string): number {
  return listBotMails({ botId }).filter((m) => m.status === "running").length;
}

function resolvePiExecutable(): string {
  return process.env.PI_BOTS_PI_BIN?.trim() || "pi";
}

function extractAssistantText(message: any): string {
  if (!message || !Array.isArray(message.content)) return "";
  const parts: string[] = [];
  for (const block of message.content) {
    if (block && block.type === "text" && typeof block.text === "string" && block.text.trim()) {
      parts.push(block.text.trim());
    }
  }
  return parts.join("\n").trim();
}

function buildMailEnvelope(record: BotMailRecord): string {
  const kindLabel = record.type === "question" ? "提问 (question)" : "任务交接 (handoff)";
  const lines = [
    `──── From: ${record.fromBotName} (${record.fromBotId}) (${record.type}) ────`,
    `Mail ID: ${record.id}`,
    `类型：${kindLabel}`,
    `主题：${record.subject}`,
    ...(record.itemNumber ? [`关联事项：#${record.itemNumber}`] : []),
    "",
    record.body,
    "────────────────────────────────────────────────────────────",
    "",
    "[pi-bots 协作提示]",
    record.type === "question"
      ? "这是一条来自同伴 Bot 的提问（任务归属仍在对方）。请直接给出准确、简洁的答复，你的最终回复将自动回传唤醒发起方；不要发寒暄或感谢。"
      : "这是一条来自同伴 Bot 的任务交接。请以你自己的身份和职责接手处理（如需改项目代码可调用 bot_worker_start，如需记账可维护你自己的事项看板），完成后在最终回复中清晰汇报结论、验证结果与遗留风险，你的最终回复将自动回传唤醒发起方。",
  ];
  return lines.join("\n");
}

export function sendBotMail(options: SendBotMailOptions): {
  record: BotMailRecord;
  donePromise: Promise<BotMailRecord>;
} {
  const currentDepth = Number(process.env.PI_BOTS_HOP_DEPTH || "0");
  const nextDepth = (Number.isFinite(currentDepth) ? currentDepth : 0) + 1;
  if (nextDepth > MAX_BOT_HOP_DEPTH) {
    throw new Error(
      `触发多 Bot 防循环护栏：当前调用深度已达上限（${MAX_BOT_HOP_DEPTH} 层），请直接完成当前处理并返回结果，不要继续嵌套转发。`
    );
  }

  const target = resolveBot(options.to);
  if (!target) {
    throw new Error(`未找到目标 Bot："${options.to}"。请先调用 bot_list 查看当前可用花名册。`);
  }
  if (target.config.id === options.fromBotId && !options.newChat) {
    throw new Error("不能在默认会话里给自己发传话；如需给自己另开独立会话，请传 newChat=true。");
  }

  syncManagedBotFiles(target);
  reconcileMemoryProtection(target.homeDir, target.config.id);

  const mailId = `m_${randomUUID().replace(/-/g, "").slice(0, 10)}`;
  const dir = mailDir(mailId);
  const sessionDir = path.join(getBotStateDir(), "bot-sessions", encodeURIComponent(target.config.id));
  const sessionId = options.newChat ? `chat-${mailId}` : "home";
  const now = new Date().toISOString();

  const record: BotMailRecord = {
    id: mailId,
    type: options.type,
    fromBotId: options.fromBotId,
    fromBotName: options.fromBotName,
    toBotId: target.config.id,
    toBotName: target.config.name,
    toBotFolder: target.folder,
    subject: options.subject.trim() || "(无主题)",
    body: options.body.trim(),
    itemNumber: options.itemNumber ?? null,
    newChat: Boolean(options.newChat),
    sessionDir,
    sessionId,
    hopDepth: nextDepth,
    status: "running",
    pid: null,
    startedAt: now,
    updatedAt: now,
    finishedAt: null,
    exitCode: null,
    reply: "",
    error: null,
    eventsLogPath: path.join(dir, "events.jsonl"),
    stderrLogPath: path.join(dir, "stderr.log"),
  };

  fs.mkdirSync(sessionDir, { recursive: true });
  fs.mkdirSync(dir, { recursive: true });
  saveMailRecord(record);

  const args: string[] = [
    "--mode",
    "json",
    "--bot",
    target.folder,
    "--session-dir",
    sessionDir,
    "--session-id",
    sessionId,
  ];
  const effectiveModel = options.model?.trim() || target.config.model || undefined;
  const effectiveThinking = options.thinking?.trim() || target.config.thinking || undefined;
  if (effectiveModel) {
    args.push("--model", effectiveModel);
  }
  if (effectiveThinking) {
    args.push("--thinking", effectiveThinking);
  }
  args.push("--", buildMailEnvelope(record));

  const child = spawn(resolvePiExecutable(), args, {
    cwd: target.homeDir,
    env: {
      ...process.env,
      PI_BOTS_MAIL_RUN: "1",
      PI_BOTS_HOP_DEPTH: String(nextDepth),
      PI_BOTS_MAIL_ID: mailId,
      PI_BOTS_MAIL_FROM: options.fromBotName,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  const procEntry: ActiveMailProc = { child, cancelled: false };
  activeMails.set(mailId, procEntry);
  record.pid = child.pid ?? null;
  saveMailRecord(record);

  const decoder = new StringDecoder("utf8");
  let lineBuffer = "";
  let replyText = "";
  let errorMsg: string | null = null;
  let aborted = false;

  const processLine = (rawLine: string): void => {
    const line = rawLine.endsWith("\r") ? rawLine.slice(0, -1) : rawLine;
    if (!line.trim()) return;
    fs.appendFileSync(record.eventsLogPath, `${line}\n`, "utf8");
    let evt: any;
    try {
      evt = JSON.parse(line);
    } catch {
      return;
    }
    if (evt.type === "turn_end" && evt.message?.role === "assistant") {
      if (typeof evt.message.errorMessage === "string" && evt.message.errorMessage.trim()) {
        errorMsg = evt.message.errorMessage.trim();
      }
      const txt = extractAssistantText(evt.message);
      if (txt) {
        replyText = txt;
      }
    } else if (evt.type === "agent_settled" && evt.aborted === true) {
      aborted = true;
    }
  };

  child.stdout?.on("data", (chunk: Buffer) => {
    lineBuffer += decoder.write(chunk);
    let idx = lineBuffer.indexOf("\n");
    while (idx !== -1) {
      const line = lineBuffer.slice(0, idx);
      lineBuffer = lineBuffer.slice(idx + 1);
      processLine(line);
      idx = lineBuffer.indexOf("\n");
    }
  });

  child.stderr?.on("data", (chunk: Buffer) => {
    fs.appendFileSync(record.stderrLogPath, chunk.toString("utf8"), "utf8");
  });

  const donePromise = new Promise<BotMailRecord>((resolve) => {
    const finalize = (code: number | null, spawnErr?: Error) => {
      const tail = lineBuffer + decoder.end();
      if (tail.trim()) processLine(tail);
      activeMails.delete(mailId);

      record.pid = null;
      record.exitCode = code;
      record.finishedAt = new Date().toISOString();

      if (spawnErr) {
        record.status = "failed";
        record.error = `唤醒目标 Bot 失败：${spawnErr.message}`;
      } else if (procEntry.cancelled || aborted) {
        record.status = "cancelled";
        record.error = "传话已被取消";
      } else if (code !== 0 || errorMsg) {
        record.status = "failed";
        const stderrTail = fs.existsSync(record.stderrLogPath)
          ? fs.readFileSync(record.stderrLogPath, "utf8").trim().split(/\r?\n/).slice(-8).join("\n")
          : "";
        record.error = errorMsg || stderrTail || `目标 Bot 非零退出（exit code ${code ?? "null"}）`;
      } else {
        record.status = "replied";
        record.error = null;
      }

      record.reply = replyText || record.error || "(目标 Bot 已结束，未输出正文)";
      saveMailRecord(record);

      try {
        options.onSettled?.(record);
      } catch {
        // ignore callback errors
      }
      resolve(record);
    };

    child.on("error", (err) => finalize(null, err));
    child.on("close", (code) => finalize(code));
  });

  return { record, donePromise };
}

export function stopBotMail(mailId: string): { ok: boolean; message: string } {
  const rec = getBotMail(mailId.trim());
  if (!rec) return { ok: false, message: `未找到传话记录：${mailId}` };
  const active = activeMails.get(rec.id);
  if (active) {
    active.cancelled = true;
    active.child.kill("SIGTERM");
    return { ok: true, message: `已取消对 ${rec.toBotName} 的传话（${rec.id}）` };
  }
  return { ok: false, message: `传话 ${rec.id} 当前不在运行中（状态：${rec.status}）` };
}

export function shutdownActiveMails(): void {
  for (const [, entry] of activeMails) {
    entry.cancelled = true;
    try {
      entry.child.kill("SIGTERM");
    } catch {
      // ignore
    }
  }
  activeMails.clear();
}

export function purgeMailsForBot(
  botId: string,
  options?: { force?: boolean }
): { removedMails: number; removedSessionDir: boolean } {
  const mails = listBotMails({ botId });
  const running = mails.filter((m) => m.status === "running");
  if (running.length > 0 && !options?.force) {
    throw new Error(
      `该 Bot 仍有 ${running.length} 条进行中的传话（${running.map((m) => m.id).join(", ")}），请先等待结束或使用 --force 强制删除`
    );
  }
  for (const m of running) {
    stopBotMail(m.id);
  }
  for (const m of mails) {
    fs.rmSync(mailDir(m.id), { recursive: true, force: true });
  }

  const sessionDir = path.join(getBotStateDir(), "bot-sessions", encodeURIComponent(botId));
  let removedSessionDir = false;
  if (fs.existsSync(sessionDir)) {
    fs.rmSync(sessionDir, { recursive: true, force: true });
    removedSessionDir = true;
  }

  return { removedMails: mails.length, removedSessionDir };
}
