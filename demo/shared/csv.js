"use strict";
/* CSVの1マス：=,+,-,@ で始まる文字は表計算ソフトが式として動かすので、頭に ' を付ける（数だけのときはそのまま） */
const csvCell = v => { let s = String(v ?? ""); if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
