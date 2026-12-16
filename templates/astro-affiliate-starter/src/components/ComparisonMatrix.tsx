import { useMemo, useState } from 'react';
import { Check, Copy, ExternalLink, Search, Star } from 'lucide-react';
import type { OfferItem } from '@/data/loaders/site-loader';

interface ComparisonMatrixProps {
  offers: OfferItem[];
  locale: string;
}

/**
 * 联盟营销交互式横向对比矩阵（React 19 Island）：
 * 支持关键词筛选、按评分/默认排序、优惠码一键复制，并统一输出 rel="sponsored nofollow noopener" 的 /go/[slug] 转化按钮。
 */
export function ComparisonMatrix({ offers, locale }: ComparisonMatrixProps) {
  const isZh = locale.toLowerCase().startsWith('zh');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'rank' | 'rating'>('rank');
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? offers.filter(
          (o) =>
            o.title.toLowerCase().includes(q) ||
            o.brand.toLowerCase().includes(q) ||
            (o.badge_label || '').toLowerCase().includes(q),
        )
      : [...offers];
    if (sortBy === 'rating') {
      list.sort((a, b) => b.rating - a.rating);
    } else {
      list.sort((a, b) => a.sort_order - b.sort_order || b.rating - a.rating);
    }
    return list;
  }, [offers, query, sortBy]);

  const copyCode = (slug: string, code: string) => {
    try {
      void navigator.clipboard.writeText(code);
      setCopiedSlug(slug);
      setTimeout(() => setCopiedSlug(null), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1 max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-base-content/45" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={isZh ? '按产品名或品牌筛选…' : 'Filter by product or brand…'}
            className="input input-bordered input-sm w-full pl-9 bg-base-100"
          />
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="text-base-content/60">{isZh ? '排序：' : 'Sort:'}</span>
          <button
            type="button"
            onClick={() => setSortBy('rank')}
            className={`btn btn-xs ${sortBy === 'rank' ? 'btn-primary' : 'btn-ghost'}`}
          >
            {isZh ? '编辑推荐' : 'Editor Rank'}
          </button>
          <button
            type="button"
            onClick={() => setSortBy('rating')}
            className={`btn btn-xs ${sortBy === 'rating' ? 'btn-primary' : 'btn-ghost'}`}
          >
            {isZh ? '评分最高' : 'Highest Rated'}
          </button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-base-300 bg-base-100 shadow-xs">
        <table className="table w-full">
          <thead>
            <tr className="bg-base-200/60 text-xs uppercase tracking-wider">
              <th>{isZh ? '评测产品' : 'Product'}</th>
              <th>{isZh ? '综合评分' : 'Score'}</th>
              <th>{isZh ? '参考价格' : 'Price'}</th>
              <th>{isZh ? '核心亮点' : 'Key Spec'}</th>
              <th className="text-right">{isZh ? '优惠与直达' : 'Deal & Link'}</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((item) => (
              <tr key={item.slug} className="hover:bg-base-200/30">
                <td>
                  <div className="space-y-1">
                    {item.badge_label && (
                      <span className="badge badge-primary badge-soft badge-xs font-semibold">
                        {item.badge_label}
                      </span>
                    )}
                    <div className="font-bold">
                      <a href={`/${locale}/reviews/${item.slug}`} className="hover:text-primary hover:underline">
                        {item.title}
                      </a>
                    </div>
                    <div className="text-xs text-base-content/60">{item.brand}</div>
                  </div>
                </td>
                <td>
                  <div className="inline-flex items-center gap-1 rounded-lg bg-amber-500/10 px-2.5 py-1 font-bold text-amber-700">
                    <Star className="size-3.5 fill-amber-500 text-amber-500" />
                    <span>{item.rating.toFixed(1)}</span>
                  </div>
                </td>
                <td className="font-semibold">{item.price_text}</td>
                <td className="text-xs text-base-content/75">
                  {item.specs.slice(0, 2).map((s) => (
                    <div key={s.label}>
                      <span className="text-base-content/55">{s.label}:</span> {s.value}
                    </div>
                  ))}
                </td>
                <td className="text-right">
                  <div className="flex flex-col items-end gap-1.5">
                    <a
                      href={`/go/${item.slug}`}
                      target="_blank"
                      rel="sponsored nofollow noopener noreferrer"
                      className="btn btn-primary btn-sm rounded-lg gap-1.5"
                    >
                      <span>{item.cta_text || (isZh ? '查看底价' : 'Check Price')}</span>
                      <ExternalLink className="size-3.5" />
                    </a>
                    {item.coupon_code && (
                      <button
                        type="button"
                        onClick={() => copyCode(item.slug, item.coupon_code!)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded border border-dashed border-primary/40 bg-primary/5 px-2 py-0.5 font-mono text-[11px] font-semibold text-primary hover:bg-primary/10"
                      >
                        {copiedSlug === item.slug ? (
                          <>
                            <Check className="size-3" />
                            <span>{isZh ? '已复制' : 'Copied'}</span>
                          </>
                        ) : (
                          <>
                            <Copy className="size-3" />
                            <span>{item.coupon_code}</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
