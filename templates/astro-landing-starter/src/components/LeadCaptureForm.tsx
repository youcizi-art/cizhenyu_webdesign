import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, CheckCircle2 } from 'lucide-react';

interface LeadCaptureFormProps {
  locale: string;
}

/**
 * 单页落地页极速留资表单（React 19 Island）：自动捕获 URL 中的 UTM / gclid 归因参数。
 */
export function LeadCaptureForm({ locale }: LeadCaptureFormProps) {
  const isZh = locale.toLowerCase().startsWith('zh');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [company, setCompany] = useState('');
  const [message, setMessage] = useState('');
  const [utmSource, setUtmSource] = useState('direct');
  const [submitting, setSubmitting] = useState(false);
  const [doneMsg, setDoneMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const tracked = ['utm_source', 'utm_medium', 'utm_campaign', 'gclid', 'fbclid']
        .map((k) => {
          const v = params.get(k);
          return v ? `${k}=${v}` : '';
        })
        .filter(Boolean);
      if (tracked.length > 0) {
        setUtmSource(tracked.join('&'));
      } else if (document.referrer) {
        setUtmSource(`ref:${new URL(document.referrer).hostname}`);
      }
    } catch {
      // ignore
    }
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setDoneMsg('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/inquiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          locale,
          contact_name: name.trim(),
          email: email.trim(),
          company: company.trim(),
          message: message.trim() || (isZh ? '预约产品演示与早期体验' : 'Early access / demo request'),
          source: utmSource,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; msg?: string };
      if (!res.ok || !data.ok) {
        setErrorMsg(data.msg || (isZh ? '提交失败，请稍后重试' : 'Submission failed, please retry.'));
      } else {
        setDoneMsg(
          isZh
            ? '已收到你的申请！我们将在 1 个工作日内联系你。'
            : 'Thanks! We received your request and will reply within one business day.',
        );
        setName('');
        setEmail('');
        setCompany('');
        setMessage('');
      }
    } catch {
      setErrorMsg(isZh ? '网络异常，请稍后重试' : 'Network error, please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (doneMsg) {
    return (
      <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-6 text-center">
        <CheckCircle2 className="mx-auto size-10 text-emerald-400" />
        <p className="mt-3 text-base font-medium text-white">{doneMsg}</p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 text-left">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <input
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={isZh ? '你的称呼 *' : 'Your Name *'}
          className="input input-bordered w-full bg-white/10 text-white placeholder:text-white/50 border-white/20"
        />
        <input
          required
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={isZh ? '工作邮箱 *' : 'Work Email *'}
          className="input input-bordered w-full bg-white/10 text-white placeholder:text-white/50 border-white/20"
        />
      </div>
      <input
        value={company}
        onChange={(e) => setCompany(e.target.value)}
        placeholder={isZh ? '公司或团队名称（选填）' : 'Company / Team (Optional)'}
        className="input input-bordered w-full bg-white/10 text-white placeholder:text-white/50 border-white/20"
      />
      <textarea
        rows={3}
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        placeholder={isZh ? '简述你的上线目标或预计流量规模（选填）' : 'Tell us about your launch goals (Optional)'}
        className="textarea textarea-bordered w-full bg-white/10 text-white placeholder:text-white/50 border-white/20"
      />
      {errorMsg ? <p className="text-sm text-rose-300">{errorMsg}</p> : null}
      <button
        type="submit"
        disabled={submitting}
        className="btn btn-primary w-full rounded-xl gap-2 text-base font-semibold"
      >
        <span>{submitting ? (isZh ? '提交中…' : 'Submitting…') : isZh ? '立即获取专属方案' : 'Get Early Access'}</span>
        <ArrowRight className="size-4" />
      </button>
    </form>
  );
}
