"use strict";
/* ───────── 打刻（園児の登降園・職員の出退勤）：データ管理 ─────────
   ../children/store.js の後に読み込む。（../menu/store.js があれば祝日も休園にする）
   ID の頭文字で、園児（K0001）か職員（S001）かを見分ける。
   保存：{ days: { 日付: [ { id, pid, type: "in"|"out", at: "HH:MM", via: "ic"|"qr"|"touch"|"manual", note } ] },
          cards: { カードID: 人のID }, kiosk: { modes: { ic, qr, touch }, first } }
   保存がない日は、サンプル（過去と今日）を作って表示する。打刻・修正したときに保存する。 */

const PUNCH_KEY = "kodomoen.punch.v1";
const SHIFTS_FIXED = ["day", "cook", "part"];
const PUNCH_VIA = { ic: "ICカード", qr: "QRコード", touch: "タッチ", manual: "手入力" };

/* 職員名簿は、設定（../shared/org.js）の職員から。cls は今年度の担当クラス */
const TC_STAFF = ORG.staff.filter(s => s.active).map(s => ({
  id: s.id, name: s.name, kana: s.kana, role: s.role, emp: s.emp, perm: s.perm,
  cls: (assignOf(s)?.cls || []).find(c => C[c]) || "",
  ...(s.shift === "rot" ? { rot: s.rot || 0 } : { shift: SHIFTS_FIXED.includes(s.shift) ? s.shift : "day" }),
}));
const TS = Object.fromEntries(TC_STAFF.map(s => [s.id, s]));
const SHIFTS = {
  early: { label: "早番", start: "07:00", end: "16:00" },
  mid:   { label: "中番", start: "08:30", end: "17:30" },
  late:  { label: "遅番", start: "10:00", end: "19:00" },
  day:   { label: "日勤", start: "08:30", end: "17:30" },
  cook:  { label: "調理", start: "08:00", end: "17:00" },
  part:  { label: "パート", start: "09:00", end: "14:00" },
  sat:   { label: "土曜", start: "08:00", end: "17:00" },
};
const ROT = ["early", "mid", "late"];

const pRand = s => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10000) / 10000; };
const toMin = t => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
const toHM = mins => `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const isKidId = id => /^K\d+$/.test(id || "");
const isStaffId = id => /^S\d+$/.test(id || "");

/* 人（園児・職員）の表示用 */
function personOf(id) {
  if (isKidId(id) && K[id]) { const k = K[id]; return { id, kind: "kid", name: k.name, sub: C[k.cls]?.name || "", color: C[k.cls]?.color || "#8E8E93", cls: k.cls, k }; }
  if (isStaffId(id) && (TS[id] || ORG.staff.find(x => x.id === id))) { const s = TS[id] || { ...ORG.staff.find(x => x.id === id), cls: "" }; return { id, kind: "staff", name: s.name, sub: s.cls ? `${C[s.cls].name}・${s.role}` : s.role, color: "#5E5CE6", cls: s.cls, s }; }
  return null;
}
const enrolledIds = () => KIDS.filter(k => k.status === "enrolled").map(k => k.id);

/* 休園日（日曜・祝日） */
function punchClosed(iso) {
  if (new Date(iso + "T00:00:00").getDay() === 0) return true;
  if (!ORG.school.saturday && new Date(iso + "T00:00:00").getDay() === 6) return true;
  if (typeof HOLIDAYS !== "undefined" && HOLIDAYS[iso]) return true;
  if (typeof MENU !== "undefined" && MENU.days?.[iso]?.closed) return true;
  return false;
}
const isSat = iso => new Date(iso + "T00:00:00").getDay() === 6;

/* 職員のその日の勤務（休みは null）。勤務表（../shared/shiftplan.js）に入力がない日は、いつもの勤務から作る */
function staffShift(sid, iso) {
  const s = TS[sid];
  if (!s) return null;
  if (typeof spShiftOf === "function") { const p = spShiftOf(sid, iso); if (p !== undefined) return p; } // 勤務表に入力があれば、それを使う
  if (punchClosed(iso)) return null;
  if (isSat(iso)) return pRand(sid + iso + "sat") < 0.35 ? { key: "sat", ...SHIFTS.sat } : null;
  if (pRand(sid + iso + "off") < 0.05) return null;
  if (s.shift) return { key: s.shift, ...SHIFTS[s.shift] };
  const d = Math.floor(new Date(iso + "T00:00:00").getTime() / 86400000);
  const key = ROT[(s.rot + d) % 3];
  return { key, ...SHIFTS[key] };
}

/* ── サンプル ── */
function seedPunchDay(iso) {
  const t = todayISO();
  if (iso > t || punchClosed(iso)) return [];
  const past = iso < t, now = nowMin(), list = [], sat = isSat(iso);
  const push = (pid, type, mins, via) => { if (past || mins <= now) list.push({ id: `${pid}-${type}-${mins}`, pid, type, at: toHM(mins), via }); };
  const viaOf = (pid, kind) => { const r = pRand(pid + iso + "via"); return kind === "staff" ? (r < 0.8 ? "ic" : "touch") : r < 0.6 ? "ic" : r < 0.85 ? "qr" : "touch"; };
  for (const k of KIDS.filter(k => k.status === "enrolled")) {
    if (pRand(k.id + iso) < 0.05) continue;                    // 欠席（デイリーボードのサンプルと同じ子）
    if (sat && pRand(k.id + iso + "sat") > 0.3) continue;      // 土曜は少なめ
    const inMin = 450 + Math.floor(pRand(k.id + iso + "i") * 100), outMin = 900 + Math.floor(pRand(k.id + iso + "o") * 210);
    const v = viaOf(k.id, "kid");
    push(k.id, "in", inMin, v);
    push(k.id, "out", outMin, v);
  }
  for (const s of TC_STAFF) {
    const sh = staffShift(s.id, iso);
    if (!sh) continue;
    const inMin = toMin(sh.start) - 3 - Math.floor(pRand(s.id + iso + "i") * 15), outMin = toMin(sh.end) + Math.floor(pRand(s.id + iso + "o") * 35);
    const v = viaOf(s.id, "staff");
    push(s.id, "in", inMin, v);
    push(s.id, "out", outMin, v);
  }
  return list.sort((a, b) => a.at.localeCompare(b.at));
}
function sampleCards() {
  const cards = {};
  [...enrolledIds(), ...TC_STAFF.map(s => s.id)].forEach(id => {
    const uid = Array.from({ length: 8 }, (_, i) => Math.floor(pRand(id + "card" + i) * 256).toString(16).padStart(2, "0")).join("").toUpperCase();
    cards[uid] = id;
  });
  return cards;
}

let PUNCH = (() => {
  try { const s = JSON.parse(localStorage.getItem(PUNCH_KEY) || "null"); if (s?.days) return s; } catch (e) {}
  return { days: {}, cards: sampleCards(), kiosk: { modes: { ic: true, qr: true, touch: true }, first: "ic" } };
})();
let punchSeed = {};
function persistPunch() { try { localStorage.setItem(PUNCH_KEY, JSON.stringify(PUNCH)); return true; } catch (e) { return false; } }
function resetPunch() { localStorage.removeItem(PUNCH_KEY); PUNCH = { days: {}, cards: sampleCards(), kiosk: { modes: { ic: true, qr: true, touch: true }, first: "ic" } }; punchSeed = {}; }
function reloadPunch() { try { const s = JSON.parse(localStorage.getItem(PUNCH_KEY) || "null"); if (s?.days) PUNCH = s; } catch (e) {} }

function punchesOn(iso) { return PUNCH.days[iso] || (punchSeed[iso] ||= seedPunchDay(iso)); }
function editPunchDay(iso) { if (!PUNCH.days[iso]) PUNCH.days[iso] = punchesOn(iso).map(p => ({ ...p })); return PUNCH.days[iso]; }

/* その人のその日の状態：最初の入り・最後の出・いま中にいるか */
function punchState(pid, iso) {
  const ps = punchesOn(iso).filter(p => p.pid === pid);
  const ins = ps.filter(p => p.type === "in"), outs = ps.filter(p => p.type === "out");
  const last = ps[ps.length - 1];
  return { in: ins[0]?.at || "", out: last?.type === "out" ? outs[outs.length - 1].at : "", inside: last?.type === "in", list: ps, via: ins[0]?.via || "" };
}

/* 打刻する（中にいなければ「入り」、中にいれば「出」）。1分以内の同じ人は二重打刻として扱う */
function addPunch(pid, via) {
  const iso = todayISO(), now = nowMin(), st = punchState(pid, iso), last = st.list[st.list.length - 1];
  if (last && now - toMin(last.at) < 1 && last.via !== "manual") return { dup: true, punch: last };
  const p = { id: `P${Date.now().toString(36)}`, pid, type: st.inside ? "out" : "in", at: toHM(now), via };
  const day = editPunchDay(iso);
  day.push(p); day.sort((a, b) => a.at.localeCompare(b.at));
  persistPunch();
  return { punch: p };
}
function undoPunch(iso, id) {
  const day = editPunchDay(iso), i = day.findIndex(p => p.id === id);
  if (i >= 0) { day.splice(i, 1); persistPunch(); }
}
/* 手で直す（その人のその日の打刻を、入り・出の時刻に置きかえる） */
function setPunchTimes(pid, iso, inT, outT, note) {
  const day = editPunchDay(iso).filter(p => p.pid !== pid);
  if (inT) day.push({ id: `M${Date.now().toString(36)}i`, pid, type: "in", at: inT, via: "manual", note });
  if (outT) day.push({ id: `M${Date.now().toString(36)}o`, pid, type: "out", at: outT, via: "manual", note });
  PUNCH.days[iso] = day.sort((a, b) => a.at.localeCompare(b.at));
  persistPunch();
}

/* カード・QR */
const qrPayload = pid => `KDM:${pid}`;
const pidFromQR = text => { const m = /^KDM:([KS]\d+)$/.exec((text || "").trim()); return m && personOf(m[1]) ? m[1] : null; };
const cardOf = pid => Object.keys(PUNCH.cards).find(u => PUNCH.cards[u] === pid) || "";
const pidOfCard = uid => PUNCH.cards[(uid || "").trim().toUpperCase()] || null;
function registerCard(uid, pid) {
  uid = uid.trim().toUpperCase();
  for (const u of Object.keys(PUNCH.cards)) if (PUNCH.cards[u] === pid) delete PUNCH.cards[u];
  PUNCH.cards[uid] = pid; persistPunch();
}
function unregisterCard(pid) { for (const u of Object.keys(PUNCH.cards)) if (PUNCH.cards[u] === pid) delete PUNCH.cards[u]; persistPunch(); }

/* 園児の保育の区分（早朝・延長・預かり） */
function kidExtras(kidId, st) {
  const k = K[kidId], tags = [];
  if (!k || !st.in) return tags;
  if (st.in < (k.hours === "保育短時間" ? ORG.school.hours.short.start : "08:00")) tags.push("早朝");
  if (st.out) {
    const h = ORG.school.hours, endOf = k.hours === "保育短時間" ? h.short.end : h.standard.end;
    if (k.nintei === "1号認定" && st.out > h.edu.end) tags.push("預かり");
    else if (k.nintei !== "1号認定" && st.out > endOf) tags.push("延長");
  }
  return tags;
}
