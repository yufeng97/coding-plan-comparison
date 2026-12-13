import { hasOwnClient, resolvedField } from "../../generated/catalog";

/* 筛选只认套餐明确声明的工具。客户端能托管其他 Agent 不等于包含其推理额度。 */
type Tool = { id: string; name: string; pattern: RegExp; vendor?: string; label?: string };
export const toolGroups: { label: string; tools: Tool[] }[] = [
  { label: "模型厂商工具", tools: [
    { id: "claude", name: "Claude Code", vendor: "Anthropic", pattern: /Claude Code/i },
    { id: "codex", name: "Codex", vendor: "OpenAI", pattern: /Codex/i },
    { id: "antigravity", name: "Antigravity", label: "Google Antigravity", vendor: "Google", pattern: /\bAntigravity\b/i },
    { id: "dsh", name: "DeepSeek Harness", label: "DeepSeek Harness（DSH）", pattern: /\b(?:DeepSeek Harness|DSH)\b/i },
    { id: "zcode", name: "ZCode", vendor: "智谱 BigModel", pattern: /\bZCode\b/i },
    { id: "minimax", name: "MiniMax Code", vendor: "MiniMax", pattern: /\bMiniMax Code\b/i },
    { id: "kimi", name: "Kimi Code", vendor: "月之暗面 Kimi", pattern: /\bKimi (?:Code|CLI)\b/i },
    { id: "qwen", name: "Qwen Code", vendor: "阿里云百炼", pattern: /\bQwen Code\b/i },
    { id: "muse", name: "Muse Code", vendor: "Meta", pattern: /\bMuse Code\b/i },
  ] },
  { label: "编辑器与编程助手", tools: [
    { id: "cursor", name: "Cursor", vendor: "xAI", pattern: /\bCursor\b/i },
    { id: "opencode", name: "OpenCode", vendor: "OpenCode (Anomaly/SST)", pattern: /\bOpenCode\b/i },
    { id: "pi", name: "Pi", pattern: /\bPi\b/i },
    { id: "zed", name: "Zed", vendor: "Zed", pattern: /\bZed\b/i },
    { id: "copilot", name: "GitHub Copilot", vendor: "GitHub Copilot", pattern: /\bCopilot (?:CLI|App)\b/i },
    { id: "kiro", name: "Kiro", vendor: "AWS Kiro", pattern: /\bKiro\b/i },
    { id: "codebuddy", name: "CodeBuddy", vendor: "腾讯云 CodeBuddy", pattern: /\bCodeBuddy\b/i },
    { id: "trae", name: "TRAE", pattern: /\bTrae(?:Code)?\b/i },
  ] },
];

const tools = toolGroups.flatMap(group => group.tools);
const byId = new Map(tools.map(tool => [tool.id, tool]));
export const TOOL_NAMES: Record<string, string> = Object.fromEntries(tools.map(t => [t.id, t.name]));
export const TOOL_OWN_VENDOR: Record<string, string> = Object.fromEntries(tools.filter(t => t.vendor).map(t => [t.id, t.vendor!]));
export const toolOptions = [["any", "不限工具"], ...tools.map(t => [t.id, t.label ?? t.name] as const), ["own", "自家工具"]] as const;

// 有些套餐会在接入工具栏另列禁止使用的客户端。
function supportedTools(p: Plan) {
  return resolvedField(p, "tools").replace(/(?:禁止接|不支持)[^）;；。]*/g, "");
}

export function hasCodingSurface(p: Plan) {
  if (typeof p.codingSurface === "boolean") return p.codingSurface;
  const text = supportedTools(p);
  return p.vendor === "Cursor" || tools.some(t => t.pattern.test(text)) || hasOwnClient(p);
}

export function matchesTool(p: Plan, tool: string) {
  if (tool === "any") return true;
  if (tool === "own") {
    if (typeof p.ownClient === "boolean") return p.ownClient;
    if (/Claude Code|Codex|\bCursor\b/i.test(supportedTools(p)) || p.vendor === "Cursor") return false;
    return hasOwnClient(p);
  }
  if (tool === "cursor" && p.vendor === "Cursor") return true;
  if (tool === "copilot" && p.vendor === "GitHub Copilot") return true;
  if (tool === "zed" && p.vendor === "Zed") return true;
  return byId.get(tool)?.pattern.test(supportedTools(p)) ?? false;
}
