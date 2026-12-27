#!/usr/bin/env node
/**
 * WebDesign Studio MCP Server（stdio newline-delimited JSON-RPC）。
 * 为 Agent 提供：
 * 1. 站点 SEO / GEO 确定性体检与 CMS 三层字段契约校验；
 * 2. 直通 Deploy 本机桥的环境上下文查询、`seed/` 数据及媒体一键灌入 CMS、以及 Cloudflare 边缘部署服务。
 */
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import {
  bootstrapSiteViaBridge,
  deployStandaloneSiteViaBridge,
  getBridgeContextSafe,
  injectSeedViaBridge,
} from './server/bridge-client.mjs';
import {
  attachDeployCacheFields,
  ensureCacheRulesAfterDeploy,
} from './server/cf-html-cache.mjs';
import { readFileSync } from 'node:fs';
import {
  auditSiteSeoGeo,
  buildSiteForProduction,
  extractCollectionsFromContractTs,
  getSiteDetail,
  inspectSiteCmsContract,
  persistCollectionsContract,
  reconcileCollectionsWithSeed,
  setSiteDataSource,
  switchSiteContentMode,
} from './server/site-manager.mjs';
import {
  auditSiteCmsReadiness,
  auditSiteUiQualityWithRender,
  buildUiCraftReport,
  inspectReferenceSite,
} from './server/design-audit.mjs';
import { dealOpenPhotos, searchOpenPhotos } from './server/photo-library.mjs';

const SERVER_NAME = 'cizhenyu-webdesign';
const SERVER_VERSION = '0.2.0';
const SUPPORTED_PROTOCOLS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];

const TOOLS = [
  {
    name: 'webdesign_audit_seo_geo',
    description:
      '对指定 Astro 站点运行确定性 SEO / GEO / 48h 边缘缓存合规自检（唯一 H1、SeoHead、llms.txt、GeoAnswer 覆盖率与 seed/company_info.json 摘要完备度）。',
    inputSchema: {
      type: 'object',
      properties: {
        siteKey: { type: 'string', description: '站点标识（即 sites/<siteKey> 目录名）' },
      },
      required: ['siteKey'],
    },
  },
  {
    name: 'webdesign_audit_ui_quality',
    description:
      '对指定 Astro 站点运行商业级 UI/UX 审美体检（Floor/Reflex/Finish）：版式、色板、字体、动效、裂图、AI 廉价样式等。Floor 失败则 allPassed=false。可选 includeCraft=true 返回 craftReport，includeRender=true 时对本地预览执行真浏览器像素与首屏折叠线体检。',
    inputSchema: {
      type: 'object',
      properties: {
        siteKey: { type: 'string', description: '站点标识（即 sites/<siteKey> 目录名）' },
        includeCraft: {
          type: 'boolean',
          description: '为 true 时额外返回 craftReport（Reflex/Finish 改进建议）',
        },
        includeRender: {
          type: 'boolean',
          description: '为 true 时尝试对运行中的预览 URL 执行真浏览器（1280×800 & 390×844）渲染门禁',
        },
        previewUrl: {
          type: 'string',
          description: '可选：覆盖待测预览地址；留空时自动读取当前站点的运行预览 URL',
        },
      },
      required: ['siteKey'],
    },
  },
  {
    name: 'webdesign_search_open_photos',
    description:
      '检索开源合规（Wikimedia）行业摄影。deal=true 时按行业发牌（photo deal）：返回 photos + creditsLine，首轮构建应接受该 deal。署名进页脚或 WdVisualSlot credit。',
    inputSchema: {
      type: 'object',
      properties: {
        industryId: { type: 'string', description: '可选：行业 ID（如 industrial-machinery、medical-lifescience）' },
        siteType: { type: 'string', description: '可选：站点类型（b2b / landing / blog / news / affiliate 等）' },
        query: { type: 'string', description: '可选：英文或中文关键词（如 cnc, solar, interior, lab）' },
        limit: { type: 'number', description: '返回数量上限（默认 4，最大 10）' },
        deal: { type: 'boolean', description: '为 true 时返回 photo deal（photos + creditsLine + guidance）' },
        excludeIds: {
          type: 'array',
          items: { type: 'string' },
          description: '可选：排除已用照片 id，避免重复图',
        },
      },
    },
  },
  {
    name: 'webdesign_inspect_reference_site',
    description:
      '轻量抓取参考网站：导航/H1-H2/色值/字体，并返回 designBrief（建议主辅色、Hero 构图、章节节奏与可执行 actionablePrompt），供蓝图与 Skin 对齐。严禁照抄商标与版权资产。',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: '参考网站完整 URL（http:// 或 https:// 开头）' },
      },
      required: ['url'],
    },
  },
  {
    name: 'webdesign_validate_cms_contract',
    description:
      '校验站点 src/data/contracts/collections.contract.ts 中的集合与字段契约是否 100% 符合 cizhenyu_payload 三层字段规则（拦截保留字冲突、非法字段类型及命名空间错误）。',
    inputSchema: {
      type: 'object',
      properties: {
        siteKey: { type: 'string', description: '站点标识' },
      },
      required: ['siteKey'],
    },
  },
  {
    name: 'webdesign_audit_cms_readiness',
    description:
      '审计站点是否具备一键 CMS 注入条件：enabledModules ↔ collections.contract ↔ seed/*.json + seed.manifest 对齐、content_block 接线、首页无高密度硬编码营销文案。首轮构建完成前必须通过。',
    inputSchema: {
      type: 'object',
      properties: {
        siteKey: { type: 'string', description: '站点标识（即 sites/<siteKey> 目录名）' },
      },
      required: ['siteKey'],
    },
  },
  {
    name: 'deploy_get_context',
    description:
      '查询当前 Deploy 桌面底座的连接状态：包括活跃 CMS 地址与登录态、活跃 CRM 地址与登录态、Cloudflare 授权态及可用域名 Zone 列表。',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'webdesign_set_content_mode',
    description:
      '切换站点内容模式：local（mock，读写 seed）或 live（cms 直连线上）。写目标跟随模式；默认不双写。切 live ≠ 部署上线；deploy_publish_site 仅用户明示上线时用。直连需已登录 CMS。',
    inputSchema: {
      type: 'object',
      properties: {
        siteKey: { type: 'string', description: '站点标识（即 sites/<siteKey> 目录名）' },
        mode: {
          type: 'string',
          enum: ['local', 'live', 'mock', 'cms'],
          description: 'local/mock=本地 seed；live/cms=直连线上 CMS',
        },
        restartPreview: {
          type: 'boolean',
          description: '可选：预览运行中是否按新环境重启（默认 true）',
        },
      },
      required: ['siteKey', 'mode'],
    },
  },
  {
    name: 'deploy_inject_seed',
    description:
      '将 seed/ 多语种 JSON 与 media 注入 CMS（需 confirm=true）。仅在用户明确要求上线/灌库，或 deploy_publish_site 流程内使用；蓝图首建与日常本地改稿禁止调用。',
    inputSchema: {
      type: 'object',
      properties: {
        siteKey: { type: 'string', description: '站点标识（即 sites/<siteKey> 目录名）' },
        cmsOrigin: {
          type: 'string',
          description: '可选：目标 CMS 地址；留空则自动使用 Deploy 当前已登录的活跃 CMS',
        },
        skipExisting: {
          type: 'boolean',
          description: '可选：true 仅补写缺失语种，false（默认）按 languageGroupKey 全量更新写入',
        },
        locales: {
          type: 'array',
          items: { type: 'string' },
          description: '可选：仅注入指定的语种数组；留空则按条目内实际语种全量写入',
        },
        confirm: {
          type: 'boolean',
          description: '写操作安全门禁：必须确认后显式传 true',
        },
      },
      required: ['siteKey', 'confirm'],
    },
  },
  {
    name: 'deploy_publish_site',
    description:
      '部署到 Cloudflare（static→pages / cms→workers；forum/qa 仍 workers）。static 也是线上。仅当用户明确要求上线/部署/发布或 Studio「交付与上线」交接后调用；蓝图首建与日常本地构建禁止调用（需 confirm=true）。',
    inputSchema: {
      type: 'object',
      properties: {
        siteKey: { type: 'string', description: '站点标识（即 sites/<siteKey> 目录名）' },
        domain: {
          type: 'string',
          description: '可选：自定义生产域名（如 www.example.com）；留空则分配默认 *.workers.dev / *.pages.dev',
        },
        projectName: {
          type: 'string',
          description: '可选：Cloudflare 项目名；留空默认为 site-<siteKey>',
        },
        cmsOrigin: {
          type: 'string',
          description: '可选：关联的 CMS 地址；留空自动读取 Deploy 当前活跃 CMS',
        },
        publishMode: {
          type: 'string',
          enum: ['static', 'cms'],
          description: 'static=按 seed 烤产物（展示站 pages；forum/qa 仍 workers）；cms=建表灌 seed + workers SSR（边缘缓存+revalidate）',
        },
        deployMode: {
          type: 'string',
          enum: ['create', 'update'],
          description: 'create=新建可改配置；update=更新沿用配置，CMS 数据只增不覆盖',
        },
        clearRebuild: {
          type: 'boolean',
          description: '仅 CMS 新建：true=清空本站 ns 后重建；false=覆盖写入（默认）',
        },
        skipExisting: {
          type: 'boolean',
          description: 'CMS seed：true 跳过已有行；update 模式默认 true',
        },
        confirm: {
          type: 'boolean',
          description: '线上部署门禁：经用户确认后显式传 true',
        },
      },
      required: ['siteKey', 'confirm'],
    },
  },
];

function send(msg) {
  process.stdout.write(`${JSON.stringify(msg)}\n`);
}

async function callTool(name, args) {
  switch (name) {
    case 'webdesign_audit_seo_geo': {
      const ctx = await getBridgeContextSafe();
      return auditSiteSeoGeo(args.siteKey, ctx?.sitesDir || '');
    }
    case 'webdesign_audit_ui_quality': {
      const ctx = await getBridgeContextSafe();
      const detail = getSiteDetail(args.siteKey, ctx?.sitesDir || '');
      const fallbackUrl = detail.preview?.url
        ? `${detail.preview.url.replace(/\/$/, '')}/${detail.defaultLocale || 'en-US'}/`
        : '';
      const uiQuality = await auditSiteUiQualityWithRender(detail.path, detail.siteKey, {
        includeRender: args.includeRender === true,
        previewUrl: String(args.previewUrl || fallbackUrl).trim(),
      });
      if (args.includeCraft === true) {
        return { ...uiQuality, craftReport: buildUiCraftReport(uiQuality) };
      }
      return uiQuality;
    }
    case 'webdesign_search_open_photos': {
      const opts = {
        industryId: args.industryId || '',
        siteType: args.siteType || 'b2b',
        query: args.query || '',
        limit: Math.min(10, Math.max(1, Number(args.limit || 4))),
        excludeIds: Array.isArray(args.excludeIds) ? args.excludeIds : [],
      };
      if (args.deal === true) {
        const dealt = dealOpenPhotos(opts);
        return { ok: true, ...dealt };
      }
      return { ok: true, photos: searchOpenPhotos(opts) };
    }
    case 'webdesign_inspect_reference_site': {
      return inspectReferenceSite(args.url);
    }
    case 'webdesign_validate_cms_contract': {
      const ctx = await getBridgeContextSafe();
      return inspectSiteCmsContract(args.siteKey, ctx?.sitesDir || '');
    }
    case 'webdesign_audit_cms_readiness': {
      const ctx = await getBridgeContextSafe();
      const detail = getSiteDetail(args.siteKey, ctx?.sitesDir || '');
      return auditSiteCmsReadiness(detail.path, detail.siteKey);
    }
    case 'deploy_get_context': {
      const ctx = await getBridgeContextSafe();
      return ctx;
    }
    case 'webdesign_set_content_mode': {
      const ctx = await getBridgeContextSafe();
      return switchSiteContentMode(args.siteKey, args.mode, ctx?.sitesDir || '', {
        restartPreview: args.restartPreview !== false,
      });
    }
    case 'deploy_inject_seed': {
      if (args.confirm !== true) {
        throw new Error('安全门禁拦截：执行 deploy_inject_seed 前请向用户确认并传 confirm=true');
      }
      const ctx = await getBridgeContextSafe();
      const detail = getSiteDetail(args.siteKey, ctx?.sitesDir || '');
      const cmsOrigin = String(args.cmsOrigin || ctx?.cms?.origin || '').trim();
      const reconciled = reconcileCollectionsWithSeed(
        detail.path,
        extractCollectionsFromContractTs(detail.path),
      );
      let bootstrapMissing = null;
      if (reconciled.added.length) {
        persistCollectionsContract(detail.path, reconciled.collections);
        if (cmsOrigin) {
          bootstrapMissing = await bootstrapSiteViaBridge({
            siteKey: detail.namespace,
            displayName: detail.displayName,
            cmsOrigin,
            siteOrigin: '',
            skipExisting: true,
            clearRebuild: false,
            locales: detail.locales || [],
            defaultLocale: detail.defaultLocale || '',
            collections: reconciled.collections,
          });
        }
      }
      const result = await injectSeedViaBridge({
        siteKey: detail.namespace,
        seedDir: join(detail.path, 'seed'),
        cmsOrigin,
        skipExisting: Boolean(args.skipExisting),
        locales: Array.isArray(args.locales) ? args.locales : undefined,
      });
      const site = setSiteDataSource(args.siteKey, 'cms', ctx?.sitesDir || '');
      return { ok: true, result, site, reconciledCollections: reconciled.added, bootstrapMissing };
    }
    case 'deploy_publish_site': {
      if (args.confirm !== true) {
        throw new Error('安全门禁拦截：执行 deploy_publish_site 前请向用户确认并传 confirm=true');
      }
      const ctx = await getBridgeContextSafe();
      const sitesDir = ctx?.sitesDir || '';
      let detail = getSiteDetail(args.siteKey, sitesDir);
      const cmsOrigin = String(args.cmsOrigin || ctx?.cms?.origin || '').trim();
      const publishMode =
        String(args.publishMode || '').trim() === 'static'
          ? 'static'
          : String(args.publishMode || '').trim() === 'cms' || cmsOrigin
            ? 'cms'
            : 'static';
      const deployMode =
        String(args.deployMode || args.mode || '').trim() === 'update' ? 'update' : 'create';
      const clearRebuild =
        publishMode === 'cms' && deployMode === 'create' && Boolean(args.clearRebuild);
      const skipExistingSeed =
        publishMode === 'cms' &&
        (deployMode === 'update' || args.skipExisting === true);
      let cmsBootstrap = null;
      let cmsSeedInject = null;
      if (publishMode === 'cms') {
        if (!cmsOrigin) {
          throw new Error('CMS 部署需要已登录的 CMS 地址，请先在 Deploy 完成 CMS 登录');
        }
        const reconciled = reconcileCollectionsWithSeed(
          detail.path,
          extractCollectionsFromContractTs(detail.path),
        );
        const collections = reconciled.collections;
        if (!collections.length) {
          throw new Error('未找到 collections.contract.ts 或契约为空，请先完成蓝图生成');
        }
        if (reconciled.added.length) {
          persistCollectionsContract(detail.path, collections);
        }
        cmsBootstrap = await bootstrapSiteViaBridge({
          siteKey: detail.namespace,
          displayName: detail.displayName,
          cmsOrigin,
          siteOrigin: args.domain ? `https://${String(args.domain).trim()}` : '',
          skipExisting: deployMode === 'update',
          clearRebuild,
          locales: detail.locales || [],
          defaultLocale: detail.defaultLocale || '',
          collections,
        });
        cmsSeedInject = await injectSeedViaBridge({
          siteKey: detail.namespace,
          seedDir: join(detail.path, 'seed'),
          cmsOrigin,
          skipExisting: skipExistingSeed,
          locales: Array.isArray(args.locales) ? args.locales : undefined,
        });
        detail = setSiteDataSource(args.siteKey, 'cms', sitesDir);
      }
      const { resolveDefaultDeployTarget } = await import('./server/site-types.mjs');
      const deployTarget = resolveDefaultDeployTarget(
        detail.siteType || '',
        args.deployTarget || detail.deployTarget || '',
        publishMode,
      );
      const built = await buildSiteForProduction(args.siteKey, sitesDir, {
        publishMode,
        cmsOrigin: publishMode === 'cms' ? cmsOrigin : '',
        deployTarget,
      });
      const deployTargetFinal = built.deployTarget || deployTarget;
      let ttlSeconds;
      try {
        const cfg = JSON.parse(
          readFileSync(join(detail.path, 'src', 'data', 'site.config.json'), 'utf8'),
        );
        ttlSeconds = Number(cfg?.cache?.revalidateSeconds) || undefined;
      } catch {
        ttlSeconds = undefined;
      }
      const domain = String(args.domain || '').trim();
      const cachePayload = attachDeployCacheFields(
        {
          siteKey: detail.namespace,
          displayName: detail.displayName,
          distDir: built.distDir,
          domain,
          projectName: String(args.projectName || '').trim(),
          deployTarget: deployTargetFinal,
          cmsOrigin,
          overwriteDomainBindings: deployMode !== 'update',
          syncCmsFrontendSite:
            publishMode === 'cms' &&
            Boolean(cmsOrigin) &&
            deployTargetFinal === 'workers_static_assets',
          ensureFrontendSiteOrigin:
            Boolean(cmsOrigin) &&
            (Boolean(detail.enableMemberAuthWidget) ||
              Boolean(args.enableMemberAuthWidget) ||
              publishMode === 'cms'),
        },
        {
          siteDir: detail.path,
          siteKey: detail.namespace || detail.siteKey,
          ttlSeconds,
        },
      );
      const deployed = await deployStandaloneSiteViaBridge(cachePayload);
      let cacheRules = null;
      try {
        cacheRules = await ensureCacheRulesAfterDeploy({
          domain,
          hostnames: Array.isArray(args.hostnames) ? args.hostnames : [],
          ttlSeconds: cachePayload.htmlCacheTtlSeconds,
        });
      } catch (err) {
        cacheRules = {
          ok: false,
          detail: err instanceof Error ? err.message : String(err),
        };
      }
      return {
        ok: true,
        publishMode,
        deployMode,
        clearRebuild,
        build: built,
        deploy: deployed,
        cache: {
          htmlCacheEpoch: cachePayload.htmlCacheEpoch,
          ensureHtmlCacheRules: true,
          cacheRules,
        },
        cmsBootstrap,
        cmsSeedInject,
        site: detail,
      };
    }
    default:
      throw new Error(`未知工具: ${name}`);
  }
}

const rl = createInterface({ input: process.stdin, terminal: false });

rl.on('line', (line) => {
  const raw = line.trim();
  if (!raw) return;
  let req;
  try {
    req = JSON.parse(raw);
  } catch (err) {
    send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: String(err) } });
    return;
  }

  const { id, method, params = {} } = req;
  if (
    method === 'notifications/initialized' ||
    method === 'initialized' ||
    method === 'notifications/cancelled'
  ) {
    return;
  }
  if (method === 'initialize') {
    const requested = params.protocolVersion;
    const protocolVersion = SUPPORTED_PROTOCOLS.includes(requested) ? requested : '2025-06-18';
    send({
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: SERVER_NAME, version: SERVER_VERSION },
        instructions:
          'WebDesign & Deploy Bridge MCP. Audits: webdesign_audit_* / webdesign_validate_cms_contract. deploy_inject_seed and deploy_publish_site are production actions (static Pages included) — call only when the user explicitly asks to publish/go live or Studio publish-wizard handoff; never after blueprint-only local builds.',
      },
    });
    return;
  }
  if (method === 'ping') {
    send({ jsonrpc: '2.0', id, result: {} });
    return;
  }
  if (method === 'tools/list') {
    send({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
    return;
  }
  if (method === 'resources/list') {
    send({ jsonrpc: '2.0', id, result: { resources: [] } });
    return;
  }
  if (method === 'tools/call') {
    callTool(String(params.name || ''), params.arguments || {})
      .then((data) => {
        send({
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
            isError: false,
          },
        });
      })
      .catch((err) => {
        send({
          jsonrpc: '2.0',
          id,
          result: {
            content: [
              {
                type: 'text',
                text: JSON.stringify({ error: err instanceof Error ? err.message : String(err) }),
              },
            ],
            isError: true,
          },
        });
      });
    return;
  }

  if (id !== undefined && id !== null) {
    send({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } });
  }
});
