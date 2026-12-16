import { useMemo, useState } from 'react';
import { MessageSquare, Pin, Search } from 'lucide-react';
import type { ForumBoard, ForumThread } from '@/data/loaders/site-loader';

interface ForumBoardExplorerProps {
  boards: ForumBoard[];
  threads: ForumThread[];
  locale: string;
}

/**
 * 轻论坛版块筛选与实时搜索主题流岛屿（React 19 Island）
 */
export function ForumBoardExplorer({ boards, threads, locale }: ForumBoardExplorerProps) {
  const isZh = locale.toLowerCase().startsWith('zh');
  const [selectedBoard, setSelectedBoard] = useState('all');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return threads.filter((t) => {
      const bMatch = selectedBoard === 'all' || t.category_slug === selectedBoard;
      const qMatch = !q || t.title.toLowerCase().includes(q) || t.author_name.toLowerCase().includes(q);
      return bMatch && qMatch;
    });
  }, [threads, selectedBoard, query]);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <aside className="lg:col-span-3 space-y-2">
        <div className="text-xs font-bold uppercase tracking-wider text-base-content/55 px-2">
          {isZh ? '讨论版块' : 'Boards'}
        </div>
        <button
          type="button"
          onClick={() => setSelectedBoard('all')}
          className={`flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-sm font-medium transition ${
            selectedBoard === 'all' ? 'bg-primary text-primary-content' : 'hover:bg-base-200'
          }`}
        >
          <span>{isZh ? '全部主题' : 'All Discussions'}</span>
          <span className="text-xs opacity-75">{threads.length}</span>
        </button>
        {boards.map((b) => (
          <button
            key={b.slug}
            type="button"
            onClick={() => setSelectedBoard(b.slug)}
            className={`flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-sm font-medium transition ${
              selectedBoard === b.slug ? 'bg-primary text-primary-content' : 'hover:bg-base-200'
            }`}
          >
            <span>{b.name}</span>
          </button>
        ))}
      </aside>

      <div className="lg:col-span-9 space-y-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-base-content/45" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={isZh ? '搜索主题帖或发帖人…' : 'Search threads or members…'}
            className="input input-bordered w-full pl-10 bg-base-100"
          />
        </div>

        <div className="divide-y divide-base-200 rounded-2xl border border-base-300 bg-base-100">
          {filtered.map((t) => (
            <a
              key={t.slug}
              href={`/${locale}/forum/${t.slug}`}
              className="flex items-start justify-between gap-4 p-5 transition hover:bg-base-200/40"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {t.is_pinned && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 font-semibold text-primary">
                      <Pin className="size-3" />
                      {isZh ? '置顶' : 'Pinned'}
                    </span>
                  )}
                  <span className="badge badge-ghost badge-xs">{t.category_slug}</span>
                  <span className="text-base-content/55">{t.author_name}</span>
                  <span className="text-base-content/45">· {t.created_date}</span>
                </div>
                <h3 className="mt-2 font-bold text-base leading-snug">{t.title}</h3>
              </div>
              <div className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-base-content/60">
                <MessageSquare className="size-3.5" />
                <span>{t.reply_count}</span>
              </div>
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}
