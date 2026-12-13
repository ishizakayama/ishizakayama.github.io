"use strict";
/* ───────── 請求単価：園の基本の単価と、園児ごとの単価 ─────────
   ../children/store.js の後に読み込む。園児台帳（園児ごとの単価）と、請求・入金の画面で使う。
   { items: [{ id, name, amount, target, monthly }], ext: { unit, price, grace }, azukari: {...},
     kid: { 園児ID: { 項目ID: 金額 | null（対象外） } } }   kid にない項目は、園の基本の単価（対象の園児だけ） */

const FEES_KEY = "kodomoen.fees.v1";
const FEE_TARGETS = { all: "全園児", age3: "3〜5歳児", age0: "0〜2歳児", edu: "1号認定", none: "園児ごとに設定" };

function defaultFees() {
  const f = {
    items: [
      { id: "hoiku",  name: "保育料",           amount: 0,    target: "age0", note: "0〜2歳児は世帯の所得で決まる額を園児ごとに入れます（3〜5歳児は無償化）" },
      { id: "kyushoku", name: "給食費（主食・副食）", amount: 5500, target: "age3", note: "3〜5歳児の実費" },
      { id: "shisetsu", name: "施設維持費",       amount: 1000, target: "all" },
      { id: "kyozai", name: "教材費",           amount: 600,  target: "age3" },
      { id: "ehon",   name: "絵本代",           amount: 400,  target: "all" },
      { id: "bus",    name: "園バス代",         amount: 2000, target: "none", note: "使う園児だけ" },
    ],
    ext: { unit: 30, price: 200, grace: 5 },      // 延長保育料：30分ごとに200円（5分までは数えない）
    azukari: { unit: 30, price: 150, grace: 5 },  // 1号認定の預かり保育
    kid: {},
  };
  // サンプル：0〜2歳児の保育料（世帯ごとに違う額）、園バスを使う子、きょうだいの2人目は保育料を半額
  const LEVELS = [9000, 16500, 24000, 31500, 39000];
  for (const k of KIDS.filter(k => k.status === "enrolled")) {
    const age = C[k.cls]?.age ?? 0, o = {};
    if (age < 3) {
      let h = 0; for (const c of k.id) h = (h * 31 + c.charCodeAt(0)) % 997;
      o.hoiku = LEVELS[h % LEVELS.length];
      if ((k.siblings || []).some(s => K[s] && K[s].birth < k.birth && K[s].status === "enrolled")) o.hoiku = Math.round(o.hoiku / 2);
    }
    if (k.commute === "園バス") o.bus = 2000;
    if (Object.keys(o).length) f.kid[k.id] = o;
  }
  return f;
}
let FEES = (() => { try { const s = JSON.parse(localStorage.getItem(FEES_KEY) || "null"); if (s?.items) return { kid: {}, ...s }; } catch (e) {} return defaultFees(); })();
function persistFees() { try { localStorage.setItem(FEES_KEY, JSON.stringify(FEES)); return true; } catch (e) { return false; } }
function resetFees() { try { localStorage.removeItem(FEES_KEY); } catch (e) {} FEES = defaultFees(); }

const kidAgeF = k => C[k.cls]?.age ?? 0;
const feeTargetHit = (it, k) => it.target === "all" || (it.target === "age3" && kidAgeF(k) >= 3) || (it.target === "age0" && kidAgeF(k) < 3) || (it.target === "edu" && k.nintei === "1号認定");
/* その園児の、その項目の月額（null＝請求しない） */
function kidFee(k, it) {
  const o = FEES.kid[k.id];
  if (o && it.id in o) return o[it.id];
  return feeTargetHit(it, k) && it.amount > 0 ? it.amount : null;
}
const kidFeeCustom = (k, it) => !!FEES.kid[k.id] && it.id in FEES.kid[k.id];
/* 子どもの「保育の時間」（認定と保育時間区分から）。これより前・後が延長（1号は預かり保育） */
function careWindow(k) {
  const h = ORG.school.hours;
  if (k.nintei === "1号認定" || /1号|教育/.test(k.hours || "")) return { ...h.edu, kind: "azukari", label: "教育時間" };
  if (/短時間/.test(k.hours || "")) return { ...h.short, kind: "ext", label: "保育短時間" };
  return { ...h.standard, kind: "ext", label: "保育標準時間" };
}
const yen = n => `${(+n || 0).toLocaleString("ja-JP")}円`;
