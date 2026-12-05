import fs from "node:fs";
import path from "node:path";
import { purgeMailsForBot } from "./bot-messenger.js";
import {
  type BotRecord,
  getBotStateDir,
  removeBotHomeAndMemoryState,
  resolveBot,
} from "./bot-store.js";
import { purgeItemsForBot } from "./items-store.js";
import { purgeWorkersForBot } from "./worker-manager.js";

export interface DeleteBotResult {
  bot: BotRecord;
  removedHome: boolean;
  removedMemoryState: boolean;
  removedItems: number;
  removedMails: number;
  removedSessionDir: boolean;
  removedWorkers: number;
  removedWorktrees: number;
  removedBranches: number;
  warnings: string[];
}

function removeIfEmpty(dirPath: string): void {
  try {
    if (fs.existsSync(dirPath) && fs.readdirSync(dirPath).length === 0) {
      fs.rmdirSync(dirPath);
    }
  } catch {
    // ignore
  }
}

/**
 * Completely deletes a bot and all of its associated state:
 * - Stops/cleans associated workers, temporary Git worktrees, and pi-worker/* branches
 * - Removes associated mail logs and persistent bot-sessions
 * - Removes items owned by this bot from the status board
 * - Removes ~/.pi/bots/<folder> and its protected memory guard snapshot
 */
export function deleteBotCompletely(
  targetOrQuery: BotRecord | string,
  options?: { force?: boolean }
): DeleteBotResult {
  const bot = typeof targetOrQuery === "string" ? resolveBot(targetOrQuery) : targetOrQuery;
  if (!bot) {
    throw new Error(`未找到要删除的 Bot："${String(targetOrQuery)}"`);
  }

  const workerRes = purgeWorkersForBot(bot.config.id, { force: options?.force });
  const mailRes = purgeMailsForBot(bot.config.id, { force: options?.force });
  const removedItems = purgeItemsForBot(bot.config.id);
  const homeRes = removeBotHomeAndMemoryState(bot);

  const stateDir = getBotStateDir();
  removeIfEmpty(path.join(stateDir, "workers"));
  removeIfEmpty(path.join(stateDir, "mail"));
  removeIfEmpty(path.join(stateDir, "bot-sessions"));

  return {
    bot,
    removedHome: homeRes.removedHome,
    removedMemoryState: homeRes.removedMemoryState,
    removedItems,
    removedMails: mailRes.removedMails,
    removedSessionDir: mailRes.removedSessionDir,
    removedWorkers: workerRes.removedWorkers,
    removedWorktrees: workerRes.removedWorktrees,
    removedBranches: workerRes.removedBranches,
    warnings: workerRes.warnings,
  };
}
