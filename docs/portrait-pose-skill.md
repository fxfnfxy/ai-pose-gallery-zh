# 写真动作 Skill 集成说明

来源：[kkkm2238/ai-portrait-pose-skill](https://github.com/kkkm2238/ai-portrait-pose-skill)（fork：[fxfnfxy/ai-portrait-pose-skill](https://github.com/fxfnfxy/ai-portrait-pose-skill)，整理提交 `fa525eb`）。

## 来源仓库分析

- **核心内容**：72 个 AI 写真动作，按 8 组场景组织，每组 9 个动作；每个动作含编号、名字、白模参考图、身体/头/手/腿脚/镜头分行描述，以及一条不放进复制文字的「关键」提醒。
- **方法部分**：`SKILL.md` 给出拆动作方法——先切图放大、按固定顺序观察、按「画面左右」而非人物左右书写、手腿认根不认落点、头歪角度写到度数、写清楚用哪一块身体部位碰、看不见的手照实说看不见，并对交叉腿/左右/角度/手位做二次核对。
- **工具部分**：`scripts/pose.py` 提供 `cut`（九宫格切开放大）、`zoom`（局部放大）、`text`（按编号打印原文）、`grid`（把 4/6/9 个动作拼成宫格提示词）、`sheet`（拼参考图）五个命令。
- **检索标签**：`SKILL.md` 的「按需要找」区提供 24 个用途/场景标签（坐着、走路、叉腰、手机、托脸、往下拍等）。
- **许可情况**：源仓库未提供 LICENSE 文件，也没有在 README 中声明标准开源许可；README 仅说明原站来源与作者。因此动作文字和白模图不能按本项目 MIT 代码许可再分发，已保留原作者署名并在页面与数据中写明，再分发前应取得原作者授权。

## 合并方式

不是把 Skill 作为独立页面生硬复制，而是融入作品库的工作流：

1. **完整 Skill 归档**：`skills/ai-portrait-pose/` 保存 `SKILL.md`、`README.md`、`references/1..8.md`、`scripts/pose.py`、`assets/` 与 `examples/`，Agent 或命令行用户仍可按原方式使用。
2. **结构化数据**：`scripts/import_portrait_pose_skill.py` 解析 8 份 references 与 SKILL.md，生成 `data/portrait-poses-zh.json`（72 条动作、8 组、24 个标签 + 方法摘要），并把白模图归档到 `img/portrait-pose/tiles/`、九宫格组图归档到 `img/portrait-pose/sheets/`。
3. **新页面 `#/portrait-poses`**：侧栏「工作台 → 写真动作 Skill」入口：
   - 按 8 组浏览，查看白模图、动作文字与关键提醒；
   - 搜索编号/名字/动作文字/标签；组别切换 + 用途标签筛选；
   - 展开「拆动作方法」面板：写法原则、拆图五步、核对清单；
   - 单条复制动作文字（不含关键提醒）或大图 Dialog 查看；
   - 选入宫格（最多 9 个）：按 `pose.py grid` 的规则生成 2×2 / 3×2 / 3×3 宫格提示词并一键复制；
   - 「用作姿势参考」：转换为 `PoseItem` 并写入全局配方 `recipe.pose`，跳转 `/studio`，合成台显示「白模 · 名称 · 正面」并作为人物姿势参考图使用。
4. **构建与部署**：`scripts/build.sh` 的 `APP_DATA` 已加入新数据文件；`img/` 随现有静态资源一并部署。`src/api/portraitPoses.ts` 用 `import.meta.env.BASE_URL` 拼数据地址，同时兼容根路径与 `/pose/` 子路径。

## 新增/修改文件

| 文件 | 说明 |
|---|---|
| `skills/ai-portrait-pose/` | 来源 Skill 的完整归档（不含 zip 重复包） |
| `scripts/import_portrait_pose_skill.py` | 解析 references/SKILL.md → JSON，归档图片；可重复执行 |
| `data/portrait-poses-zh.json` | 前端读取的结构化动作数据 |
| `img/portrait-pose/tiles/*.jpg` | 72 张白模动作图 |
| `img/portrait-pose/sheets/*.jpg` | 8 张九宫格组图 |
| `src/types/portraitPose.ts` | 类型定义 |
| `src/api/portraitPoses.ts` | TanStack Query 数据查询 |
| `src/routes/portrait-poses.tsx` | 新页面 |
| `src/components/layout/nav.ts` | 侧栏入口 |
| `src/routeTree.gen.ts` | 路由生成文件 |
| `scripts/build.sh` | 发布数据清单加入新 JSON |

## 验证

- `pnpm build`（`tsc -b && vite build`）通过。
- 本地 `/portrait-poses`：首屏 80 张图片（72 张白模 + 8 张组图）、0 broken、无控制台异常。
- 选入 4 个动作 → 复制得到「四宫格，2 行 2 列，…」完整提示词。
- 点击 `#抱臂` 标签后剩余 3 张卡片；重置后恢复。
- 展开「拆动作方法」：写法原则 / 拆图五步 / 核对清单均显示。
- 点击「用作姿势参考」后跳转 `/studio`，姿势参考显示「白模 · 抱臂，腿交叉 · 正面」，配方计数 1/3。
