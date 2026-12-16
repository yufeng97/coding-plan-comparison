import { money, type Ledger, type SavedReview, parseLedger, emptyLedger } from "../domain/subscriptions";

export const LEDGER_KEY = "cp-subscriptions-v1";

export function loadLedger() {
  try {
    const value = localStorage.getItem(LEDGER_KEY);
    return { ledger: value === null ? emptyLedger() : parseLedger(value), warning: "" };
  } catch {
    return { ledger: emptyLedger(), warning: "本机存储不可用或旧账单格式异常。已暂停写入，当前变更请导出备份。" };
  }
}

export function saveLedger(ledger: Ledger) {
  try { localStorage.setItem(LEDGER_KEY, JSON.stringify(ledger)); return true; }
  catch { return false; }
}

export function downloadFile(blob: Blob, filename: string) {
  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

/** 只绘制汇总字段。名称、原始用量、日期明细和 ID 均不写入图片。 */
export async function reportImage(report: SavedReview) {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 944;
  const g = canvas.getContext("2d");
  if (!g) throw Error("无法生成图片");
  const style = getComputedStyle(document.documentElement);
  const color = (token: string) => style.getPropertyValue(token).trim();
  const draw = (text: string, x: number, y: number, size: number, token = "--ink") => {
    g.font = "600 " + size + "px Manrope, 'Microsoft YaHei', sans-serif";
    g.fillStyle = color(token);
    g.fillText(text, x, y, 940);
  };
  g.fillStyle = color("--paper"); g.fillRect(0,0,1080,944);
  draw("</>   Coding Plan", 70, 90, 36, "--brand-button");
  draw("我的 AI 编程消费报告", 70, 198, 60);
  draw(report.date + "   ·   共 " + report.count + " 项支出", 70, 264, 30, "--muted");
  draw("每月平均支出", 70, 370, 30);
  draw(money(report.annual / 12), 70, 464, 80, "--price-ink");
  draw("预计全年 " + money(report.annual), 70, 530, 34);
  g.fillStyle = color("--brand-button"); g.fillRect(0,584,1080,242);
  draw("按自选调整方案，每月可减少约 " + money(report.saving / 12), 70, 677, 42, "--on-brand-button");
  draw("年化差额 " + money(report.saving) + "，不含一次性支出与替代成本", 70, 758, 30, "--on-brand-button");
  draw("本机试算  ·  不代表已省金额或可用额度承诺", 70, 897, 28, "--muted");
  return new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(Error("图片生成失败")), "image/png"));
}
