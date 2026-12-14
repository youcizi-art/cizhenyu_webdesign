import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Loader2,
  Pencil,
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
import { ModuleSelectorCard } from './ModuleSelectorCard';
import { StepBrandAndOps } from './StepBrandAndOps';
import { StepPositioning } from './StepPositioning';
import { StepVisualAndRefs } from './StepVisualAndRefs';

const WIZARD_STEPS = [
  {
    id: 'visual',
    index: '01',
    title: '视觉与参考',
    subtitle: '配色、Logo、参考站与版式模板',
  },
  {
    id: 'modules',
    index: '02',
    title: '栏目与模块',
    subtitle: '按需微调站点栏目与功能集合',
  },
  {
    id: 'brand-ops',
    index: '03',
    title: '资料与运营',
    subtitle: '联系方式、真实资料、语种与埋点',
  },
] as const;

type StepIndex = 0 | 1 | 2;

export interface BlueprintWizardProps {
  site: SiteProject;
  blueprint: SiteBlueprint;
  catalog: BootstrapResponse['catalog'];
  availableModules: SiteModuleItem[];
  currentSiteType: SiteTypeSpec | null;
  currentIndustry: B2bIndustryPreset | null;
  objectProjects: ObjectProjectSummary[];
  crmLoggedIn: boolean;
  selectedAgentId: string;
  uploadingLogo: boolean;
  generating: boolean;
  onSelectAgent: (agentId: string) => void;
  onSelectSiteType: (spec: SiteTypeSpec) => void;
  onSelectIndustry: (industry: B2bIndustryPreset) => void;
  onToggleModule: (moduleId: string) => void;
  onChangeBlueprint: (patch: Partial<SiteBlueprint>) => void;
  onUploadLogo: (file: File) => Promise<void>;
  onGenerateBlueprint: () => Promise<void>;
  onReturnStudio: () => void;
}

/**
 * 建站蓝图向导：视觉 → 模块 → 资料。
 * 定位信息已在「新建站点」采集，此处仅以摘要 + 可点链接按需修改。
 */
export function BlueprintWizard({
  site,
  blueprint,
  catalog,
  availableModules,
  currentSiteType,
  currentIndustry,
  objectProjects,
  crmLoggedIn,
  selectedAgentId,
  uploadingLogo,
  generating,
  onSelectAgent,
  onSelectSiteType,
  onSelectIndustry,
  onToggleModule,
  onChangeBlueprint,
  onUploadLogo,
  onGenerateBlueprint,
  onReturnStudio,
}: BlueprintWizardProps) {
  const [step, setStep] = useState<StepIndex>(0);
  const [editingPositioning, setEditingPositioning] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setStep(0);
    setEditingPositioning(false);
  }, [site.siteKey]);

  const goStep = (next: number) => {
    const clamped = Math.max(0, Math.min(WIZARD_STEPS.length - 1, next)) as StepIndex;
    window.setTimeout(() => {
      setStep(clamped);
      setEditingPositioning(false);
      scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    }, 0);
  };

  const hasTopic = blueprint.topic.trim().length > 0;
  const meta = WIZARD_STEPS[step];
  const isLastStep = step === WIZARD_STEPS.length - 1;
  const selectedTemplate = catalog.templates.find((t) => t.id === blueprint.templateId);

  const presetLabel =
    blueprint.siteType === 'b2b'
      ? currentIndustry?.name || 'B2B 默认'
      : currentSiteType?.name || '默认推荐';

  const positioningSummary = [
    currentSiteType?.name || blueprint.siteType,
    currentIndustry?.name,
    blueprint.topic.trim() ? `「${blueprint.topic.trim()}」` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <main className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[#f3f1ec]">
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
            构建「{site.displayName}」站点蓝图
          </h1>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {site.hasBuiltOnce && (
            <button
              type="button"
              onClick={onReturnStudio}
              className="hidden cursor-pointer rounded-full border border-zinc-300/80 bg-white/70 px-4 py-2 text-sm font-medium text-zinc-700 backdrop-blur transition hover:border-zinc-400 hover:text-zinc-900 sm:inline-flex"
            >
              返回工作台
            </button>
          )}
          <div className="flex items-center gap-1 rounded-full border border-zinc-300/80 bg-white/70 px-2 py-1 backdrop-blur">
            <select
              value={selectedAgentId}
              onChange={(e) => onSelectAgent(e.target.value)}
              className="cursor-pointer appearance-none bg-transparent py-1 pl-2 pr-6 text-sm text-zinc-700 outline-none"
              aria-label="选择 Agent"
            >
              <option value="dsh_agent">DSH Agent</option>
              <option value="opencode_agent">OpenCode</option>
            </select>
          </div>
        </div>
      </header>

      <div className="relative z-10 mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col overflow-hidden px-6 pb-6 sm:px-10 sm:pb-8">
        <div className="grid min-h-0 flex-1 gap-8 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-14">
          <nav
            className="hidden min-h-0 lg:flex lg:flex-col lg:justify-center lg:gap-1 lg:overflow-y-auto"
            aria-label="蓝图步骤"
          >
            {WIZARD_STEPS.map((s, i) => {
              const active = i === step && !editingPositioning;
              const done = i < step;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => goStep(i)}
                  className={`cursor-pointer rounded-2xl px-4 py-3.5 text-left transition ${
                    active
                      ? 'bg-zinc-900 text-white shadow-lg shadow-zinc-900/15'
                      : done
                        ? 'text-zinc-800 hover:bg-white/70'
                        : 'text-zinc-400 hover:bg-white/50 hover:text-zinc-700'
                  }`}
                >
                  <span className="block text-[11px] font-semibold tracking-[0.14em] text-zinc-400">
                    {s.index}
                  </span>
                  <span className="mt-1 block text-sm font-medium">{s.title}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex min-h-0 flex-col">
            <div
              ref={scrollRef}
              key={editingPositioning ? 'pos' : step}
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1"
            >
              <div className="mb-6 flex items-center gap-2 lg:hidden">
                {WIZARD_STEPS.map((s, i) => (
                  <div
                    key={s.id}
                    className={`h-1 flex-1 rounded-full ${
                      i <= step ? 'bg-zinc-900' : 'bg-zinc-300/80'
                    }`}
                  />
                ))}
              </div>

              {/* 定位摘要：非步骤，可展开编辑 */}
              <div className="mb-6 rounded-2xl border border-zinc-200/80 bg-white/70 px-4 py-3.5 backdrop-blur-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                      站点定位
                    </p>
                    <p className="mt-1 text-sm leading-relaxed text-zinc-700">
                      {positioningSummary || '尚未填写定位信息'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPositioning((v) => !v);
                      scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-zinc-300/80 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:border-zinc-400 hover:text-zinc-900"
                  >
                    {editingPositioning ? (
                      <>
                        <X className="h-3.5 w-3.5" />
                        收起
                      </>
                    ) : (
                      <>
                        <Pencil className="h-3.5 w-3.5" />
                        修改定位
                      </>
                    )}
                  </button>
                </div>
              </div>

              {editingPositioning ? (
                <>
                  <p className="text-xs font-medium tracking-[0.16em] text-zinc-500">
                    编辑定位
                  </p>
                  <h2 className="mt-3 max-w-xl text-[clamp(1.5rem,2.8vw,2rem)] font-semibold leading-[1.15] tracking-tight text-zinc-900">
                    调整站点定位
                  </h2>
                  <p className="mt-3 max-w-lg text-[15px] leading-relaxed text-zinc-600">
                    创建时已写入的主题与类型可在此修改；完成后收起即可继续蓝图步骤。
                  </p>
                  <div className="mt-8 mb-2 rounded-[28px] border border-white/70 bg-white/80 p-6 shadow-[0_30px_80px_rgba(24,24,27,0.08)] backdrop-blur-md sm:p-8">
                    <StepPositioning
                      siteTypes={catalog.siteTypes}
                      blueprint={blueprint}
                      showIndustrySelector={Boolean(currentSiteType?.supportsIndustryPresets)}
                      industries={catalog.industries}
                      onSelectSiteType={onSelectSiteType}
                      onSelectIndustry={onSelectIndustry}
                      onChangeBlueprint={onChangeBlueprint}
                    />
                    <div className="mt-6 flex justify-end">
                      <button
                        type="button"
                        onClick={() => setEditingPositioning(false)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-zinc-800"
                      >
                        <Check className="h-3.5 w-3.5" />
                        完成修改
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-xs font-medium tracking-[0.16em] text-zinc-500">
                    STEP {meta.index} / 03
                  </p>
                  <h2 className="mt-3 max-w-xl text-[clamp(1.5rem,2.8vw,2rem)] font-semibold leading-[1.15] tracking-tight text-zinc-900">
                    {meta.title}
                  </h2>
                  <p className="mt-3 max-w-lg text-[15px] leading-relaxed text-zinc-600">
                    {meta.subtitle}
                  </p>

                  <div className="mt-8 mb-2 rounded-[28px] border border-white/70 bg-white/80 p-6 shadow-[0_30px_80px_rgba(24,24,27,0.08)] backdrop-blur-md sm:p-8">
                    {step === 0 && (
                      <StepVisualAndRefs
                        blueprint={blueprint}
                        palettes={catalog.palettes}
                        templates={catalog.templates}
                        uploadingLogo={uploadingLogo}
                        onChangeBlueprint={onChangeBlueprint}
                        onUploadLogo={onUploadLogo}
                      />
                    )}

                    {step === 1 && (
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
                            blueprint.siteType === 'b2b' && currentIndustry
                              ? currentIndustry.defaultModules
                              : currentSiteType?.defaultModules || [];
                          onChangeBlueprint({ selectedModules: def });
                        }}
                      />
                    )}

                    {step === 2 && (
                      <StepBrandAndOps
                        blueprint={blueprint}
                        localeOptions={catalog.locales}
                        objectProjects={objectProjects}
                        crmLoggedIn={crmLoggedIn}
                        siteTypeName={currentSiteType?.name || 'B2B 官网'}
                        templateName={selectedTemplate?.name || ''}
                        onChangeBlueprint={onChangeBlueprint}
                      />
                    )}
                  </div>
                </>
              )}
            </div>

            {!editingPositioning && (
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-zinc-900/5 pt-4">
                <button
                  type="button"
                  onClick={() => (step === 0 ? undefined : goStep(step - 1))}
                  disabled={step === 0}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-full px-4 py-2.5 text-sm font-medium text-zinc-600 transition hover:bg-white/80 hover:text-zinc-900 disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <ArrowLeft className="h-4 w-4" />
                  上一步
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  {!isLastStep && (
                    <button
                      type="button"
                      disabled={!hasTopic || generating}
                      title={hasTopic ? '跳过后续选填，立即生成蓝图' : '请先完善站点描述（修改定位）'}
                      onClick={() => void onGenerateBlueprint()}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-zinc-300/80 bg-white/80 px-4 py-2.5 text-sm font-medium text-zinc-700 transition hover:border-zinc-400 hover:text-zinc-900 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {generating ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      直接生成
                    </button>
                  )}

                  {!isLastStep ? (
                    <button
                      type="button"
                      onClick={() => goStep(step + 1)}
                      className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-zinc-900 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-zinc-900/20 transition hover:bg-zinc-800"
                    >
                      继续
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!hasTopic || generating}
                      title={hasTopic ? '保存蓝图并生成构建提示词' : '请先完善站点描述（修改定位）'}
                      onClick={() => void onGenerateBlueprint()}
                      className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-zinc-900 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-zinc-900/20 transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-35"
                    >
                      {generating ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Sparkles className="h-4 w-4" />
                      )}
                      生成蓝图并进入构建
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
