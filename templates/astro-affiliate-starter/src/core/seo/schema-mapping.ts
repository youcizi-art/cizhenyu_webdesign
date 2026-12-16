/**
 * 应用 CMS `schema_mapping`：仅合并已解析的纯字符串覆盖（不含 ${} 模板残留）。
 * 模板变量应由 CMS 侧解析；若仍含 ${} 则跳过该键，避免污染 JSON-LD。
 */
export function applySchemaMapping(
  node: Record<string, unknown>,
  mapping: unknown
): Record<string, unknown> {
  if (!mapping) return node;
  let parsed: Record<string, unknown> | null = null;
  if (typeof mapping === 'string') {
    const raw = mapping.trim();
    if (!raw) return node;
    try {
      parsed = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return node;
    }
  } else if (typeof mapping === 'object' && !Array.isArray(mapping)) {
    parsed = mapping as Record<string, unknown>;
  }
  if (!parsed) return node;

  for (const [key, value] of Object.entries(parsed)) {
    if (typeof value !== 'string') continue;
    if (!value.trim() || value.includes('${')) continue;
    node[key] = value;
  }
  return node;
}

export function normalizeSchemaType(raw: string | undefined, fallback: string): string {
  const value = String(raw || '').trim();
  if (!value || value.toLowerCase() === 'none') return fallback;
  return value;
}
