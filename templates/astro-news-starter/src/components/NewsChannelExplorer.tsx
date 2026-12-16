import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { NewsArticle, NewsChannel } from '@/data/loaders/site-loader';

interface NewsChannelExplorerProps {
  articles: NewsArticle[];
  channels: NewsChannel[];
  locale: string;
}

/**
 * 资讯门户多频道实时筛选与站内搜索交互岛屿（React 19 Island）
 */
export function NewsChannelExplorer({ articles, channels, locale }: NewsChannelExplorerProps) {
  const isZh = locale.toLowerCase().startsWith('zh');
  const [activeChannel, setActiveChannel] = useState('all');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return articles.filter((a) => {
      const chMatch =
        activeChannel === 'all' ||
        a.channel.toLowerCase() === activeChannel.toLowerCase();
      const qMatch =
        !q ||
        a.title.toLowerCase().includes(q) ||
        a.summary.toLowerCase().includes(q) ||
        a.author.toLowerCase().includes(q);
      return chMatch && qMatch;
    });
  }, [articles, activeChannel, query]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 border-b border-base-300 pb-4 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveChannel('all')}
            className={`btn btn-xs rounded-full ${activeChannel === 'all' ? 'btn-neutral' : 'btn-ghost'}`}
          >
            {isZh ? '全部频道' : 'All Channels'}
          </button>
          {channels.map((ch) => (
            <button
              key={ch.slug}
              type="button"
              onClick={() => setActiveChannel(ch.name)}
              className={`btn btn-xs rounded-full ${activeChannel === ch.name ? 'btn-neutral' : 'btn-ghost'}`}
            >
              {ch.name}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-base-content/45" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={isZh ? '搜索资讯标题或作者…' : 'Search stories or authors…'}
            className="input input-bordered input-sm w-full pl-8 bg-base-100"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {filtered.map((art) => (
          <article key={art.slug} className="rounded-xl border border-base-300 bg-base-100 p-5 transition hover:border-primary/40">
            <div className="flex items-center justify-between text-xs text-base-content/60">
              <span className="font-semibold uppercase tracking-wide text-primary">{art.channel}</span>
              <time dateTime={art.published_at}>{art.published_at}</time>
            </div>
            <h3 className="mt-2.5 text-lg font-bold leading-snug">
              <a href={`/${locale}/articles/${art.slug}`} className="hover:text-primary">
                {art.title}
              </a>
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-base-content/75">{art.summary}</p>
            <div className="mt-4 text-xs text-base-content/55">{art.author}</div>
          </article>
        ))}
      </div>
    </div>
  );
}
