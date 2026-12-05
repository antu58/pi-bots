import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getBotStateDir } from "./bot-store.js";

export type BotItemStatus =
  | "planned"
  | "in-progress"
  | "waiting"
  | "needs-you"
  | "done"
  | "cancelled";

export interface BotItemQuestion {
  ask: string;
  options?: string[];
  recommended?: number;
}

export interface BotItemComment {
  id: string;
  at: string;
  author: string;
  text: string;
}

export interface BotItem {
  number: number;
  id: string;
  ownerBotId: string;
  ownerBotName: string;
  title: string;
  doneMeans: string;
  description: string | null;
  status: BotItemStatus;
  version: number;
  note: string | null;
  question: BotItemQuestion | null;
  links: string[];
  comments: BotItemComment[];
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
  closeNote: string | null;
}

interface ItemsStoreFile {
  schemaVersion: 1;
  nextNumber: number;
  items: BotItem[];
}

export function getItemsStorePath(): string {
  return path.join(getBotStateDir(), "items.json");
}

function readStore(): ItemsStoreFile {
  const filePath = getItemsStorePath();
  if (!fs.existsSync(filePath)) {
    return { schemaVersion: 1, nextNumber: 1, items: [] };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as Partial<ItemsStoreFile>;
    if (parsed && parsed.schemaVersion === 1 && Array.isArray(parsed.items)) {
      const maxNum = parsed.items.reduce((acc, it) => Math.max(acc, it.number || 0), 0);
      return {
        schemaVersion: 1,
        nextNumber: Math.max(typeof parsed.nextNumber === "number" ? parsed.nextNumber : 1, maxNum + 1),
        items: parsed.items,
      };
    }
  } catch {
    // fall through
  }
  return { schemaVersion: 1, nextNumber: 1, items: [] };
}

function writeStore(store: ItemsStoreFile): void {
  const filePath = getItemsStorePath();
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.tmp`;
  fs.writeFileSync(tmpPath, `${JSON.stringify(store, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
  fs.renameSync(tmpPath, filePath);
}

export function isItemOpen(status: BotItemStatus): boolean {
  return status !== "done" && status !== "cancelled";
}

export function addItem(input: {
  ownerBotId: string;
  ownerBotName: string;
  title: string;
  doneMeans: string;
  description?: string;
  status?: BotItemStatus;
}): BotItem {
  const title = input.title.trim();
  const doneMeans = input.doneMeans.trim();
  if (!title) throw new Error("事项标题（title）不能为空");
  if (!doneMeans) throw new Error("完成标准（doneMeans）不能为空");

  const store = readStore();
  const now = new Date().toISOString();
  const item: BotItem = {
    number: store.nextNumber,
    id: randomUUID(),
    ownerBotId: input.ownerBotId,
    ownerBotName: input.ownerBotName,
    title,
    doneMeans,
    description: input.description?.trim() || null,
    status: input.status ?? "planned",
    version: 1,
    note: null,
    question: null,
    links: [],
    comments: [],
    createdAt: now,
    updatedAt: now,
    closedAt: null,
    closeNote: null,
  };
  store.nextNumber += 1;
  store.items.push(item);
  writeStore(store);
  return item;
}

export function getItem(itemNumber: number): BotItem | null {
  const store = readStore();
  return store.items.find((it) => it.number === itemNumber) ?? null;
}

export function listItems(filter?: {
  ownerBotId?: string;
  includeClosed?: boolean;
  status?: BotItemStatus;
}): BotItem[] {
  const store = readStore();
  const result = store.items.filter((it) => {
    if (filter?.ownerBotId && it.ownerBotId !== filter.ownerBotId) return false;
    if (filter?.status && it.status !== filter.status) return false;
    if (!filter?.includeClosed && !filter?.status && !isItemOpen(it.status)) return false;
    return true;
  });
  result.sort((a, b) => b.number - a.number);
  return result;
}

export function countNeedsYouItems(ownerBotId?: string): number {
  return listItems({ ownerBotId, status: "needs-you" }).length;
}

function assertVersion(item: BotItem, expectedVersion?: number): void {
  if (expectedVersion !== undefined && item.version !== expectedVersion) {
    throw new Error(
      `事项 #${item.number} 版本冲突（期望 v${expectedVersion}，当前为 v${item.version}），请先用 bot_item_show 重新读取。`
    );
  }
}

export function updateItem(
  itemNumber: number,
  patch: {
    expectedVersion?: number;
    status?: BotItemStatus;
    note?: string | null;
    comment?: string;
    author?: string;
    ask?: string;
    options?: string[];
    recommended?: number;
    link?: string;
  }
): BotItem {
  const store = readStore();
  const item = store.items.find((it) => it.number === itemNumber);
  if (!item) {
    throw new Error(`未找到事项 #${itemNumber}`);
  }
  assertVersion(item, patch.expectedVersion);

  const now = new Date().toISOString();
  if (patch.status) {
    item.status = patch.status;
    if (isItemOpen(patch.status)) {
      item.closedAt = null;
    } else {
      item.closedAt = now;
    }
    if (patch.status !== "needs-you") {
      item.question = null;
    }
  }

  if (patch.note !== undefined) {
    item.note = patch.note?.trim() || null;
  }

  if (patch.ask?.trim()) {
    item.question = {
      ask: patch.ask.trim(),
      ...(patch.options?.length ? { options: patch.options.map((o) => o.trim()).filter(Boolean) } : {}),
      ...(patch.recommended !== undefined ? { recommended: patch.recommended } : {}),
    };
  }

  if (patch.link?.trim()) {
    const cleanLink = patch.link.trim();
    if (!item.links.includes(cleanLink)) {
      item.links.push(cleanLink);
    }
  }

  if (patch.comment?.trim()) {
    item.comments.push({
      id: `c_${randomUUID().replace(/-/g, "").slice(0, 8)}`,
      at: now,
      author: patch.author?.trim() || item.ownerBotName,
      text: patch.comment.trim(),
    });
  }

  item.version += 1;
  item.updatedAt = now;
  writeStore(store);
  return item;
}

export function commentItem(
  itemNumber: number,
  input: { author: string; text: string; expectedVersion?: number; reopenFromNeedsYou?: boolean }
): BotItem {
  const text = input.text.trim();
  if (!text) throw new Error("评论内容不能为空");
  const current = getItem(itemNumber);
  if (!current) throw new Error(`未找到事项 #${itemNumber}`);
  const nextStatus =
    input.reopenFromNeedsYou && current.status === "needs-you" ? "in-progress" : undefined;
  return updateItem(itemNumber, {
    expectedVersion: input.expectedVersion,
    status: nextStatus,
    comment: text,
    author: input.author,
  });
}

export function doneItem(
  itemNumber: number,
  input?: { author?: string; note?: string; expectedVersion?: number }
): BotItem {
  const store = readStore();
  const item = store.items.find((it) => it.number === itemNumber);
  if (!item) throw new Error(`未找到事项 #${itemNumber}`);
  assertVersion(item, input?.expectedVersion);

  const now = new Date().toISOString();
  item.status = "done";
  item.question = null;
  item.closedAt = now;
  item.closeNote = input?.note?.trim() || null;
  if (input?.note?.trim()) {
    item.comments.push({
      id: `c_${randomUUID().replace(/-/g, "").slice(0, 8)}`,
      at: now,
      author: input.author?.trim() || item.ownerBotName,
      text: `已完成：${input.note.trim()}`,
    });
  }
  item.version += 1;
  item.updatedAt = now;
  writeStore(store);
  return item;
}

export function cancelItem(
  itemNumber: number,
  input: { reason: string; author?: string; expectedVersion?: number }
): BotItem {
  const reason = input.reason.trim();
  if (!reason) throw new Error("取消事项必须说明原因（reason）");
  const store = readStore();
  const item = store.items.find((it) => it.number === itemNumber);
  if (!item) throw new Error(`未找到事项 #${itemNumber}`);
  assertVersion(item, input.expectedVersion);

  const now = new Date().toISOString();
  item.status = "cancelled";
  item.question = null;
  item.closedAt = now;
  item.closeNote = reason;
  item.comments.push({
    id: `c_${randomUUID().replace(/-/g, "").slice(0, 8)}`,
    at: now,
    author: input.author?.trim() || item.ownerBotName,
    text: `已取消：${reason}`,
  });
  item.version += 1;
  item.updatedAt = now;
  writeStore(store);
  return item;
}

export function formatItemSummaryLine(item: BotItem): string {
  const badge: Record<BotItemStatus, string> = {
    planned: "📋",
    "in-progress": "🔨",
    waiting: "⏸️",
    "needs-you": "🙋",
    done: "✅",
    cancelled: "🚫",
  };
  const extra =
    item.status === "needs-you" && item.question?.ask
      ? ` — 待确认：${item.question.ask}`
      : item.note
        ? ` — ${item.note}`
        : "";
  return `${badge[item.status]} #${item.number} [${item.status}] (${item.ownerBotName}) ${item.title}${extra}`;
}

export function purgeItemsForBot(botId: string): number {
  const store = readStore();
  const before = store.items.length;
  store.items = store.items.filter((it) => it.ownerBotId !== botId);
  const removed = before - store.items.length;
  if (store.items.length === 0) {
    store.nextNumber = 1;
  }
  if (removed > 0 || fs.existsSync(getItemsStorePath())) {
    if (store.items.length === 0 && fs.existsSync(getItemsStorePath())) {
      fs.rmSync(getItemsStorePath(), { force: true });
    } else if (removed > 0) {
      writeStore(store);
    }
  }
  return removed;
}
