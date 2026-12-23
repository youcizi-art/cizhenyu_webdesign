import { useState } from 'react';
import { Check } from 'lucide-react';

export interface PricingTier {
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
  tiers: PricingTier[];
  saveLabel?: string;
  monthlyLabel?: string;
  annualLabel?: string;
  popularLabel?: string;
  perMonthLabel?: string;
}

/**
 * 月付/年付计价岛屿：档位文案/价格由 seed content_block.pricing.extra_json.tiers 注入。
 */
export function PricingToggle({
  locale,
  tiers,
  saveLabel,
  monthlyLabel,
  annualLabel,
  popularLabel,
  perMonthLabel,
}: PricingToggleProps) {
  const isZh = locale.toLowerCase().startsWith('zh');
  const [annual, setAnnual] = useState(true);

  const labels = {
    monthly: monthlyLabel || (isZh ? '按月付费' : 'Monthly'),
    annual: annualLabel || (isZh ? '按年付费' : 'Annual'),
    save: saveLabel || (isZh ? '立省 20%' : 'Save 20%'),
    popular: popularLabel || (isZh ? '最受欢迎' : 'Most Popular'),
    perMonth: perMonthLabel || (isZh ? '/ 月' : '/ month'),
  };

  if (!tiers.length) {
    return (
      <p className="text-center text-sm text-base-content/65">
        {isZh ? '价格方案尚未配置（请在 CMS / seed 的 pricing 区块填写 tiers）。' : 'Pricing tiers are not configured yet.'}
      </p>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-center gap-3">
        <span className={`text-sm font-medium ${!annual ? 'text-base-content' : 'text-base-content/60'}`}>
          {labels.monthly}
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
          {labels.annual}
        </span>
        <span className="badge badge-primary badge-soft badge-sm font-semibold">{labels.save}</span>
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
                {tier.highlight ? (
                  <span className="badge badge-primary badge-sm">{labels.popular}</span>
                ) : null}
              </div>
              <p className="mt-2 text-sm text-base-content/70">{tier.desc}</p>
              <div className="mt-6 flex items-baseline gap-1">
                <span className="text-4xl font-extrabold tracking-tight">${price}</span>
                <span className="text-sm text-base-content/60">{labels.perMonth}</span>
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
