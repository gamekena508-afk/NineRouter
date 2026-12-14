import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import readline from "node:readline";
import { LOCAL_CLI_SESSION_CATALOG } from "@/lib/freeCliQuotaCatalog";

const REFRESH_INTERVAL_MS = 5 * 60 * 1000;
const TIME_ZONE = "America/Fortaleza";
const DAY_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const home = os.homedir();
const sourceRoots = {
  codex: process.env.CODEX_HOME || path.join(home, ".codex"),
  "claude-code": process.env.CLAUDE_CONFIG_DIR || path.join(home, ".claude"),
  antigravity: path.join(home, ".gemini", "antigravity"),
};

const fileCache = new Map();
const state = {
  status: "waiting",
  provider: null,
  filesDone: 0,
  filesTotal: 0,
  checkedAt: null,
  errorSources: [],
  items: {},
};
let scanRunning = false;
let lastScanAt = 0;

function emptyTotals() {
  return {
    inputTokens: 0,
    cacheReadInputTokens: 0,
    cacheWriteInputTokens: 0,
    outputTokens: 0,
    reasoningOutputTokens: 0,
    totalTokens: 0,
    requests: 0,
  };
}

function safeCount(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.floor(number) : 0;
}

function addTotals(target, source) {
  for (const key of Object.keys(target)) target[key] += safeCount(source?.[key]);
  return target;
}

function normalizeUsage(raw, kind) {
  const outputTokens = safeCount(raw?.output_tokens);
  const cached = safeCount(kind === "codex" ? raw?.cached_input_tokens : raw?.cache_read_input_tokens);
  const cacheWrite = safeCount(kind === "codex" ? raw?.cache_write_input_tokens : raw?.cache_creation_input_tokens);
  const inputTotal = safeCount(raw?.input_tokens);
  const inputTokens = kind === "codex"
    ? Math.max(0, inputTotal - cached - cacheWrite)
    : inputTotal;
  const reasoningOutputTokens = safeCount(raw?.reasoning_output_tokens ?? raw?.output_tokens_details?.reasoning_tokens);

  return {
    inputTokens,
    cacheReadInputTokens: cached,
    cacheWriteInputTokens: cacheWrite,
    outputTokens,
    reasoningOutputTokens,
    totalTokens: inputTokens + cached + cacheWrite + outputTokens,
    requests: 1,
  };
}

function dayKey(value) {
  const date = value ? new Date(value) : new Date();
  if (!Number.isFinite(date.getTime())) return null;
  const parts = Object.fromEntries(DAY_FORMATTER.formatToParts(date).map(({ type, value: part }) => [type, part]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function addDaily(target, dateValue, totals) {
  const key = dayKey(dateValue);
  if (!key) return;
  target[key] ||= emptyTotals();
  addTotals(target[key], totals);
}

async function listFiles(root, predicate, recursive = true) {
  const found = [];
  const pending = [root];
  while (pending.length) {
    const directory = pending.pop();
    let entries;
    try { entries = await fs.promises.readdir(directory, { withFileTypes: true }); }
    catch { continue; }
    for (const entry of entries) {
      const fullPath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        if (recursive) pending.push(fullPath);
      } else if (entry.isFile() && predicate(entry.name)) {
        found.push(fullPath);
      }
    }
  }
  return found;
}

async function readCodexFile(filePath) {
  const metrics = { totals: emptyTotals(), daily: {}, firstAt: null, lastAt: null, events: 0, usedTotalFallback: false };
  const stream = fs.createReadStream(filePath, { encoding: "utf8" });
  const lines = readline.createInterface({ input: stream, crlfDelay: Infinity });
  let latestTotal = null;
  let latestTimestamp = null;

  for await (const line of lines) {
    if (!line.includes("token_count")) continue;
    let row;
    try { row = JSON.parse(line); } catch { continue; }
    if (row?.type !== "event_msg" || row?.payload?.type !== "token_count") continue;
    const info = row.payload.info || {};
    const timestamp = row.timestamp || null;
    const last = info.last_token_usage;
    if (last && typeof last === "object") {
      const usage = normalizeUsage(last, "codex");
      addTotals(metrics.totals, usage);
      addDaily(metrics.daily, timestamp, usage);
      metrics.events += 1;
      metrics.firstAt ||= timestamp;
      metrics.lastAt = timestamp || metrics.lastAt;
    } else if (info.total_token_usage && typeof info.total_token_usage === "object") {
      latestTotal = info.total_token_usage;
      latestTimestamp = timestamp || latestTimestamp;
    }
  }

  if (!metrics.events && latestTotal) {
    const usage = normalizeUsage(latestTotal, "codex");
    addTotals(metrics.totals, usage);
    addDaily(metrics.daily, latestTimestamp, usage);
    metrics.events = 1;
    metrics.firstAt = latestTimestamp;
    metrics.lastAt = latestTimestamp;
    metrics.usedTotalFallback = true;
  }
  return metrics;
}

async function readClaudeFile(filePath) {
  const metrics = { totals: emptyTotals(), daily: {}, firstAt: null, lastAt: null, events: 0 };
  const stream = fs.createReadStream(filePath, { encoding: "utf8" });
  const lines = readline.createInterface({ input: stream, crlfDelay: Infinity });
  const seenMessages = new Set();

  for await (const line of lines) {
    if (!line.includes('"usage"') || !line.includes('"assistant"')) continue;
    let row;
    try { row = JSON.parse(line); } catch { continue; }
    const usageData = row?.type === "assistant" ? row.message?.usage : null;
    if (!usageData || typeof usageData !== "object") continue;
    const messageKey = row.uuid || row.requestId;
    if (messageKey && seenMessages.has(messageKey)) continue;
    if (messageKey) seenMessages.add(messageKey);

    const usage = normalizeUsage(usageData, "claude-code");
    const timestamp = row.timestamp || null;
    addTotals(metrics.totals, usage);
    addDaily(metrics.daily, timestamp, usage);
    metrics.events += 1;
    metrics.firstAt ||= timestamp;
    metrics.lastAt = timestamp || metrics.lastAt;
  }
  return metrics;
}

function totalFromDaily(daily, predicate = () => true) {
  const result = emptyTotals();
  for (const [date, value] of Object.entries(daily || {})) {
    if (predicate(date)) addTotals(result, value);
  }
  return result;
}

function aggregateCachedSource(sourceId) {
  const filePrefix = `${sourceId}|`;
  const records = [...fileCache.entries()].filter(([key]) => key.startsWith(filePrefix)).map(([, value]) => value);
  const totals = emptyTotals();
  const daily = {};
  let sessionsWithUsage = 0;
  let eventCount = 0;
  let firstAt = null;
  let lastAt = null;

  for (const record of records) {
    addTotals(totals, record.metrics.totals);
    for (const [date, usage] of Object.entries(record.metrics.daily || {})) {
      daily[date] ||= emptyTotals();
      addTotals(daily[date], usage);
    }
    if (record.metrics.events) sessionsWithUsage += 1;
    eventCount += record.metrics.events || 0;
    if (record.metrics.firstAt && (!firstAt || record.metrics.firstAt < firstAt)) firstAt = record.metrics.firstAt;
    if (record.metrics.lastAt && (!lastAt || record.metrics.lastAt > lastAt)) lastAt = record.metrics.lastAt;
  }

  const todayKey = dayKey(new Date());
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 6);
  const cutoffKey = dayKey(cutoff);
  return {
    available: records.length > 0,
    sourceFiles: records.length,
    sessions: sessionsWithUsage,
    events: eventCount,
    firstAt,
    lastAt,
    totals,
    today: totalFromDaily(daily, (date) => date === todayKey),
    last7Days: totalFromDaily(daily, (date) => date >= cutoffKey && date <= todayKey),
  };
}

function refreshSnapshot() {
  const codex = aggregateCachedSource("codex");
  const claude = aggregateCachedSource("claude-code");
  state.items = {
    antigravity: state.items.antigravity || null,
    codex,
    "claude-code": claude,
  };
}

async function collectAntigravity() {
  const directory = path.join(sourceRoots.antigravity, "conversations");
  let entries = [];
  try { entries = await fs.promises.readdir(directory, { withFileTypes: true }); }
  catch {
    state.items.antigravity = { available: false, sessions: 0, today: 0, last7Days: 0, tokensAvailable: false };
    return;
  }
  const databases = [];
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.toLowerCase().endsWith(".db")) continue;
    const fullPath = path.join(directory, entry.name);
    try { databases.push({ stat: await fs.promises.stat(fullPath) }); } catch {}
  }
  const todayKey = dayKey(new Date());
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 6);
  const cutoffKey = dayKey(cutoff);
  const days = databases.map(({ stat }) => dayKey(stat.mtime));
  state.items.antigravity = {
    available: true,
    sessions: databases.length,
    today: days.filter((date) => date === todayKey).length,
    last7Days: days.filter((date) => date >= cutoffKey && date <= todayKey).length,
    firstAt: databases.length ? new Date(Math.min(...databases.map(({ stat }) => stat.mtimeMs))).toISOString() : null,
    lastAt: databases.length ? new Date(Math.max(...databases.map(({ stat }) => stat.mtimeMs))).toISOString() : null,
    tokensAvailable: false,
  };
}

async function runScan() {
  state.status = "scanning";
  state.provider = "codex";
  state.filesDone = 0;
  state.filesTotal = 0;
  state.errorSources = [];

  const sources = [
    { id: "codex", root: path.join(sourceRoots.codex, "sessions"), match: (name) => /^rollout-.*\.jsonl$/i.test(name), parse: readCodexFile },
    { id: "claude-code", root: path.join(sourceRoots["claude-code"], "projects"), match: (name) => name.toLowerCase().endsWith(".jsonl"), parse: readClaudeFile },
  ];

  for (const source of sources) {
    state.provider = source.id;
    let files = [];
    try { files = await listFiles(source.root, source.match); }
    catch { state.errorSources.push(source.id); }
    const keys = new Set(files.map((file) => `${source.id}|${file}`));
    for (const key of [...fileCache.keys()]) {
      if (key.startsWith(`${source.id}|`) && !keys.has(key)) fileCache.delete(key);
    }
    files.sort((a, b) => {
      try { return fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs; } catch { return 0; }
    });
    state.filesTotal += files.length;

    for (const filePath of files) {
      const key = `${source.id}|${filePath}`;
      try {
        const stat = await fs.promises.stat(filePath);
        const cached = fileCache.get(key);
        if (!cached || cached.size !== stat.size || cached.mtimeMs !== stat.mtimeMs) {
          const metrics = await source.parse(filePath);
          fileCache.set(key, { size: stat.size, mtimeMs: stat.mtimeMs, metrics });
        }
      } catch {
        fileCache.delete(key);
        if (!state.errorSources.includes(source.id)) state.errorSources.push(source.id);
      }
      state.filesDone += 1;
      refreshSnapshot();
    }
  }

  state.provider = "antigravity";
  try { await collectAntigravity(); }
  catch { state.errorSources.push("antigravity"); }
  state.status = state.errorSources.length ? "partial" : "ready";
  state.checkedAt = new Date().toISOString();
  lastScanAt = Date.now();
}

function startScanIfNeeded() {
  if (scanRunning || Date.now() - lastScanAt < REFRESH_INTERVAL_MS) return;
  scanRunning = true;
  runScan().catch(() => {
    state.status = "partial";
    state.errorSources = [...new Set([...state.errorSources, state.provider || "unknown"] )];
    state.checkedAt = new Date().toISOString();
  }).finally(() => { scanRunning = false; });
}

export function getLocalCliSessionUsage() {
  startScanIfNeeded();
  refreshSnapshot();
  return {
    status: state.status,
    provider: state.provider,
    progress: { filesDone: state.filesDone, filesTotal: state.filesTotal },
    checkedAt: state.checkedAt,
    errorSources: state.errorSources,
    items: LOCAL_CLI_SESSION_CATALOG.map((entry) => ({
      ...entry,
      ...(state.items[entry.id] || { available: false }),
      scanStatus: state.status,
    })),
  };
}
