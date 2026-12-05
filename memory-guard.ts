import fs from "node:fs";
import path from "node:path";
import { BOT_MEMORY_SEED, BOT_MEMORY_SEED_INTRO, getBotStateDir } from "./bot-store.js";

export const BOT_MEMORY_INDEX_LINE_CAP = 200;

const FACT_LIST_PREFIX = /^(\s*[-*]\s+)(.*)$/;
const NOT_A_FACT = /^(?:#{1,6}(?:\s|$)|\||<!--|[\s*_=:-]+$)/;
const FENCE_LINE = /^\s*(?:`{3,}|~{3,})/;
const DATED_FACT = /^(\d{4}-\d{2}-\d{2})(?:\s*[:\u2013\u2014-]\s*|\s+)(.*)$/;

const SECRET_PATTERNS: readonly RegExp[] = [
  /\bsk-(?:proj-|ant-|live-|test-)?[A-Za-z0-9_-]{20,}\b/,
  /\bgh[pousr]_[A-Za-z0-9]{20,}\b/,
  /\bxox[baprs]-[A-Za-z0-9-]{16,}\b/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/,
  /\bBearer\s+[A-Za-z0-9._-]{24,}\b/i,
];

export interface ParsedMemoryFact {
  lineIndex: number;
  raw: string;
  date: string | null;
  text: string;
  key: string;
}

export interface BotMemoryState {
  schemaVersion: 1;
  botId: string;
  updatedAt: string;
  /** Protected raw lines indexed by normalized fact key (in file order). */
  baselineFacts: Array<{ key: string; raw: string }>;
  /** Audit log of explicit forgets and automatic restorations (capped to last 200 entries). */
  history: Array<{
    at: string;
    action: "init" | "remember" | "forget" | "restore" | "external_add";
    lines: string[];
  }>;
}

export function normalizeFactKey(text: string): string {
  return text.trim().replace(/\s+/g, " ").toLowerCase();
}

export function looksLikeSecret(text: string): boolean {
  return SECRET_PATTERNS.some((pattern) => pattern.test(text));
}

export function formatLocalDate(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function parseMemoryFacts(content: string): ParsedMemoryFact[] {
  const lines = content.split(/\r?\n/);
  const facts: ParsedMemoryFact[] = [];
  let inFence = false;

  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i];
    if (FENCE_LINE.test(raw)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;

    const trimmed = raw.trim();
    if (!trimmed || trimmed === BOT_MEMORY_SEED_INTRO || NOT_A_FACT.test(trimmed)) {
      continue;
    }

    const listMatch = FACT_LIST_PREFIX.exec(raw);
    const body = (listMatch ? listMatch[2] : trimmed).trim();
    if (!body) continue;

    const dated = DATED_FACT.exec(body);
    const date = dated ? dated[1] : null;
    const text = (dated ? dated[2] : body).trim();
    if (!text) continue;

    facts.push({
      lineIndex: i,
      raw,
      date,
      text,
      key: normalizeFactKey(text),
    });
  }

  return facts;
}

export function loadedMemoryPreview(
  content: string,
  cap: number = BOT_MEMORY_INDEX_LINE_CAP
): { text: string; totalLines: number; omittedLines: number } {
  const trimmed = content.trimEnd();
  if (!trimmed) {
    return { text: "", totalLines: 0, omittedLines: 0 };
  }
  const lines = trimmed.split(/\r?\n/);
  const loaded = lines.slice(0, cap);
  return {
    text: loaded.join("\n"),
    totalLines: lines.length,
    omittedLines: Math.max(0, lines.length - cap),
  };
}

function stateFilePath(botId: string, stateDir: string = getBotStateDir()): string {
  const safeId = encodeURIComponent(botId);
  return path.join(stateDir, `${safeId}.json`);
}

function readState(botId: string, stateDir: string = getBotStateDir()): BotMemoryState | null {
  const filePath = stateFilePath(botId, stateDir);
  if (!fs.existsSync(filePath)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as BotMemoryState;
    if (parsed && parsed.schemaVersion === 1 && Array.isArray(parsed.baselineFacts)) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function writeState(state: BotMemoryState, stateDir: string = getBotStateDir()): void {
  fs.mkdirSync(stateDir, { recursive: true });
  const capped: BotMemoryState = {
    ...state,
    updatedAt: new Date().toISOString(),
    history: state.history.slice(-200),
  };
  const filePath = stateFilePath(state.botId, stateDir);
  const tmpPath = `${filePath}.${process.pid}.tmp`;
  fs.writeFileSync(tmpPath, `${JSON.stringify(capped, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
  fs.renameSync(tmpPath, filePath);
}

function readMemoryText(botHomeDir: string): string {
  const memoryPath = path.join(botHomeDir, "MEMORY.md");
  if (!fs.existsSync(memoryPath)) {
    fs.writeFileSync(memoryPath, BOT_MEMORY_SEED, "utf8");
    return BOT_MEMORY_SEED;
  }
  return fs.readFileSync(memoryPath, "utf8");
}

function writeMemoryText(botHomeDir: string, content: string): void {
  const memoryPath = path.join(botHomeDir, "MEMORY.md");
  const normalized = content.endsWith("\n") ? content : `${content}\n`;
  fs.writeFileSync(memoryPath, normalized, "utf8");
}

function factsToBaseline(facts: ParsedMemoryFact[]): Array<{ key: string; raw: string }> {
  const seen = new Set<string>();
  const baseline: Array<{ key: string; raw: string }> = [];
  for (const fact of facts) {
    if (!seen.has(fact.key)) {
      seen.add(fact.key);
      baseline.push({ key: fact.key, raw: fact.raw });
    }
  }
  return baseline;
}

/**
 * Finds the line index where newest-first entries should be inserted (right after `# Memory` and seed intro).
 */
function findInsertLineIndex(lines: string[]): number {
  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i].trim() === BOT_MEMORY_SEED_INTRO) {
      return i + 1;
    }
  }
  if (lines.length > 0 && /^#\s+/.test(lines[0].trim())) {
    let idx = 1;
    while (idx < lines.length && lines[idx].trim() === "") {
      idx += 1;
    }
    return idx;
  }
  return 0;
}

/**
 * Initializes or reconciles MEMORY.md against the protected outside-home baseline snapshot.
 * Any fact line removed without calling forgetMemoryFact() is automatically put back.
 */
export function reconcileMemoryProtection(
  botHomeDir: string,
  botId: string,
  stateDir: string = getBotStateDir()
): { restored: string[]; added: string[]; factCount: number } {
  let content = readMemoryText(botHomeDir);
  const currentFacts = parseMemoryFacts(content);
  const state = readState(botId, stateDir);

  if (!state) {
    const initial: BotMemoryState = {
      schemaVersion: 1,
      botId,
      updatedAt: new Date().toISOString(),
      baselineFacts: factsToBaseline(currentFacts),
      history:
        currentFacts.length > 0
          ? [{ at: new Date().toISOString(), action: "init", lines: currentFacts.map((f) => f.raw) }]
          : [],
    };
    writeState(initial, stateDir);
    return { restored: [], added: [], factCount: currentFacts.length };
  }

  const currentKeys = new Set(currentFacts.map((f) => f.key));
  const baselineKeys = new Set(state.baselineFacts.map((f) => f.key));

  const missing = state.baselineFacts.filter((entry) => !currentKeys.has(entry.key));
  const added = currentFacts.filter((fact) => !baselineKeys.has(fact.key)).map((fact) => fact.raw);

  if (missing.length > 0) {
    const eol = content.includes("\r\n") ? "\r\n" : "\n";
    const trimmed = content.trimEnd();
    const lines = trimmed ? trimmed.split(/\r?\n/) : ["# Memory", "", BOT_MEMORY_SEED_INTRO];
    for (const entry of missing) {
      lines.push(entry.raw);
    }
    content = `${lines.join(eol)}${eol}`;
    writeMemoryText(botHomeDir, content);
  }

  const finalFacts = parseMemoryFacts(content);
  const nextHistory = [...state.history];
  const now = new Date().toISOString();
  if (missing.length > 0) {
    nextHistory.push({ at: now, action: "restore", lines: missing.map((m) => m.raw) });
  }
  if (added.length > 0) {
    nextHistory.push({ at: now, action: "external_add", lines: added });
  }

  writeState(
    {
      ...state,
      baselineFacts: factsToBaseline(finalFacts),
      history: nextHistory,
    },
    stateDir
  );

  return {
    restored: missing.map((m) => m.raw),
    added,
    factCount: finalFacts.length,
  };
}

/**
 * Adds a new dated fact line to MEMORY.md (newest first) and updates the protected baseline.
 */
export function rememberMemoryFact(
  botHomeDir: string,
  botId: string,
  factText: string,
  options?: { date?: string; stateDir?: string }
): { ok: boolean; line?: string; error?: string; duplicate?: boolean } {
  const cleaned = factText.trim().replace(/\r?\n+/g, " ");
  if (!cleaned) {
    return { ok: false, error: "记忆内容不能为空" };
  }
  if (looksLikeSecret(cleaned)) {
    return {
      ok: false,
      error: "检测到疑似密钥或凭据（如 API Key / Token / Private Key），按规范禁止写入 MEMORY.md",
    };
  }

  const stateDir = options?.stateDir ?? getBotStateDir();
  reconcileMemoryProtection(botHomeDir, botId, stateDir);

  const content = readMemoryText(botHomeDir);
  const existingFacts = parseMemoryFacts(content);

  // Strip leading bullet or date if caller already supplied them
  const withoutBullet = cleaned.replace(/^[-*]\s+/, "").trim();
  const datedMatch = DATED_FACT.exec(withoutBullet);
  const dateStr = options?.date || datedMatch?.[1] || formatLocalDate();
  const body = (datedMatch ? datedMatch[2] : withoutBullet).trim();
  if (!body) {
    return { ok: false, error: "记忆正文不能为空" };
  }

  const key = normalizeFactKey(body);
  const existing = existingFacts.find((f) => f.key === key);
  if (existing) {
    return { ok: true, line: existing.raw, duplicate: true };
  }

  const formattedLine = `- ${dateStr} ${body}`;
  const eol = content.includes("\r\n") ? "\r\n" : "\n";
  const lines = content.replace(/\r?\n$/, "").split(/\r?\n/);
  const insertAt = findInsertLineIndex(lines);
  lines.splice(insertAt, 0, formattedLine);
  const nextContent = `${lines.join(eol)}${eol}`;
  writeMemoryText(botHomeDir, nextContent);

  const state = readState(botId, stateDir) ?? {
    schemaVersion: 1 as const,
    botId,
    updatedAt: new Date().toISOString(),
    baselineFacts: [],
    history: [],
  };
  const updatedFacts = parseMemoryFacts(nextContent);
  writeState(
    {
      ...state,
      baselineFacts: factsToBaseline(updatedFacts),
      history: [...state.history, { at: new Date().toISOString(), action: "remember", lines: [formattedLine] }],
    },
    stateDir
  );

  return { ok: true, line: formattedLine };
}

/**
 * The ONLY sanctioned way to delete or replace an existing fact line from MEMORY.md.
 * Removes matching fact lines and updates the protected baseline snapshot.
 */
export function forgetMemoryFact(
  botHomeDir: string,
  botId: string,
  factQuery: string,
  options?: { all?: boolean; stateDir?: string }
): { ok: boolean; removed: string[]; candidates?: string[]; error?: string } {
  const query = factQuery.trim();
  if (!query) {
    return { ok: false, removed: [], error: "请提供要遗忘的记忆关键词（fact）" };
  }

  const stateDir = options?.stateDir ?? getBotStateDir();
  reconcileMemoryProtection(botHomeDir, botId, stateDir);

  const content = readMemoryText(botHomeDir);
  const facts = parseMemoryFacts(content);
  const lowerQuery = query.toLowerCase();

  const matches = facts.filter(
    (f) => f.raw.toLowerCase().includes(lowerQuery) || f.text.toLowerCase().includes(lowerQuery)
  );

  if (matches.length === 0) {
    return { ok: false, removed: [], error: `MEMORY.md 中未找到包含 "${query}" 的记忆条目` };
  }

  if (matches.length > 1 && !options?.all) {
    return {
      ok: false,
      removed: [],
      candidates: matches.map((m) => m.raw),
      error: `匹配到 ${matches.length} 条记忆，请提供更精确的关键词，或显式指定删除全部匹配项`,
    };
  }

  const removeIndexes = new Set(matches.map((m) => m.lineIndex));
  const eol = content.includes("\r\n") ? "\r\n" : "\n";
  const lines = content.replace(/\r?\n$/, "").split(/\r?\n/);
  const remainingLines = lines.filter((_, idx) => !removeIndexes.has(idx));
  const nextContent = `${remainingLines.join(eol)}${eol}`;
  writeMemoryText(botHomeDir, nextContent);

  const removed = matches.map((m) => m.raw);
  const state = readState(botId, stateDir) ?? {
    schemaVersion: 1 as const,
    botId,
    updatedAt: new Date().toISOString(),
    baselineFacts: [],
    history: [],
  };
  const updatedFacts = parseMemoryFacts(nextContent);
  writeState(
    {
      ...state,
      baselineFacts: factsToBaseline(updatedFacts),
      history: [...state.history, { at: new Date().toISOString(), action: "forget", lines: removed }],
    },
    stateDir
  );

  return { ok: true, removed };
}

/**
 * Clears all fact lines from MEMORY.md while preserving its header/intro and updating
 * the protected baseline snapshot so cleared entries are not put back.
 */
export function clearAllMemoryFacts(
  botHomeDir: string,
  botId: string,
  options?: { stateDir?: string }
): { ok: boolean; removed: string[] } {
  const stateDir = options?.stateDir ?? getBotStateDir();
  reconcileMemoryProtection(botHomeDir, botId, stateDir);

  const content = readMemoryText(botHomeDir);
  const facts = parseMemoryFacts(content);
  if (facts.length === 0) {
    return { ok: true, removed: [] };
  }

  const removeIndexes = new Set(facts.map((f) => f.lineIndex));
  const eol = content.includes("\r\n") ? "\r\n" : "\n";
  const lines = content.replace(/\r?\n$/, "").split(/\r?\n/);
  const remainingLines = lines.filter((_, idx) => !removeIndexes.has(idx));
  const nextContent = `${remainingLines.join(eol)}${eol}`;
  writeMemoryText(botHomeDir, nextContent);

  const removed = facts.map((f) => f.raw);
  const state = readState(botId, stateDir) ?? {
    schemaVersion: 1 as const,
    botId,
    updatedAt: new Date().toISOString(),
    baselineFacts: [],
    history: [],
  };
  writeState(
    {
      ...state,
      baselineFacts: [],
      history: [...state.history, { at: new Date().toISOString(), action: "forget", lines: removed }],
    },
    stateDir
  );

  return { ok: true, removed };
}

export interface MemorySearchHit {
  file: string;
  lineNumber: number;
  line: string;
}

export function searchBotMemory(botHomeDir: string, query: string, maxHits = 30): MemorySearchHit[] {
  const terms = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  if (terms.length === 0) return [];

  const filesToScan: string[] = [];
  const mainMemory = path.join(botHomeDir, "MEMORY.md");
  if (fs.existsSync(mainMemory)) {
    filesToScan.push(mainMemory);
  }

  const memoryDir = path.join(botHomeDir, "memory");
  const walk = (dir: string) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile() && /\.(md|txt|json)$/i.test(entry.name)) {
        filesToScan.push(full);
      }
    }
  };
  walk(memoryDir);

  const hits: MemorySearchHit[] = [];
  for (const file of filesToScan) {
    const rel = path.relative(botHomeDir, file);
    const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
      const lower = lines[i].toLowerCase();
      if (terms.some((term) => lower.includes(term))) {
        hits.push({ file: rel, lineNumber: i + 1, line: lines[i] });
        if (hits.length >= maxHits) {
          return hits;
        }
      }
    }
  }
  return hits;
}
