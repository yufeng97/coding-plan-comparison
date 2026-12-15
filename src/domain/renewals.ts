import { recurring, validDay, type Subscription } from "./subscriptions";
import { calendarGap } from "./plan-history";

export function scheduledRenewals(items: Subscription[], today: string) {
  return items.filter(item => recurring(item.period) && validDay(item.due))
    .map(item => ({item, days:calendarGap(today,item.due)}))
    .sort((a,b) => a.days-b.days);
}

/** 到账后由用户主动推进。月末与闰日向目标月份末日截断。 */
export function nextRenewal(item: Subscription) {
  if (!recurring(item.period) || !validDay(item.due)) return "";
  const date = new Date(item.due);
  if (item.period === "weeks") date.setUTCDate(date.getUTCDate()+28);
  else {
    const day = date.getUTCDate();
    date.setUTCMonth(date.getUTCMonth() + (item.period === "year" ? 12 : 1), 1);
    const last = new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).getUTCDate();
    date.setUTCDate(Math.min(day,last));
  }
  const result = date.toISOString().slice(0,10);
  return validDay(result) ? result : "";
}

function escapeText(text:string) {
  return text.replace(/\\/g,"\\\\").replace(/\r\n|\n|\r/g,"\\n").replace(/[,;]/g,"\\$&");
}

// iCalendar 行按 UTF-8 字节折行，不能拆开中文和表情。
function fold(line:string) {
  const encoder = new TextEncoder();
  const lines: string[] = [];
  let part = "", bytes = 0;
  for (const letter of line) {
    const width = encoder.encode(letter).length;
    if (bytes+width>75) {lines.push(part); part=" ";bytes=1;}
    part+=letter; bytes+=width;
  }
  lines.push(part);
  return lines.join("\r\n");
}

export function renewalCalendar(items: Subscription[], today:string, lead: number, now = new Date()) {
  const lines = ["BEGIN:VCALENDAR","VERSION:2.0","CALSCALE:GREGORIAN","PRODID:-//Coding Plan//Renewals//ZH"];
  const stamp=now.toISOString().replace(/[-:]/g,"").slice(0,15)+"Z";
  const entries = scheduledRenewals(items,today).filter(r => r.days>=0);
  if (!entries.length || ![0,1,3,7].includes(lead)) throw Error("请核对续费日和提前提醒天数");
  for (const {item,days} of entries) {
    const day = item.due.replaceAll("-","");
    const offset=Math.min(lead,days);
    lines.push("BEGIN:VEVENT","UID:"+item.id+"-"+day+"@coding-plan","DTSTAMP:"+stamp,
      "DTSTART;VALUE=DATE:"+day, "SUMMARY:"+escapeText("核对续费 · "+item.name),
      "DESCRIPTION:确认扣费及额度变化。此提醒仅含下一期。","TRANSP:TRANSPARENT",
      "BEGIN:VALARM","ACTION:DISPLAY","TRIGGER:"+(offset ? "-P"+offset+"D" : "PT0S"),
      "DESCRIPTION:核对 AI 订阅续费","END:VALARM","END:VEVENT");
  }
  lines.push("END:VCALENDAR","");
  return lines.map(fold).join("\r\n");
}
