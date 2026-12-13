"use strict";
/* ───────── ログイン中の職員と、承認のルール ─────────
   ../shared/org.js の後に読み込む。ログイン機能ができるまでの仮：
   ログイン中の職員は、この端末に保存した職員（はじめは園長）。画面の下の「試作用」から切り替えられる。
   承認のルール：権限ごとに、公開の前に承認が必要なものを決める。承認できるのは approvers の権限の職員。 */

const ME_KEY = "kodomoen.me.v1";
const APR_KEY = "kodomoen.approval.v1";

/* 承認トレイで扱うもの */
const APR_KINDS = {
  broadcast: { label: "お知らせ",           color: "#0A84FF", soft: "#E3EEFF", text: "#0060DF", page: "../broadcast/" },
  docu:      { label: "ドキュメンテーション", color: "#FF9500", soft: "#FFF0DB", text: "#B25E00", page: "../documentation/" },
  survey:    { label: "アンケート",         color: "#AF52DE", soft: "#F3E5FB", text: "#8E35B8", page: "../survey/" },
  record:    { label: "記録と計画",         color: "#34C759", soft: "#DFF6E5", text: "#1E8E3E", page: "../records/" },
};
const APR_RULE_KINDS = ["broadcast", "docu", "survey"]; // 記録と計画は、いつも承認が必要（提出 → 承認）

function defaultApr() {
  return {
    approvers: ["admin", "chief"],
    need: { admin: [], chief: [], teacher: ["broadcast", "docu", "survey"], staff: ["broadcast", "docu", "survey"], view: ["broadcast", "docu", "survey"] },
    log: [], // { at, kind, title, by, decidedBy, decision: "approved"|"returned", note }
  };
}
let APR = (() => { try { const s = JSON.parse(localStorage.getItem(APR_KEY) || "null"); if (s?.need) return { ...defaultApr(), ...s }; } catch (e) {} return defaultApr(); })();
function persistApr() { try { localStorage.setItem(APR_KEY, JSON.stringify(APR)); return true; } catch (e) { return false; } }
function resetApr() { try { localStorage.removeItem(APR_KEY); } catch (e) {} APR = defaultApr(); }

/* ログイン中の職員 */
let ME = (() => {
  let id = ""; try { id = localStorage.getItem(ME_KEY) || ""; } catch (e) {}
  const act = ORG.staff.filter(s => s.active);
  return act.find(s => s.id === id) || act.find(s => s.perm === "admin") || act[0];
})();
function setMe(id) { try { localStorage.setItem(ME_KEY, id); } catch (e) {} }
const meCls = (s = ME) => (assignOf(s)?.cls || []).find(c => ORG.classes.some(x => x.id === c)) || "";
const meRoleText = (s = ME) => { const c = meCls(s), cn = ORG.classes.find(x => x.id === c)?.name; return cn ? `${cn} ${assignOf(s)?.pos || s.role}` : s.role; };
const permLabel = p => PERMS[p]?.label || p;

/* できること */
const canApprove = (s = ME) => APR.approvers.includes(s.perm);
const needsApproval = (kind, s = ME) => !canApprove(s) && (kind === "record" || (APR.need[s.perm] || []).includes(kind));
const approverText = () => APR.approvers.map(permLabel).join("・");

function aprLog(entry) {
  APR.log.unshift({ at: aprNow(), decidedBy: ME.name, ...entry });
  APR.log = APR.log.slice(0, 300);
  persistApr();
}
const aprNow = () => { const d = new Date(), p = n => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };

/* 承認待ちの一覧（ほかの画面の保存データを直接読む。ホーム用。まだ保存がないときはサンプルの分） */
function aprPendingItems() {
  const read = (key, pick, sample) => { try { const s = JSON.parse(localStorage.getItem(key) || "null"); return s ? pick(s) : sample; } catch (e) { return []; } };
  const smp = (kind, title, by, at) => [{ kind, title, by, at: `${todayISO()}T${at}` }];
  const recName = { plan: "指導案", incident: "事故・ヒヤリハット報告", complaint: "苦情受付記録" };
  return [
    ...read("kodomoen.broadcasts.v2", s => s.filter(b => b.status === "pending").map(b => ({ kind: "broadcast", title: b.title, by: b.author, at: b.requestedAt })), smp("broadcast", "もちつき会のお手伝いのお願い", "石井 なつみ", "09:10")),
    ...read("kodomoen.documentation.v1", s => (s.list || []).filter(d => d.status === "pending").map(d => ({ kind: "docu", title: d.title, by: d.author, at: d.requestedAt })), smp("docu", "ままごとコーナーでお店屋さん", "石井 なつみ", "11:40")),
    ...read("kodomoen.surveys.v2", s => s.filter(q => q.status === "pending").map(q => ({ kind: "survey", title: q.title, by: q.author, at: q.requestedAt })), smp("survey", "おもちゃの持ち寄りについて", "石井 なつみ", "09:00")),
    ...read("kodomoen.records.v1", s => (s.docs || []).filter(d => d.status === "submitted").map(d => ({ kind: "record", title: `${recName[d.kind] || "記録"}（${d.values?.cls || ""}）`, by: d.by, at: d.updatedAt })),
      Array.from({ length: 4 }, () => ({ kind: "record", title: "記録と計画の提出", by: "", at: "" }))),
  ].sort((a, b) => (b.at || "").localeCompare(a.at || ""));
}
const aprPendingCount = () => aprPendingItems().length;

/* 試作用：ログイン中の職員を切り替える選択肢 */
function meSelectHTML(id = "meSel") {
  const groups = Object.keys(PERMS).map(p => {
    const list = ORG.staff.filter(s => s.active && s.perm === p);
    return list.length ? `<optgroup label="${PERMS[p].label}">${list.map(s => `<option value="${s.id}" ${s.id === ME.id ? "selected" : ""}>${s.name}（${s.role}）</option>`).join("")}</optgroup>` : "";
  }).join("");
  return `<label class="me-switch">（試作用）ログイン中の職員：<select id="${id}">${groups}</select></label>`;
}
function bindMeSelect(id = "meSel") {
  const el = document.getElementById(id);
  if (el) el.onchange = () => { setMe(el.value); location.reload(); };
}
