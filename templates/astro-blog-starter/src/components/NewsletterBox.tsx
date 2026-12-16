import { useState, type FormEvent } from 'react';
import { CheckCircle2, Mail } from 'lucide-react';

interface NewsletterBoxProps {
  locale: string;
  source?: string;
}

/**
 * 独立博客 Newsletter 邮件订阅组件（提交至 /api/subscribe）
 */
export function NewsletterBox({ locale, source = 'blog' }: NewsletterBoxProps) {
  const isZh = locale.toLowerCase().startsWith('zh');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState('');

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      const res = await fetch('/api/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), source }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; msg?: string };
      if (!res.ok || !data.ok) {
        setErr(data.msg || (isZh ? '订阅失败，请检查邮箱' : 'Subscription failed.'));
      } else {
        setDone(true);
        setEmail('');
      }
    } catch {
      setErr(isZh ? '网络异常，请稍后重试' : 'Network error.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-base-300 bg-base-200/40 p-6 sm:p-8">
      <div className="flex items-start gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Mail className="size-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-lg font-bold">
            {isZh ? '订阅深度专栏邮件周刊' : 'Subscribe to the Newsletter'}
          </h3>
          <p className="mt-1 text-sm text-base-content/70">
            {isZh
              ? '每月精选深度长文直达收件箱，无垃圾广告，随时退订。'
              : 'New long-form essays delivered straight to your inbox. Zero spam, unsubscribe anytime.'}
          </p>
          {done ? (
            <div className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-emerald-600">
              <CheckCircle2 className="size-4" />
              <span>{isZh ? '订阅成功，感谢关注！' : 'You are subscribed. Thank you!'}</span>
            </div>
          ) : (
            <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-2 sm:flex-row">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@domain.com"
                className="input input-bordered flex-1 bg-base-100"
              />
              <button type="submit" disabled={busy} className="btn btn-primary px-6">
                {busy ? (isZh ? '提交中…' : 'Joining…') : isZh ? '免费订阅' : 'Subscribe'}
              </button>
            </form>
          )}
          {err ? <p className="mt-2 text-xs text-error">{err}</p> : null}
        </div>
      </div>
    </div>
  );
}
