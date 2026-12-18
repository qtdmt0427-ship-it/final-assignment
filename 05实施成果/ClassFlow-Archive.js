/* ===========================================================
   ClassFlow Archive · 过程化课堂数据入仓模块（方向 1）
   版本：v1.1  学号：2503408058  姓名：赵奕佳
   职责：把名单 / 考勤 / 弹幕 / 题目 / 答卷 / 统计以文本规范化归档，
        按「日期 + 类型」分组输出可直接提交到 GitHub 仓库的 JSON 文件。
   隐私：学号自动脱敏（保留前 4 后 4）；不写入 PAT、云端密钥或完整学号。
   提交频率：课堂结束时由教师触发一次 flush，避免每分钟提交造成噪声。
   =========================================================== */
(function (root, factory) {
  "use strict";
  var core = null;
  if (typeof require === "function") {
    try { core = require("./classflow-core.js"); } catch (e) { /* 浏览器环境忽略 */ }
  } else {
    core = root.ClassFlowCore || null;
  }
  if (typeof module === "object" && module.exports) module.exports = factory(core);
  else root.ClassFlowArchive = factory(core);
})(typeof self !== "undefined" ? self : this, function (core) {
  "use strict";

  var STORE_KEY = "isad_classflow_archive_queue_v1";
  var TYPES = ["roster", "attendance", "danmaku", "question", "answer", "answer_stats", "sync_error"];
  var queue = [];

  function trim(v) { return String(v == null ? "" : v).trim(); }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function dateKey(ts) {
    var d = new Date(ts);
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }
  function stamp(ts) {
    var d = new Date(ts);
    return String(d.getFullYear()) + pad(d.getMonth() + 1) + pad(d.getDate()) +
      "-" + pad(d.getHours()) + pad(d.getMinutes());
  }

  /* 隐私边界：递归脱敏所有学号字段 */
  function maskPayload(obj) {
    if (Array.isArray(obj)) return obj.map(maskPayload);
    if (obj && typeof obj === "object") {
      var out = {};
      Object.keys(obj).forEach(function (k) {
        if (k === "学号" || k === "sid" || k === "studentId") {
          out[k] = core && core.maskSid ? core.maskSid(obj[k]) : "***";
        } else {
          out[k] = maskPayload(obj[k]);
        }
      });
      return out;
    }
    return obj;
  }

  function load() {
    try {
      if (typeof localStorage !== "undefined") {
        var raw = localStorage.getItem(STORE_KEY);
        queue = raw ? JSON.parse(raw) : [];
      }
    } catch (e) { queue = []; }
  }
  function persist() {
    try {
      if (typeof localStorage !== "undefined") localStorage.setItem(STORE_KEY, JSON.stringify(queue));
    } catch (e) { /* 隐私模式下写入失败不影响主流程 */ }
  }

  /**
   * 追加一条过程化记录。
   * @param type 归档类型（见 TYPES）
   * @param payload 业务数据（自动脱敏）
   * @param actor 操作者昵称
   */
  function record(type, payload, actor) {
    if (TYPES.indexOf(type) < 0) throw new Error("未知的归档类型：" + type);
    var safe = maskPayload(payload || {});
    var rec = core && core.archiveRecord
      ? core.archiveRecord(type, safe, actor)
      : {
          schema_version: "1.0",
          record_id: type + "-" + Date.now(),
          type: type,
          actor: trim(actor) || "unknown",
          timestamp: new Date().toISOString(),
          payload: safe
        };
    queue.push(rec);
    persist();
    return rec;
  }

  /**
   * 生成待提交文件清单（不直接写仓库，避免考试期间误写生产数据）。
   * @returns [{path, content}] path 相对仓库根目录
   */
  function flush() {
    var groups = {};
    queue.forEach(function (rec) {
      var day = dateKey(rec.timestamp);
      if (!groups[day]) groups[day] = {};
      if (!groups[day][rec.type]) groups[day][rec.type] = [];
      groups[day][rec.type].push(rec);
    });
    var files = [];
    Object.keys(groups).forEach(function (day) {
      Object.keys(groups[day]).forEach(function (type) {
        files.push({
          path: "data/classroom/" + day + "/" + type + "-" + stamp(Date.now()) + ".json",
          content: JSON.stringify({
            schema_version: "1.0",
            course: "信息系统分析与设计",
            owner: "2503408058-赵奕佳",
            privacy_rule: "学号脱敏（保留前4后4）；昵称按课堂自愿使用；不含 PAT / 云端密钥 / 完整学号",
            date: day,
            type: type,
            records: groups[day][type]
          }, null, 2)
        });
      });
    });
    return files;
  }

  function clear() { queue = []; persist(); }
  function size() { return queue.length; }
  function all() { return queue.slice(); }

  load();
  return {
    TYPES: TYPES,
    STORE_KEY: STORE_KEY,
    record: record,
    flush: flush,
    clear: clear,
    size: size,
    all: all,
    maskPayload: maskPayload
  };
});
