# Cizhenyu WebDesign Studio (`webdesign`)

Manus.im 风格的 Astro v7 B2B 独立站可视化构建与实时预览工作台（Deploy `workbench` + `mcp` 协议工具）。

## 核心特性

1. **双项目隔离 (`sites/` 专职建站)**：Deploy 外层通用顶栏管理 CMS/CRM/Cloudflare 鉴权，WebDesign 子顶栏专注 `{workRoot}/sites/<siteKey>` 的切换与弹窗新建（仅需站点标识与可选名称），与 `{workRoot}/object/` 业务运营项目彻底解耦。
2. **B2B 全量 19 集合蓝图装配**：内置对齐 `cizhenyu_payload` 的全量 19 个标准 B2B 集合与 6 大行业默认勾选预设；站点基本信息除「站点主题」外均选填，支持品牌色板、Logo 上传与 6 套视觉参考模板卡片。
3. **确定性编译 + 动态 Skill 注入**：提交构建前自动确定性生成 `collections.contract.ts`、`site.config.json` 与站点专属 `.agents/skills/site-build-blueprint/SKILL.md`，消除模型编造非法字段与三层字段冲突。
4. **无头 Agent 内核直驱 + 实时分屏预览**：通过 Deploy 能力桥无头调用内置 `dsh_agent`（HTTP RPC）或 `opencode_agent`（CLI JSON 流），将思考过程、文件读写与 SEO/GEO 体检实时推送到左栏思维链，右栏联动 Astro Dev Server 热更新预览，全程不弹出原生 Agent 窗口（保留高级菜单按需外开）。

## 常用命令

```bash
# 重新构建前端界面（修改 ui/ 后执行，输出至 public/）
npm run ui:build

# 本地常驻服务管理
node manage.mjs start
node manage.mjs status
node manage.mjs stop
```
