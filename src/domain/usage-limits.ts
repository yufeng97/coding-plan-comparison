/* 文件选择、粘贴和 Worker 使用相同上限，预检无需加载解析器。 */
export const USAGE_IMPORT_MAX = 30 * 1024 * 1024;
export const USAGE_IMPORT_TOO_LARGE = "内容超过 30MB，请改用 ccusage 导出的按日 JSON（npx ccusage daily --json）。";
export const USAGE_PARSER_UNAVAILABLE = "用量解析器未能加载，请检查连接并刷新页面后重新导入。";
