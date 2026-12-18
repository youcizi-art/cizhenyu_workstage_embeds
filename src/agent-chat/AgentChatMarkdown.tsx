import { useMemo, type MouseEvent, type ReactNode } from 'react';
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

function isAbsoluteMediaUrl(href?: string | null): href is string {
  if (!href) return false;
  return /^(https?:|data:|blob:)/i.test(href);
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

/** 判断是否可作为媒体/文件链接处理（含工作区相对路径） */
function isRenderableHref(href?: string | null): href is string {
  if (!href) return false;
  if (isAbsoluteMediaUrl(href) || href.startsWith('/')) return true;
  // 工作区相对路径、.webdesign/uploads、带盘符的绝对路径等
  if (/^(\.\/|\.\.\\|[A-Za-z]:[\\/]|\\\\)/.test(href)) return true;
  if (/^[.\w-][\w./\\-]*\.[A-Za-z0-9]{1,8}(\?|#|$)/.test(href)) return true;
  return false;
}

async function openOrDownload(href: string, kind: 'image' | 'video' | 'audio' | 'file' | 'link', fileName: string) {
  if (kind === 'file') {
    try {
      const res = await fetch(href);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = fileName;
      a.rel = 'noreferrer';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
      return;
    } catch {
      // fall through to open
    }
  }
  window.open(href, '_blank', 'noopener,noreferrer');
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

  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    e.stopPropagation();
    void openOrDownload(href, kind, name);
  };

  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer noopener"
      download={kind === 'file' ? name : undefined}
      onClick={onClick}
      className="my-2 inline-flex max-w-full cursor-pointer items-center gap-2 rounded-2xl border border-zinc-200 bg-[#fafaf8] px-3 py-2 text-sm font-medium text-zinc-800 transition hover:border-zinc-300 hover:bg-white"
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

function MediaImage({ src, alt }: { src: string; alt?: string }) {
  return (
    <figure className="my-3 overflow-hidden rounded-2xl border border-zinc-200 bg-[#fafaf8]">
      <a
        href={src}
        target="_blank"
        rel="noreferrer noopener"
        className="block"
        onClick={(e) => {
          e.preventDefault();
          window.open(src, '_blank', 'noopener,noreferrer');
        }}
      >
        <img
          src={src}
          alt={alt || ''}
          loading="lazy"
          className="max-h-[420px] w-full object-contain bg-white"
          onError={(e) => {
            const el = e.currentTarget;
            el.style.display = 'none';
            const fallback = el.parentElement?.querySelector('[data-img-fallback]');
            if (fallback instanceof HTMLElement) fallback.hidden = false;
          }}
        />
        <div
          data-img-fallback
          hidden
          className="flex min-h-[120px] flex-col items-center justify-center gap-2 bg-zinc-50 px-4 py-6 text-center text-sm text-zinc-500"
        >
          <ImageIcon className="h-5 w-5 text-zinc-400" />
          <span>图片无法加载</span>
          <span className="max-w-full truncate text-xs text-zinc-400">{alt || fileNameFromUrl(src)}</span>
        </div>
      </a>
      {alt ? (
        <figcaption className="border-t border-zinc-200 px-3 py-2 text-xs text-zinc-500">{alt}</figcaption>
      ) : null}
    </figure>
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
  tagNames: [...(defaultSchema.tagNames || []), 'video', 'audio', 'source'],
};

function buildComponents(resolveUrl?: (href: string) => string): Components {
  const resolve = (href?: string | null): string | null => {
    if (!href) return null;
    const raw = String(href).trim();
    if (!raw) return null;
    const mapped = resolveUrl ? resolveUrl(raw) : raw;
    return mapped || null;
  };

  return {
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
    code: ({ className, children }) => {
      const isBlock = Boolean(className);
      if (isBlock) {
        return (
          <code className={`font-mono text-[13px] leading-relaxed text-zinc-100 ${className || ''}`}>
            {children}
          </code>
        );
      }
      return (
        <code className="rounded-md bg-[#fafaf8] px-1.5 py-0.5 font-mono text-[13px] text-zinc-800 ring-1 ring-zinc-200">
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
      const resolved = resolve(src || undefined);
      if (!resolved || !isRenderableHref(src)) return null;
      return <MediaImage src={resolved} alt={alt || ''} />;
    },
    a: ({ href, children }) => {
      const resolved = resolve(href || undefined);
      if (!href || !resolved || !isRenderableHref(href)) {
        return <span className="text-zinc-800">{children as ReactNode}</span>;
      }

      const label = typeof children === 'string' ? children : undefined;
      const probe = href.split('?')[0].split('#')[0];

      if (IMAGE_EXT.test(probe)) {
        return (
          <span className="block">
            <MediaImage src={resolved} alt={label || ''} />
            <MediaCard href={resolved} kind="image" label={label} />
          </span>
        );
      }

      if (VIDEO_EXT.test(probe)) {
        return (
          <span className="block space-y-2">
            <video
              src={resolved}
              controls
              preload="metadata"
              className="my-2 max-h-[420px] w-full rounded-2xl border border-zinc-200 bg-black"
            >
              <track kind="captions" />
            </video>
            <MediaCard href={resolved} kind="video" label={label} />
          </span>
        );
      }

      if (AUDIO_EXT.test(probe)) {
        return (
          <span className="block space-y-2">
            <audio src={resolved} controls preload="metadata" className="my-2 w-full" />
            <MediaCard href={resolved} kind="audio" label={label} />
          </span>
        );
      }

      if (FILE_EXT.test(probe)) {
        return <MediaCard href={resolved} kind="file" label={label} />;
      }

      return (
        <a
          href={resolved}
          target="_blank"
          rel="noreferrer noopener"
          onClick={(e) => {
            e.preventDefault();
            window.open(resolved, '_blank', 'noopener,noreferrer');
          }}
          className="font-medium text-zinc-900 underline decoration-zinc-300 underline-offset-2 transition hover:decoration-zinc-700"
        >
          {children}
        </a>
      );
    },
  };
}

export interface ChatMarkdownProps {
  content: string;
  tone?: 'default' | 'error';
  /** 将相对路径 / 工作区路径解析为可访问的 URL（由宿主注入） */
  resolveUrl?: (href: string) => string;
}

/** 在 sanitize 前把相对/本地路径改写成可访问 URL，避免被协议白名单剥掉 */
function rewriteMarkdownMediaHrefs(text: string, resolveUrl?: (href: string) => string): string {
  if (!resolveUrl) return text;
  return text.replace(/(!?\[[^\]]*]\()([^)\s]+)(\))/g, (full, prefix: string, href: string, suffix: string) => {
    if (/^(https?:|data:|blob:|#|mailto:)/i.test(href)) {
      // 预览站绝对地址仍交给 resolveUrl 做同源改写
      if (/^https?:\/\//i.test(href)) {
        const mapped = resolveUrl(href);
        return mapped && mapped !== href ? `${prefix}${mapped}${suffix}` : full;
      }
      return full;
    }
    const mapped = resolveUrl(href);
    return mapped ? `${prefix}${mapped}${suffix}` : full;
  });
}

/**
 * Agent 回复 Markdown 渲染：标题/列表/代码块样式化，链接与图片/音视频可预览或下载。
 */
export function ChatMarkdown({ content, tone = 'default', resolveUrl }: ChatMarkdownProps) {
  const text = String(content || '').trim();
  const components = useMemo(() => buildComponents(resolveUrl), [resolveUrl]);
  const rewritten = useMemo(
    () => rewriteMarkdownMediaHrefs(text, resolveUrl),
    [text, resolveUrl],
  );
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
        {rewritten}
      </ReactMarkdown>
    </div>
  );
}
