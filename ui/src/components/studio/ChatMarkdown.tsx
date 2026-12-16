import type { Components } from 'react-markdown';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import { Download, ExternalLink, FileText, Film, Headphones, Image as ImageIcon } from 'lucide-react';

const IMAGE_EXT = /\.(png|jpe?g|gif|webp|svg|bmp|avif)(\?|#|$)/i;
const VIDEO_EXT = /\.(mp4|webm|ogg|mov|m4v)(\?|#|$)/i;
const AUDIO_EXT = /\.(mp3|wav|ogg|m4a|aac|flac)(\?|#|$)/i;
const FILE_EXT =
  /\.(pdf|zip|rar|7z|tar|gz|docx?|xlsx?|pptx?|csv|json|txt|md|ts|tsx|js|jsx|css|html)(\?|#|$)/i;

function isHttpUrl(href?: string | null): href is string {
  if (!href) return false;
  return /^https?:\/\//i.test(href) || href.startsWith('/') || href.startsWith('data:');
}

function fileNameFromUrl(url: string): string {
  try {
    const path = url.split('?')[0].split('#')[0];
    const name = path.split('/').pop() || url;
    return decodeURIComponent(name);
  } catch {
    return url;
  }
}

function MediaCard({
  href,
  kind,
  label,
}: {
  href: string;
  kind: 'image' | 'video' | 'audio' | 'file' | 'link';
  label?: string;
}) {
  const name = label || fileNameFromUrl(href);
  const Icon =
    kind === 'image'
      ? ImageIcon
      : kind === 'video'
        ? Film
        : kind === 'audio'
          ? Headphones
          : kind === 'file'
            ? FileText
            : ExternalLink;

  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer noopener"
      download={kind === 'file' ? name : undefined}
      className="my-2 inline-flex max-w-full items-center gap-2 rounded-2xl border border-zinc-200 bg-[#fafaf8] px-3 py-2 text-sm font-medium text-zinc-800 transition hover:border-zinc-300 hover:bg-white"
    >
      <Icon className="h-4 w-4 shrink-0 text-zinc-600" />
      <span className="min-w-0 truncate">{name}</span>
      {kind === 'file' ? (
        <Download className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
      ) : (
        <ExternalLink className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
      )}
    </a>
  );
}

const sanitizeSchema = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    img: [
      ...(defaultSchema.attributes?.img || []),
      ['src'],
      ['alt'],
      ['title'],
      ['width'],
      ['height'],
      ['loading'],
    ],
    video: [['src'], ['controls'], ['preload'], ['poster']],
    audio: [['src'], ['controls'], ['preload']],
    source: [['src'], ['type']],
    a: [...(defaultSchema.attributes?.a || []), ['href'], ['target'], ['rel'], ['download'], ['title']],
    code: [...(defaultSchema.attributes?.code || []), ['className']],
  },
  tagNames: [
    ...(defaultSchema.tagNames || []),
    'video',
    'audio',
    'source',
  ],
};

const components: Components = {
  h1: ({ children }) => (
    <h1 className="mb-3 mt-5 text-xl font-semibold tracking-tight text-zinc-900 first:mt-0">
      {children}
    </h1>
  ),
  h2: ({ children }) => (
    <h2 className="mb-2.5 mt-4 text-lg font-semibold tracking-tight text-zinc-900 first:mt-0">
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3 className="mb-2 mt-3.5 text-base font-semibold text-zinc-900 first:mt-0">{children}</h3>
  ),
  h4: ({ children }) => (
    <h4 className="mb-1.5 mt-3 text-sm font-semibold text-zinc-900 first:mt-0">{children}</h4>
  ),
  p: ({ children }) => (
    <p className="my-2.5 text-[15px] leading-relaxed text-zinc-800 first:mt-0 last:mb-0">{children}</p>
  ),
  ul: ({ children }) => (
    <ul className="my-2.5 list-disc space-y-1.5 pl-5 text-[15px] leading-relaxed text-zinc-800">
      {children}
    </ul>
  ),
  ol: ({ children }) => (
    <ol className="my-2.5 list-decimal space-y-1.5 pl-5 text-[15px] leading-relaxed text-zinc-800">
      {children}
    </ol>
  ),
  li: ({ children }) => <li className="leading-relaxed marker:text-zinc-400">{children}</li>,
  strong: ({ children }) => <strong className="font-semibold text-zinc-900">{children}</strong>,
  em: ({ children }) => <em className="italic text-zinc-800">{children}</em>,
  blockquote: ({ children }) => (
    <blockquote className="my-3 border-l-2 border-zinc-900/20 bg-[#fafaf8] px-3.5 py-2 text-[15px] leading-relaxed text-zinc-700">
      {children}
    </blockquote>
  ),
  hr: () => <hr className="my-4 border-zinc-200" />,
  table: ({ children }) => (
    <div className="my-3 overflow-x-auto rounded-2xl border border-zinc-200">
      <table className="min-w-full border-collapse text-left text-sm text-zinc-800">{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead className="bg-[#fafaf8] text-zinc-700">{children}</thead>,
  th: ({ children }) => (
    <th className="border-b border-zinc-200 px-3 py-2 font-semibold">{children}</th>
  ),
  td: ({ children }) => (
    <td className="border-b border-zinc-100 px-3 py-2 align-top">{children}</td>
  ),
  code: ({ className, children, ...props }) => {
    const isBlock = Boolean(className);
    if (isBlock) {
      return (
        <code className={`font-mono text-[13px] leading-relaxed text-zinc-100 ${className || ''}`} {...props}>
          {children}
        </code>
      );
    }
    return (
      <code
        className="rounded-md bg-[#fafaf8] px-1.5 py-0.5 font-mono text-[13px] text-zinc-800 ring-1 ring-zinc-200"
        {...props}
      >
        {children}
      </code>
    );
  },
  pre: ({ children }) => (
    <pre className="my-3 overflow-x-auto rounded-2xl border border-zinc-800 bg-zinc-950 px-3.5 py-3 text-[13px] leading-relaxed text-zinc-100">
      {children}
    </pre>
  ),
  img: ({ src, alt }) => {
    if (!src || !isHttpUrl(src)) return null;
    return (
      <figure className="my-3 overflow-hidden rounded-2xl border border-zinc-200 bg-[#fafaf8]">
        <a href={src} target="_blank" rel="noreferrer noopener" className="block">
          <img
            src={src}
            alt={alt || ''}
            loading="lazy"
            className="max-h-[420px] w-full object-contain bg-white"
          />
        </a>
        {alt ? (
          <figcaption className="border-t border-zinc-200 px-3 py-2 text-xs text-zinc-500">
            {alt}
          </figcaption>
        ) : null}
      </figure>
    );
  },
  a: ({ href, children }) => {
    if (!href || !isHttpUrl(href)) {
      return <span className="text-zinc-800">{children}</span>;
    }

    const label = typeof children === 'string' ? children : undefined;

    if (IMAGE_EXT.test(href)) {
      return (
        <span className="block">
          <figure className="my-3 overflow-hidden rounded-2xl border border-zinc-200 bg-white">
            <a href={href} target="_blank" rel="noreferrer noopener">
              <img src={href} alt={label || ''} loading="lazy" className="max-h-[420px] w-full object-contain" />
            </a>
          </figure>
          <MediaCard href={href} kind="image" label={label} />
        </span>
      );
    }

    if (VIDEO_EXT.test(href)) {
      return (
        <span className="block space-y-2">
          <video
            src={href}
            controls
            preload="metadata"
            className="my-2 max-h-[420px] w-full rounded-2xl border border-zinc-200 bg-black"
          >
            <track kind="captions" />
          </video>
          <MediaCard href={href} kind="video" label={label} />
        </span>
      );
    }

    if (AUDIO_EXT.test(href)) {
      return (
        <span className="block space-y-2">
          <audio src={href} controls preload="metadata" className="my-2 w-full" />
          <MediaCard href={href} kind="audio" label={label} />
        </span>
      );
    }

    if (FILE_EXT.test(href)) {
      return <MediaCard href={href} kind="file" label={label} />;
    }

    return (
      <a
        href={href}
        target="_blank"
        rel="noreferrer noopener"
        className="font-medium text-zinc-900 underline decoration-zinc-300 underline-offset-2 transition hover:decoration-zinc-700"
      >
        {children}
      </a>
    );
  },
};

export interface ChatMarkdownProps {
  content: string;
  tone?: 'default' | 'error';
}

/**
 * Agent 回复 Markdown 渲染：标题/列表/代码块样式化，链接与图片/音视频可预览或下载。
 */
export function ChatMarkdown({ content, tone = 'default' }: ChatMarkdownProps) {
  const text = String(content || '').trim();
  if (!text) return null;

  return (
    <div
      className={`wd-chat-md max-w-none break-words ${
        tone === 'error' ? 'text-red-800 [&_a]:text-red-900 [&_code]:bg-red-50/80' : ''
      }`}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[[rehypeSanitize, sanitizeSchema]]}
        components={components}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}
