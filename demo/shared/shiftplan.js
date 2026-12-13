"use strict";
/* ───────── 勤務表（シフト）：勤務パターンと、月ごとの職員の勤務 ─────────
   ../shared/org.js の後に読み込む。出退勤管理（../shared/punch.js）は、ここに入力した勤務を「勤務」として使う。
   { patterns: [{ id, code, name, start, end, brk, color, off }],
     months: { "YYYY-MM": { cells: { 職員ID: { 日: パターンID } }, fixed: false, fixedAt, fixedBy } } } */

const SP_KEY = "kodomoen.shiftplan.v1";
function defaultPatterns() {
  return [
    { id: "early", code: "早", name: "早番",   start: "07:00", end: "16:00", brk: 60, color: "#FF9500" },
    { id: "mid",   code: "中", name: "中番",   start: "08:30", end: "17:30", brk: 60, color: "#34C759" },
    { id: "late",  code: "遅", name: "遅番",   start: "10:00", end: "19:00", brk: 60, color: "#5E5CE6" },
    { id: "day",   code: "日", name: "日勤",   start: "08:30", end: "17:30", brk: 60, color: "#0A84FF" },
    { id: "cook",  code: "調", name: "調理",   start: "08:00", end: "17:00", brk: 60, color: "#A2845E" },
    { id: "part",  code: "短", name: "短時間", start: "09:00", end: "14:00", brk: 0,  color: "#4FB6C9" },
    { id: "sat",   code: "土", name: "土曜",   start: "08:00", end: "17:00", brk: 60, color: "#FF2D55" },
    { id: "off",   code: "休", name: "公休",   off: true, color: "#8E8E93" },
    { id: "paid",  code: "有", name: "有給休暇", off: true, color: "#AF52DE" },
  ];
}
let SP = (() => { try { const s = JSON.parse(localStorage.getItem(SP_KEY) || "null"); if (s?.patterns) return { months: {}, ...s }; } catch (e) {} return { patterns: defaultPatterns(), months: {} }; })();
function persistSP() { try { localStorage.setItem(SP_KEY, JSON.stringify(SP)); return true; } catch (e) { return false; } }
function resetSP() { try { localStorage.removeItem(SP_KEY); } catch (e) {} SP = { patterns: defaultPatterns(), months: {} }; }

const spPattern = id => SP.patterns.find(p => p.id === id) || null;
const spMinutes = p => { if (!p || p.off) return 0; const [a, b] = [p.start, p.end].map(t => { const [h, m] = t.split(":").map(Number); return h * 60 + m; }); return Math.max(0, b - a - (p.brk || 0)); };
const spMonth = ym => (SP.months[ym] ||= { cells: {}, fixed: false });
/* その日の勤務表の入力：undefined＝まだ入力していない、null＝休み、{…}＝勤務 */
function spShiftOf(sid, iso) {
  const m = SP.months[iso.slice(0, 7)], id = m?.cells?.[sid]?.[+iso.slice(8)];
  if (!id) return undefined;
  const p = spPattern(id);
  if (!p) return undefined;
  return p.off ? null : { key: p.id, label: p.name, start: p.start, end: p.end };
}
