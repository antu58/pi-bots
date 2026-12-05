import { type ChildProcess, execFileSync, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { StringDecoder } from "node:string_decoder";
import { getBotStateDir } from "./bot-store.js";

export type WorkerStatus = "running" | "succeeded" | "failed" | "cancelled";

export interface WorkerRecord {
  id: string;
  botId: string;
  botName: string;
  taskTitle: string;
  repoPath: string;
  repoName: string;
  worktreePath: string;
  branch: string | null;
  baseBranch: string | null;
  ownsWorktree: boolean;
  cleanedUp: boolean;
  sessionDir: string;
  sessionId: string;
  model: string | null;
  thinking: string | null;
  status: WorkerStatus;
  round: number;
  pid: number | null;
  startedAt: string;
  updatedAt: string;
  finishedAt: string | null;
  exitCode: number | null;
  lastPrompt: string;
  lastSummary: string;
  lastError: string | null;
  eventsLogPath: string;
  transcriptLogPath: string;
  stderrLogPath: string;
}

export interface StartWorkerOptions {
  botId: string;
  botName: string;
  repoPath: string;
  taskTitle: string;
  prompt: string;
  worktreeName?: string;
  baseBranch?: string;
  reuseExisting?: boolean;
  model?: string;
  thinking?: string;
  onSettled?: (record: WorkerRecord) => void;
}

export interface SendWorkerOptions {
  workerId: string;
  prompt: string;
  model?: string;
  thinking?: string;
  onSettled?: (record: WorkerRecord) => void;
}

interface ActiveProcessEntry {
  child: ChildProcess;
  cancelled: boolean;
  donePromise: Promise<WorkerRecord>;
}

const activeProcesses = new Map<string, ActiveProcessEntry>();

export function waitForWorker(workerId: string): Promise<WorkerRecord | null> {
  const active = activeProcesses.get(workerId);
  if (active) return active.donePromise;
  return Promise.resolve(getWorker(workerId));
}

export function getWorktreesRoot(): string {
  const override = process.env.PI_WORKTREES_DIR?.trim();
  if (override) {
    return path.resolve(override);
  }
  return path.join(os.homedir(), ".pi", "worktrees");
}

export function getWorkersStateRoot(): string {
  return path.join(getBotStateDir(), "workers");
}

function workerDir(workerId: string): string {
  return path.join(getWorkersStateRoot(), workerId);
}

function workerRecordPath(workerId: string): string {
  return path.join(workerDir(workerId), "worker.json");
}

function saveWorkerRecord(record: WorkerRecord): void {
  const dir = workerDir(record.id);
  fs.mkdirSync(dir, { recursive: true });
  const target = workerRecordPath(record.id);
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

export function getWorker(workerId: string): WorkerRecord | null {
  const filePath = workerRecordPath(workerId);
  if (!fs.existsSync(filePath)) return null;
  try {
    const record = JSON.parse(fs.readFileSync(filePath, "utf8")) as WorkerRecord;
    // Reconcile stale running status if the process died in a previous Pi run
    if (record.status === "running" && !activeProcesses.has(record.id) && !isPidAlive(record.pid)) {
      record.status = "failed";
      record.finishedAt = record.finishedAt ?? new Date().toISOString();
      record.lastError = record.lastError ?? "Worker 进程已退出（可能因上一次 Pi 会话关闭而中断）";
      saveWorkerRecord(record);
    }
    return record;
  } catch {
    return null;
  }
}

export function listWorkers(filter?: { botId?: string; includeCleaned?: boolean }): WorkerRecord[] {
  const root = getWorkersStateRoot();
  if (!fs.existsSync(root)) return [];
  const entries = fs.readdirSync(root, { withFileTypes: true });
  const records: WorkerRecord[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const rec = getWorker(entry.name);
    if (!rec) continue;
    if (filter?.botId && rec.botId !== filter.botId) continue;
    if (!filter?.includeCleaned && rec.cleanedUp) continue;
    records.push(rec);
  }
  records.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  return records;
}

export function countRunningWorkers(botId?: string): number {
  return listWorkers({ botId }).filter((w) => w.status === "running").length;
}

function runGit(cwd: string, args: string[]): string {
  return execFileSync("git", ["-C", cwd, ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function tryRunGit(cwd: string, args: string[]): { ok: boolean; stdout: string; stderr: string } {
  try {
    const stdout = runGit(cwd, args);
    return { ok: true, stdout, stderr: "" };
  } catch (err: any) {
    return {
      ok: false,
      stdout: typeof err?.stdout === "string" ? err.stdout.trim() : "",
      stderr: typeof err?.stderr === "string" ? err.stderr.trim() : String(err?.message ?? err),
    };
  }
}

function slugifyTaskName(raw: string): string {
  const ascii = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 42);
  return ascii && ascii !== "." && ascii !== ".." ? ascii : `task-${Date.now().toString(36)}`;
}

function makeUniqueWorktreeTarget(
  repoRoot: string,
  repoName: string,
  preferredSlug: string
): { worktreePath: string; branch: string } {
  const repoWorktreesDir = path.join(getWorktreesRoot(), repoName);
  fs.mkdirSync(repoWorktreesDir, { recursive: true });

  const branchExists = (name: string): boolean =>
    tryRunGit(repoRoot, ["show-ref", "--verify", "--quiet", `refs/heads/${name}`]).ok;

  let candidate = preferredSlug;
  let suffix = 2;
  while (
    fs.existsSync(path.join(repoWorktreesDir, candidate)) ||
    branchExists(`pi-worker/${candidate}`)
  ) {
    candidate = `${preferredSlug}-${suffix}`;
    suffix += 1;
  }

  return {
    worktreePath: path.join(repoWorktreesDir, candidate),
    branch: `pi-worker/${candidate}`,
  };
}

function resolvePiExecutable(): string {
  return process.env.PI_BOTS_PI_BIN?.trim() || "pi";
}

function extractTextFromAssistantMessage(message: any): string {
  if (!message || !Array.isArray(message.content)) return "";
  const parts: string[] = [];
  for (const block of message.content) {
    if (block && block.type === "text" && typeof block.text === "string" && block.text.trim()) {
      parts.push(block.text.trim());
    }
  }
  return parts.join("\n").trim();
}

function extractToolSummaryFromAssistantMessage(message: any): string[] {
  if (!message || !Array.isArray(message.content)) return [];
  const calls: string[] = [];
  for (const block of message.content) {
    if (block && block.type === "toolCall" && typeof block.name === "string") {
      calls.push(block.name);
    }
  }
  return calls;
}

function buildWorkerPreamble(record: WorkerRecord, prompt: string, isFollowUp: boolean): string {
  if (isFollowUp) {
    return [
      `[pi-bots Worker 续轮任务 · 第 ${record.round} 轮 · Worker ${record.id}]`,
      `你正在继续同一任务的独立工作区（${record.worktreePath}${record.branch ? `，分支 ${record.branch}` : ""}）。`,
      `完成后请简洁汇报：改动了什么、验证命令与结果、以及有无剩余风险或阻塞。`,
      "",
      prompt,
    ].join("\n");
  }

  return [
    `[pi-bots Worker 任务 · Worker ${record.id} · 派工方：${record.botName}]`,
    `任务标题：${record.taskTitle}`,
    `工作目录：${record.worktreePath}${record.branch ? `（独立 Git Worktree，分支：${record.branch}）` : ""}`,
    `要求：只围绕本次任务改动并做好本地验证；完成后用简洁、结论先行的中文汇报：做了什么改动、执行了哪些验证及结果、当前 git 分支/提交状态以及有无剩余风险。`,
    "",
    prompt,
  ].join("\n");
}

function spawnPiWorkerRound(
  record: WorkerRecord,
  prompt: string,
  isFollowUp: boolean,
  onSettled?: (settled: WorkerRecord) => void
): WorkerRecord {
  fs.mkdirSync(record.sessionDir, { recursive: true });
  fs.mkdirSync(path.dirname(record.eventsLogPath), { recursive: true });

  const fullPrompt = buildWorkerPreamble(record, prompt, isFollowUp);
  const args: string[] = [
    "--mode",
    "json",
    "--session-dir",
    record.sessionDir,
    "--session-id",
    record.sessionId,
  ];
  if (record.model) {
    args.push("--model", record.model);
  }
  if (record.thinking) {
    args.push("--thinking", record.thinking);
  }
  args.push("--", fullPrompt);

  const transcriptHeader = `\n=== Round ${record.round} (${new Date().toISOString()}) ===\nPrompt: ${prompt}\n`;
  fs.appendFileSync(record.transcriptLogPath, transcriptHeader, "utf8");

  const child = spawn(resolvePiExecutable(), args, {
    cwd: record.worktreePath,
    env: {
      ...process.env,
      PI_BOTS_IS_WORKER: "1",
      PI_BOTS_WORKER_ID: record.id,
      PI_BOTS_PARENT_BOT: record.botName,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  let resolveDone!: (rec: WorkerRecord) => void;
  const donePromise = new Promise<WorkerRecord>((resolve) => {
    resolveDone = resolve;
  });

  const procEntry: ActiveProcessEntry = { child, cancelled: false, donePromise };
  activeProcesses.set(record.id, procEntry);

  record.status = "running";
  record.pid = child.pid ?? null;
  record.finishedAt = null;
  record.exitCode = null;
  record.lastError = null;
  record.lastPrompt = prompt;
  saveWorkerRecord(record);

  const decoder = new StringDecoder("utf8");
  let lineBuffer = "";
  let roundAssistantText = "";
  let roundErrorMessage: string | null = null;
  let roundAborted = false;
  let detectedModel: string | null = record.model;
  let detectedThinking: string | null = record.thinking;

  const processJsonLine = (rawLine: string): void => {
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
      const msg = evt.message;
      if (typeof msg.provider === "string" && typeof msg.model === "string") {
        detectedModel = `${msg.provider}/${msg.model}`;
      } else if (typeof msg.model === "string") {
        detectedModel = msg.model;
      }
      if (typeof msg.thinkingLevel === "string") {
        detectedThinking = msg.thinkingLevel;
      }
      if (typeof msg.errorMessage === "string" && msg.errorMessage.trim()) {
        roundErrorMessage = msg.errorMessage.trim();
        fs.appendFileSync(record.transcriptLogPath, `[error] ${roundErrorMessage}\n`, "utf8");
      }
      const tools = extractToolSummaryFromAssistantMessage(msg);
      if (tools.length > 0) {
        fs.appendFileSync(record.transcriptLogPath, `[tools] ${tools.join(", ")}\n`, "utf8");
      }
      const text = extractTextFromAssistantMessage(msg);
      if (text) {
        roundAssistantText = text;
        fs.appendFileSync(record.transcriptLogPath, `[assistant]\n${text}\n`, "utf8");
      }
    } else if (evt.type === "agent_settled" && evt.aborted === true) {
      roundAborted = true;
    }
  };

  child.stdout?.on("data", (chunk: Buffer) => {
    lineBuffer += decoder.write(chunk);
    let idx = lineBuffer.indexOf("\n");
    while (idx !== -1) {
      const line = lineBuffer.slice(0, idx);
      lineBuffer = lineBuffer.slice(idx + 1);
      processJsonLine(line);
      idx = lineBuffer.indexOf("\n");
    }
  });

  child.stderr?.on("data", (chunk: Buffer) => {
    fs.appendFileSync(record.stderrLogPath, chunk.toString("utf8"), "utf8");
  });

  const finalize = (code: number | null, spawnErr?: Error) => {
    const tail = lineBuffer + decoder.end();
    if (tail.trim()) {
      processJsonLine(tail);
    }
    activeProcesses.delete(record.id);

    record.pid = null;
    record.exitCode = code;
    record.finishedAt = new Date().toISOString();
    record.model = detectedModel;
    record.thinking = detectedThinking;

    if (spawnErr) {
      record.status = "failed";
      record.lastError = `启动 Pi Worker 失败：${spawnErr.message}`;
    } else if (procEntry.cancelled || roundAborted) {
      record.status = "cancelled";
      record.lastError = "Worker 已被取消";
    } else if (code !== 0 || roundErrorMessage) {
      record.status = "failed";
      const stderrTail = fs.existsSync(record.stderrLogPath)
        ? fs.readFileSync(record.stderrLogPath, "utf8").trim().split(/\r?\n/).slice(-8).join("\n")
        : "";
      record.lastError =
        roundErrorMessage || stderrTail || `Pi Worker 非零退出（exit code ${code ?? "null"}）`;
    } else {
      record.status = "succeeded";
      record.lastError = null;
    }

    if (roundAssistantText) {
      record.lastSummary = roundAssistantText;
    } else if (record.lastError) {
      record.lastSummary = record.lastError;
    } else if (!record.lastSummary) {
      record.lastSummary = "(Worker 已结束，未输出正文摘要)";
    }

    saveWorkerRecord(record);
    try {
      onSettled?.(record);
    } catch {
      // Never crash host extension on callback errors
    }
    resolveDone(record);
  };

  child.on("error", (err) => finalize(null, err));
  child.on("close", (code) => finalize(code));

  return record;
}

export function startWorker(options: StartWorkerOptions): WorkerRecord {
  const inputPath = path.resolve(options.repoPath.trim());
  if (!fs.existsSync(inputPath)) {
    throw new Error(`目标项目路径不存在：${inputPath}`);
  }

  const gitTop = tryRunGit(inputPath, ["rev-parse", "--show-toplevel"]);
  const isGitRepo = gitTop.ok && Boolean(gitTop.stdout);
  const repoRoot = isGitRepo ? gitTop.stdout : inputPath;
  const repoName = path.basename(repoRoot);

  let worktreePath = inputPath;
  let branch: string | null = null;
  let baseBranch: string | null = null;
  let ownsWorktree = false;

  if (!options.reuseExisting && isGitRepo) {
    const preferredSlug = slugifyTaskName(options.worktreeName?.trim() || options.taskTitle);
    const target = makeUniqueWorktreeTarget(repoRoot, repoName, preferredSlug);
    const baseRef = options.baseBranch?.trim() || "HEAD";
    const addRes = tryRunGit(repoRoot, [
      "worktree",
      "add",
      "-b",
      target.branch,
      target.worktreePath,
      baseRef,
    ]);
    if (!addRes.ok) {
      throw new Error(`创建 Git Worktree 失败（${repoRoot}）：${addRes.stderr || addRes.stdout}`);
    }
    worktreePath = target.worktreePath;
    branch = target.branch;
    baseBranch = baseRef;
    ownsWorktree = true;
  } else if (isGitRepo) {
    const branchRes = tryRunGit(inputPath, ["rev-parse", "--abbrev-ref", "HEAD"]);
    branch = branchRes.ok ? branchRes.stdout : null;
  }

  const workerId = `w_${randomUUID().replace(/-/g, "").slice(0, 10)}`;
  const dir = workerDir(workerId);
  const sessionDir = path.join(dir, "sessions");
  const sessionId = `pi-worker-${workerId}`;
  const now = new Date().toISOString();

  const record: WorkerRecord = {
    id: workerId,
    botId: options.botId,
    botName: options.botName,
    taskTitle: options.taskTitle.trim() || "未命名任务",
    repoPath: repoRoot,
    repoName,
    worktreePath,
    branch,
    baseBranch,
    ownsWorktree,
    cleanedUp: false,
    sessionDir,
    sessionId,
    model: options.model?.trim() || null,
    thinking: options.thinking?.trim() || null,
    status: "running",
    round: 1,
    pid: null,
    startedAt: now,
    updatedAt: now,
    finishedAt: null,
    exitCode: null,
    lastPrompt: options.prompt,
    lastSummary: "",
    lastError: null,
    eventsLogPath: path.join(dir, "events.jsonl"),
    transcriptLogPath: path.join(dir, "transcript.log"),
    stderrLogPath: path.join(dir, "stderr.log"),
  };

  saveWorkerRecord(record);
  return spawnPiWorkerRound(record, options.prompt, false, options.onSettled);
}

export function sendToWorker(options: SendWorkerOptions): WorkerRecord {
  const record = getWorker(options.workerId.trim());
  if (!record) {
    throw new Error(`未找到 Worker：${options.workerId}`);
  }
  if (record.cleanedUp) {
    throw new Error(`Worker ${record.id} 的 Worktree 已清理，无法续聊；请启动新 Worker。`);
  }
  if (record.status === "running" || activeProcesses.has(record.id)) {
    throw new Error(`Worker ${record.id} 仍在运行中，请等待本轮完成或先停止后再发送新指令。`);
  }
  if (!fs.existsSync(record.worktreePath)) {
    throw new Error(`Worker ${record.id} 的工作目录已不存在：${record.worktreePath}`);
  }

  record.round += 1;
  if (options.model?.trim()) {
    record.model = options.model.trim();
  }
  if (options.thinking?.trim()) {
    record.thinking = options.thinking.trim();
  }
  saveWorkerRecord(record);
  return spawnPiWorkerRound(record, options.prompt, true, options.onSettled);
}

export function stopWorker(workerId: string): { ok: boolean; message: string } {
  const record = getWorker(workerId.trim());
  if (!record) {
    return { ok: false, message: `未找到 Worker：${workerId}` };
  }
  const active = activeProcesses.get(record.id);
  if (active) {
    active.cancelled = true;
    active.child.kill("SIGTERM");
    return { ok: true, message: `已向 Worker ${record.id} 发送停止信号（SIGTERM）` };
  }
  if (record.status === "running" && isPidAlive(record.pid)) {
    try {
      process.kill(record.pid!, "SIGTERM");
      record.status = "cancelled";
      record.finishedAt = new Date().toISOString();
      record.lastError = "Worker 已被手动停止";
      saveWorkerRecord(record);
      return { ok: true, message: `已停止 Worker ${record.id}（PID ${record.pid}）` };
    } catch (err: any) {
      return { ok: false, message: `停止 Worker ${record.id} 失败：${err?.message ?? err}` };
    }
  }
  return { ok: false, message: `Worker ${record.id} 当前不在运行中（状态：${record.status}）` };
}

export function readWorkerDetails(
  workerId: string,
  tailLines = 60
): {
  record: WorkerRecord;
  gitStatus: string | null;
  gitHead: string | null;
  transcriptTail: string;
  stderrTail: string;
} {
  const record = getWorker(workerId.trim());
  if (!record) {
    throw new Error(`未找到 Worker：${workerId}`);
  }

  let gitStatus: string | null = null;
  let gitHead: string | null = null;
  if (fs.existsSync(record.worktreePath)) {
    const st = tryRunGit(record.worktreePath, ["status", "--short"]);
    if (st.ok) gitStatus = st.stdout || "(clean)";
    const hd = tryRunGit(record.worktreePath, ["log", "-1", "--oneline"]);
    if (hd.ok) gitHead = hd.stdout;
  }

  const readTail = (filePath: string): string => {
    if (!fs.existsSync(filePath)) return "";
    const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
    return lines.slice(-Math.max(1, tailLines)).join("\n").trim();
  };

  return {
    record,
    gitStatus,
    gitHead,
    transcriptTail: readTail(record.transcriptLogPath),
    stderrTail: readTail(record.stderrLogPath),
  };
}

export function cleanupWorker(
  workerId: string,
  options?: { force?: boolean; deleteBranch?: boolean }
): { ok: boolean; message: string; removedWorktree: boolean; removedBranch: boolean } {
  const record = getWorker(workerId.trim());
  if (!record) {
    return { ok: false, message: `未找到 Worker：${workerId}`, removedWorktree: false, removedBranch: false };
  }
  if (record.status === "running" || activeProcesses.has(record.id)) {
    return {
      ok: false,
      message: `Worker ${record.id} 仍在运行中，请先停止再清理`,
      removedWorktree: false,
      removedBranch: false,
    };
  }
  if (record.cleanedUp) {
    return {
      ok: true,
      message: `Worker ${record.id} 此前已清理完成`,
      removedWorktree: false,
      removedBranch: false,
    };
  }

  let removedWorktree = false;
  let removedBranch = false;
  const notes: string[] = [];

  if (record.ownsWorktree) {
    if (fs.existsSync(record.worktreePath)) {
      const rmArgs = ["worktree", "remove"];
      if (options?.force) rmArgs.push("--force");
      rmArgs.push(record.worktreePath);
      const rmRes = tryRunGit(record.repoPath, rmArgs);
      if (!rmRes.ok) {
        return {
          ok: false,
          message: `清理 Worktree 失败（可能有未提交改动，可传 force=true 强制清理）：${rmRes.stderr || rmRes.stdout}`,
          removedWorktree: false,
          removedBranch: false,
        };
      }
      removedWorktree = true;
      notes.push(`已移除 Worktree：${record.worktreePath}`);
    } else {
      tryRunGit(record.repoPath, ["worktree", "prune"]);
    }

    const shouldDeleteBranch = options?.deleteBranch ?? true;
    if (shouldDeleteBranch && record.branch) {
      const flag = options?.force ? "-D" : "-d";
      const brRes = tryRunGit(record.repoPath, ["branch", flag, record.branch]);
      if (brRes.ok) {
        removedBranch = true;
        notes.push(`已删除分支：${record.branch}`);
      } else {
        notes.push(`分支 ${record.branch} 未删除（可能尚未合入，可传 force=true 删除）：${brRes.stderr}`);
      }
    }
  } else {
    notes.push(`Worker 使用已有目录 ${record.worktreePath}，未删除原目录，仅标记归档`);
  }

  record.cleanedUp = true;
  saveWorkerRecord(record);
  return {
    ok: true,
    message: notes.join("\n"),
    removedWorktree,
    removedBranch,
  };
}

export function shutdownActiveWorkers(): void {
  for (const [, entry] of activeProcesses) {
    entry.cancelled = true;
    try {
      entry.child.kill("SIGTERM");
    } catch {
      // ignore
    }
  }
  activeProcesses.clear();
}

function removeIfEmptyDir(dirPath: string): void {
  try {
    if (fs.existsSync(dirPath) && fs.readdirSync(dirPath).length === 0) {
      fs.rmdirSync(dirPath);
    }
  } catch {
    // ignore
  }
}

export function purgeWorkersForBot(
  botId: string,
  options?: { force?: boolean }
): { removedWorkers: number; removedWorktrees: number; removedBranches: number; warnings: string[] } {
  const workers = listWorkers({ botId, includeCleaned: true });
  const running = workers.filter((w) => w.status === "running");
  if (running.length > 0 && !options?.force) {
    throw new Error(
      `该 Bot 仍有 ${running.length} 个运行中的 Worker（${running.map((w) => w.id).join(", ")}），请先停止或使用 --force 强制删除`
    );
  }

  let removedWorktrees = 0;
  let removedBranches = 0;
  const warnings: string[] = [];

  for (const w of workers) {
    if (w.status === "running") {
      stopWorker(w.id);
      activeProcesses.delete(w.id);
      w.status = "cancelled";
      w.pid = null;
      saveWorkerRecord(w);
    }
    if (!w.cleanedUp && w.ownsWorktree) {
      const res = cleanupWorker(w.id, { force: options?.force ?? true, deleteBranch: true });
      if (res.removedWorktree) removedWorktrees += 1;
      if (res.removedBranch) removedBranches += 1;
      if (!res.ok) warnings.push(`${w.id}: ${res.message}`);
    }
    if (w.ownsWorktree) {
      removeIfEmptyDir(path.join(getWorktreesRoot(), w.repoName));
    }
    fs.rmSync(workerDir(w.id), { recursive: true, force: true });
  }

  return {
    removedWorkers: workers.length,
    removedWorktrees,
    removedBranches,
    warnings,
  };
}
