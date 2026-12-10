"use strict";
/* ───────── 記録と計画：様式（指導案・ヒヤリハット／事故報告書・苦情受付記録票） ─────────
   ../children/docs.js の部品（T, D, TA, R, CH, TB, SEC, STAMPS）と用紙の描画を使う。
   pre は ctx = { staff: 記入者名, cls: クラスID } を受け取って初期値を返す。 */

const REC_TODAY = () => todayISO();
const CLASS_NAMES = CLASSES.map(c => c.name);

const REC_DEFS = {
  plan: {
    title: "指導案", label: "指導案",
    sub: "日案・部分指導案・週案の様式です。提出すると、園長・主任の承認待ちになります。",
    sections: [
      SEC("", [
        R("type", "種類", ["日案", "部分指導案", "週案"], { pre: () => "日案" }),
        D("date", "実施日", { half: true, pre: REC_TODAY }), T("time", "時間", { half: true, ph: "例：10:00〜11:00" }),
        R("cls", "クラス", CLASS_NAMES, { pre: x => C[x.cls].name }),
        T("count", "在籍", { half: true, unit: "名", pre: x => String(KIDS.filter(k => k.status === "enrolled" && k.cls === x.cls).length) }),
        T("teacher", "担当", { half: true, pre: x => x.staff }),
        T("activity", "活動名", { big: true, ph: "例：冬の自然物を使った製作" }),
      ]),
      SEC("子どもの姿（前日までの様子）", [TA("sugata", "", 3)]),
      SEC("ねらい・内容", [TA("aim", "ねらい", 3), TA("content", "内容", 3)]),
      SEC("展開", [TB("flow", "", ["時刻", "環境構成", "予想される子どもの活動", "保育者の援助・配慮"], 5, { multi: 3, widths: ["10%", "24%", "33%", "33%"] })]),
      SEC("", [T("prep", "準備物"), TA("eval", "評価・反省", 3)]),
      STAMPS(["園長", "主任", "担任"]),
    ],
  },

  incident: {
    title: "ヒヤリハット・事故報告書", label: "ヒヤリハット・事故",
    sub: "事故には至らなかった「ヒヤリ・ハッと」した出来事と事故を記録し、原因を振り返って再発防止につなげます。",
    sections: [
      SEC("区分", [
        R("kind", "区分", ["ヒヤリハット", "事故"], { pre: () => "ヒヤリハット" }),
        R("degree", "けがの程度", ["けがなし", "軽傷（園内で処置）", "医療機関を受診", "重大事故（入院など）"], { pre: () => "けがなし" }),
      ]),
      SEC("発生", [
        D("date", "発生日", { half: true, pre: REC_TODAY }), T("time", "発生時刻", { half: true, ph: "例：10:25" }),
        R("place", "場所", ["保育室", "園庭", "ホール", "トイレ・手洗い場", "廊下・階段", "園外（散歩先など）"], { other: true }),
        T("kid", "対象園児", { half: true }), T("cls", "クラス", { half: true, pre: x => C[x.cls].name }),
        T("activity", "活動内容", { half: true, ph: "例：外遊び（鬼ごっこ）" }), T("staffOn", "その場の職員", { half: true }),
      ]),
      SEC("発生状況", [
        TA("situation", "状況", 3),
        CH("part", "けがの部位", ["頭", "顔", "目", "口・歯", "首", "腕・手", "脚・足", "胸・腹・背中"], { other: true }),
      ]),
      SEC("対応", [
        TA("response", "直後の対応", 2),
        T("hospital", "受診先・診断"),
        R("parentContact", "保護者連絡", ["済", "未"], { half: true }), T("contactAt", "連絡日時・方法", { half: true, ph: "例：12/10 お迎え時に口頭で" }),
        TA("parentReaction", "保護者の反応", 2),
      ]),
      SEC("原因と再発防止", [
        CH("cause", "要因", ["子どもの要因", "保育者の要因", "環境・設備の要因", "活動内容の要因"], { other: true }),
        TA("analysis", "原因の分析", 2), TA("prevent", "再発防止策", 3),
        R("shared", "職員への周知", ["済（職員会議・朝礼など）", "未"]),
      ]),
      SEC("記入", [D("writtenAt", "記入日", { half: true, pre: REC_TODAY }), T("writer", "記入者", { half: true, pre: x => x.staff })]),
      STAMPS(["園長", "主任", "担任"]),
    ],
  },

  complaint: {
    title: "苦情受付記録票", label: "苦情受付",
    sub: "苦情解決の仕組み（受付担当者・解決責任者・第三者委員）に沿って、受付から解決までを記録します。",
    sections: [
      SEC("受付", [
        D("date", "受付日", { half: true, pre: REC_TODAY }), T("receiver", "受付者", { half: true, pre: x => x.staff }),
        R("method", "受付方法", ["面談", "電話", "連絡帳", "メール・アプリ", "意見箱"], { other: true }),
      ]),
      SEC("申出人", [
        T("name", "氏名", { half: true }), R("relation", "区分", ["保護者", "地域の方", "その他"], { half: true, pre: () => "保護者" }),
        T("kid", "関係する園児", { half: true }), T("cls", "クラス", { half: true }),
      ]),
      SEC("苦情の内容", [
        CH("category", "分類", ["保育内容", "職員の対応", "けが・事故", "給食", "行事", "施設・設備", "送迎・駐車", "費用"], { other: true }),
        TA("content", "内容", 4), TA("wish", "申出人の希望", 2),
      ]),
      SEC("報告", [
        R("toChief", "解決責任者へ", ["報告済", "未"], { half: true }),
        R("toThird", "第三者委員へ", ["報告が必要", "不要"], { half: true }),
      ]),
      SEC("対応・経過", [TB("progress", "", ["日付", "対応内容", "対応者"], 4, { multi: 2, widths: ["16%", "66%", "18%"] })]),
      SEC("結果", [
        R("result", "結果", ["解決", "継続して対応中"], { half: true, pre: () => "継続して対応中" }), D("solvedAt", "解決日", { half: true }),
        R("report", "申出人への報告", ["済", "未"]),
        TA("improve", "今後の改善策", 2),
      ]),
      STAMPS(["園長", "主任", "受付担当"]),
    ],
  },
};
