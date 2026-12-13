"use strict";
/* ───────── 請求・入金：月ごとに家庭の請求を作り、保護者に請求し、入金を確かめる ───────── */

const curYm = () => todayISO().slice(0, 7);
const ymShift = (ym, n) => { const [y, m] = ym.split("-").map(Number), d = new Date(y, m - 1 + n, 1); return isoOf(d).slice(0, 7); };
const ui = { tab: "list", ym: ymShift(curYm(), -1), f: "all" };
(() => { const m = location.hash.match(/ym=(\d{4}-\d{2})/); if (m) ui.ym = m[1]; })();
const canEdit = () => ["admin", "chief"].includes(ME.perm);
const mdText = iso => (iso ? `${+iso.slice(5, 7)}/${+iso.slice(8, 10)}` : "");
const atText = at => (at ? `${mdText(at)} ${hmText(at.slice(11, 16))}` : "");
const famName = fam => `${fam[0].guardians[0]?.name || fam[0].sei} 様`;
const kidsText = fam => fam.map(k => `${k.mei}（${C[k.cls]?.name || ""}）`).join("・");
const FAMS = () => familiesOf();
function stateOf(mon, inv) {
  if (inv.paid) return "paid";
  if (mon.status !== "billed") return "draft";
  return mon.due && mon.due < todayISO() ? "late" : "unpaid";
}

/* ───────── 全体 ───────── */
function render() {
  history.replaceState(null, "", `#ym=${ui.ym}`);
  $("#tabs").innerHTML = [["list", "請求・入金"], ["fees", "単価の設定"]].map(([k, l]) => `<button class="${ui.tab === k ? "on" : ""}" data-t="${k}">${l}</button>`).join("");
  $("#mnav").hidden = ui.tab !== "list";
  $("#ymText").textContent = ymLabelB(ui.ym);
  $("#mnav [data-m='1']").disabled = ui.ym >= curYm();
  if (ui.tab === "list") renderList(); else renderFees();
}

function renderList() {
  const mon = BILL.months[ui.ym], ed = canEdit();
  if (!mon) {
    $("#tools").innerHTML = "";
    $("#main").innerHTML = `<div class="empty">${ymLabelB(ui.ym)}の請求は、まだ作っていません。<br>園児台帳の単価と、登降園の打刻（延長保育）から、家庭ごとの請求を作ります。
      ${ed ? `<div style="margin-top:14px"><button class="btn primary" id="build">請求を作る（下書き）</button></div>` : `<br>請求を作れるのは、管理者・主任です。`}</div>`;
    return;
  }
  const fams = FAMS().filter(f => mon.inv[famId(f)]);
  const rows = fams.map(f => { const inv = mon.inv[famId(f)]; return { f, inv, st: stateOf(mon, inv), total: invTotal(inv) }; });
  const sum = (list) => list.reduce((a, r) => a + r.total, 0);
  const paid = rows.filter(r => r.st === "paid"), unpaid = rows.filter(r => r.st === "unpaid" || r.st === "late"), late = rows.filter(r => r.st === "late");
  $("#tools").innerHTML = `<button class="btn" id="csv">CSV（会計ソフト用）</button>`;
  let banner;
  if (mon.status === "draft") banner = `<div class="banner draft"><div class="tx"><b>作成中（保護者にはまだ見えていません）</b><br>金額を確かめて、必要なら明細に行を足してから「確定して請求」を押します。</div>
      ${ed ? `<button class="btn" id="rebuild">打刻・単価から計算し直す</button><button class="btn primary" id="bill">確定して保護者に請求</button>` : ""}</div>`;
  else banner = `<div class="banner billed"><div class="tx"><b>請求済み</b>（${atText(mon.billedAt)}）・支払期限 <b>${mdText(mon.due)}</b><br>保護者アプリの「お支払い」に表示されています。</div>
      ${ed && unpaid.length ? `<button class="btn primary" id="remindAll">未入金の${unpaid.length}家庭に再通知</button>` : ""}${ed && !paid.length ? `<button class="btn" id="unbill">請求を取り消して作成中に戻す</button>` : ""}</div>`;
  const shown = rows.filter(r => ui.f === "all" || (ui.f === "paid" ? r.st === "paid" : ui.f === "unpaid" ? r.st === "unpaid" || r.st === "late" : r.st === "draft"));
  const stPill = r => r.st === "paid" ? `<span class="pill green">入金済み</span><small>${atText(r.inv.paid.at)}・${esc(PAY_METHODS[r.inv.paid.method] || "")}</small>`
    : r.st === "late" ? `<span class="pill red">期限切れ・未入金</span>${r.inv.remind?.length ? `<small>再通知 ${r.inv.remind.length}回</small>` : ""}`
    : r.st === "unpaid" ? `<span class="pill orange">未入金</span>${r.inv.remind?.length ? `<small>再通知 ${r.inv.remind.length}回</small>` : ""}` : `<span class="pill gray">作成中</span>`;
  $("#main").innerHTML = banner + `
    <div class="stats">
      <button class="stat ${ui.f === "all" ? "on" : ""}" data-f="all"><small>請求額の合計（${rows.length}家庭）</small><b>${yen(sum(rows))}</b></button>
      <button class="stat green ${ui.f === "paid" ? "on" : ""}" data-f="paid"><small>入金済み</small><b>${yen(sum(paid))}</b><span>${paid.length}家庭</span></button>
      <button class="stat red ${ui.f === "unpaid" ? "on" : ""}" data-f="unpaid"><small>未入金${late.length ? `（期限切れ ${late.length}）` : ""}</small><b>${yen(sum(unpaid))}</b><span>${unpaid.length}家庭</span></button>
      <div class="stat"><small>入金率</small><b>${rows.length ? Math.round((paid.length / rows.length) * 100) : 0}%</b></div>
    </div>
    <div class="twrap"><table class="bt"><thead><tr><th>家庭</th><th class="num hide-s">毎月の費用</th><th class="num hide-s">延長・預かり</th><th class="num hide-s">その他</th><th class="num">合計</th><th>状態</th></tr></thead><tbody>
    ${shown.map(r => {
      const all = r.inv.lines, ext = all.filter(l => l.ext).reduce((a, l) => a + l.amount, 0), base = all.filter(l => !l.ext).reduce((a, l) => a + l.amount, 0), add = (r.inv.adds || []).reduce((a, l) => a + (+l.amount || 0), 0);
      return `<tr class="click" data-fam="${famId(r.f)}"><td class="fam"><b>${esc(famName(r.f))}</b><small>${esc(kidsText(r.f))}</small></td>
        <td class="num hide-s">${yen(base)}</td><td class="num hide-s">${ext ? yen(ext) : "—"}</td><td class="num hide-s">${add ? yen(add) : "—"}</td>
        <td class="num total">${yen(r.total)}</td><td class="paid">${stPill(r)}</td></tr>`;
    }).join("") || `<tr><td colspan="6" class="muted" style="text-align:center;padding:30px">該当する家庭はありません</td></tr>`}
    </tbody></table></div>
    <p class="note">家庭の行を押すと、明細（園児ごとの内訳・延長保育の日ごとの時間）を開きます。</p>`;
}

/* ───────── 明細 ───────── */
function openInv(fid) {
  const mon = BILL.months[ui.ym], inv = mon.inv[fid], fam = FAMS().find(f => famId(f) === fid);
  if (!inv || !fam) return;
  const ed = canEdit(), st = stateOf(mon, inv), draft = mon.status === "draft";
  if (draft && inv.lines.some(l => !l.item)) { inv.lines = calcLines(fam, ui.ym, inv.over ||= {}); persistBill(); } // 前の版で作った下書き
  const kidBlock = k => {
    const ls = inv.lines.filter(l => l.kid === k.id);
    return `<div class="lines"><h4>${esc(k.name)}（${esc(C[k.cls]?.name || "")}・${esc(k.nintei)}）</h4>
      ${ls.map(l => {
        let sub = "";
        if (l.ext) {
          const days = extOfMonth(k, ui.ym), w = careWindow(k);
          sub = `<small>${l.ext.days}日・合計${l.ext.mins}分（${FEES[w.kind].unit}分ごと×${l.ext.blocks}回）・保育の時間 ${hmText(w.start)}〜${hmText(w.end)}</small>
            <details class="ext"><summary>日ごとの時間</summary><table>${days.map(d => `<tr><td>${dLabel(d.iso)}</td><td>登園 ${hmText(d.in)}</td><td>降園 ${hmText(d.out) || "—"}</td><td>${d.before ? `朝${d.before}分 ` : ""}${d.after ? `夕${d.after}分` : ""}</td><td>${yen(d.yen)}</td></tr>`).join("")}</table></details>`;
        }
        const key = `${k.id}|${l.item}`;
        if (ed && draft) return `<div class="ln"><div class="n">${esc(l.name)}${l.edited ? `<small class="edited">この請求だけ変更（計算では ${yen(l.calc ?? 0)}）<button class="linkb" data-undo="${key}">元に戻す</button></small>` : ""}${sub}</div>
          <label class="amt-in"><input type="number" min="0" step="10" value="${l.amount}" data-key="${key}" aria-label="${esc(l.name)}の金額">円</label>
          <button class="x" data-rm="${key}" title="この項目を請求しない">外す</button></div>`;
        return `<div class="ln"><div class="n">${esc(l.name)}${l.edited ? `<small class="edited">この請求だけ変更（計算では ${yen(l.calc ?? 0)}）</small>` : ""}${sub}</div><div class="a">${yen(l.amount)}</div></div>`;
      }).join("") || `<div class="ln"><div class="n muted">請求する項目はありません</div></div>`}
      ${ed && draft ? removedLines(inv, k).map(r => `<div class="ln"><div class="n muted">${esc(r.name)}<small>この請求では外しています</small></div><button class="linkb" data-undo="${r.key}">戻す</button></div>`).join("") : ""}</div>`;
  };
  const el = document.createElement("div");
  el.className = "sheet";
  const paint = () => {
    const adds = inv.adds || [];
    el.innerHTML = `<div class="sbox" role="dialog" aria-modal="true"><div class="shead"><div class="t"><b>${esc(famName(fam))}</b><small>${ymLabelB(ui.ym)}分・${esc(kidsText(fam))}</small></div><button class="btn small" data-a="close">閉じる</button></div>
      <div class="sbody">
        ${inv.paid ? `<div class="paybox">✓ ${atText(inv.paid.at)} に入金済み（${esc(PAY_METHODS[inv.paid.method] || "")}${inv.paid.by ? `・${esc(inv.paid.by)}` : ""}）</div>` : ""}
        ${fam.map(kidBlock).join("")}
        <div class="lines"><h4>そのほか（行事・写真代など）</h4>
          ${adds.map((l, i) => `<div class="ln"><div class="n">${esc(l.name)}</div><div class="a">${yen(l.amount)}</div>${ed && draft ? `<button class="x" data-del="${i}">削除</button>` : ""}</div>`).join("") || (draft ? "" : `<div class="ln"><div class="n muted">なし</div></div>`)}
          ${ed && draft ? `<div class="add-row"><input class="nm" id="aN" placeholder="例：クリスマス会 写真代"><input class="am" id="aA" type="number" min="0" step="10" placeholder="金額"><button class="btn small" data-a="add">追加</button></div>` : ""}
        </div>
        <div class="lines"><div class="ln sum"><div class="n"><b>合計</b>${mon.due ? `<small>支払期限 ${mdText(mon.due)}</small>` : ""}${!draft && ed && !inv.paid ? `<small>金額を直すときは、一覧の上の「請求を取り消して作成中に戻す」から</small>` : ""}</div><div class="a">${yen(invTotal(inv))}</div></div></div>
        ${inv.remind?.length ? `<p class="note">再通知：${inv.remind.map(atText).join("、")}</p>` : ""}
      </div>
      <div class="sfoot"><span class="spacer"></span>
        ${ed && mon.status === "billed" && !inv.paid ? `<button class="btn" data-a="remind">再通知</button><button class="btn green" data-a="cash">入金済みにする（現金など）</button>` : ""}
        ${ed && inv.paid ? `<button class="btn danger" data-a="unpay">入金を取り消す</button>` : ""}
      </div></div>`;
  };
  /* 明細の金額を変えたとき：この請求だけか、園児台帳（来月以降の請求）にも反映するか */
  const recalc = () => { inv.lines = calcLines(fam, ui.ym, inv.over ||= {}); persistBill(); paint(); };
  const askChange = (key, v) => {
    const [kidId, item] = key.split("|"), k = K[kidId], line = inv.lines.find(l => l.kid === kidId && l.item === item);
    const it = FEES.items.find(x => x.id === item), name = line?.name || it?.name || "", rm = v == null;
    const before = line ? yen(line.amount) : "", after = rm ? "請求しない" : yen(v);
    const toLedger = it ? [{ label: "園児台帳にも反映", cls: "primary", onClick: () => {
      (FEES.kid[kidId] ||= {})[item] = rm ? null : v; persistFees();
      delete inv.over[key]; recalc(); toast(`${k.mei}の${name}を園児台帳にも反映しました`);
    } }] : [];
    dialog({ title: rm ? "この項目を請求しませんか？" : "金額を変えますか？",
      html: `<p><b>${esc(k.name)}</b>・${esc(name)}<br>${before} → <b>${after}</b></p>
        ${it ? `<p class="note">「園児台帳にも反映」を選ぶと、${esc(k.mei)}の請求単価が変わり、来月からの請求にも使われます。「この請求だけ」は${ymLabelB(ui.ym)}分だけ変えます。</p>`
             : `<p class="note">延長（預かり）保育料は打刻から計算するため、園児台帳には反映できません。この請求だけ変えます。</p>`}`,
      buttons: [{ label: "やめる", onClick: paint }, { label: "この請求だけ", cls: it ? "" : "primary", onClick: () => { (inv.over ||= {})[key] = v; recalc(); toast("この請求だけ変えました"); } }, ...toLedger] });
  };
  el.addEventListener("change", e => {
    const inp = e.target.closest("[data-key]"); if (!inp) return;
    const v = Math.max(0, Math.round(+inp.value || 0)), line = inv.lines.find(l => `${l.kid}|${l.item}` === inp.dataset.key);
    if (line && v === line.amount) return;
    askChange(inp.dataset.key, v);
  });
  paint();
  document.body.appendChild(el); document.body.style.overflow = "hidden";
  const close = () => { el.remove(); document.body.style.overflow = ""; renderList(); };
  el.addEventListener("click", e => {
    if (e.target === el) return close();
    const rm = e.target.closest("[data-rm]"); if (rm) return askChange(rm.dataset.rm, null);
    const un = e.target.closest("[data-undo]"); if (un) { delete inv.over[un.dataset.undo]; recalc(); toast("計算どおりに戻しました"); return; }
    const dl = e.target.closest("[data-del]"); if (dl) { inv.adds.splice(+dl.dataset.del, 1); persistBill(); paint(); return; }
    const a = e.target.closest("[data-a]")?.dataset.a; if (!a) return;
    if (a === "close") close();
    if (a === "add") {
      const n = el.querySelector("#aN").value.trim(), am = Math.round(+el.querySelector("#aA").value || 0);
      if (!n || !am) return toast("項目名と金額を入れてください");
      (inv.adds ||= []).push({ name: n, amount: am }); persistBill(); paint(); toast("追加しました");
    }
    if (a === "remind") { (inv.remind ||= []).push(aprNow()); persistBill(); paint(); toast("アプリとメールで再通知しました（試作版）"); }
    if (a === "cash") {
      const d = dialog({ title: "入金済みにしますか？", html: `<p>${esc(famName(fam))}・${yen(invTotal(inv))}</p><div class="fld"><label>受け取り方</label><select class="inp" id="pm">${["cash", "transfer"].map(k => `<option value="${k}">${PAY_METHODS[k]}</option>`).join("")}</select></div>`,
        buttons: [{ label: "キャンセル" }, { label: "入金済みにする", cls: "green", keep: true, onClick: c => { const m = d.querySelector("#pm").value; c(); payBill(ui.ym, fid, m, ME.name); paint(); toast("入金済みにしました"); } }] });
    }
    if (a === "unpay") dialog({ title: "入金を取り消しますか？", html: "<p>未入金に戻します。決済代行会社での返金は、本番では会社の管理画面で行います。</p>",
      buttons: [{ label: "キャンセル" }, { label: "取り消す", cls: "danger", onClick: () => { inv.paid = null; persistBill(); paint(); toast("未入金に戻しました"); } }] });
  });
  el.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
}

function csvOut() {
  const mon = BILL.months[ui.ym]; if (!mon) return;
  const rows = [["請求月", "家庭ID", "保護者", "園児", "項目", "金額", "合計", "状態", "入金日時", "支払い方法"]];
  for (const f of FAMS()) {
    const inv = mon.inv[famId(f)]; if (!inv) continue;
    const st = { paid: "入金済み", unpaid: "未入金", late: "期限切れ", draft: "作成中" }[stateOf(mon, inv)];
    const items = inv.lines.map(l => `${K[l.kid]?.mei || ""}:${l.name}`).concat((inv.adds || []).map(l => l.name));
    const amts = inv.lines.map(l => l.amount).concat((inv.adds || []).map(l => l.amount));
    items.forEach((n, i) => rows.push([ui.ym, famId(f), famName(f), kidsText(f), n, amts[i], i ? "" : invTotal(inv), i ? "" : st, i ? "" : inv.paid?.at?.replace("T", " ") || "", i ? "" : PAY_METHODS[inv.paid?.method] || ""]));
  }
  const csv = "﻿" + rows.map(r => r.map(v => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = `請求_${ui.ym}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast("CSVを保存しました");
}

/* ───────── 単価の設定 ───────── */
function renderFees() {
  const ro = !canEdit();
  $("#tools").innerHTML = ro ? "" : `<button class="btn primary" id="addItem">＋ 項目を追加</button>`;
  const r = (key, label) => `<div class="rule"><b>${label}</b>
    <label>何分ごと<input type="number" min="5" step="5" data-rule="${key}.unit" value="${FEES[key].unit}" ${ro ? "disabled" : ""}></label>
    <label>1回の金額（円）<input type="number" min="0" step="10" data-rule="${key}.price" value="${FEES[key].price}" ${ro ? "disabled" : ""}></label>
    <label>数えない時間（分）<input type="number" min="0" max="30" data-rule="${key}.grace" value="${FEES[key].grace}" ${ro ? "disabled" : ""}></label></div>`;
  const h = ORG.school.hours;
  $("#main").innerHTML = `<div class="card"><h3>毎月の費用（園の基本の単価）</h3>
    <p class="note" style="margin-top:-6px">対象の園児には、毎月この金額を請求します。保育料のように園児ごとに違う金額は、園児台帳の「請求単価」で入れます。${ro ? "単価を変えられるのは、管理者・主任です。" : ""}</p>
    <div style="overflow-x:auto"><table class="ft"><thead><tr><th>項目</th><th>月額（円）</th><th>対象</th><th>園児ごとの設定</th><th></th></tr></thead><tbody>
    ${FEES.items.map(it => `<tr data-it="${it.id}"><td><input data-f="name" value="${esc(it.name)}" ${ro ? "disabled" : ""}></td>
      <td><input class="am" type="number" min="0" step="100" data-f="amount" value="${it.amount}" ${ro ? "disabled" : ""}></td>
      <td><select data-f="target" ${ro ? "disabled" : ""}>${Object.entries(FEE_TARGETS).map(([k, l]) => `<option value="${k}" ${it.target === k ? "selected" : ""}>${l}</option>`).join("")}</select></td>
      <td class="muted" style="font-size:13px;white-space:nowrap">${Object.values(FEES.kid).filter(o => it.id in o).length}名</td>
      <td>${ro ? "" : `<button class="btn small danger" data-delit="${it.id}">削除</button>`}</td></tr>`).join("")}
    </tbody></table></div></div>
    <div class="card"><h3>延長保育料・預かり保育料（打刻から自動で計算）</h3>
      <p class="note" style="margin-top:-6px">保育の時間（標準時間 ${hmText(h.standard.start)}〜${hmText(h.standard.end)}／短時間 ${hmText(h.short.start)}〜${hmText(h.short.end)}／1号の教育時間 ${hmText(h.edu.start)}〜${hmText(h.edu.end)}）より前の登園・後の降園を数えます。保育の時間は「設定」で変えられます。</p>
      ${r("ext", "延長保育料（2号・3号）")}${r("azukari", "預かり保育料（1号）")}</div>`;
}

/* ───────── 操作 ───────── */
$("#tabs").onclick = e => { const b = e.target.closest("[data-t]"); if (b) { ui.tab = b.dataset.t; render(); } };
$("#mnav").onclick = e => { const b = e.target.closest("[data-m]"); if (b && !b.disabled) { ui.ym = ymShift(ui.ym, +b.dataset.m); ui.f = "all"; render(); } };
$("#tools").addEventListener("click", e => {
  const id = e.target.closest("button")?.id;
  if (id === "csv") csvOut();
  if (id === "addItem") { FEES.items.push({ id: "i" + Date.now().toString(36), name: "新しい項目", amount: 0, target: "none" }); persistFees(); renderFees(); toast("項目を追加しました"); }
});
$("#main").addEventListener("click", e => {
  const f = e.target.closest("[data-f]");
  if (f && f.classList.contains("stat")) { ui.f = f.dataset.f; renderList(); return; }
  const tr = e.target.closest("[data-fam]"); if (tr) return openInv(tr.dataset.fam);
  const id = e.target.closest("button")?.id;
  if (id === "build") { buildMonth(ui.ym); persistBill(); renderList(); toast("請求の下書きを作りました"); }
  if (id === "rebuild") dialog({ title: "計算し直しますか？", html: "<p>園児台帳の単価と、登降園の打刻から、金額を計算し直します。明細に手で足した行は、そのまま残ります。</p>",
    buttons: [{ label: "キャンセル" }, { label: "計算し直す", cls: "primary", onClick: () => { buildMonth(ui.ym); persistBill(); renderList(); toast("計算し直しました"); } }] });
  if (id === "bill") {
    const mon = BILL.months[ui.ym], n = Object.keys(mon.inv).length, total = Object.values(mon.inv).reduce((a, i) => a + invTotal(i), 0), due = dueOf(ui.ym);
    const d = dialog({ title: `${ymLabelB(ui.ym)}分を請求しますか？`, html: `<p>${n}家庭・合計 ${yen(total)}</p><div class="fld"><label>支払期限</label><input class="inp" type="date" id="due" value="${due}" min="${todayISO()}"></div><p class="note">保護者アプリの「お支払い」に表示し、アプリとメールで知らせます（試作版では通知は送りません）。</p>`,
      buttons: [{ label: "キャンセル" }, { label: "請求する", cls: "primary", keep: true, onClick: c => { const v = d.querySelector("#due").value; if (!v) return; c(); Object.assign(mon, { status: "billed", billedAt: aprNow(), due: v }); persistBill(); renderList(); toast("保護者に請求しました"); } }] });
  }
  if (id === "unbill") dialog({ title: "請求を取り消しますか？", html: "<p>作成中に戻し、保護者アプリから見えなくなります。</p>",
    buttons: [{ label: "キャンセル" }, { label: "取り消す", cls: "danger", onClick: () => { const mon = BILL.months[ui.ym]; mon.status = "draft"; delete mon.billedAt; delete mon.due; persistBill(); renderList(); toast("作成中に戻しました"); } }] });
  if (id === "remindAll") {
    const mon = BILL.months[ui.ym], list = Object.values(mon.inv).filter(i => !i.paid);
    dialog({ title: "再通知しますか？", html: `<p>未入金の${list.length}家庭に、アプリとメールでお知らせします。</p>`,
      buttons: [{ label: "キャンセル" }, { label: "再通知する", cls: "primary", onClick: () => { list.forEach(i => (i.remind ||= []).push(aprNow())); persistBill(); renderList(); toast(`${list.length}家庭に再通知しました（試作版）`); } }] });
  }
  const di = e.target.closest("[data-delit]");
  if (di) { const it = FEES.items.find(x => x.id === di.dataset.delit);
    dialog({ title: `「${esc(it.name)}」を削除しますか？`, html: "<p>これからの請求に使われなくなります。作った請求の金額は変わりません。</p>",
      buttons: [{ label: "キャンセル" }, { label: "削除", cls: "danger", onClick: () => { FEES.items = FEES.items.filter(x => x !== it); Object.values(FEES.kid).forEach(o => delete o[it.id]); persistFees(); renderFees(); toast("削除しました"); } }] }); }
});
$("#main").addEventListener("change", e => {
  const tr = e.target.closest("[data-it]"), f = e.target.dataset.f;
  if (tr && f) { const it = FEES.items.find(x => x.id === tr.dataset.it); const v = e.target.value; if (f === "name" && !v.trim()) { e.target.value = it.name; return; } it[f] = f === "amount" ? Math.max(0, Math.round(+v || 0)) : v.trim(); persistFees(); toast("保存しました"); return; }
  const r = e.target.dataset.rule;
  if (r) { const [k, p] = r.split("."); FEES[k][p] = Math.max(p === "unit" ? 5 : 0, Math.round(+e.target.value || 0)); persistFees(); toast("保存しました"); }
});
$("#meBox").innerHTML = meSelectHTML(); bindMeSelect();
$("#reset").onclick = () => dialog({ title: "サンプルに戻しますか？", html: "<p>請求・入金と、単価（園児ごとの単価も）が、すべてサンプルに戻ります。</p>",
  buttons: [{ label: "キャンセル" }, { label: "戻す", cls: "danger", onClick: () => { resetFees(); resetBill(); render(); toast("サンプルに戻しました"); } }] });
render();
