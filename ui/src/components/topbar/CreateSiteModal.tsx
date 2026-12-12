import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Modal } from 'antd';
import { Briefcase, Check, Compass, FolderPlus, Sparkles } from 'lucide-react';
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
const DEFAULT_INDUSTRY = 'industrial-machinery';

/**
 * 新建 sites/ 前端站点弹窗：站点标识 + 名称，并前置「定位与主题」（一句话描述、站点类型、B2B 细分行业）。
 */
export function CreateSiteModal({
  open,
  loading,
  siteTypes,
  industries,
  onClose,
  onSubmit,
}: CreateSiteModalProps) {
  const [siteKey, setSiteKey] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [topic, setTopic] = useState('');
  const [siteType, setSiteType] = useState(DEFAULT_SITE_TYPE);
  const [industryId, setIndustryId] = useState(DEFAULT_INDUSTRY);
  const [customIndustryName, setCustomIndustryName] = useState('');

  const currentSiteType = useMemo(
    () => siteTypes.find((st) => st.id === siteType) || siteTypes[0],
    [siteTypes, siteType],
  );
  const showIndustrySelector = Boolean(currentSiteType?.supportsIndustryPresets);
  const currentIndustry = industries.find((i) => i.id === industryId);

  useEffect(() => {
    if (!open) return;
    setSiteKey('');
    setDisplayName('');
    setTopic('');
    setSiteType(siteTypes[0]?.id || DEFAULT_SITE_TYPE);
    setIndustryId(industries[0]?.id || DEFAULT_INDUSTRY);
    setCustomIndustryName('');
  }, [open, siteTypes, industries]);

  const canSubmit = Boolean(siteKey.trim() && topic.trim() && !loading);

  const handleSelectSiteType = (spec: SiteTypeSpec) => {
    setSiteType(spec.id);
    if (!spec.supportsIndustryPresets) {
      setIndustryId('');
      setCustomIndustryName('');
    } else if (!industryId) {
      setIndustryId(industries[0]?.id || DEFAULT_INDUSTRY);
    }
  };

  const handleSubmit = async (e?: FormEvent) => {
    e?.preventDefault();
    const cleanedKey = siteKey.trim();
    const cleanedTopic = topic.trim();
    if (!cleanedKey || !cleanedTopic || loading) return;
    await onSubmit({
      siteKey: cleanedKey,
      displayName: displayName.trim(),
      topic: cleanedTopic,
      siteType: currentSiteType?.id || siteType || DEFAULT_SITE_TYPE,
      industryId: showIndustrySelector ? industryId : '',
      customIndustryName: showIndustrySelector && industryId === 'custom' ? customIndustryName.trim() : '',
    });
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      centered
      width={780}
      destroyOnClose
      title={
        <div className="flex items-center gap-2 text-zinc-900">
          <FolderPlus className="h-4 w-4 text-blue-600" />
          <span className="font-semibold">新建站点项目 (sites/)</span>
        </div>
      }
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 max-h-[min(72vh,720px)] space-y-5 overflow-y-auto pr-1">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="wd-new-site-key" className="mb-1.5 block text-xs font-medium text-zinc-700">
              站点标识 (siteKey) <span className="text-red-500">*</span>
            </label>
            <input
              id="wd-new-site-key"
              autoFocus
              value={siteKey}
              onChange={(e) => setSiteKey(e.target.value)}
              placeholder="例如：acme-dental（将创建于 sites/acme-dental）"
              className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
            />
            <p className="mt-1 text-xs text-zinc-500">
              仅使用英文字母、数字与连字符，同时作为 CMS 集合命名空间前缀。
            </p>
          </div>

          <div>
            <label htmlFor="wd-new-site-name" className="mb-1.5 block text-xs font-medium text-zinc-700">
              名称（选填）
            </label>
            <input
              id="wd-new-site-name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="例如：Acme Dental 精密牙科官网"
              className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
            />
          </div>
        </div>

        <div className="rounded-2xl border border-blue-200/80 bg-gradient-to-br from-blue-50/60 via-white to-white p-4">
          <label
            htmlFor="wd-new-site-topic"
            className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm font-semibold text-zinc-900"
          >
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-blue-600" />
              <span>一句话描述你要建什么网站</span>
            </span>
            <span className="rounded-full bg-blue-600 px-2.5 py-0.5 text-[10px] font-semibold text-white">
              必填
            </span>
          </label>
          <textarea
            id="wd-new-site-topic"
            rows={2}
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="例如：专注欧美市场的工业阀门与不锈钢管件外贸制造商官网，主打 OEM/ODM 定制与全球批发询盘"
            className="w-full resize-none rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10"
          />
          <p className="mt-2 text-xs text-zinc-500">
            写清行业、核心产品或目标受众；创建后仍可在蓝图向导中微调。
          </p>
        </div>

        <div>
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Compass className="h-4 w-4 text-blue-600" />
              <h3 className="text-sm font-semibold text-zinc-900">选择站点类型</h3>
            </div>
            <span className="text-xs text-zinc-500">自动匹配 CMS 模型、页面结构与推荐模板</span>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {siteTypes.map((st) => {
              const active = st.id === (currentSiteType?.id || siteType);
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => handleSelectSiteType(st)}
                  className={`group flex flex-col justify-between rounded-xl border p-3 text-left transition-all duration-200 ${
                    active
                      ? 'border-blue-600 bg-blue-50/50 shadow-xs ring-2 ring-blue-600/15'
                      : 'border-zinc-200/80 bg-white hover:border-zinc-300 hover:shadow-sm'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-semibold text-zinc-900">{st.name}</span>
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition ${
                          active
                            ? 'border-blue-600 bg-blue-600 text-white'
                            : 'border-zinc-300 bg-white text-transparent group-hover:border-zinc-400'
                        }`}
                      >
                        <Check className="h-2.5 w-2.5" />
                      </span>
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-zinc-500">
                      {st.description}
                    </p>
                  </div>
                  <div className="mt-2.5">
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-medium ${
                        st.id === 'b2b'
                          ? 'bg-blue-100/80 text-blue-800'
                          : st.supportsMembership
                            ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70'
                            : 'bg-zinc-100 text-zinc-600'
                      }`}
                    >
                      {st.badge}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {showIndustrySelector && (
          <div className="rounded-2xl border border-zinc-200/80 bg-zinc-50/60 p-4">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Briefcase className="h-4 w-4 text-zinc-600" />
                <h3 className="text-sm font-semibold text-zinc-900">B2B 细分行业（选填）</h3>
              </div>
              <span className="text-xs text-zinc-500">联动预选行业专属栏目与视觉版式</span>
            </div>

            <div className="flex flex-wrap gap-2">
              {industries.map((ind) => {
                const active = ind.id === industryId;
                return (
                  <button
                    key={ind.id}
                    type="button"
                    onClick={() => setIndustryId(ind.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                      active
                        ? 'border-zinc-900 bg-zinc-900 text-white shadow-2xs'
                        : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50'
                    }`}
                  >
                    {active && <Check className="h-3 w-3" />}
                    <span>{ind.name}</span>
                  </button>
                );
              })}
            </div>

            {industryId === 'custom' ? (
              <input
                value={customIndustryName}
                onChange={(e) => setCustomIndustryName(e.target.value)}
                placeholder="输入你的细分行业名称（选填）"
                className="mt-3 w-full max-w-md rounded-xl border border-blue-200 bg-white px-3.5 py-2 text-xs text-zinc-900 outline-none focus:border-blue-500"
              />
            ) : currentIndustry?.tagline ? (
              <p className="mt-2.5 text-xs text-zinc-500">{currentIndustry.tagline}</p>
            ) : null}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 border-t border-zinc-100 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50"
          >
            取消
          </button>
          <button
            type="submit"
            disabled={!canSubmit}
            className="rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? '正在初始化工程…' : '创建站点'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
