import type { CSSProperties } from 'react';
import type { FontPairingPreset, SiteBlueprint } from '../../types/studio';

export interface LiveVisualSpecimenProps {
  blueprint: SiteBlueprint;
  fontPairing?: FontPairingPreset | null;
}

/**
 * 蓝图实时视觉样张卡（Live Visual Specimen）：
 * 毫秒级动态响应品牌主辅色、明/暗/深首屏画布、表面肌理、圆角、留白密度、首屏构图与字体角色，
 * 让用户在提交 Agent 构建前即可直观感知目标站点的视觉质感。
 */
export function LiveVisualSpecimen({ blueprint, fontPairing }: LiveVisualSpecimenProps) {
  const vc = blueprint.visualContract;
  const surfaceMode = blueprint.surfaceMode || 'light';
  const radius = vc?.radius || 'soft';
  const density = vc?.density || 'balanced';
  const heroLayout = vc?.heroLayout || 'split';
  const texture = vc?.surfaceTexture || 'clean';
  const photoTreatment = vc?.photoTreatment || 'tinted-subtle';

  const isDarkCanvas = surfaceMode === 'dark';
  const isDarkHero = surfaceMode === 'dark' || surfaceMode === 'contrast-hero';

  const modeLabel =
    surfaceMode === 'dark'
      ? '暗黑旗舰'
      : surfaceMode === 'adaptive' || surfaceMode === 'contrast-hero'
        ? '明暗自由混排'
        : '明亮纸张';

  const heroBg = isDarkHero ? '#111622' : '#fcfcfb';
  const heroInk = isDarkHero ? '#f8fafc' : '#111827';
  const heroMuted = isDarkHero ? 'rgba(226,232,240,0.68)' : 'rgba(55,65,81,0.72)';
  const heroRule = isDarkHero ? 'rgba(255,255,255,0.12)' : 'rgba(17,24,39,0.09)';

  const bodyBg = isDarkCanvas ? '#161b26' : '#f6f6f4';
  const cardBg = isDarkCanvas ? '#1d2433' : '#ffffff';
  const bodyInk = isDarkCanvas ? '#e2e8f0' : '#18181b';
  const bodyRule = isDarkCanvas ? 'rgba(255,255,255,0.1)' : 'rgba(17,24,39,0.08)';

  const cardRadius = radius === 'sharp' ? '4px' : radius === 'pill' ? '20px' : '12px';
  const btnRadius = radius === 'sharp' ? '3px' : radius === 'pill' ? '999px' : '8px';
  const heroPad = density === 'airy' ? '20px 18px' : density === 'compact' ? '12px 14px' : '16px 16px';

  const textureStyle: CSSProperties =
    texture === 'hairline-grid'
      ? {
          backgroundImage: `linear-gradient(to right, ${heroRule} 1px, transparent 1px), linear-gradient(to bottom, ${heroRule} 1px, transparent 1px)`,
          backgroundSize: '20px 20px',
        }
      : texture === 'technical-dot'
        ? {
            backgroundImage: `radial-gradient(${heroRule} 1px, transparent 1px)`,
            backgroundSize: '12px 12px',
          }
        : texture === 'editorial-grain'
          ? {
              backgroundImage: `radial-gradient(${heroRule} 0.7px, transparent 0.7px)`,
              backgroundSize: '8px 8px',
            }
          : {};

  const isSerifDisplay =
    fontPairing?.id === 'editorial-serif' ||
    fontPairing?.id === 'luxury-atelier' ||
    /serif/i.test(fontPairing?.displayFamily || vc?.fontDisplay || '');

  const displayFontStyle: CSSProperties = {
    fontFamily: isSerifDisplay
      ? 'Georgia, "Noto Serif SC", "Songti SC", serif'
      : 'ui-sans-serif, system-ui, "PingFang SC", sans-serif',
    letterSpacing: fontPairing?.displayTracking || '-0.02em',
  };

  const brandName = (blueprint.displayName || blueprint.siteKey || 'Brand Studio').slice(0, 18);

  const photoSurfaceStyle: CSSProperties =
    photoTreatment === 'duotone'
      ? {
          background: `linear-gradient(135deg, ${blueprint.primaryColor}cc 0%, #1e293b 100%)`,
        }
      : photoTreatment === 'tinted-subtle'
        ? {
            background: `linear-gradient(145deg, ${blueprint.primaryColor}33 0%, ${blueprint.accentColor}28 100%)`,
          }
        : {
            background: isDarkHero
              ? 'linear-gradient(145deg, rgba(255,255,255,0.12), rgba(255,255,255,0.03))'
              : 'linear-gradient(145deg, rgba(15,23,42,0.07), rgba(15,23,42,0.02))',
          };

  return (
    <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-zinc-100 bg-[#fafaf8] px-3.5 py-2">
        <span className="text-[11px] font-medium text-zinc-600">实时视觉样张预览</span>
        <span className="text-[10px] text-zinc-400">
          {modeLabel}
          {' · '}
          {fontPairing?.name.split('·')[0].trim() || '精密工程'}
        </span>
      </div>

      {/* Hero 首屏微缩区域 */}
      <div
        style={{
          backgroundColor: heroBg,
          color: heroInk,
          padding: heroPad,
          ...textureStyle,
        }}
        className="transition-colors duration-200"
      >
        {/* 顶栏微缩 */}
        <div
          className="mb-3 flex items-center justify-between pb-2"
          style={{ borderBottom: `1px solid ${heroRule}` }}
        >
          <div className="flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 shrink-0"
              style={{ backgroundColor: blueprint.primaryColor, borderRadius: btnRadius }}
            />
            <span className="truncate text-[11px] font-semibold" style={displayFontStyle}>
              {brandName}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-1 w-5 rounded-full opacity-35" style={{ backgroundColor: heroInk }} />
            <span className="h-1 w-5 rounded-full opacity-35" style={{ backgroundColor: heroInk }} />
            <span
              className="px-2 py-0.5 text-[9px] font-semibold text-white"
              style={{ backgroundColor: blueprint.primaryColor, borderRadius: btnRadius }}
            >
              CTA
            </span>
          </div>
        </div>

        {/* 按 heroLayout 切换真实构图 */}
        {heroLayout === 'centered' ? (
          <div className="flex flex-col items-center py-1 text-center">
            <p className="text-[15px] font-semibold leading-tight" style={displayFontStyle}>
              {fontPairing?.sampleHeading || 'Precision Built for Scale'}
            </p>
            <p className="mt-1 max-w-[230px] text-[10px] leading-snug" style={{ color: heroMuted }}>
              {fontPairing?.sampleSub || '高信任商业官网 · OKLCH 确定性视觉系统'}
            </p>
            <div className="mt-2.5 flex items-center gap-1.5">
              <span
                className="px-2.5 py-1 text-[10px] font-semibold text-white"
                style={{ backgroundColor: blueprint.primaryColor, borderRadius: btnRadius }}
              >
                立即咨询
              </span>
              <span
                className="px-2.5 py-1 text-[10px] font-medium"
                style={{
                  border: `1px solid ${heroRule}`,
                  borderRadius: btnRadius,
                  color: heroInk,
                }}
              >
                浏览方案
              </span>
            </div>
            <div
              className="mt-3 h-11 w-full"
              style={{
                borderRadius: cardRadius,
                border: `1px solid ${heroRule}`,
                ...photoSurfaceStyle,
              }}
            />
          </div>
        ) : heroLayout === 'editorial' ? (
          <div className="space-y-2.5">
            <div className="flex items-end justify-between gap-3">
              <p className="text-[16px] font-semibold leading-[1.08]" style={displayFontStyle}>
                {fontPairing?.sampleHeading || 'Editorial Craft & Clarity'}
              </p>
              <span
                className="shrink-0 px-2 py-0.5 text-[9px] font-semibold text-white"
                style={{ backgroundColor: blueprint.accentColor, borderRadius: btnRadius }}
              >
                01 / SPEC
              </span>
            </div>
            <div className="grid grid-cols-12 gap-2">
              <div
                className="col-span-8 h-16"
                style={{
                  borderRadius: cardRadius,
                  border: `1px solid ${heroRule}`,
                  ...photoSurfaceStyle,
                }}
              />
              <div
                className="col-span-4 flex flex-col justify-between p-2"
                style={{
                  borderRadius: cardRadius,
                  border: `1px solid ${heroRule}`,
                  backgroundColor: isDarkHero ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.03)',
                }}
              >
                <span className="text-[9px] leading-tight" style={{ color: heroMuted }}>
                  {fontPairing?.sampleSub || '出版级留白与结构秩序'}
                </span>
                <span
                  className="self-start px-2 py-0.5 text-[9px] font-semibold text-white"
                  style={{ backgroundColor: blueprint.primaryColor, borderRadius: btnRadius }}
                >
                  探索 →
                </span>
              </div>
            </div>
          </div>
        ) : heroLayout === 'fullscreen' || heroLayout === 'media-stage' ? (
          <div
            className="relative flex h-24 flex-col justify-between overflow-hidden p-3"
            style={{
              borderRadius: cardRadius,
              border: `1px solid ${heroRule}`,
              ...photoSurfaceStyle,
            }}
          >
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-black/25 px-2 py-0.5 text-[8px] font-medium text-white backdrop-blur-xs">
                Gallery / Video Stage
              </span>
              <span className="flex gap-1">
                <span className="h-1.5 w-3 rounded-full bg-white" />
                <span className="h-1.5 w-1.5 rounded-full bg-white/45" />
                <span className="h-1.5 w-1.5 rounded-full bg-white/45" />
              </span>
            </div>
            <div>
              <p className="text-[14px] font-semibold leading-tight" style={displayFontStyle}>
                {fontPairing?.sampleHeading || 'Full-Bleed Brand Stage'}
              </p>
              <div className="mt-1 flex items-center justify-between">
                <span className="text-[9px]" style={{ color: heroMuted }}>
                  {fontPairing?.sampleSub || '自由承载图集轮播、视频或满幅展台'}
                </span>
                <span
                  className="px-2 py-0.5 text-[9px] font-semibold text-white"
                  style={{ backgroundColor: blueprint.primaryColor, borderRadius: btnRadius }}
                >
                  开始合作
                </span>
              </div>
            </div>
          </div>
        ) : (
          /* split 左右分栏默认 */
          <div className="grid grid-cols-12 items-center gap-3">
            <div className="col-span-7 space-y-1.5">
              <p className="text-[14px] font-semibold leading-[1.12]" style={displayFontStyle}>
                {fontPairing?.sampleHeading || 'Precision Engineering'}
              </p>
              <p className="text-[10px] leading-snug" style={{ color: heroMuted }}>
                {fontPairing?.sampleSub || '确定性 OKLCH 视觉体系与高信任排版'}
              </p>
              <div className="flex items-center gap-1.5 pt-1">
                <span
                  className="px-2 py-0.5 text-[9px] font-semibold text-white"
                  style={{ backgroundColor: blueprint.primaryColor, borderRadius: btnRadius }}
                >
                  获取报价
                </span>
                <span
                  className="px-2 py-0.5 text-[9px] font-semibold text-white"
                  style={{ backgroundColor: blueprint.accentColor, borderRadius: btnRadius }}
                >
                  产品目录
                </span>
              </div>
            </div>
            <div
              className="col-span-5 flex h-20 flex-col justify-between p-2"
              style={{
                borderRadius: cardRadius,
                border: `1px solid ${heroRule}`,
                ...photoSurfaceStyle,
              }}
            >
              <div className="flex justify-between">
                <span className="h-1.5 w-8 rounded-full bg-white/50" />
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: blueprint.accentColor }}
                />
              </div>
              <div className="grid grid-cols-2 gap-1">
                <div className="h-3 rounded-xs bg-white/30" />
                <div className="h-3 rounded-xs bg-white/20" />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 下方正文卡片区微缩（直观展现 contrast-hero / light / dark 衔接效果） */}
      <div
        className="grid grid-cols-3 gap-2 px-3.5 py-2.5"
        style={{ backgroundColor: bodyBg, borderTop: `1px solid ${bodyRule}` }}
      >
        {['01', '02', '03'].map((num, idx) => (
          <div
            key={num}
            className="p-2"
            style={{
              backgroundColor: cardBg,
              borderRadius: cardRadius,
              border: `1px solid ${bodyRule}`,
              color: bodyInk,
            }}
          >
            <span
              className="text-[9px] font-semibold tabular-nums"
              style={{ color: idx === 1 ? blueprint.accentColor : blueprint.primaryColor }}
            >
              {num}
            </span>
            <div className="mt-1 h-1.5 w-4/5 rounded-full opacity-70" style={{ backgroundColor: bodyInk }} />
            <div className="mt-1 h-1 w-3/5 rounded-full opacity-30" style={{ backgroundColor: bodyInk }} />
          </div>
        ))}
      </div>
    </div>
  );
}
