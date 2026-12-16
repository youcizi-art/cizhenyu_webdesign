import { useMemo, useState } from 'react';
import { BookOpen, HelpCircle, Search } from 'lucide-react';

interface SearchEntry {
  kind: 'doc' | 'qa';
  title: string;
  summary: string;
  href: string;
  badge?: string;
}

interface KnowledgeSearchBarProps {
  entries: SearchEntry[];
  locale: string;
}

/**
 * 知识库与问答全局瞬时检索交互岛屿（React 19 Island）
 */
export function KnowledgeSearchBar({ entries, locale }: KnowledgeSearchBarProps) {
  const isZh = locale.toLowerCase().startsWith('zh');
  const [query, setQuery] = useState('');

  const hits = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return entries
      .filter((e) => e.title.toLowerCase().includes(q) || e.summary.toLowerCase().includes(q))
      .slice(0, 6);
  }, [entries, query]);

  return (
    <div className="relative mx-auto max-w-2xl">
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-base-content/45" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={isZh ? '搜索知识库文档、排障问答或术语…' : 'Search docs, solved questions, or terms…'}
          className="input input-bordered input-lg w-full rounded-2xl bg-base-100 pl-12 shadow-sm"
        />
      </div>
      {query.trim().length > 0 && (
        <div className="absolute left-0 right-0 z-30 mt-2 rounded-2xl border border-base-300 bg-base-100 p-2 shadow-xl">
          {hits.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-base-content/60">
              {isZh ? '未找到匹配文档或问答' : 'No matching docs or answers found.'}
            </p>
          ) : (
            <ul className="divide-y divide-base-200">
              {hits.map((h) => (
                <li key={h.href}>
                  <a href={h.href} className="flex items-start gap-3 rounded-xl px-3 py-3 hover:bg-base-200/60">
                    {h.kind === 'doc' ? (
                      <BookOpen className="mt-0.5 size-4 shrink-0 text-primary" />
                    ) : (
                      <HelpCircle className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm">{h.title}</span>
                        {h.badge ? <span className="badge badge-xs badge-ghost">{h.badge}</span> : null}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-base-content/65">{h.summary}</p>
                    </div>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
