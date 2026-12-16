import { useState } from 'react';
import { Check } from 'lucide-react';

interface PricingTier {
  id: string;
  name: string;
  desc: string;
  monthlyPrice: number;
  annualPrice: number;
  highlight?: boolean;
  cta: string;
  features: string[];
}

interface PricingToggleProps {
  locale: string;
}

/**
 * 单页落地页月付/年付动态计价交互岛屿（React 19 Island）
 */
export function PricingToggle({ locale }: PricingToggleProps) {
  const isZh = locale.toLowerCase().startsWith('zh');
  const [annual, setAnnual] = useState(true);

  const tiers: PricingTier[] = isZh
    ? [
        {
          id: 'starter',
          name: '启航版',
          desc: '适合新品首发、活动报名与个人验证页',
          monthlyPrice: 29,
          annualPrice: 23,
          cta: '选择启航版',
          features: ['全球边缘零延迟加速', 'UTM 渠道归因表单', '自动 SEO 与 /llms.txt', '自定义域名与 SSL'],
        },
        {
          id: 'growth',
          name: '增长旗舰版',
          desc: '适合持续广告投放与多语种增长团队',
          monthlyPrice: 79,
          annualPrice: 63,
          highlight: true,
          cta: '预约增长版演示',
          features: ['包含启航版全部能力', '多语种落地页同步管理', 'CMS 实时文案热更新', 'Webhook 自动化线索流', '专属增长顾问支持'],
        },
      ]
    : [
        {
          id: 'starter',
          name: 'Launch',
          desc: 'Ideal for product launches, waitlists, and single campaigns.',
          monthlyPrice: 29,
          annualPrice: 23,
          cta: 'Get Started',
          features: ['Global edge delivery (<50ms)', 'UTM-attributed lead capture', 'Built-in SEO & /llms.txt', 'Custom domain & SSL'],
        },
        {
          id: 'growth',
          name: 'Growth',
          desc: 'Built for paid acquisition teams running multi-locale funnels.',
          monthlyPrice: 79,
          annualPrice: 63,
          highlight: true,
          cta: 'Book Growth Demo',
          features: ['Everything in Launch', 'Multi-locale landing variants', 'Instant CMS copy updates', 'Webhook lead automation', 'Priority onboarding'],
        },
      ];

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-center gap-3">
        <span className={`text-sm font-medium ${!annual ? 'text-base-content' : 'text-base-content/60'}`}>
          {isZh ? '按月付费' : 'Monthly'}
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={annual}
          onClick={() => setAnnual((v) => !v)}
          className={`relative inline-flex h-7 w-13 cursor-pointer items-center rounded-full transition-colors ${
            annual ? 'bg-primary' : 'bg-base-300'
          }`}
        >
          <span
            className={`inline-block size-5 transform rounded-full bg-white shadow transition-transform ${
              annual ? 'translate-x-7' : 'translate-x-1'
            }`}
          />
        </button>
        <span className={`text-sm font-medium ${annual ? 'text-base-content' : 'text-base-content/60'}`}>
          {isZh ? '按年付费' : 'Annual'}
        </span>
        <span className="badge badge-primary badge-soft badge-sm font-semibold">
          {isZh ? '立省 20%' : 'Save 20%'}
        </span>
      </div>

      <div className="mx-auto grid max-w-4xl grid-cols-1 gap-6 md:grid-cols-2">
        {tiers.map((tier) => {
          const price = annual ? tier.annualPrice : tier.monthlyPrice;
          return (
            <div
              key={tier.id}
              className={`rounded-2xl border p-8 transition ${
                tier.highlight
                  ? 'border-primary bg-base-100 shadow-xl ring-1 ring-primary/20'
                  : 'border-base-300 bg-base-100/80'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xl font-bold">{tier.name}</h3>
                {tier.highlight && (
                  <span className="badge badge-primary badge-sm">{isZh ? '最受欢迎' : 'Most Popular'}</span>
                )}
              </div>
              <p className="mt-2 text-sm text-base-content/70">{tier.desc}</p>
              <div className="mt-6 flex items-baseline gap-1">
                <span className="text-4xl font-extrabold tracking-tight">${price}</span>
                <span className="text-sm text-base-content/60">{isZh ? '/ 月' : '/ month'}</span>
              </div>
              <ul className="mt-6 space-y-3 text-sm">
                {tier.features.map((feat) => (
                  <li key={feat} className="flex items-start gap-2.5">
                    <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
              <a
                href={`#get-started?plan=${tier.id}`}
                className={`btn mt-8 w-full rounded-xl ${tier.highlight ? 'btn-primary' : 'btn-outline'}`}
              >
                {tier.cta}
              </a>
            </div>
          );
        })}
      </div>
    </div>
  );
}
