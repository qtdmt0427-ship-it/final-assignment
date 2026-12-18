# 实施成果与关键实现说明（D5）

> 学号：2503408058　姓名：赵奕佳
> 本目录为 v1.1 成果物。`reference/v1.0/` 为对照基线，不参与部署。

---

## 1. 文件清单与职责

| 文件 | 类型 | 职责 | 对应评分点 |
| --- | --- | --- | --- |
| `classflow.js` | 修改 | 主脚本：名单/考勤/弹幕/练习 + A1/A2/A3/A4 UI 与调度 | A1–A4 |
| `classflow-cloud.js` | 修改 | 云端数据层：8 方法 + A2 轮询 + A3 哈希 + A4 字段 | A2/A3/A4 |
| `classflow-core.js` | 新增 | 纯逻辑层：校验/去重/统计/CSV/哈希/归档规范化 | A1–A5 共用 |
| `classflow-archive.js` | 新增 | 过程化数据入仓：脱敏、分组、生成仓库文件 | A5 + 加分 |

---

## 2. A1 名单导入健壮性

**落点**：`classflow-core.js:validateRoster()`、`classflow.js:renderPreview()/confirmImport()/showImportSuccess()`

**实现要点**
- 学号规则：`/^\d{8,12}$/`，非法行进入 `skipped`，原因含「8–12 位数字」与实际值。
- 重复检测：批内 `seen` 对象 + 追加模式下传入已有学号集合，命中即跳过并给出数据行号。
- 专业为空：`rawMajor || "未填写"`，同时写入 `warnings` 供预览标注。
- 汇总：`summary = {total, success, skipped, warned}`，预览区与完成弹窗均显示。
- 映射下拉框 `change` 事件重算预检，保证高亮与最终导入一致。

**实测证据**（`tests/last-run.txt` A1-01～A1-05）
```
A1-01 重复学号被跳过并给出行号 :: {"rowIndex":2,"sid":"2026123456",... "学号重复：2026123456（第 2 行与已有记录冲突）"}
A1-02 非法学号被跳过并给出行号 :: {"rowIndex":3,... "应为 8–12 位数字，实际为「abc123」"}
A1-04 汇总 :: {"total":5,"success":2,"skipped":3,"warned":1}
```

---

## 3. A2 云端互动可靠性

**落点**：`classflow-cloud.js:poll()`、`classflow.js:startLiveSync()/stopLiveSync()`

**实现要点**
- 去重：`state.live.seenDm` / `seenQ` 为 `Set`，`core.dedupeMessages()` 按 id 过滤；`lastId` 仍用于增量查询下界。
- 失败降级：`poll()` 维护 `consecutive` 计数，成功清零；连续 3 次失败 `clearInterval` 并回调 `onDegrade`，UI 显示 `cfLiveStatus` 提示并写入 `sync_error` 归档。
- 可见性补拉：`visibilitychange` 且 `!document.hidden` 时补拉一次弹幕，经同一去重集合过滤。
- 无定时器叠加：`startLiveSync()` 首行调用 `stopLiveSync()`；`poll()` 返回的 stop 会置 `stopped` 并清 timer。

**实测证据**（A2-01～A2-04）
```
A2-01 first=2, second=1(id=3)
A2-02 {"msg":"mock network error","count":3} + 定时器 cleared=true
A2-03 间歇失败不触发降级（计数被成功清零）
```

---

## 4. A3 教师身份改进

**落点**：`classflow-cloud.js:CFG.teacherCodeHash / checkTeacherCode()`、`classflow.js:enterLive()`

**实现要点**
- 删除 `teacherCode: "isad-teacher-2026"` 明文，改存一次性口令的 SHA-256 摘要 `7f3662b5…`。
- `checkTeacherCode(code)` 返回 `Promise<boolean>`，经 `core.sha256()` 计算后比对；不打印口令或摘要。
- UI 文案明确安全边界：本地哈希校验防肩窥与误入，**不等同服务端鉴权**，真实数据权限由云端列级隔离兜底。
- 缺失 `classflow-core.js` 时返回明确错误，不静默降级为明文比对。

**实测证据**（A3-01～A3-04）
```
A3-01 digest 摘要匹配；A3-02 错误口令 digest 不匹配
A3-03 源码未检出 isad-teacher-2026 / teacherCode:
A3-04 wrong=false, correct=true
```

---

## 5. A4 答题统计增强

**落点**：`classflow-core.js:computeStats()/statsToCsv()`、`classflow.js:showStats()`、`classflow-cloud.js:fetchQuestions()`

**实现要点**
- `showStats()` 并行拉取答卷与题目配置（`fetchQuestions(0)` 失败不阻塞统计），从 `answer_index` 判定正确答案。
- 各选项人数/占比沿用并统一到 `computeStats()`，新增 `correctRate`、`hasAnswer`、`empty`。
- 空作答显示「暂无作答」状态卡片，不抛错。
- CSV 导出带 UTF-8 BOM，含题目 ID、题干、各选项、正确率行、总作答数。

**实测证据**（A4-01～A4-05）
```
A4-01 [2,1,1,1] / [40,20,20,20]
A4-02 正确率 40%
A4-03 empty=true
A4-04 BOM + 选项 + 正确率齐全
```

---

## 6. A5 过程化课堂数据入仓（方向 1）

**落点**：`classflow-archive.js`、`data/classroom/2026-12-11/*.json`

**实现要点**
- 记录类型白名单：`roster / attendance / danmaku / question / answer / answer_stats / sync_error`。
- 每条记录含 `schema_version / record_id / type / actor / timestamp / payload`，可追溯到操作者与时刻。
- `maskPayload()` 递归脱敏 `学号 / sid / studentId`，保留前 4 后 4（如 `2026****3456`）。
- `flush()` 按「日期 + 类型」分组输出 `data/classroom/YYYY-MM-DD/<type>-<时间戳>.json`，追加式命名避免覆盖冲突。
- 提交频率：课堂结束时教师触发一次，避免高频噪声；考试期间只写本地文件，不触碰线上仓库。

**已生成样本**
```
data/classroom/2026-12-11/roster-20261211-1932.json      1313B
data/classroom/2026-12-11/danmaku-20261211-1932.json      781B
data/classroom/2026-12-11/answer_stats-20261211-1932.json  859B
```

---

## 7. 部署与运行

1. 将本目录 4 个 JS 文件放入教材站点根目录（与 `index.html` 同级）。
2. 在页面底部按序引入：
   ```html
   <script src="classflow-core.js"></script>
   <script src="classflow-archive.js"></script>
   <script src="classflow-cloud.js"></script>
   <script src="classflow.js"></script>
   ```
3. 不改动教材 `style.css`：v1.1 样式由 `injectStyles()` 运行时注入。
4. 本地验证：`node tests/run-tests.js`（32 项，含 v1.0 回归 6 项）。

---

## 8. 已知限制

- 教师身份为本地 SHA-256 摘要校验，静态站点无服务端，不能抵抗源码逆向后的重放；已在 UI 与 D4 中声明残余风险。
- 归档 `flush()` 只生成本地文件，实际提交需教师人工 `git add/commit/push`，符合「考试期间禁止写线上生产数据」约束。
- 弹幕同步仍为 2 秒轮询（未改 WebSocket），但已具备去重、降级与补拉，秒级体验可用。
