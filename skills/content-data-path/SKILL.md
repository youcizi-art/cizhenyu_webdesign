---
name: content-data-path
description: 业务数据唯一落点（seed/CMS）与 Skin 接线规范。改文案、产品、文章、FAQ、集合字段、导航或首页叙事时必读；与 light/full pipeline 正交——轻量改数据也必须进 seed/CMS，禁止写入 HTML。
---

# 内容数据路径（Content data path）

## 0. 与 Pipeline 正交（先读）

| 概念 | 管什么 |
| --- | --- |
| **本规范** | 业务数据写到哪、页面怎么读 |
| **light / full** | 本回合改多广、是否跑全套交付门禁 |

- light **不豁免**本规范：改一句 slogan / 一条产品名，仍写入 `seed/**`（本地）或 CMS（直连）。
- full **不替代**本规范：门禁再全，也不许把正文贴进 `.astro` 交差。

## 1. 唯一路径

```
业务数据 → seed/**（mock）或 CMS（cms）
        → site-loader（cmsFetchData）
        → pages / components 只绑字段
```

- `seed/**` = 可 inject 快照，**不是**第二套公开 API。
- **禁止**：页面 `import` seed JSON；页面内营销数组当真源；为静态另造直读文件路径。

## 2. Content vs Skin

| 层 | 放哪里 | 可否硬编码 |
| --- | --- | --- |
| Content | `seed/*.json` / CMS；首页叙事优先 `content_block` | **禁止**大段业务/营销文案进 `.astro`/TSX |
| Skin | `src/pages`、`components`、`styles` | 结构、节奏、token、短 UI chrome（如「提交」） |

## 3. 按任务怎么改

### 3.1 改文案 / 实体数据

1. 确认内容模式：`mock` → 只改 `seed/**`；`cms` → 只改 CMS（默认禁止双写）。
2. 找到对应集合文件（如 `seed/article.json`、`seed/content_block.json`、`seed/nav_menu_item.json`）。
3. 改各 locale 字段；字段名必须已在 `collections.contract.ts`。
4. 页面若尚未接线：在 loader map 字段，再在 Astro 使用 loader 返回值——**不要**把新文案写进页面字面量。

### 3.2 改模型字段 / 加集合

一体改齐，缺一不可：

1. `src/data/contracts/collections.contract.ts`
2. `site.config.json` → `enabledModules`
3. `seed/{logical}.json` + `seed.manifest.json`
4. `site-loader.ts` 映射
5. 需要时：路由 / sitemap / `revalidate-map` 前缀

然后 `webdesign_validate_cms_contract`。禁止只在组件 props 发明字段。

### 3.3 改首页章节叙事

- 启用 `content_block` 时：改 `seed/content_block.json` 的 `block_key`（如 hero/cta），首页 `loadContentBlocks()`。
- **禁止**为省事在首页硬编码段落，或关掉 `content_block` 逃避接线。

### 3.4 用户粘贴长文案

默认动作：**写入 seed/CMS** → 接线。禁止「先贴进 HTML 再以后迁移」。

## 4. 禁止清单

- 大段营销 / 双语三元式长串写在 pages 或 components
- `import … from '../../seed/…'` 或 `fetch('/seed/…')` 作主读路径
- 未改 contract 就在页面使用新字段名
- 用 light「改完即停」当借口跳过 seed/CMS 写入

## 5. 完成前自检（任何 pipeline）

- [ ] 本回合新增/修改的业务句出现在 seed 或 CMS，而不是只在 HTML
- [ ] modules ↔ contract ↔ seed(+manifest) 仍对齐
- [ ] 读数仍只经 `cmsFetchData` / site-loader
- [ ] 能指出：哪些文件是 Content，哪些是 Skin

`webdesign_audit_cms_readiness`：full / 上线前必跑；light 不强制，但**不能**用「没跑审计」掩盖数据写进了页面。
