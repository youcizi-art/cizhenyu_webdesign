import { useState } from 'react';
import { Check, Mail } from 'lucide-react';

interface BriefingSubscribeProps {
  locale: string;
  title?: string;
  subtitle?: string;
  ctaLabel?: string;
}

export function BriefingSubscribe({ locale, title, subtitle, ctaLabel }: BriefingSubscribeProps) {
  const isZh = locale.toLowerCase().startsWith('zh');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const onSubmit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!email.includes('@')) return;
    setBusy(true);
    try {
      const res = await fetch('/api/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), source: 'news-briefing' }),
      });
      if (res.ok) {
        setDone(true);
        setEmail('');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl bg-slate-950 p-6 text-white sm:p-8">
      <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
        <div className="max-w-lg">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-rose-400">
            <Mail className="size-3.5" />
            <span>{isZh ? '简报' : 'Briefing'}</span>
          </div>
          <h3 className="mt-2 text-2xl font-bold tracking-tight">
            {title || (isZh ? '订阅早报' : 'Subscribe')}
          </h3>
          {subtitle ? <p className="mt-2 text-sm text-white/70">{subtitle}</p> : null}
        </div>
        {done ? (
          <div className="inline-flex items-center gap-2 rounded-xl bg-emerald-500/20 px-4 py-3 text-sm font-semibold text-emerald-300">
            <Check className="size-4" />
            <span>{isZh ? '已订阅' : 'Subscribed'}</span>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="flex w-full max-w-md flex-col gap-2 sm:flex-row">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.com"
              className="input input-bordered flex-1 bg-white/10 text-white placeholder:text-white/50 border-white/20"
            />
            <button type="submit" disabled={busy} className="btn btn-primary px-6">
              {busy ? '…' : ctaLabel || (isZh ? '订阅' : 'Subscribe')}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
