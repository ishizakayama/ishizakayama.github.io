"use strict";
/* ───────── 請求・入金（キャッシュレス決済の試作）：データと計算 ─────────
   ../shared/punch.js と ../parent/store.js（familiesOf）の後に読み込む。
   本物のお金は動かない試作版。本番では、支払いは決済代行会社の画面で行い、
   こちらには「どの請求が・いつ・どの方法で払われたか」だけが届く（カード番号などは持たない）。
   { months: { … } }  ※単価は fees.js
     months: { "YYYY-MM": { status: "draft"|"billed", billedAt, due, inv: { 家庭ID: { lines: [...], adds: [...], paid: { at, method, by } | null, remind: [] } } } } } */

const BILL_KEY = "kodomoen.billing.v1";
const PAY_METHODS = { card: "クレジットカード", qr: "QRコード決済", transfer: "口座振替", cash: "現金（園で受け取り）" };
/* 単価は ../shared/fees.js（園の基本の単価と、園児台帳で決めた園児ごとの単価）を使う */

/* その日の延長（預かり）：保育の時間の前後に園にいた分 */
function extOfDay(k, iso, fees = FEES) {
  const st = punchState(k.id, iso);
  if (!st.in) return null;
  const w = careWindow(k), rule = fees[w.kind];
  const before = Math.max(0, toMin(w.start) - toMin(st.in)), after = st.out ? Math.max(0, toMin(st.out) - toMin(w.end)) : 0;
  const mins = before + after;
  const blocks = (m => (m <= rule.grace ? 0 : Math.ceil(m / rule.unit)))(before) + (m => (m <= rule.grace ? 0 : Math.ceil(m / rule.unit)))(after);
  return { iso, in: st.in, out: st.out, before, after, mins, blocks, yen: blocks * rule.price, kind: w.kind };
}
const ymDays = ym => { const n = new Date(+ym.slice(0, 4), +ym.slice(5), 0).getDate(); return Array.from({ length: n }, (_, i) => `${ym}-${String(i + 1).padStart(2, "0")}`); };
function extOfMonth(k, ym) {
  const t = todayISO();
  return ymDays(ym).filter(d => d <= t).map(d => extOfDay(k, d)).filter(x => x && x.blocks);
}

/* 家庭の請求明細を計算する（手で足した行 adds はそのまま残す） */
function calcLines(fam, ym, over = {}) {
  const lines = [];
  const put = (k, item, name, calc, extra = {}) => {
    const key = `${k.id}|${item}`, has = key in over;
    if (has && over[key] == null) return;                       // この請求だけ外した
    const amount = has ? over[key] : calc;
    if (amount == null || (!has && amount <= 0)) return;
    lines.push({ kid: k.id, item, name, amount, calc, edited: has, auto: true, ...extra });
  };
  for (const k of fam) {
    for (const it of FEES.items) put(k, it.id, it.name, kidFee(k, it));
    const ex = extOfMonth(k, ym);
    if (ex.length) {
      const kind = ex[0].kind, yen = ex.reduce((a, x) => a + x.yen, 0), mins = ex.reduce((a, x) => a + x.mins, 0);
      put(k, "ext", kind === "azukari" ? "預かり保育料" : "延長保育料", yen, { ext: { days: ex.length, mins, blocks: ex.reduce((a, x) => a + x.blocks, 0) } });
    }
  }
  return lines;
}
/* この請求で外した項目（戻せるように一覧にする） */
const removedLines = (inv, k) => Object.entries(inv.over || {}).filter(([key, v]) => v == null && key.startsWith(k.id + "|"))
  .map(([key]) => { const item = key.split("|")[1]; return { key, item, name: item === "ext" ? "延長（預かり）保育料" : FEES.items.find(x => x.id === item)?.name || item }; });
const famId = fam => fam[0].id;
const famOfKid = id => familiesOf().find(f => f.some(k => k.id === id)) || [];
const invTotal = inv => (inv?.lines || []).concat(inv?.adds || []).reduce((a, l) => a + (+l.amount || 0), 0);
const ymLabelB = ym => `${+ym.slice(0, 4)}年${+ym.slice(5)}月`;
const dueOf = ym => { const [y, m] = ym.split("-").map(Number), d = new Date(y, m, 27); return isoOf(d); }; // 翌月27日

/* 月の請求を作る（作り直す） */
function buildMonth(ym, keepAdds = true) {
  const mon = BILL.months[ym] ||= { status: "draft", inv: {} };
  for (const fam of familiesOf()) {
    const id = famId(fam), old = mon.inv[id];
    const over = keepAdds && old ? old.over || {} : {};
    mon.inv[id] = { lines: calcLines(fam, ym, over), adds: keepAdds && old ? old.adds || [] : [], over, paid: old?.paid || null, remind: old?.remind || [] };
  }
  return mon;
}

/* ── サンプル：2か月前は全員入金済み、先月は請求済みで一部が未入金 ── */
function seedBilling() {
  BILL = { months: {} };
  const t = todayISO(), cur = t.slice(0, 7), add = (ym, n) => { const [y, m] = ym.split("-").map(Number), d = new Date(y, m - 1 + n, 1); return isoOf(d).slice(0, 7); };
  const m2 = add(cur, -2), m1 = add(cur, -1);
  const methods = ["card", "card", "qr", "transfer", "card", "qr"];
  [m2, m1].forEach((ym, j) => {
    const mon = buildMonth(ym, false);
    Object.assign(mon, { status: "billed", billedAt: `${add(ym, 1)}-05T10:00`, due: dueOf(ym) });
    if (j === 1) { const k = Object.keys(mon.inv)[1]; if (k) mon.inv[k].adds.push({ name: "クリスマス会 写真代", amount: 800 }); }
    Object.keys(mon.inv).forEach((id, i) => {
      const r = punchHash(id + ym);
      if (j === 0 || r < 0.65) mon.inv[id].paid = { at: `${add(ym, 1)}-${String(6 + Math.floor(r * 15)).padStart(2, "0")}T${String(8 + Math.floor(r * 12)).padStart(2, "0")}:${String(Math.floor(r * 59)).padStart(2, "0")}`, method: methods[i % methods.length] };
    });
  });
  return BILL;
}
const punchHash = s => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10000) / 10000; };
let BILL = null;
BILL = (() => { try { const s = JSON.parse(localStorage.getItem(BILL_KEY) || "null"); if (s?.months) return s; } catch (e) {} return seedBilling(); })();
function persistBill() { try { localStorage.setItem(BILL_KEY, JSON.stringify(BILL)); return true; } catch (e) { return false; } }
function resetBill() { try { localStorage.removeItem(BILL_KEY); } catch (e) {} seedBilling(); }

/* 保護者アプリ用：その家庭の請求（請求済みの月だけ。新しい順） */
function billsOfKid(kidId) {
  const fam = famOfKid(kidId); if (!fam.length) return [];
  const id = famId(fam);
  return Object.entries(BILL.months).filter(([, m]) => m.status === "billed" && m.inv[id])
    .map(([ym, m]) => ({ ym, mon: m, inv: m.inv[id], fam, total: invTotal(m.inv[id]) }))
    .sort((a, b) => b.ym.localeCompare(a.ym));
}
/* 支払い（試作版：本物のお金は動かない） */
function payBill(ym, famIdV, method, by) {
  const inv = BILL.months[ym]?.inv[famIdV]; if (!inv || inv.paid) return false;
  const d = new Date(), p = n => String(n).padStart(2, "0");
  inv.paid = { at: `${isoOf(d)}T${p(d.getHours())}:${p(d.getMinutes())}`, method, by };
  persistBill(); return true;
}
