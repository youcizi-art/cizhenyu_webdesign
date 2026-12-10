import { useEffect, useRef, useState } from 'react';
import { Select } from 'antd';
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  Check,
  Loader2,
  Sparkles,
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
    id: 'positioning',
    title: '定位与主题',
    subtitle: '确定站点类型与核心业务描述',
    required: true,
  },
  {
    id: 'visual',
    title: '视觉与参考',
    subtitle: '配色、Logo、参考站与设计模板',
    required: false,
  },
  {
    id: 'modules',
    title: '栏目与模块',
    subtitle: '按需微调站点栏目与功能集合',
    required: false,
  },
  {
    id: 'brand-ops',
    title: '资料与运营',
    subtitle: '联系方式、真实资料、语种与埋点',
    required: false,
  },
] as const;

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
 * 指南式分步建站蓝图向导（4 步渐进配置）：
 * - 每次仅聚焦当前步骤，大幅降低信息密度与视觉负担；
 * - 支持顶部进度条自由跳转；填完第 1 步主题后，随时可点「直接生成蓝图」跳过后续选填步骤。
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
  const [step, setStep] = useState(0);
  const scrollRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setStep(0);
  }, [site.siteKey]);

  const goStep = (next: number) => {
    const clamped = Math.max(0, Math.min(WIZARD_STEPS.length - 1, next));
    setStep(clamped);
    scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const hasTopic = blueprint.topic.trim().length > 0;
  const currentStepMeta = WIZARD_STEPS[step];
  const isLastStep = step === WIZARD_STEPS.length - 1;
  const selectedTemplate = catalog.templates.find((t) => t.id === blueprint.templateId);

  const presetLabel =
    blueprint.siteType === 'b2b'
      ? currentIndustry?.name || 'B2B 行业默认'
      : currentSiteType?.name || '默认推荐';

  return (
    <main
      ref={scrollRef}
      className="relative flex-1 overflow-y-auto bg-gradient-to-b from-slate-50/90 via-zinc-50 to-zinc-50"
    >
      <div className="mx-auto max-w-4xl px-4 pb-32 pt-6 sm:px-6">
        {/* 顶栏标题与返回工作台入口 */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 ring-1 ring-blue-200/80">
                步骤 {step + 1} / {WIZARD_STEPS.length}
              </span>
              <h1 className="text-xl font-bold tracking-tight text-zinc-900 sm:text-2xl">
                构建「{site.displayName}」站点蓝图
              </h1>
            </div>
            <p className="mt-1 text-xs text-zinc-500">
              按步骤完成蓝图配置；第 1 步填写主题后即可随时直接生成蓝图，后续步骤均已预填推荐值。
            </p>
          </div>

          {site.hasBuiltOnce && (
            <button
              type="button"
              onClick={onReturnStudio}
              className="rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 shadow-2xs transition hover:bg-zinc-50"
            >
              返回构建与预览工作台
            </button>
          )}
        </div>

        {/* 4 步水平指南进度条 */}
        <nav aria-label="建站蓝图步骤" className="mb-6 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {WIZARD_STEPS.map((item, idx) => {
            const isCurrent = idx === step;
            const isDone = idx === 0 ? hasTopic && idx < step : idx < step;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => goStep(idx)}
                className={`group flex items-start gap-2.5 rounded-2xl border p-3 text-left transition-all ${
                  isCurrent
                    ? 'border-blue-600 bg-white shadow-sm ring-2 ring-blue-600/15'
                    : isDone
                      ? 'border-emerald-200/90 bg-white/90 hover:border-emerald-300'
                      : 'border-zinc-200/80 bg-white/70 hover:border-zinc-300 hover:bg-white'
                }`}
              >
                <span
                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold transition ${
                    isCurrent
                      ? 'bg-blue-600 text-white'
                      : isDone
                        ? 'bg-emerald-500 text-white'
                        : 'bg-zinc-100 text-zinc-500 group-hover:bg-zinc-200'
                  }`}
                >
                  {isDone ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`truncate text-xs font-semibold ${
                        isCurrent ? 'text-blue-950' : 'text-zinc-800'
                      }`}
                    >
                      {item.title}
                    </span>
                    {item.required && (
                      <span className="shrink-0 rounded bg-blue-50 px-1 py-0.2 text-[9px] font-semibold text-blue-700">
                        必填
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 line-clamp-1 text-[11px] text-zinc-500">{item.subtitle}</p>
                </div>
              </button>
            );
          })}
        </nav>

        {/* 当前步骤聚焦主卡片 */}
        <section className="rounded-3xl border border-zinc-200/85 bg-white p-5 shadow-sm ring-1 ring-black/[0.02] sm:p-7">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-4">
            <div>
              <h2 className="text-base font-bold tracking-tight text-zinc-900">
                {step + 1}. {currentStepMeta.title}
              </h2>
              <p className="mt-0.5 text-xs text-zinc-500">{currentStepMeta.subtitle}</p>
            </div>
            {!currentStepMeta.required && (
              <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-[11px] font-medium text-zinc-600">
                选填 · 已自动套用推荐配置
              </span>
            )}
          </div>

          {step === 0 && (
            <StepPositioning
              siteTypes={catalog.siteTypes}
              blueprint={blueprint}
              showIndustrySelector={Boolean(currentSiteType?.supportsIndustryPresets)}
              industries={catalog.industries}
              onSelectSiteType={onSelectSiteType}
              onSelectIndustry={onSelectIndustry}
              onChangeBlueprint={onChangeBlueprint}
            />
          )}

          {step === 1 && (
            <StepVisualAndRefs
              blueprint={blueprint}
              palettes={catalog.palettes}
              templates={catalog.templates}
              uploadingLogo={uploadingLogo}
              onChangeBlueprint={onChangeBlueprint}
              onUploadLogo={onUploadLogo}
            />
          )}

          {step === 2 && (
            <ModuleSelectorCard
              siteTypeName={currentSiteType?.name || 'B2B 官网'}
              groups={catalog.moduleGroups}
              modules={availableModules}
              selectedModules={blueprint.selectedModules}
              presetLabel={presetLabel}
              onToggleModule={onToggleModule}
              onSelectAll={() =>
                onChangeBlueprint({ selectedModules: availableModules.map((m) => m.id) })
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

          {step === 3 && (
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
        </section>
      </div>

      {/* 底部悬浮向导操作栏 */}
      <div className="fixed inset-x-0 bottom-4 z-40 mx-auto w-[calc(100%-2rem)] max-w-4xl">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200/90 bg-white/92 px-4 py-3 shadow-xl shadow-zinc-900/10 ring-1 ring-black/5 backdrop-blur-xl">
          {/* 左侧：上一步 + 关键摘要 */}
          <div className="flex flex-wrap items-center gap-2">
            {step > 0 && (
              <button
                type="button"
                onClick={() => goStep(step - 1)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50 active:scale-[0.98]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>上一步</span>
              </button>
            )}
            <div className="hidden items-center gap-1.5 text-[11px] md:flex">
              <span className="rounded-full bg-blue-50 px-2.5 py-1 font-semibold text-blue-700">
                {currentSiteType?.name || 'B2B 官网'}
              </span>
              <span className="rounded-full bg-zinc-100 px-2.5 py-1 font-medium text-zinc-600">
                {blueprint.selectedModules.length} 模块
              </span>
            </div>
          </div>

          {/* 右侧：Agent 切换 + 极速生成 + 下一步/完成 */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-xl border border-zinc-200 bg-zinc-50 px-2 py-1 text-[11px] text-zinc-600">
              <Bot className="h-3.5 w-3.5 text-blue-600" />
              <Select
                size="small"
                variant="borderless"
                value={selectedAgentId}
                onChange={onSelectAgent}
                options={[
                  { value: 'dsh_agent', label: 'DSH Agent' },
                  { value: 'opencode_agent', label: 'OpenCode' },
                ]}
                className="w-[112px]"
              />
            </div>

            {!isLastStep && (
              <button
                type="button"
                disabled={!hasTopic || generating}
                title={hasTopic ? '跳过后续选填步骤，立即生成蓝图' : '请先在第 1 步填写站点主题'}
                onClick={() => void onGenerateBlueprint()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-800 transition hover:border-blue-300 hover:bg-blue-50/40 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {generating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5 text-blue-600" />
                )}
                <span>直接生成蓝图</span>
              </button>
            )}

            {!isLastStep ? (
              <button
                type="button"
                onClick={() => goStep(step + 1)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-zinc-800 active:scale-[0.98]"
              >
                <span>下一步：{WIZARD_STEPS[step + 1].title}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                disabled={!hasTopic || generating}
                title={hasTopic ? '保存蓝图并生成 Skill 与首轮构建提示词' : '请先回到第 1 步填写站点主题'}
                onClick={() => void onGenerateBlueprint()}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {generating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                <span>生成蓝图并进入构建</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
