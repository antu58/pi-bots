import fs from "node:fs";
import path from "node:path";
import { getBotStateDir } from "./bot-store.js";

export type UiLocale = "en" | "zh";

interface PreferencesFile {
  schemaVersion: 1;
  locale: UiLocale;
  updatedAt: string;
}

export function getPreferencesPath(): string {
  return path.join(getBotStateDir(), "preferences.json");
}

export function normalizeLocale(input: string | null | undefined): UiLocale | null {
  if (typeof input !== "string") return null;
  const lower = input.trim().toLowerCase();
  if (lower === "en" || lower === "en-us" || lower === "en-gb" || lower === "english") {
    return "en";
  }
  if (lower === "zh" || lower === "zh-cn" || lower === "zh-hans" || lower === "chinese" || lower === "中文") {
    return "zh";
  }
  return null;
}

export function getUiLocale(): UiLocale {
  const envLocale = normalizeLocale(process.env.PI_BOTS_LANG);
  if (envLocale) return envLocale;

  const filePath = getPreferencesPath();
  if (!fs.existsSync(filePath)) return "en";
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as Partial<PreferencesFile>;
    return normalizeLocale(parsed?.locale) ?? "en";
  } catch {
    return "en";
  }
}

export function setUiLocale(locale: UiLocale): UiLocale {
  const normalized = normalizeLocale(locale);
  if (!normalized) {
    throw new Error(`Unsupported language "${locale}". Use "en" or "zh".`);
  }
  const filePath = getPreferencesPath();
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const payload: PreferencesFile = {
    schemaVersion: 1,
    locale: normalized,
    updatedAt: new Date().toISOString(),
  };
  const tmpPath = `${filePath}.${process.pid}.tmp`;
  fs.writeFileSync(tmpPath, `${JSON.stringify(payload, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
  fs.renameSync(tmpPath, filePath);
  return normalized;
}

/**
 * Returns localized UI text: defaults to English ("en"), switches to Chinese when locale is "zh".
 */
export function tr(en: string, zh: string, locale: UiLocale = getUiLocale()): string {
  return locale === "zh" ? zh : en;
}
