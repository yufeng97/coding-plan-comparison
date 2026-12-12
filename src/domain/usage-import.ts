/* 真实用量导入：解析 ccusage 的 --json 输出与 Claude Code / Codex 的 JSONL 会话日志，只读取 token 计数、日期和模型名。
 * 不依赖价格目录，可在 Web Worker 里运行（src/browser/usage-parse-worker.ts）；文件较大时页面在后台解析，避免卡住界面。 */

import { USAGE_IMPORT_MAX, USAGE_IMPORT_TOO_LARGE } from "./usage-limits";
export { USAGE_IMPORT_MAX, USAGE_IMPORT_TOO_LARGE } from "./usage-limits";

export interface UsageAmounts {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  total: number;
}
export interface ModelUsage extends UsageAmounts {
  model: string;
}
export interface UsageSummary extends ModelUsage {
  /** 只有汇总和分项一致才拆分。空型号是未归属的量，不能按主要型号计费。 */
  byModel: ModelUsage[];
  /** 按月导入时用于复核最高消耗月份，不保留原始日期和会话内容。 */
  monthlyGroups: ModelUsage[][];
  activeDays: number;
  spanDays: number;
  months: number;
  inputShare: number;
  cacheRate: number;
  /** 用量最多的已知模型占全部 tokens 的比例（0–1）。 */
  modelShare: number;
}

/** ccusage 记录与会话日志折出的逐条记录中读取的字段（各版本字段不全）。 */
type UsageRecord = { inputTokens?: unknown; outputTokens?: unknown; cacheReadTokens?: unknown; cacheCreationTokens?: unknown; cachedInputTokens?: unknown; date?: unknown; month?: unknown; model?: unknown; modelsUsed?: unknown; modelName?: unknown; modelBreakdowns?: unknown };

const objectOrNull = (value: unknown) => value && typeof value === "object" ? value as Record<string, unknown> : null;
const count = (v: unknown) => typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0;
const claudeTokenTotal = (row: UsageRecord) => count(row.inputTokens) + count(row.outputTokens) + count(row.cacheReadTokens) + count(row.cacheCreationTokens);

function usageAmounts(row: UsageRecord): ModelUsage {
    const raw = count(row.inputTokens), output = count(row.outputTokens);
    const read = count(row.cacheReadTokens), cacheWrite = count(row.cacheCreationTokens), cached = count(row.cachedInputTokens);
    // Codex 的 cachedInputTokens 已包含在 inputTokens 中。Claude 分别报告普通输入、缓存读写。
    const cacheRead = read || cached;
    const input = raw + cacheWrite + (read || cached > raw ? cacheRead : 0);
    const models = Array.isArray(row.modelsUsed) ? row.modelsUsed : [];
    const name = row.model || row.modelName || (models.length === 1 ? models[0] : "");
    const model = typeof name === "string" && models.length <= 1 ? name.trim() : "";
    return { model, input, output, cacheRead, cacheWrite, total: input + output };
}

const counters = ["input", "output", "cacheRead", "cacheWrite", "total"] as const;
function splitUsage(row: UsageRecord) {
    const parent = usageAmounts(row);
    if (!Array.isArray(row.modelBreakdowns) || !row.modelBreakdowns.length) return [parent];
    const parts = row.modelBreakdowns.map(item => usageAmounts(objectOrNull(item) ?? {})).filter(part => part.total);
    if (counters.every(key => parts.reduce((n, part) => n + part[key], 0) === parent[key])) return parts;
    // 部分版本的明细缺缓存字段。保留整行总量，避免重复相加或把差额转嫁给任一型号。
    return [{ ...parent, model: "" }];
}

function accumulate(group: Map<string, ModelUsage>, part: ModelUsage) {
    const entry = group.get(part.model);
    if (!entry) group.set(part.model, { ...part });
    else for (const key of counters) entry[key] += part[key];
}

/* 新版 ccusage unified 输出以 period 表示日/月；保留容器粒度，避免把会话 ID 当日期。
   旧版 date/month 优先，直接数组和 projects 则只接受完整的日/月格式。 */
function normalizeUsagePeriods(rows: unknown[], kind?: "daily" | "monthly" | "session"): unknown[] {
    return rows.map((item) => {
        const row = objectOrNull(item);
        if (!row || typeof row.period !== "string")
            return item;
        if (kind !== "monthly" && kind !== "session" && /^\d{4}-\d{2}-\d{2}$/.test(row.period))
            return { ...row, date: row.date ?? row.period };
        if (kind !== "daily" && kind !== "session" && /^\d{4}-\d{2}$/.test(row.period))
            return { ...row, month: row.month ?? row.period };
        return item;
    });
}

/* Claude Code（~/.claude/projects）与 Codex（~/.codex/sessions）的 JSONL 会话日志，折成与 ccusage 相同字段的逐条记录。
   Claude Code 会把同一次回复按流式片段重复写入，按消息 ID + 请求 ID 保留 token 总量最大的完整快照；
   Codex 在限额信息更新时会重复发出 token_count，累计用量未变的事件不重复计入。 */
function usageRowsFromLog(text: string, seen: Set<string>, claudeRows: Map<string, UsageRecord>): UsageRecord[] {
    const rows: UsageRecord[] = [];
    let parsed = 0, codexTotal = "", codexModel = "", codexSession = "";
    for (const line of text.split(/\r?\n/)) {
        if (!line.trim())
            continue;
        let parsedLine: unknown;
        try {
            parsedLine = JSON.parse(line);
        }
        catch {
            continue;
        }
        parsed++;
        const event = objectOrNull(parsedLine);
        if (!event)
            continue;
        const date = typeof event.timestamp === "string" ? event.timestamp.slice(0, 10) : "";
        const message = objectOrNull(event.message), usage = message ? objectOrNull(message.usage) : null;
        if (message && usage) {
            const row: UsageRecord = { date, model: typeof message.model === "string" ? message.model : "", inputTokens: usage.input_tokens, outputTokens: usage.output_tokens,
                cacheCreationTokens: usage.cache_creation_input_tokens, cacheReadTokens: usage.cache_read_input_tokens };
            const id = message.id && event.requestId ? JSON.stringify([message.id, event.requestId]) : "";
            const previous = id ? claudeRows.get(id) : undefined;
            if (previous) {
                /* 共享行引用让跨文件的最终片段也能补齐之前的快照；迟到的短片段不能覆盖完整记录。 */
                if (claudeTokenTotal(row) > claudeTokenTotal(previous))
                    Object.assign(previous, row);
                continue;
            }
            if (id)
                claudeRows.set(id, row);
            rows.push(row);
            continue;
        }
        const payload = objectOrNull(event.payload) ?? {};
        if (event.type === "session_meta" && typeof payload.id === "string") {
            if (codexSession !== payload.id) {
                codexTotal = "";
                codexModel = "";
            }
            codexSession = payload.id;
        }
        if (event.type === "turn_context" && typeof payload.model === "string")
            codexModel = payload.model;
        const info = payload.type === "token_count" ? objectOrNull(payload.info) : null;
        if (!info || !info.last_token_usage)
            continue;
        // 重叠备份可能由不同 JSON 序列化器写出，同一快照的字段顺序没有意义。
        const cumulative = objectOrNull(info.total_token_usage);
        const total = cumulative ? JSON.stringify(cumulative, Object.keys(cumulative).sort()) : "";
        if (total && total === codexTotal)
            continue;
        codexTotal = total;
        /* 同一会话的累计快照可在备份/重叠文件中再次出现；不同会话的相同计数不能合并。
           缺少会话身份时只作文件内去重，不猜测两份日志是否属于同一次会话。 */
        if (codexSession && total) {
            const id = JSON.stringify(["codex", codexSession, total]);
            if (seen.has(id))
                continue;
            seen.add(id);
        }
        const last = info.last_token_usage as Record<string, unknown>;
        rows.push({ date, model: codexModel, inputTokens: last.input_tokens, cachedInputTokens: last.cached_input_tokens, outputTokens: last.output_tokens });
    }
    if (!parsed)
        throw new Error("不是有效的 JSON 或 JSONL：请粘贴 ccusage 的 --json 输出，或 Claude Code / Codex 的会话日志。");
    return rows;
}

const isCalendarDate = (date: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date))
        return false;
    const ms = Date.parse(date + "T00:00:00Z");
    return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === date;
};

/* 兼容 ccusage 不同版本与子命令的 JSON：{daily:[…]}、{monthly:[…]}、{type, data:[…]}、{projects:{名称:[…]}}、直接数组；
   其余内容按 JSONL 会话日志解析。可传入多份文件的文本，合并统计。
   只读取 token 计数、日期 / 月份和模型名。Claude 记录的缓存读写与输入分开计；Codex 的缓存输入计在输入之内。 */
export function parseUsageExport(texts: string | readonly string[]): UsageSummary {
    const sources = (typeof texts === "string" ? [texts] : texts).map(String);
    if (sources.reduce((n, text) => n + text.length, 0) > USAGE_IMPORT_MAX)
        throw new Error(USAGE_IMPORT_TOO_LARGE);
    const seen = new Set<string>();
    const claudeRows = new Map<string, UsageRecord>();
    const rows = sources.flatMap((raw): unknown[] => {
        /* 终端导出的文本可能带 UTF-8 BOM；空日志不应让同一批的有效文件导入失败。 */
        const source = raw.trimStart();
        if (!source)
            return [];
        let json: unknown;
        try {
            json = JSON.parse(source);
        }
        catch {
            return usageRowsFromLog(source, seen, claudeRows);
        }
        if (Array.isArray(json))
            return normalizeUsagePeriods(json);
        const record = objectOrNull(json);
        if (!record)
            return [];
        /* 只有一行的会话日志本身就是合法 JSON。 */
        if (record.message || record.payload || record.type === "turn_context")
            return usageRowsFromLog(source, seen, claudeRows);
        if (Array.isArray(record.daily))
            return normalizeUsagePeriods(record.daily, "daily");
        if (Array.isArray(record.monthly))
            return normalizeUsagePeriods(record.monthly, "monthly");
        if (Array.isArray(record.data)) {
            const kind = record.type === "sessions" ? "session" : record.type;
            return normalizeUsagePeriods(record.data, kind === "daily" || kind === "monthly" || kind === "session" ? kind : undefined);
        }
        if (Array.isArray(record.sessions))
            return normalizeUsagePeriods(record.sessions, "session");
        if (record.projects && typeof record.projects === "object")
            return normalizeUsagePeriods(Object.values(record.projects).filter(Array.isArray).flat());
        return [];
    });
    let input = 0, output = 0, cacheRead = 0, cacheWrite = 0;
    const days = new Set<string>(), months = new Map<string, Map<string, ModelUsage>>(), byModel = new Map<string, ModelUsage>();
    let undated = false;
    for (const item of rows) {
        if (!item || typeof item !== "object")
            continue;
        const row = item as UsageRecord;
        const parts = splitUsage(row);
        if (!parts.some(part => part.total > 0)) continue;
        const date = typeof row.date === "string" ? row.date.slice(0, 10) : "";
        const validDate = isCalendarDate(date);
        if (validDate)
            days.add(date);
        const month = typeof row.month === "string" ? row.month.slice(0, 7) : "";
        let group: Map<string, ModelUsage> | undefined;
        if (!validDate && /^\d{4}-(?:0[1-9]|1[0-2])$/.test(month)) {
            group = months.get(month) ?? new Map<string, ModelUsage>();
            months.set(month, group);
        } else if (!validDate) undated = true;
        for (const part of parts) {
            input += part.input;
            output += part.output;
            cacheRead += part.cacheRead;
            cacheWrite += part.cacheWrite;
            accumulate(byModel, part);
            if (group) accumulate(group, part);
        }
    }
    if (days.size && months.size)
        throw new Error("不能混合按日记录与按月记录：请分别导入，或将所有文件统一导出为 ccusage daily --json 后再合并。");
    const total = input + output;
    if (!(total > 0))
        throw new Error("没有读到 token 用量；请确认粘贴的是 ccusage daily 或 monthly 的 --json 输出，或含 token 记录的会话日志。");
    const sortedDays = [...days].sort();
    const spanDays = sortedDays.length ? Math.round((Date.parse(sortedDays[sortedDays.length - 1] + "T00:00:00Z") - Date.parse(sortedDays[0] + "T00:00:00Z")) / 86400000) + 1 : 0;
    const grouped = [...byModel.values()].sort((a, b) => b.total - a.total);
    const top = grouped.find(item => item.model);
    return { input, output, cacheRead, cacheWrite, total, activeDays: days.size, spanDays, months: months.size,
        byModel: grouped, monthlyGroups: undated ? [] : [...months.values()].map(group => [...group.values()]),
        inputShare: input / total * 100, cacheRate: input > 0 ? cacheRead / input * 100 : 0,
        model: top?.model ?? "", modelShare: top ? top.total / total : 0 };
}
