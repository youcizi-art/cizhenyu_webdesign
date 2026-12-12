import type { ComponentConfig } from '@puckeditor/core';

/**
 * AI 现场定制专属区块注册表：
 * 当 DSH / OpenCode 通过 `webdesign_register_custom_block` 为当前站点编写新区块（src/blocks/custom/*.tsx）时，
 * 自动导入并挂载到此对象中，Puck 画布借助 Vite HMR 将在 1 秒内热加载新积木。
 */
export const CUSTOM_BLOCKS: Record<string, ComponentConfig<any>> = {};
