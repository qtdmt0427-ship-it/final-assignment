/* ===========================================================
   ClassFlow Core · 可复用纯逻辑层（浏览器 / Node 双环境）
   版本：v1.1  学号：2503408058  姓名：赵奕佳
   职责：名单校验、消息去重、统计聚合、CSV 导出、归档规范化、口令哈希
   说明：本文件不依赖 DOM，可被 tests/run-tests.js 直接 require 验证。
   =========================================================== */
(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.ClassFlowCore = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var STATUS = ["正常", "请假", "缺勤", "迟到", "早退", "其他"];
  var LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

  function trim(v) { return String(v == null ? "" : v).trim(); }

  /* ---------- A1：学号校验与脱敏 ---------- */
  function isValidSid(sid) {
    return /^\d{8,12}$/.test(trim(sid));
  }

  function maskSid(sid) {
    var s = trim(sid);
    if (!s) return "";
    if (!isValidSid(s)) return s.length <= 4 ? "***" : s.slice(0, 2) + "***" + s.slice(-2);
    if (s.length <= 8) return s.slice(0, 3) + "****" + s.slice(-3);
    return s.slice(0, 4) + "****" + s.slice(-4);
  }

  /**
   * A1 名单校验：重复学号、非法学号给出行号；专业为空填「未填写」。
   * @param rows 二维数组（原始预览行）
   * @param mapping {学号:idx, 姓名:idx, 专业:idx, 状态:idx, 备注:idx, 序号:idx}
   * @param existingSids 已有名单学号集合（对象或数组），用于追加模式去重
   * @returns {accepted, skipped, warnings, summary}
   */
  function validateRoster(rows, mapping, existingSids) {
    var seen = {};
    var src = existingSids || {};
    if (Array.isArray(src)) src.forEach(function (s) { seen[trim(s)] = true; });
    else Object.keys(src).forEach(function (k) { seen[trim(k)] = true; });

    var accepted = [], skipped = [], warnings = [];
    var list = rows || [];
    list.forEach(function (row, i) {
      var lineNo = i + 1; // 数据行号（不含表头），与预览表格一致
      var sid = mapping.学号 !== undefined ? trim(row[mapping.学号]) : "";
      var name = mapping.姓名 !== undefined ? trim(row[mapping.姓名]) : "";
      var rawMajor = mapping.专业 !== undefined ? trim(row[mapping.专业]) : "";
      var rawStatus = mapping.状态 !== undefined ? trim(row[mapping.状态]) : "";
      var remark = mapping.备注 !== undefined ? trim(row[mapping.备注]) : "";
      var seq = mapping.序号 !== undefined ? trim(row[mapping.序号]) : "";
      var fatal = [];

      if (!sid && !name) {
        skipped.push({ rowIndex: lineNo, sid: sid, name: name, reasons: ["学号与姓名均为空"] });
        return;
      }
      if (sid && !isValidSid(sid)) {
        fatal.push("学号格式非法：应为 8–12 位数字，实际为「" + sid + "」");
      } else if (sid && seen[sid]) {
        fatal.push("学号重复：" + sid + "（第 " + lineNo + " 行与已有记录冲突）");
      }
      if (fatal.length) {
        skipped.push({ rowIndex: lineNo, sid: sid, name: name, reasons: fatal });
        return;
      }
      if (!sid) warnings.push({ rowIndex: lineNo, sid: sid, message: "学号缺失，将分配占位号" });
      if (!rawMajor) warnings.push({ rowIndex: lineNo, sid: sid, message: "专业为空，已填「未填写」" });
      if (sid) seen[sid] = true;

      accepted.push({
        rowIndex: lineNo,
        序号: seq,
        学号: sid || ("—" + (accepted.length + 1)),
        姓名: name || "（未填）",
        专业: rawMajor || "未填写",
        状态: STATUS.indexOf(rawStatus) > -1 ? rawStatus : "正常",
        备注: remark
      });
    });
    return {
      accepted: accepted,
      skipped: skipped,
      warnings: warnings,
      summary: {
        total: list.length,
        success: accepted.length,
        skipped: skipped.length,
        warned: warnings.length
      }
    };
  }

  /* ---------- A2：消息去重（按已见 id 集合） ---------- */
  function dedupeMessages(rows, seenSet, idKey) {
    var key = idKey || "id";
    var out = [];
    (rows || []).forEach(function (r) {
      var id = r && r[key];
      if (id == null) return;
      if (seenSet.has(id)) return;
      seenSet.add(id);
      out.push(r);
    });
    return out;
  }

  /* ---------- A4：统计聚合（含正确率） ---------- */
  function computeStats(answers, answerIndex, optionCount) {
    var n = optionCount || 4;
    var counts = [];
    for (var i = 0; i < n; i++) counts.push(0);
    var total = 0;
    (answers || []).forEach(function (a) {
      var c = parseInt(a && a.choice, 10);
      if (c >= 0 && c < n) { counts[c]++; total++; }
    });
    var validAnswer = answerIndex >= 0 && answerIndex < n;
    var correct = validAnswer ? counts[answerIndex] : 0;
    return {
      counts: counts,
      percentages: counts.map(function (c) { return total ? Math.round(c * 1000 / total) / 10 : 0; }),
      total: total,
      correct: correct,
      correctRate: total && validAnswer ? Math.round(correct * 1000 / total) / 10 : 0,
      hasAnswer: !!validAnswer,
      empty: total === 0
    };
  }

  function statsToCsv(stats, questionId, stem) {
    var q = String(questionId == null ? "" : questionId);
    var title = String(stem == null ? "" : stem).replace(/"/g, '""');
    var lines = ["题目ID,题干,选项,作答人数,占比(%)"];
    stats.counts.forEach(function (c, i) {
      lines.push([q, '"' + title + '"', LETTERS[i], c, stats.percentages[i]].join(","));
    });
    lines.push([q, '"' + title + '"', "正确率(%)", stats.correctRate, ""].join(","));
    lines.push([q, '"' + title + '"', "总作答数", stats.total, ""].join(","));
    return "\uFEFF" + lines.join("\r\n"); // BOM 保证 Excel 中文不乱码
  }

  /* ---------- A5：过程化数据归档规范化 ---------- */
  function archiveRecord(type, payload, actor) {
    return {
      schema_version: "1.0",
      record_id: type + "-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8),
      type: type,
      actor: trim(actor) || "unknown",
      timestamp: new Date().toISOString(),
      payload: payload || {}
    };
  }

  /* ---------- A3：口令 SHA-256 哈希（异步，双环境） ---------- */
  function sha256(text) {
    var s = String(text == null ? "" : text);
    try {
      if (typeof window !== "undefined" && window.crypto && window.crypto.subtle) {
        return window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)).then(function (buf) {
          return Array.prototype.map.call(new Uint8Array(buf), function (b) {
            return ("0" + b.toString(16)).slice(-2);
          }).join("");
        });
      }
    } catch (e) { /* 继续走 Node 分支 */ }
    try {
      if (typeof require === "function") {
        var crypto = require("crypto");
        return Promise.resolve(crypto.createHash("sha256").update(s, "utf8").digest("hex"));
      }
    } catch (e) { /* 继续走兜底分支 */ }
    // 兜底 FNV-1a：仅保证离线演示不中断，不作为真实口令校验依据
    var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h * 0x01000193) >>> 0; }
    return Promise.resolve(("00000000" + h.toString(16)).slice(-8));
  }

  return {
    STATUS: STATUS,
    trim: trim,
    isValidSid: isValidSid,
    maskSid: maskSid,
    validateRoster: validateRoster,
    dedupeMessages: dedupeMessages,
    computeStats: computeStats,
    statsToCsv: statsToCsv,
    archiveRecord: archiveRecord,
    sha256: sha256
  };
});
