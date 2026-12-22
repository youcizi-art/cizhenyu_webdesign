import { useEffect, useRef, useState } from 'react';
import { Modal } from 'antd';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  FolderPlus,
  Loader2,
  MessageSquare,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  B2bIndustryPreset,
  BootstrapResponse,
  ObjectProjectSummary,
  SiteBlueprint,
  SiteModuleItem,
  SiteProject,
  SiteTypeSpec,
} from '../../types/studio';
import {
  type SetupWizardMode,
  type SiteSetupDraft,
} from '../../lib/setupDraft';
import { ModuleSelectorCard } from '../blueprint/ModuleSelectorCard';
import { StepBrandAndOps } from '../blueprint/StepBrandAndOps';
import { StepVisualAndRefs } from '../blueprint/StepVisualAndRefs';

export type { SetupWizardMode, SiteSetupDraft };
export { draftFromSiteBlueprint, emptySetupDraft } from '../../lib/setupDraft';

const STEPS = [
  { id: 'identity', index: '01', title: '站点身份', subtitle: '标识与显示名称' },
  { id: 'topic', index: '02', title: '网站描述', subtitle: '一句话定位' },
  {
    id: 'type',
    index: '03',
    title: '站点类型',
    subtitle: '选择结构与行业；可选拉取模板，或先继续完善蓝图',
  },
  { id: 'visual', index: '04', title: '视觉与参考', subtitle: '配色、Logo、模板' },
  { id: 'modules', index: '05', title: '栏目与模块', subtitle: '功能集合微调' },
  { id: 'brand-ops', index: '06', title: '资料与运营', subtitle: '联系方式、语种与 CRM' },
] as const;

type StepIndex = 0 | 1 | 2 | 3 | 4 | 5;

export interface SiteSetupWizardProps {
  mode: SetupWizardMode;
  site: SiteProject | null;
  draft: SiteSetupDraft;
  onChangeDraft: (patch: Partial<SiteSetupDraft>) => void;
  blueprint: SiteBlueprint | null;
  catalog: BootstrapResponse['catalog'];
  availableModules: SiteModuleItem[];
  currentSiteType: SiteTypeSpec | null;
  currentIndustry: B2bIndustryPreset | null;
  objectProjects: ObjectProjectSummary[];
  /** 已有站点标识（新建时用于查重；与当前草稿冲突则禁止下一步） */
  existingSiteKeys?: string[];
  crmLoggedIn: boolean;
  uploadingLogo: boolean;
  uploadingMaterial?: boolean;
  creating: boolean;
  generating: boolean;
  ensuringSite: boolean;
  onSelectSiteType: (spec: SiteTypeSpec) => void;
  onSelectIndustry: (industry: B2bIndustryPreset) => void;
  onToggleModule: (moduleId: string) => void;
  onChangeBlueprint: (patch: Partial<SiteBlueprint>) => void;
  onUploadLogo: (file: File) => Promise<void>;
  onClearLogo: () => Promise<void>;
  onUploadMaterial?: (file: File) => Promise<void>;
  onRemoveMaterial?: (id: string) => Promise<void>;
  /** 二次确认后：创建站点并拉取对应类型模板 */
  onEnsureSiteCreated: () => Promise<boolean>;
  /** 未拉取模板时，准备本地临时蓝图以便继续 4–6 步 */
  onEnsureProvisionalBlueprint: () => boolean | null;
  /** 模板已拉取后：生成蓝图并打开进入 Agent 确认窗 */
  onGenerateBlueprint: () => Promise<void>;
  onClose: () => void;
  initialStep?: number;
}

/**
 * 统一建站向导（6 步）。
 * 第 3 步：主按钮继续蓝图（不强制创建）；次按钮二次确认后拉取模板。
 * 进入 Agent：仅在模板已拉取后（第 3 步拉取后，或完成步骤后生成蓝图）。
 */
export function SiteSetupWizard({
  mode,
  site,
  draft,
  onChangeDraft,
  blueprint,
  catalog,
  availableModules,
  currentSiteType,
  currentIndustry,
  objectProjects,
  existingSiteKeys = [],
  crmLoggedIn,
  uploadingLogo,
  uploadingMaterial = false,
  creating,
  generating,
  ensuringSite,
  onSelectSiteType,
  onSelectIndustry,
  onToggleModule,
  onChangeBlueprint,
  onUploadLogo,
  onClearLogo,
  onUploadMaterial,
  onRemoveMaterial,
  onEnsureSiteCreated,
  onEnsureProvisionalBlueprint,
  onGenerateBlueprint,
  onClose,
  initialStep = 0,
}: SiteSetupWizardProps) {
  const [step, setStep] = useState<StepIndex>(
    Math.max(0, Math.min(5, initialStep)) as StepIndex,
  );
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const busy = creating || generating || ensuringSite;
  const templatePulled = Boolean(site);
  const isUpdateBuild = Boolean(site?.hasBuiltOnce || blueprint?.hasBuiltOnce);

  useEffect(() => {
    setStep(Math.max(0, Math.min(5, initialStep)) as StepIndex);
  }, [initialStep, mode, site?.siteKey]);

  const cleanedKey = draft.siteKey.trim().toLowerCase();
  const keyLooksValid = /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(cleanedKey);
  const existingKeySet = new Set(
    (existingSiteKeys || []).map((k) => String(k || '').trim().toLowerCase()).filter(Boolean),
  );
  const keyAlreadyTaken =
    mode === 'create' && Boolean(cleanedKey) && existingKeySet.has(cleanedKey);
  const canPassIdentity =
    mode === 'configure' ? true : Boolean(cleanedKey && keyLooksValid && !keyAlreadyTaken);
  const canPassTopic = Boolean(draft.topic.trim());
  const canPassType = Boolean(draft.siteType);

  const showIndustry = Boolean(
    (currentSiteType || catalog.siteTypes.find((t) => t.id === draft.siteType))
      ?.supportsIndustryPresets,
  );

  const selectedTemplate = catalog.templates.find((t) => t.id === blueprint?.templateId);
  const presetLabel =
    draft.siteType === 'b2b'
      ? currentIndustry?.name || 'B2B 默认'
      : currentSiteType?.name || '默认推荐';

  const canJumpTo = (i: number) => {
    if (i <= step) return true;
    if (i === 1) return canPassIdentity;
    if (i === 2) return canPassIdentity && canPassTopic;
    if (i >= 3) return canPassIdentity && canPassTopic && canPassType;
    return false;
  };

  const goStep = (next: number) => {
    const clamped = Math.max(0, Math.min(5, next)) as StepIndex;
    window.setTimeout(() => {
      setStep(clamped);
      scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    }, 0);
  };

  /** 主按钮：继续完善蓝图，不强制创建站点 */
  const advanceFromTypeWithoutCreate = () => {
    if (!canPassIdentity || !canPassTopic || !canPassType || busy) return;
    if (!templatePulled) {
      onEnsureProvisionalBlueprint();
    }
    goStep(3);
  };

  const confirmPullTemplate = () => {
    if (!canPassIdentity || !canPassTopic || !canPassType || busy || templatePulled) return;
    const typeName = currentSiteType?.name || draft.siteType;
    const tplDir = currentSiteType?.templateDir || draft.siteType;
    Modal.confirm({
      title: '确认创建站点并拉取模板？',
      content: (
        <div className="space-y-2 text-sm text-zinc-600">
          <p>
            将为「{cleanedKey || draft.siteKey}」拉取「{typeName}」独立模板（{tplDir}
            ），并写入本地 sites 工程。
          </p>
          <p className="font-medium text-amber-800">
            确认后站点类型不可再更换。若需其它类型，请新建站点。
          </p>
        </div>
      ),
      okText: '确认拉取模板',
      cancelText: '再想想',
      centered: true,
      onOk: async () => {
        const ok = await onEnsureSiteCreated();
        if (!ok) throw new Error('创建站点失败');
      },
    });
  };

  const confirmGenerateAndEnterAgent = () => {
    if (!canPassTopic || busy) return;

    if (!templatePulled) {
      const typeName = currentSiteType?.name || draft.siteType;
      Modal.confirm({
        title: '生成蓝图前需先拉取模板',
        content: (
          <div className="space-y-2 text-sm text-zinc-600">
            <p>
              进入 Agent 构建前必须先创建站点并拉取「{typeName}」模板。确认后将拉取模板、生成蓝图，再进入构建确认。
            </p>
            <p className="font-medium text-amber-800">拉取后站点类型将锁定，无法再更换。</p>
          </div>
        ),
        okText: '拉取模板并生成蓝图',
        cancelText: '取消',
        centered: true,
        onOk: async () => {
          await onGenerateBlueprint();
        },
      });
      return;
    }

    void onGenerateBlueprint();
  };

  const handlePrimaryNext = () => {
    if (step === 0 && !canPassIdentity) return;
    if (step === 1 && !canPassTopic) return;
    if (step === 2) {
      advanceFromTypeWithoutCreate();
      return;
    }
    if (step < 5) {
      if (!blueprint && !templatePulled) onEnsureProvisionalBlueprint();
      goStep(step + 1);
    }
  };

  const meta = STEPS[step];
  const titlePrefix = mode === 'create' ? '新建站点' : `完善「${site?.displayName || draft.siteKey}」`;

  const siteTypes = catalog.siteTypes;
  const industries = catalog.industries;

  const handleSelectType = (spec: SiteTypeSpec) => {
    if (templatePulled) return;
    onChangeDraft({
      siteType: spec.id,
      industryId: spec.supportsIndustryPresets ? draft.industryId : '',
      customIndustryName: spec.supportsIndustryPresets ? draft.customIndustryName : '',
    });
    onSelectSiteType(spec);
  };

  return (
    <div className="wd-wizard-enter relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[#f3f1ec]">
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-24 top-0 h-[420px] w-[420px] rounded-full bg-[#d9e2d0]/40 blur-3xl" />
        <div className="absolute -right-16 bottom-0 h-[380px] w-[380px] rounded-full bg-[#cfd8e6]/50 blur-3xl" />
        <div
          className="absolute inset-0 opacity-[0.35]"
          style={{
            backgroundImage:
              'radial-gradient(rgba(24,24,27,0.06) 0.8px, transparent 0.8px)',
            backgroundSize: '18px 18px',
          }}
        />
      </div>

      <header className="relative z-10 flex shrink-0 items-center justify-between px-6 py-5 sm:px-10">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
            磁帧鱼 · WebDesign
          </p>
          <h1 className="mt-1 truncate text-lg font-semibold tracking-tight text-zinc-900 sm:text-xl">
            {titlePrefix}
          </h1>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          aria-label="关闭向导"
          className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-300/80 bg-white/70 text-zinc-600 backdrop-blur transition hover:border-zinc-400 hover:text-zinc-900 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <X className="h-4 w-4" />
        </button>
      </header>

      <div className="relative z-10 mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col overflow-hidden px-6 pb-6 sm:px-10 sm:pb-8">
        <div className="grid min-h-0 flex-1 gap-8 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-14">
          <nav
            className="hidden min-h-0 lg:flex lg:flex-col lg:justify-center lg:gap-1.5 lg:overflow-y-auto"
            aria-label="建站步骤"
          >
            {STEPS.map((s, i) => {
              const active = i === step;
              const done = i < step;
              const jumpable = canJumpTo(i);
              return (
                <button
                  key={s.id}
                  type="button"
                  disabled={busy || (!jumpable && i > step)}
                  onClick={() => {
                    if (i < step || jumpable) {
                      if (i >= 3 && !blueprint && !templatePulled) onEnsureProvisionalBlueprint();
                      goStep(i);
                    }
                  }}
                  className={`flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left transition ${
                    active
                      ? 'cursor-pointer bg-zinc-900 text-white shadow-lg shadow-zinc-900/15'
                      : done
                        ? 'cursor-pointer text-zinc-800 hover:bg-white/70'
                        : jumpable
                          ? 'cursor-pointer text-zinc-500 hover:bg-white/50 hover:text-zinc-700'
                          : 'cursor-not-allowed text-zinc-400'
                  }`}
                >
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums tracking-wide ${
                      active
                        ? 'bg-white/15 text-white ring-1 ring-white/25'
                        : done
                          ? 'bg-zinc-900 text-white'
                          : 'bg-white/80 text-zinc-500 ring-1 ring-zinc-200'
                    }`}
                  >
                    {done && !active ? <Check className="h-3.5 w-3.5" strokeWidth={2.5} /> : s.index}
                  </span>
                  <span className="truncate text-sm font-medium">{s.title}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex min-h-0 flex-col">
            <div
              ref={scrollRef}
              key={step}
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1"
            >
              <div className="mb-6 flex items-center gap-2 lg:hidden">
                {STEPS.map((s, i) => (
                  <div
                    key={s.id}
                    className={`h-1 flex-1 rounded-full ${
                      i <= step ? 'bg-zinc-900' : 'bg-zinc-300/80'
                    }`}
                  />
                ))}
              </div>

              <p className="text-xs font-medium tracking-[0.16em] text-zinc-500">
                STEP {meta.index} / 06
              </p>
              <h2 className="mt-3 max-w-xl text-[clamp(1.5rem,2.8vw,2rem)] font-semibold leading-[1.15] tracking-tight text-zinc-900">
                {meta.title}
              </h2>
              <p className="mt-3 max-w-lg text-[15px] leading-relaxed text-zinc-600">
                {meta.subtitle}
              </p>

              <div className="mt-8 mb-2 rounded-[28px] border border-white/70 bg-white/80 p-6 shadow-[0_30px_80px_rgba(24,24,27,0.08)] backdrop-blur-md sm:p-8">
                {step === 0 && (
                  <div className="space-y-7">
                    <div>
                      <label htmlFor="wd-setup-key" className="mb-2.5 block text-sm font-medium text-zinc-800">
                        站点标识
                      </label>
                      <div className="flex overflow-hidden rounded-2xl border border-zinc-200 bg-[#fafaf8] focus-within:border-zinc-400 focus-within:bg-white focus-within:ring-4 focus-within:ring-zinc-900/5">
                        <span className="flex items-center border-r border-zinc-200 px-4 text-sm text-zinc-400">
                          sites/
                        </span>
                        <input
                          id="wd-setup-key"
                          autoFocus={mode === 'create'}
                          disabled={mode === 'configure' || Boolean(site)}
                          value={draft.siteKey}
                          onChange={(e) =>
                            onChangeDraft({
                              siteKey: e.target.value.toLowerCase().replace(/\s+/g, '-'),
                            })
                          }
                          placeholder="acme-dental"
                          className="min-w-0 flex-1 bg-transparent px-4 py-4 text-[17px] text-zinc-900 outline-none placeholder:text-zinc-400 disabled:cursor-not-allowed disabled:text-zinc-500"
                        />
                      </div>
                      <p className="mt-2.5 text-sm text-zinc-500">
                        仅小写字母、数字与连字符
                        {mode === 'configure' || site ? '（创建后不可更改）' : '。'}
                      </p>
                      {mode === 'create' && cleanedKey && !keyLooksValid ? (
                        <p className="mt-2 text-sm text-red-600">格式无效，例如 acme-dental</p>
                      ) : null}
                      {mode === 'create' && keyAlreadyTaken ? (
                        <p className="mt-2 text-sm text-red-600" role="alert">
                          站点标识「{cleanedKey}」已存在，请更换后再继续。
                        </p>
                      ) : null}
                    </div>
                    <div>
                      <label htmlFor="wd-setup-name" className="mb-2.5 block text-sm font-medium text-zinc-800">
                        显示名称
                        <span className="ml-2 font-normal text-zinc-400">选填</span>
                      </label>
                      <input
                        id="wd-setup-name"
                        value={draft.displayName}
                        onChange={(e) => onChangeDraft({ displayName: e.target.value })}
                        placeholder="例如：Acme Dental 精密牙科"
                        className="w-full rounded-2xl border border-zinc-200 bg-[#fafaf8] px-4 py-4 text-[17px] text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-zinc-400 focus:bg-white focus:ring-4 focus:ring-zinc-900/5"
                      />
                    </div>
                  </div>
                )}

                {step === 1 && (
                  <div>
                    <label htmlFor="wd-setup-topic" className="mb-2.5 block text-sm font-medium text-zinc-800">
                      一句话描述
                    </label>
                    <textarea
                      id="wd-setup-topic"
                      autoFocus
                      rows={6}
                      value={draft.topic}
                      onChange={(e) => onChangeDraft({ topic: e.target.value })}
                      placeholder="例如：面向欧美市场的工业阀门与不锈钢管件制造商官网，主打 OEM/ODM 定制与全球批发询盘"
                      className="w-full resize-none rounded-2xl border border-zinc-200 bg-[#fafaf8] px-4 py-4 text-[17px] leading-relaxed text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-zinc-400 focus:bg-white focus:ring-4 focus:ring-zinc-900/5"
                    />
                    <p className="mt-2.5 text-sm text-zinc-500">写清行业、产品或受众即可。</p>
                  </div>
                )}

                {step === 2 && (
                  <div className="space-y-8">
                    <div>
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-medium text-zinc-800">站点类型与独立模板</p>
                        {templatePulled ? (
                          <span className="text-xs font-medium text-amber-700">
                            已拉取「{site?.installedTemplateDir || currentSiteType?.templateDir}
                            」独立模板，站点类型已锁定
                          </span>
                        ) : (
                          <span className="text-xs text-zinc-500">
                            可先继续完善蓝图；拉取模板需二次确认，确认后类型锁定
                          </span>
                        )}
                      </div>
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        {siteTypes.map((st) => {
                          const active = st.id === draft.siteType;
                          const typeLocked = templatePulled;
                          return (
                            <button
                              key={st.id}
                              type="button"
                              disabled={typeLocked && !active}
                              onClick={() => handleSelectType(st)}
                              className={`rounded-2xl border px-4 py-4 text-left transition ${
                                active
                                  ? 'cursor-pointer border-zinc-900 bg-zinc-900 text-white'
                                  : typeLocked
                                    ? 'cursor-not-allowed border-zinc-200 bg-zinc-100/70 text-zinc-400 opacity-60'
                                    : 'cursor-pointer border-zinc-200 bg-[#fafaf8] text-zinc-800 hover:border-zinc-300 hover:bg-white'
                              }`}
                            >
                              <span className="flex items-start justify-between gap-2">
                                <span className="min-w-0">
                                  <span className="block text-[15px] font-medium leading-snug">{st.name}</span>
                                  <span className="mt-1 flex flex-wrap items-center gap-1.5">
                                    <span
                                      className={`inline-block rounded-md px-1.5 py-0.5 text-[10px] font-medium ${
                                        active
                                          ? 'bg-white/15 text-zinc-200'
                                          : st.hasDedicatedTemplate
                                            ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                                            : 'bg-zinc-200/70 text-zinc-600'
                                      }`}
                                    >
                                      {st.hasDedicatedTemplate ? `独立模板 · ${st.templateDir}` : st.badge}
                                    </span>
                                  </span>
                                </span>
                                <span
                                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                                    active ? 'bg-white text-zinc-900' : 'border border-zinc-300 bg-white'
                                  }`}
                                >
                                  {active ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
                                </span>
                              </span>
                              <span
                                className={`mt-2 block text-[13px] leading-relaxed ${
                                  active ? 'text-zinc-300' : 'text-zinc-500'
                                }`}
                              >
                                {st.description}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {showIndustry && (
                      <div>
                        <p className="mb-3 text-sm font-medium text-zinc-800">
                          细分行业
                          <span className="ml-2 font-normal text-zinc-400">选填</span>
                        </p>
                        <div className="relative">
                          <select
                            value={draft.industryId}
                            onChange={(e) => {
                              const id = e.target.value;
                              onChangeDraft({
                                industryId: id,
                                customIndustryName: id === 'custom' ? draft.customIndustryName : '',
                              });
                              const ind = industries.find((i) => i.id === id);
                              if (ind) onSelectIndustry(ind);
                            }}
                            className="w-full cursor-pointer appearance-none rounded-2xl border border-zinc-200 bg-[#fafaf8] px-4 py-4 pr-10 text-[15px] text-zinc-900 outline-none transition focus:border-zinc-400 focus:bg-white focus:ring-4 focus:ring-zinc-900/5"
                          >
                            <option value="">暂不指定行业</option>
                            {industries.map((ind) => (
                              <option key={ind.id} value={ind.id}>
                                {ind.name}
                              </option>
                            ))}
                          </select>
                          <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-zinc-400">
                            ▾
                          </span>
                        </div>
                        {draft.industryId === 'custom' ? (
                          <input
                            value={draft.customIndustryName}
                            onChange={(e) => onChangeDraft({ customIndustryName: e.target.value })}
                            placeholder="输入细分行业名称"
                            className="mt-3 w-full rounded-2xl border border-zinc-200 bg-[#fafaf8] px-4 py-3.5 text-[15px] text-zinc-900 outline-none transition focus:border-zinc-400 focus:bg-white focus:ring-4 focus:ring-zinc-900/5"
                          />
                        ) : draft.industryId ? (
                          <p className="mt-2.5 text-sm text-zinc-500">
                            {industries.find((i) => i.id === draft.industryId)?.tagline}
                          </p>
                        ) : null}
                      </div>
                    )}

                    {templatePulled ? (
                      <div className="rounded-2xl border border-zinc-200 bg-[#fafaf8] px-4 py-3.5 text-sm leading-relaxed text-zinc-600">
                        模板已拉取。可继续完善视觉与栏目，或直接生成蓝图进入 Agent。
                      </div>
                    ) : null}
                  </div>
                )}

                {step >= 3 && !blueprint && (
                  <div className="flex items-center justify-center gap-2 py-16 text-sm text-zinc-500">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    正在准备蓝图…
                  </div>
                )}

                {step === 3 && blueprint && (
                  <StepVisualAndRefs
                    blueprint={blueprint}
                    palettes={catalog.palettes}
                    fontPairings={catalog.fontPairings}
                    stylePacks={catalog.stylePacks}
                    templates={catalog.templates}
                    uploadingLogo={uploadingLogo}
                    onChangeBlueprint={onChangeBlueprint}
                    onUploadLogo={onUploadLogo}
                    onClearLogo={onClearLogo}
                  />
                )}

                {step === 4 && blueprint && (
                  <ModuleSelectorCard
                    siteTypeName={currentSiteType?.name || 'B2B 官网'}
                    groups={catalog.moduleGroups}
                    modules={availableModules}
                    selectedModules={blueprint.selectedModules}
                    presetLabel={presetLabel}
                    onToggleModule={onToggleModule}
                    onSelectAll={() =>
                      onChangeBlueprint({
                        selectedModules: availableModules.map((m) => m.id),
                      })
                    }
                    onResetPreset={() => {
                      const def =
                        draft.siteType === 'b2b' && currentIndustry
                          ? currentIndustry.defaultModules
                          : currentSiteType?.defaultModules || [];
                      onChangeBlueprint({ selectedModules: def });
                    }}
                  />
                )}

                {step === 5 && blueprint && (
                  <StepBrandAndOps
                    blueprint={blueprint}
                    localeOptions={catalog.locales}
                    objectProjects={objectProjects}
                    crmLoggedIn={crmLoggedIn}
                    siteTypeName={currentSiteType?.name || 'B2B 官网'}
                    templateName={selectedTemplate?.name || ''}
                    uploadingMaterial={uploadingMaterial}
                    onChangeBlueprint={onChangeBlueprint}
                    onUploadMaterial={onUploadMaterial}
                    onRemoveMaterial={onRemoveMaterial}
                  />
                )}
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-zinc-900/5 pt-4">
              <button
                type="button"
                onClick={() => (step === 0 ? onClose() : goStep(step - 1))}
                disabled={busy}
                className="inline-flex cursor-pointer items-center gap-2 rounded-full px-4 py-2.5 text-sm font-medium text-zinc-600 transition hover:bg-white/80 hover:text-zinc-900 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {step === 0 ? (
                  '取消'
                ) : (
                  <>
                    <ArrowLeft className="h-4 w-4" />
                    上一步
                  </>
                )}
              </button>

              <div className="flex flex-wrap items-center gap-2">
                {step === 2 && !templatePulled && (
                  <button
                    type="button"
                    disabled={!canPassIdentity || !canPassTopic || !canPassType || busy}
                    onClick={confirmPullTemplate}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-zinc-300/80 bg-white/80 px-4 py-2.5 text-sm font-medium text-zinc-700 transition hover:border-zinc-400 hover:text-zinc-900 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {ensuringSite || creating ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <FolderPlus className="h-3.5 w-3.5" />
                    )}
                    创建站点并拉取模板
                  </button>
                )}

                {step === 2 && templatePulled && (
                  <button
                    type="button"
                    disabled={!canPassTopic || busy}
                    onClick={() => void onGenerateBlueprint()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-zinc-300/80 bg-white/80 px-4 py-2.5 text-sm font-medium text-zinc-700 transition hover:border-zinc-400 hover:text-zinc-900 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {generating ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <MessageSquare className="h-3.5 w-3.5" />
                    )}
                    {isUpdateBuild ? '更新蓝图并进入 Agent' : '生成蓝图并进入 Agent'}
                  </button>
                )}

                {step > 2 && step < 5 && templatePulled && (
                  <button
                    type="button"
                    disabled={!blueprint || !canPassTopic || busy}
                    onClick={() => void onGenerateBlueprint()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-zinc-300/80 bg-white/80 px-4 py-2.5 text-sm font-medium text-zinc-700 transition hover:border-zinc-400 hover:text-zinc-900 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {generating ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    {isUpdateBuild ? '直接更新蓝图' : '直接生成蓝图'}
                  </button>
                )}

                {step < 5 ? (
                  <button
                    type="button"
                    disabled={
                      busy ||
                      (step === 0 && !canPassIdentity) ||
                      (step === 1 && !canPassTopic) ||
                      (step === 2 && (!canPassIdentity || !canPassTopic || !canPassType))
                    }
                    onClick={handlePrimaryNext}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-zinc-900 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-zinc-900/20 transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    {step === 2 ? '继续完善蓝图' : '继续'}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!blueprint || !canPassTopic || busy}
                    onClick={confirmGenerateAndEnterAgent}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-zinc-900 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-zinc-900/20 transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    {generating || ensuringSite || creating ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Sparkles className="h-4 w-4" />
                    )}
                    {isUpdateBuild ? '更新构建' : '生成蓝图并进入构建'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
