import {
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { Modal } from 'antd';
import { ArrowLeft, ArrowRight, Check, Loader2, X } from 'lucide-react';
import type { B2bIndustryPreset, SiteTypeSpec } from '../../types/studio';

export interface CreateSiteInput {
  siteKey: string;
  displayName: string;
  topic: string;
  siteType: string;
  industryId: string;
  customIndustryName: string;
}

export interface CreateSiteModalProps {
  open: boolean;
  loading: boolean;
  siteTypes: SiteTypeSpec[];
  industries: B2bIndustryPreset[];
  onClose: () => void;
  onSubmit: (input: CreateSiteInput) => Promise<void>;
}

const DEFAULT_SITE_TYPE = 'b2b';

const STEPS = [
  { id: 'identity', title: '站点身份', hint: '标识与名称' },
  { id: 'topic', title: '网站描述', hint: '一句话定位' },
  { id: 'type', title: '站点类型', hint: '结构与行业' },
] as const;

type StepIndex = 0 | 1 | 2;

/**
 * 新建 sites/ 前端站点：三步向导（身份 → 描述 → 类型/行业）。
 * 每步只做一件事，避免信息堆叠与标签化视觉噪音。
 */
export function CreateSiteModal({
  open,
  loading,
  siteTypes,
  industries,
  onClose,
  onSubmit,
}: CreateSiteModalProps) {
  const [step, setStep] = useState<StepIndex>(0);
  const [siteKey, setSiteKey] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [topic, setTopic] = useState('');
  const [siteType, setSiteType] = useState(DEFAULT_SITE_TYPE);
  const [industryId, setIndustryId] = useState('');
  const [customIndustryName, setCustomIndustryName] = useState('');

  const currentSiteType = useMemo(
    () => siteTypes.find((st) => st.id === siteType) || siteTypes[0],
    [siteTypes, siteType],
  );
  const showIndustrySelector = Boolean(currentSiteType?.supportsIndustryPresets);
  const cleanedKey = siteKey.trim().toLowerCase();
  const keyLooksValid = /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(cleanedKey);
  const canGoStep1 = Boolean(cleanedKey && keyLooksValid);
  const canGoStep2 = Boolean(topic.trim());
  const canSubmit = canGoStep1 && canGoStep2 && !loading;

  useEffect(() => {
    if (!open) return;
    setStep(0);
    setSiteKey('');
    setDisplayName('');
    setTopic('');
    setSiteType(siteTypes[0]?.id || DEFAULT_SITE_TYPE);
    setIndustryId('');
    setCustomIndustryName('');
  }, [open, siteTypes]);

  const handleSelectSiteType = (spec: SiteTypeSpec) => {
    setSiteType(spec.id);
    if (!spec.supportsIndustryPresets) {
      setIndustryId('');
      setCustomIndustryName('');
    }
  };

  const goNext = () => {
    if (step === 0 && !canGoStep1) return;
    if (step === 1 && !canGoStep2) return;
    if (step < 2) setStep((s) => (s + 1) as StepIndex);
  };

  const goBack = () => {
    if (step > 0) setStep((s) => (s - 1) as StepIndex);
  };

  const handleSubmit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!canSubmit) return;
    await onSubmit({
      siteKey: cleanedKey,
      displayName: displayName.trim(),
      topic: topic.trim(),
      siteType: currentSiteType?.id || siteType || DEFAULT_SITE_TYPE,
      industryId: showIndustrySelector ? industryId : '',
      customIndustryName:
        showIndustrySelector && industryId === 'custom' ? customIndustryName.trim() : '',
    });
  };

  const handleFormKeyDown = (e: KeyboardEvent<HTMLFormElement>) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
    const tag = (e.target as HTMLElement).tagName;
    if (tag === 'TEXTAREA') return;
    e.preventDefault();
    if (step < 2) goNext();
    else void handleSubmit();
  };

  return (
    <Modal
      open={open}
      onCancel={loading ? undefined : onClose}
      footer={null}
      centered
      width={580}
      destroyOnClose
      closable={false}
      maskClosable={!loading}
      styles={{
        content: {
          padding: 0,
          overflow: 'hidden',
          borderRadius: 20,
          boxShadow: '0 24px 80px rgba(15, 23, 42, 0.14)',
        },
        body: { padding: 0 },
      }}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onKeyDown={handleFormKeyDown}
        className="flex flex-col"
      >
        {/* Header */}
        <div className="relative border-b border-zinc-100 px-8 pb-5 pt-7">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label="关闭"
            className="absolute right-5 top-5 flex h-8 w-8 items-center justify-center rounded-full text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700 disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>

          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-zinc-400">
            新建站点
          </p>
          <h2 className="mt-1.5 text-[22px] font-semibold tracking-tight text-zinc-900">
            {STEPS[step].title}
          </h2>
          <p className="mt-1 text-sm text-zinc-500">{STEPS[step].hint}</p>

          {/* Step rail */}
          <div className="mt-6 flex items-center gap-2">
            {STEPS.map((s, i) => {
              const active = i === step;
              const done = i < step;
              return (
                <div key={s.id} className="flex flex-1 items-center gap-2">
                  <div
                    className={`h-1 flex-1 rounded-full transition-colors duration-300 ${
                      done || active ? 'bg-zinc-900' : 'bg-zinc-200'
                    }`}
                  />
                </div>
              );
            })}
          </div>
          <div className="mt-2.5 flex justify-between text-[11px] text-zinc-400">
            {STEPS.map((s, i) => (
              <span
                key={s.id}
                className={i === step ? 'font-medium text-zinc-700' : undefined}
              >
                {i + 1}. {s.title}
              </span>
            ))}
          </div>
        </div>

        {/* Body */}
        <div className="max-h-[min(52vh,440px)] min-h-[260px] overflow-y-auto px-8 py-7">
          {step === 0 && (
            <div className="space-y-6 animate-[fadeIn_200ms_ease-out]">
              <div>
                <label
                  htmlFor="wd-new-site-key"
                  className="mb-2 block text-sm font-medium text-zinc-800"
                >
                  站点标识
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-zinc-400">
                    sites/
                  </span>
                  <input
                    id="wd-new-site-key"
                    autoFocus
                    value={siteKey}
                    onChange={(e) =>
                      setSiteKey(e.target.value.toLowerCase().replace(/\s+/g, '-'))
                    }
                    placeholder="acme-dental"
                    className="w-full rounded-xl border border-zinc-200 bg-zinc-50/80 py-3 pl-[3.6rem] pr-3.5 text-[15px] text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-zinc-400 focus:bg-white focus:ring-4 focus:ring-zinc-900/5"
                  />
                </div>
                <p className="mt-2 text-xs leading-relaxed text-zinc-500">
                  仅英文字母、数字与连字符。将作为目录名与 CMS 命名空间前缀。
                </p>
                {cleanedKey && !keyLooksValid ? (
                  <p className="mt-1.5 text-xs text-red-600">
                    格式无效：请使用小写字母、数字，单词间用连字符分隔。
                  </p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="wd-new-site-name"
                  className="mb-2 block text-sm font-medium text-zinc-800"
                >
                  显示名称
                  <span className="ml-2 font-normal text-zinc-400">选填</span>
                </label>
                <input
                  id="wd-new-site-name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="例如：Acme Dental 精密牙科"
                  className="w-full rounded-xl border border-zinc-200 bg-zinc-50/80 px-3.5 py-3 text-[15px] text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-zinc-400 focus:bg-white focus:ring-4 focus:ring-zinc-900/5"
                />
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="animate-[fadeIn_200ms_ease-out]">
              <label
                htmlFor="wd-new-site-topic"
                className="mb-2 block text-sm font-medium text-zinc-800"
              >
                一句话描述你要建什么网站
              </label>
              <textarea
                id="wd-new-site-topic"
                autoFocus
                rows={5}
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="例如：面向欧美市场的工业阀门与不锈钢管件制造商官网，主打 OEM/ODM 定制与全球批发询盘"
                className="w-full resize-none rounded-xl border border-zinc-200 bg-zinc-50/80 px-4 py-3.5 text-[15px] leading-relaxed text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-zinc-400 focus:bg-white focus:ring-4 focus:ring-zinc-900/5"
              />
              <p className="mt-2.5 text-xs leading-relaxed text-zinc-500">
                写清行业、核心产品或目标受众即可。创建后仍可在蓝图向导中细化。
              </p>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6 animate-[fadeIn_200ms_ease-out]">
              <div>
                <p className="mb-3 text-sm font-medium text-zinc-800">选择站点类型</p>
                <div className="space-y-1.5">
                  {siteTypes.map((st) => {
                    const active = st.id === (currentSiteType?.id || siteType);
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => handleSelectSiteType(st)}
                        className={`flex w-full items-start gap-3 rounded-xl px-3.5 py-3 text-left transition ${
                          active
                            ? 'bg-zinc-900 text-white'
                            : 'bg-zinc-50 text-zinc-800 hover:bg-zinc-100'
                        }`}
                      >
                        <span
                          className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                            active
                              ? 'border-white/40 bg-white text-zinc-900'
                              : 'border-zinc-300 bg-white'
                          }`}
                        >
                          {active ? <Check className="h-2.5 w-2.5" strokeWidth={3} /> : null}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium">{st.name}</span>
                          <span
                            className={`mt-0.5 block text-xs leading-relaxed ${
                              active ? 'text-zinc-300' : 'text-zinc-500'
                            }`}
                          >
                            {st.description}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {showIndustrySelector && (
                <div>
                  <p className="mb-3 text-sm font-medium text-zinc-800">
                    细分行业
                    <span className="ml-2 font-normal text-zinc-400">选填，可跳过</span>
                  </p>
                  <div className="space-y-1 rounded-xl border border-zinc-200 bg-white p-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setIndustryId('');
                        setCustomIndustryName('');
                      }}
                      className={`flex w-full items-center rounded-lg px-3 py-2 text-left text-sm transition ${
                        !industryId
                          ? 'bg-zinc-100 font-medium text-zinc-900'
                          : 'text-zinc-600 hover:bg-zinc-50'
                      }`}
                    >
                      暂不指定行业
                    </button>
                    {industries.map((ind) => {
                      const active = ind.id === industryId;
                      return (
                        <button
                          key={ind.id}
                          type="button"
                          onClick={() => setIndustryId(ind.id)}
                          className={`flex w-full flex-col rounded-lg px-3 py-2 text-left transition ${
                            active
                              ? 'bg-zinc-100 text-zinc-900'
                              : 'text-zinc-600 hover:bg-zinc-50'
                          }`}
                        >
                          <span className={`text-sm ${active ? 'font-medium' : ''}`}>
                            {ind.name}
                          </span>
                          {ind.tagline ? (
                            <span className="mt-0.5 text-[11px] leading-snug text-zinc-500">
                              {ind.tagline}
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>

                  {industryId === 'custom' ? (
                    <input
                      value={customIndustryName}
                      onChange={(e) => setCustomIndustryName(e.target.value)}
                      placeholder="输入你的细分行业名称"
                      className="mt-2.5 w-full rounded-xl border border-zinc-200 bg-zinc-50/80 px-3.5 py-2.5 text-sm text-zinc-900 outline-none transition focus:border-zinc-400 focus:bg-white focus:ring-4 focus:ring-zinc-900/5"
                    />
                  ) : null}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-zinc-100 px-8 py-4">
          <div>
            {step > 0 ? (
              <button
                type="button"
                onClick={goBack}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2.5 text-sm font-medium text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-40"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                上一步
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                disabled={loading}
                className="rounded-xl px-3 py-2.5 text-sm font-medium text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-800 disabled:opacity-40"
              >
                取消
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {step < 2 ? (
              <button
                type="button"
                onClick={goNext}
                disabled={step === 0 ? !canGoStep1 : !canGoStep2}
                className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-35"
              >
                下一步
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!canSubmit}
                className="inline-flex items-center gap-2 rounded-xl bg-zinc-900 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-35"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    正在创建…
                  </>
                ) : (
                  '创建站点'
                )}
              </button>
            )}
          </div>
        </div>
      </form>
    </Modal>
  );
}
