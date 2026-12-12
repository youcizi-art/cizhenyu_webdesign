import { Render, type Data } from '@puckeditor/core';
import {
  PuckSiteDataProvider,
  type PuckSiteDataContextValue,
} from '@/blocks/siteContext';
import { puckConfig } from './puck.config';

export interface PuckPageViewProps {
  data: Data;
  siteData: PuckSiteDataContextValue;
}

/**
 * 生产态零水合页面渲染器：
 * 在 Astro SSR / 边缘渲染期直接将 Puck JSON AST 渲染为纯净 HTML，
 * 零编辑器体积泄漏，完整保留 SeoHead、GeoAnswer 与 48h 边缘 HTML 缓存。
 */
export function PuckPageView({ data, siteData }: PuckPageViewProps) {
  return (
    <PuckSiteDataProvider value={{ ...siteData, isEditor: false }}>
      <Render config={puckConfig} data={data} />
    </PuckSiteDataProvider>
  );
}
