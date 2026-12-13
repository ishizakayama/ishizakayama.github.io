"use strict";
/* ───────── 資料室：データ管理 ─────────
   ../shared/org.js → ../shared/me.js の後に読み込む。
   一覧は localStorage、登録したファイルは容量が大きいので端末のデータベース（IndexedDB）に保存する。
   { docs: [{ id, title, cat, desc, type: "sample"|"file"|"link", sample, file: { name, size, mime }, url,
              scope: "all"|"lead", by, byId, at, updatedAt, views }],
     favs: { 職員ID: [資料ID] }, recent: { 職員ID: [資料ID] } } */

const LIB_KEY = "kodomoen.library.v1";
const LIB_CATS = {
  form:   { label: "書式・届出",   color: "#0A84FF" },
  manual: { label: "マニュアル",   color: "#FF9500" },
  health: { label: "保健・安全",   color: "#34C759" },
  plan:   { label: "計画・行事",   color: "#AF52DE" },
  rule:   { label: "規程・規則",   color: "#8E8E93" },
  train:  { label: "研修・その他", color: "#4FB6C9" },
};
const LIB_SCOPES = { all: "全職員", lead: "管理者・主任のみ" };
const isLead = (s = ME) => ["admin", "chief"].includes(s.perm);
const canAddLib = (s = ME) => ["admin", "chief", "teacher"].includes(s.perm);
const canEditLib = (d, s = ME) => isLead(s) || (s.perm === "teacher" && d.byId === s.id);
const canSeeLib = (d, s = ME) => d.scope !== "lead" || isLead(s);

/* ── ファイルの保存（IndexedDB） ── */
const LibDB = (() => {
  let dbp;
  const open = () => (dbp ||= new Promise((res, rej) => {
    const r = indexedDB.open("kodomoen-library", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("files");
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }));
  const tx = async (mode, fn) => { const db = await open(); return new Promise((res, rej) => { const t = db.transaction("files", mode), s = t.objectStore("files"), q = fn(s); t.oncomplete = () => res(q?.result); t.onerror = () => rej(t.error); }); };
  return {
    put: (id, blob) => tx("readwrite", s => s.put(blob, id)),
    get: id => tx("readonly", s => s.get(id)),
    del: id => tx("readwrite", s => s.delete(id)),
    clear: () => tx("readwrite", s => s.clear()),
  };
})();

/* ── 見本の資料（架空の園の内容） ── */
const SCH = () => ORG.school.name;
const line = (n = 1) => `<span class="ln"></span>`.repeat(n);
const SAMPLES = {
  toen: () => `<h1>登 園 届</h1><p class="r">（保護者記入）</p><p>${SCH()} 園長 殿</p>
    <table class="f"><tr><th>園児名</th><td></td><th>クラス</th><td></td></tr>
    <tr><th>病名</th><td colspan="3">（　）インフルエンザ　（　）新型コロナウイルス感染症　（　）感染性胃腸炎<br>（　）手足口病　（　）RSウイルス感染症　（　）その他（　　　　　　　）</td></tr>
    <tr><th>受診した医療機関</th><td colspan="3"></td></tr><tr><th>受診日</th><td colspan="3">　　　年　　月　　日</td></tr>
    <tr><th>症状が出た日</th><td colspan="3">　　　年　　月　　日</td></tr></table>
    <p>上記の病気と診断され、医師の指示に従って療養しておりましたが、症状も回復し、集団生活に支障がない状態になりましたので、　　月　　日より登園します。</p>
    <p class="r">　　　年　　月　　日　　保護者氏名 ${line()}</p>`,
  yoyaku: () => `<h1>与薬依頼書</h1><p>${SCH()} 園長 殿</p><p>園での与薬をお願いします。（1回分ずつ、名前を書いてお持ちください）</p>
    <table class="f"><tr><th>園児名</th><td></td><th>クラス</th><td></td></tr><tr><th>病名・症状</th><td colspan="3"></td></tr>
    <tr><th>医療機関名</th><td colspan="3"></td></tr><tr><th>薬の種類</th><td colspan="3">粉薬 ・ 水薬 ・ 塗り薬 ・ その他（　　　　）</td></tr>
    <tr><th>与薬する日</th><td colspan="3">　　月　　日 〜 　　月　　日</td></tr><tr><th>時間</th><td colspan="3">昼食後 ・ 午睡後 ・ その他（　　：　　）</td></tr>
    <tr><th>保管方法</th><td colspan="3">室温 ・ 冷蔵庫</td></tr></table>
    <p class="r">　　　年　　月　　日　　保護者氏名 ${line()}</p><table class="f s"><tr><th>受け取り</th><td></td><th>与薬した職員</th><td></td><th>時刻</th><td></td></tr></table>`,
  gosui: () => `<h1>午睡チェック表</h1><p>クラス：　　　組　　　　月　　日（　）　記入者：${line()}</p><p class="small">0歳児は5分ごと、1・2歳児は10分ごとに、呼吸・顔色・寝ている向きを確かめて記入します。（あおむけ＝↑　横向き＝→　うつぶせは、すぐにあおむけに直す）</p>
    <table class="f grid"><tr><th>名前</th>${["12:30", "12:40", "12:50", "13:00", "13:10", "13:20", "13:30", "13:40", "13:50", "14:00", "14:10", "14:20"].map(t => `<th>${t}</th>`).join("")}</tr>
    ${Array.from({ length: 8 }, () => `<tr><td></td>${"<td></td>".repeat(12)}</tr>`).join("")}</table>`,
  kansen: () => `<h1>感染症対応マニュアル（嘔吐物の処理）</h1><p class="small">${SCH()}　見本</p>
    <h2>1．準備するもの（各保育室の「処理セット」）</h2><ul><li>使い捨て手袋・マスク・エプロン・ビニール袋2枚</li><li>ペーパータオル・新聞紙</li><li>次亜塩素酸ナトリウム（0.1％に薄めたもの）</li></ul>
    <h2>2．処理の手順</h2><ol><li>子どもを別の部屋に移し、窓を開けて換気する。</li><li>手袋・マスク・エプロンをつける。</li><li>嘔吐物をペーパータオルで外側から内側へ集めるようにふき取る。</li><li>ふき取った場所を0.1％の消毒液でしみこませたペーパーで覆い、10分おく。</li><li>使ったものはすべて袋に入れ、口をしばって捨てる。</li><li>石けんと流水で、手を30秒以上洗う。</li></ol>
    <h2>3．報告</h2><p>処理が終わったら、主任・看護師に伝え、デイリーボードの「体調」に記録する。</p>`,
  allergy: () => `<h1>食物アレルギー対応マニュアル</h1><p class="small">${SCH()}　見本</p>
    <h2>配膳のとき</h2><ol><li>除去食は、名前と除去する食品を書いた色つきトレイで配膳する。</li><li>調理員・担任の2人で「名前・献立・除去する食品」を声に出して確かめる。</li><li>アレルギーのある子は、決まった席で、職員の近くで食べる。</li></ol>
    <h2>症状が出たとき</h2><ol><li>その場を離れず、ほかの職員を呼ぶ。</li><li>「生活管理指導表」で決められた対応をする（エピペンの指示がある子は、ためらわずに使う）。</li><li>119番に通報し、保護者に連絡する。</li></ol>
    <p class="box">エピペンの保管場所：職員室 救急棚の上段（赤いケース）</p>`,
  hiyari: () => `<h1>ヒヤリハット・事故報告の書き方</h1><p class="small">${SCH()}　見本</p>
    <p>「記録と計画」の「ヒヤリハット・事故」から入力します。だれかを責めるためではなく、同じことが起きないようにするための記録です。</p>
    <h2>書くこと</h2><ul><li>いつ・どこで・だれが（園児・職員）</li><li>どんな状況だったか（見たまま、事実だけ）</li><li>けがの様子と手当て</li><li>保護者への連絡（だれが・何時に）</li><li>考えられる原因と、これからの対策</li></ul>
    <h2>提出</h2><p>その日のうちに提出し、主任・園長が確認します。</p>`,
  hinan: () => `<h1>避難訓練 年間計画</h1><p class="small">${SCH()}　見本</p>
    <table class="f"><tr><th>月</th><th>想定</th><th>内容</th></tr>
    ${[["4月", "火災（給食室）", "避難経路の確認・放送の聞き方"], ["5月", "地震", "だんごむしのポーズ・園庭へ避難"], ["6月", "火災", "非常すべり台の使い方"], ["7月", "不審者", "職員の合図と保育室の施錠"], ["9月", "地震（引き渡し）", "保護者への引き渡し訓練"], ["10月", "火災（予告なし）", "消防署の立ち会い"], ["11月", "地震", "午睡中の避難"], ["12月", "火災", "消火器の使い方（職員）"], ["1月", "地震・津波", "近くの高台への避難"], ["2月", "火災（予告なし）", "1年のふりかえり"], ["3月", "地震", "新しいクラスでの避難経路の確認"]].map(r => `<tr>${r.map(x => `<td>${x}</td>`).join("")}</tr>`).join("")}</table>`,
  gyoji: () => `<h1>年間行事予定</h1><p class="small">${SCH()}　見本</p>
    <table class="f"><tr><th>月</th><th>主な行事</th></tr>${[["4月", "入園式・進級式"], ["5月", "こどもの日の集い・内科健診"], ["6月", "歯科健診・保育参観"], ["7月", "七夕まつり・プール開き"], ["8月", "夏まつり"], ["9月", "敬老の集い"], ["10月", "運動会・いもほり"], ["11月", "作品展"], ["12月", "クリスマス会・もちつき"], ["1月", "生活発表会"], ["2月", "節分・個人面談"], ["3月", "ひなまつり・お別れ会・卒園式"]].map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join("")}</table>`,
  newstaff: () => `<h1>はじめての方へ　1日の流れ</h1><p class="small">${SCH()}　新しく入った職員向け・見本</p>
    <table class="f"><tr><th>時間</th><th>すること</th></tr>${[["出勤", "玄関の打刻の画面にカードをかざす。デイリーボードで今日の欠席・連絡を確かめる"], ["7:00〜", "順に登園。視診（顔色・きげん・けが）をして、保護者から様子を聞く"], ["9:30", "朝の会・主活動"], ["11:00", "給食（アレルギーの確認は2人で）"], ["12:30", "午睡（午睡チェック表に記入）"], ["15:00", "おやつ・自由遊び"], ["16:00〜", "順に降園。今日の様子を保護者に伝える"], ["退勤前", "日誌・連絡帳を入力して、打刻する"]].map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join("")}</table>`,
  denwa: () => `<h1>電話の受け方（保護者対応）</h1><p class="small">${SCH()}　見本</p>
    <ol><li>「はい、${SCH()}、（自分の名前）です」と出る。</li><li>相手の名前・お子さんの名前・クラスを確かめる。</li><li>欠席・お迎えの変更は、アプリの「保護者からの連絡」に代わりに入力する。</li><li>担任に伝えることは、メモを書いて担任の机へ。急ぐときは、その場で主任へ。</li><li>相談・苦情は、話をさえぎらずに最後まで聞き、主任・園長につなぐ。</li></ol>`,
  kyuyo: () => `<h1>給与規程（抜粋）</h1><p class="small">${SCH()}　管理者・主任のみ見られる資料の見本です</p>
    <h2>第1条（目的）</h2><p>この規程は、職員の給与に関することを定める。</p><h2>第2条（支給日）</h2><p>給与は毎月25日に支給する。支給日が休日のときは、その前の日に支給する。</p><h2>第3条（手当）</h2><p>扶養手当・通勤手当・資格手当・処遇改善手当を支給する。</p>`,
  hyoka: () => `<h1>職員面談シート</h1><p class="small">${SCH()}　管理者・主任のみ見られる資料の見本です</p>
    <table class="f"><tr><th>氏名</th><td></td><th>面談日</th><td></td></tr><tr><th>今年度がんばったこと</th><td colspan="3" style="height:60px"></td></tr>
    <tr><th>困っていること</th><td colspan="3" style="height:60px"></td></tr><tr><th>来年度の希望</th><td colspan="3" style="height:60px"></td></tr></table>`,
};

function seedLibrary() {
  const t = todayISO(), at = (n, hm = "17:30") => `${addDays(t, -n)}T${hm}`;
  const d = (id, title, cat, desc, sample, n, by = "鈴木 恵子", byId = "S002", scope = "all", views = 0) =>
    ({ id, title, cat, desc, type: "sample", sample, scope, by, byId, at: at(n + 30), updatedAt: at(n), views });
  return {
    docs: [
      d("L001", "登園届（保護者記入）", "form", "医師の意見書がいらない感染症のときに、登園を再開する日に保護者に書いてもらいます。", "toen", 5, "鈴木 恵子", "S002", "all", 42),
      d("L002", "与薬依頼書", "form", "園で薬を飲ませるときに、保護者に書いてもらいます。1回分ずつ受け取ります。", "yoyaku", 12, "鈴木 恵子", "S002", "all", 35),
      d("L003", "午睡チェック表", "form", "0歳児は5分ごと、1・2歳児は10分ごとに記入します。", "gosui", 40, "森 さとみ", "S003", "all", 28),
      d("L004", "感染症対応マニュアル（嘔吐物の処理）", "health", "嘔吐物の処理の手順。各保育室の処理セットと一緒に確認してください。", "kansen", 8, "佐藤 和子", "S001", "all", 31),
      d("L005", "食物アレルギー対応マニュアル", "health", "配膳のときの確認と、症状が出たときの対応。", "allergy", 20, "佐藤 和子", "S001", "all", 19),
      d("L006", "ヒヤリハット・事故報告の書き方", "manual", "何を書けばよいか、だれに提出するか。", "hiyari", 60, "鈴木 恵子", "S002", "all", 12),
      d("L007", "電話の受け方（保護者対応）", "manual", "保護者からの電話を受けたときの流れ。", "denwa", 90, "鈴木 恵子", "S002", "all", 9),
      d("L008", "避難訓練 年間計画", "plan", "毎月の訓練の想定と内容。", "hinan", 200, "鈴木 恵子", "S002", "all", 14),
      d("L009", "年間行事予定", "plan", "今年度の主な行事。くわしい日にちは「行事・献立」を見てください。", "gyoji", 230, "佐藤 和子", "S001", "all", 22),
      d("L010", "はじめての方へ 1日の流れ", "train", "新しく入った職員・実習生に渡す資料です。", "newstaff", 120, "山田 花子", "S008", "all", 7),
      d("L011", "給与規程（抜粋）", "rule", "給与の支給日・手当について。", "kyuyo", 300, "佐藤 和子", "S001", "lead", 3),
      d("L012", "職員面談シート", "rule", "年2回の面談で使います。", "hyoka", 150, "佐藤 和子", "S001", "lead", 4),
    ],
    favs: { S001: ["L004", "L001"], S002: ["L001", "L002"], S008: ["L001", "L003", "L010"] },
    recent: {},
    seq: 12,
  };
}
let LIB = (() => { try { const s = JSON.parse(localStorage.getItem(LIB_KEY) || "null"); if (s?.docs) return s; } catch (e) {} return seedLibrary(); })();
function persistLib() { try { localStorage.setItem(LIB_KEY, JSON.stringify(LIB)); return true; } catch (e) { return false; } }
async function resetLib() { try { localStorage.removeItem(LIB_KEY); } catch (e) {} try { await LibDB.clear(); } catch (e) {} LIB = seedLibrary(); }

const myFavs = () => (LIB.favs[ME.id] ||= []);
const myRecent = () => (LIB.recent[ME.id] ||= []);
function libTouch(id) {
  const r = myRecent(), i = r.indexOf(id);
  if (i >= 0) r.splice(i, 1);
  r.unshift(id); LIB.recent[ME.id] = r.slice(0, 12);
  const d = LIB.docs.find(x => x.id === id); if (d) d.views = (d.views || 0) + 1;
  persistLib();
}
