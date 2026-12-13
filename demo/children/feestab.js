"use strict";
/* ───────── 園児台帳：請求単価のタブ（保育料・給食費・施設維持費など） ─────────
   単価のデータは ../shared/fees.js。園の基本の単価から、この園児だけ金額を変えたり、請求しないようにしたりできる。 */

const hmF = t => (t ? t.replace(/^0(\d)/, "$1") : "");
const canEditFees = () => typeof ME === "undefined" || ["admin", "chief"].includes(ME.perm);
function tabFees(k) {
  const ro = !canEditFees() || k.left;
  const items = FEES.items, w = careWindow(k);
  const total = items.reduce((a, it) => a + (kidFee(k, it) || 0), 0);
  const rowsH = items.map(it => {
    const custom = kidFeeCustom(k, it), v = kidFee(k, it), base = feeTargetHit(it, k) && it.amount > 0 ? it.amount : null;
    const mode = !custom ? "base" : v == null ? "off" : "set";
    return `<div class="fee-row" data-item="${it.id}">
      <div class="fee-name"><b>${esc(it.name)}</b><small>園の基本：${base != null ? yen(base) : it.target === "none" ? "園児ごとに設定" : `${FEE_TARGETS[it.target]}のみ`}</small></div>
      <select class="fee-mode" ${ro ? "disabled" : ""}>
        <option value="base" ${mode === "base" ? "selected" : ""}>${base != null ? "園の基本どおり" : "請求しない（基本）"}</option>
        <option value="set" ${mode === "set" ? "selected" : ""}>この子の金額</option>
        <option value="off" ${mode === "off" ? "selected" : ""}>請求しない</option>
      </select>
      <label class="fee-amt ${mode === "set" ? "" : "dim"}"><input type="number" min="0" step="100" value="${mode === "set" ? v : base ?? ""}" ${ro || mode !== "set" ? "disabled" : ""}>円</label>
    </div>`;
  }).join("");
  const rule = FEES[w.kind];
  $("#tabBody").innerHTML = `<div class="cards" style="columns:1">
    <section class="card"><h3>毎月の請求単価<span class="spacer"></span>${ro ? `<span class="pill gray">${k.left ? "在園していません" : "見るだけ"}</span>` : ""}</h3>
      <div class="fee-list">${rowsH}</div>
      <div class="fee-total">毎月の合計（延長保育料などを除く）<b>${yen(total)}</b></div></section>
    ${card("延長保育料（打刻から自動で計算）", [
      row("保育の時間", `${esc(w.label)} ${hmF(w.start)}〜${hmF(w.end)}<span class="sub">${esc(k.hours)}・${esc(k.nintei)}</span>`),
      row(w.kind === "azukari" ? "預かり保育料" : "延長保育料", `${rule.unit}分ごとに${yen(rule.price)}<span class="sub">登園が保育の時間より前、降園が後のときに計算します（${rule.grace}分までは数えません）</span>`),
    ].join(""))}
    <p class="note">・園の基本の単価（全園児・3〜5歳児など）は「請求・入金」の「単価の設定」で変えます。ここでは、この園児だけの金額を決めます。<br>・きょうだいの減額や、世帯の所得で決まる保育料は「この子の金額」で入れてください。${canEditFees() ? "" : "<br>・単価を変えられるのは、管理者・主任です。"}</p>
  </div>`;
  const save = () => { persistFees(); tabFees(k); toast("請求単価を保存しました"); };
  $("#tabBody").querySelectorAll(".fee-row").forEach(r => {
    const it = FEES.items.find(x => x.id === r.dataset.item), sel = r.querySelector(".fee-mode"), inp = r.querySelector("input");
    sel.onchange = () => {
      const o = (FEES.kid[k.id] ||= {});
      if (sel.value === "base") delete o[it.id];
      if (sel.value === "off") o[it.id] = null;
      if (sel.value === "set") o[it.id] = Math.max(0, +inp.value || it.amount || 0);
      if (!Object.keys(o).length) delete FEES.kid[k.id];
      save();
    };
    inp.onchange = () => { if (sel.value !== "set") return; (FEES.kid[k.id] ||= {})[it.id] = Math.max(0, Math.round(+inp.value || 0)); save(); };
  });
}
