# CHANGELOG · ClassFlow v1.0 → v1.1

> 学号：2503408058　姓名：赵奕佳
> 版本规则：语义化版本（MAJOR.MINOR.PATCH）。本次为 MINOR 升级，向后兼容 v1.0 五类功能。

## [v1.1.0] - 2026-12-11

### 新增（Added）

| 改动文件 | 改动原因 | 验证命令 | 验证结果 |
| --- | --- | --- | --- |
| `05-实施成果/classflow-core.js` | 抽出可复用纯逻辑层，使名单校验/去重/统计/哈希可被 Node 直接测试；避免 UI 逻辑与算法耦合 | `node --check 05-实施成果/classflow-core.js` | PASS |
| `05-实施成果/classflow-archive.js` | 方向1：过程化课堂数据入仓，按日期+类型输出 JSON 文本，学号自动脱敏 | `node tests/run-tests.js`（A5-01～A5-04） | PASS × 4 |
| `data/classroom/2026-12-11/*.json` | 提供可追溯的归档样本，证明数据结构与脱敏口径落地 | 文件内容比对（`grep 2026123456` 无完整学号） | PASS |
| `tests/run-tests.js`、`tests/last-run.txt` | 加分项：可重复运行的自动化测试，附真实输出 | `node tests/run-tests.js` | 32 PASS / 0 FAIL |

### 变更（Changed）

| 改动文件 | 改动原因 | 验证命令 | 验证结果 |
| --- | --- | --- | --- |
| `05-实施成果/classflow.js` · `renderPreview()` / `confirmImport()` / `showImportSuccess()` | A1：原静默跳过重复行、无行号提示、专业留空，改为预校验高亮 + 明细 + 汇总 | `node tests/run-tests.js`（A1-01～A1-05） | PASS × 5 |
| `05-实施成果/classflow.js` · `startLiveSync()` / `stopLiveSync()` | A2：原仅靠 `lastId` 且失败静默吞掉，改为 id 集合去重 + 连续失败降级 + 可见性补拉 + 先停后启 | `node tests/run-tests.js`（A2-01～A2-04） | PASS × 4 |
| `05-实施成果/classflow.js` · `enterLive()` · `openLiveEntry()` | A3：移除明文口令比对，改为异步 SHA-256 摘要校验，UI 补充安全边界说明 | `node tests/run-tests.js`（A3-03、A3-04） | PASS × 2 |
| `05-实施成果/classflow.js` · `showStats()` | A4：增加正确率、CSV 导出、空状态；补取题目答案配置 | `node tests/run-tests.js`（A4-01～A4-05） | PASS × 5 |
| `05-实施成果/classflow-cloud.js` · `CFG` / `checkTeacherCode()` | A3：删除 `teacherCode: "isad-teacher-2026"` 明文，存 SHA-256 摘要 | 源码检索无明文、`checkTeacherCode` 双例验证 | PASS |
| `05-实施成果/classflow-cloud.js` · `poll()` | A2：增加连续失败计数（阈值 3）、降级回调、成功清零 | `node tests/run-tests.js`（A2-02、A2-03） | PASS × 2 |
| `05-实施成果/classflow-cloud.js` · `fetchQuestions()` | A4：select 增加 `answer_index` / `explanation` | `node tests/run-tests.js`（A4-05） | PASS |
| `05-实施成果/classflow-cloud.js` · `submitAnswer()` | 公平性：同一昵称对同一题先查后写，重复作答转为更新 | 代码审阅 + 设计文档 4.4 节 | 通过 |

### 移除（Removed）

| 改动文件 | 改动原因 | 验证命令 | 验证结果 |
| --- | --- | --- | --- |
| `05-实施成果/classflow-cloud.js` | A3：删除前端明文教师口令字段与明文比对函数体 | `grep -n "isad-teacher-2026\|teacherCode:" 05-实施成果/classflow-cloud.js` | 无匹配 |

### 兼容性回归（Regression）

- `node --check`：4 个 JS 文件全部通过。
- v1.0 五类功能（名单导入 / 考勤标记 / 仓库上传 / 弹幕 / 练习入口）保留：`node tests/run-tests.js` 中 R-01～R-06 全部 PASS。
- 云端 8 个方法签名未变，仅返回字段与内部行为增强。
- 未修改教材站点 `style.css`：v1.1 增量样式由 `injectStyles()` 在运行时注入。

### 未做（Won't do this iteration）

- 未实现服务端强鉴权（静态站点无后端，SHA-256 本地校验仅防肩窥与误入；真实权限仍依赖云端列级隔离）。
- 未实现 WebSocket 实时推送（收益不足以抵消改造成本，详见 `03-总体设计.md` 技术选型论证）。
- 未实现 PPT 加载项（本期聚焦网页端 + 数据入仓，嵌入列为后续迭代）。
