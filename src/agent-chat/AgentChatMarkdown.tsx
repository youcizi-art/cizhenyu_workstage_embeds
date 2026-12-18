import { useCallback, useEffect, useMemo, useState, type MouseEvent, type ReactNode } from 'react';
import type { Components } from 'react-markdown';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import {
  Download,
  ExternalLink,
  FileText,
  Film,
  Headphones,
  Image as ImageIcon,
  X,
} from 'lucide-react';

const IMAGE_EXT = /\.(png|jpe?g|gif|webp|svg|bmp|avif)(\?|#|$)/i;
const VIDEO_EXT = /\.(mp4|webm|ogg|mov|m4v)(\?|#|$)/i;
const AUDIO_EXT = /\.(mp3|wav|ogg|m4a|aac|flac)(\?|#|$)/i;
const FILE_EXT =
  /\.(pdf|zip|rar|7z|tar|gz|docx?|xlsx?|pptx?|csv|json|txt|md|ts|tsx|js|jsx|css|html)(\?|#|$)/i;

type MediaKind = 'image' | 'video' | 'audio' | 'file' | 'link';

function isAbsoluteMediaUrl(href: string): boolean {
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
  if (/^(\.\/|\.\.\\|[A-Za-z]:[\\/]|\\\\)/.test(href)) return true;
  if (/^[.\w-][\w./\\-]*\.[A-Za-z0-9]{1,8}(\?|#|$)/.test(href)) return true;
  return false;
}

function toAbsoluteUrl(href: string): string {
  if (/^(https?:|data:|blob:)/i.test(href)) return href;
  try {
    return new URL(href, window.location.origin).href;
  } catch {
    return href;
  }
}

/** 从 URL 或 asset?path= 查询参数中取出可用于扩展名判断的路径 */
function extProbe(href: string): string {
  const raw = String(href || '').trim();
  if (!raw) return '';
  try {
    const u = new URL(raw, 'http://local.invalid');
    const qPath = u.searchParams.get('path');
    if (qPath) return decodeURIComponent(qPath);
    return u.pathname;
  } catch {
    return raw.split('?')[0].split('#')[0];
  }
}

async function downloadViaBlob(href: string, fileName: string): Promise<boolean> {
  try {
    const res = await fetch(href);
    if (!res.ok) return false;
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
    return true;
  } catch {
    return false;
  }
}

type OpenMediaFn = (payload: { href: string; kind: MediaKind; label?: string }) => void;

function MediaCard({
  href,
  kind,
  label,
  onOpen,
}: {
  href: string;
  kind: MediaKind;
  label?: string;
  onOpen: OpenMediaFn;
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

  const onClick = (e: MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    onOpen({ href, kind, label: name });
  };

  return (
    <button
      type="button"
      onClick={onClick}
      title={kind === 'file' ? `下载 ${name}` : `查看 ${name}`}
      className="my-2 inline-flex max-w-full cursor-pointer items-center gap-2 rounded-2xl border border-zinc-200 bg-[#fafaf8] px-3 py-2 text-left text-sm font-medium text-zinc-800 transition hover:border-zinc-300 hover:bg-white"
    >
      <Icon className="h-4 w-4 shrink-0 text-zinc-600" />
      <span className="min-w-0 truncate">{name}</span>
      {kind === 'file' ? (
        <Download className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
      ) : (
        <ExternalLink className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
      )}
    </button>
  );
}

function MediaImage({
  src,
  alt,
  onOpen,
}: {
  src: string;
  alt?: string;
  onOpen: OpenMediaFn;
}) {
  return (
    <figure className="my-3 overflow-hidden rounded-2xl border border-zinc-200 bg-[#fafaf8]">
      <button
        type="button"
        className="block w-full cursor-zoom-in text-left"
        title="点击放大查看"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onOpen({ href: src, kind: 'image', label: alt || fileNameFromUrl(src) });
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
      </button>
      {alt ? (
        <figcaption className="border-t border-zinc-200 px-3 py-2 text-xs text-zinc-500">{alt}</figcaption>
      ) : null}
    </figure>
  );
}

function MediaLightbox({
  item,
  onClose,
  onOpenExternal,
}: {
  item: { href: string; kind: MediaKind; label?: string } | null;
  onClose: () => void;
  onOpenExternal?: (url: string) => void;
}) {
  useEffect(() => {
    if (!item) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [item, onClose]);

  if (!item) return null;
  const title = item.label || fileNameFromUrl(item.href);

  return (
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-zinc-950/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-zinc-200 px-4 py-2.5">
          <div className="min-w-0 truncate text-sm font-medium text-zinc-800">{title}</div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              className="inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-medium text-zinc-600 hover:bg-zinc-100"
              onClick={() => void downloadViaBlob(item.href, title)}
              title="下载"
            >
              <Download className="h-3.5 w-3.5" />
              下载
            </button>
            {onOpenExternal && (
              <button
                type="button"
                className="inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-medium text-zinc-600 hover:bg-zinc-100"
                onClick={() => onOpenExternal(toAbsoluteUrl(item.href))}
                title="用系统浏览器打开"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                外部打开
              </button>
            )}
            <button
              type="button"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
              onClick={onClose}
              title="关闭"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-zinc-50 p-3">
          {item.kind === 'image' ? (
            <img src={item.href} alt={title} className="max-h-[80vh] max-w-full object-contain" />
          ) : item.kind === 'video' ? (
            <video src={item.href} controls autoPlay className="max-h-[80vh] max-w-full" />
          ) : item.kind === 'audio' ? (
            <audio src={item.href} controls autoPlay className="w-full max-w-lg" />
          ) : item.kind === 'file' && /\.pdf(\?|#|$)/i.test(item.href) ? (
            <iframe title={title} src={item.href} className="h-[80vh] w-full rounded-xl border border-zinc-200 bg-white" />
          ) : (
            <div className="flex flex-col items-center gap-3 px-6 py-10 text-center text-sm text-zinc-600">
              <FileText className="h-8 w-8 text-zinc-400" />
              <p>该文件类型无法内嵌预览，请下载或外部打开。</p>
              <div className="flex gap-2">
                <button
                  type="button"
                  className="rounded-full bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white"
                  onClick={() => void downloadViaBlob(item.href, title)}
                >
                  下载文件
                </button>
                {onOpenExternal && (
                  <button
                    type="button"
                    className="rounded-full bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-800"
                    onClick={() => onOpenExternal(toAbsoluteUrl(item.href))}
                  >
                    外部打开
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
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

function buildComponents(
  resolveUrl: ((href: string) => string) | undefined,
  onOpen: OpenMediaFn,
  onOpenExternal?: (url: string) => void,
): Components {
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
      return <MediaImage src={resolved} alt={alt || ''} onOpen={onOpen} />;
    },
    a: ({ href, children }) => {
      const resolved = resolve(href || undefined);
      if (!href || !resolved || !isRenderableHref(href)) {
        return <span className="text-zinc-800">{children as ReactNode}</span>;
      }

      const label = typeof children === 'string' ? children : undefined;
      const probe = extProbe(href);

      if (IMAGE_EXT.test(probe)) {
        return (
          <span className="block">
            <MediaImage src={resolved} alt={label || ''} onOpen={onOpen} />
            <MediaCard href={resolved} kind="image" label={label} onOpen={onOpen} />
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
            <MediaCard href={resolved} kind="video" label={label} onOpen={onOpen} />
          </span>
        );
      }

      if (AUDIO_EXT.test(probe)) {
        return (
          <span className="block space-y-2">
            <audio src={resolved} controls preload="metadata" className="my-2 w-full" />
            <MediaCard href={resolved} kind="audio" label={label} onOpen={onOpen} />
          </span>
        );
      }

      if (FILE_EXT.test(probe)) {
        return <MediaCard href={resolved} kind="file" label={label} onOpen={onOpen} />;
      }

      return (
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            const abs = toAbsoluteUrl(resolved);
            if (onOpenExternal) {
              onOpenExternal(abs);
              return;
            }
            // 非 Tauri 环境回退
            window.open(abs, '_blank', 'noopener,noreferrer');
          }}
          className="inline cursor-pointer border-0 bg-transparent p-0 font-medium text-zinc-900 underline decoration-zinc-300 underline-offset-2 transition hover:decoration-zinc-700"
        >
          {children}
        </button>
      );
    },
  };
}

export interface ChatMarkdownProps {
  content: string;
  tone?: 'default' | 'error';
  /** 将相对路径 / 工作区路径解析为可访问的 URL（由宿主注入） */
  resolveUrl?: (href: string) => string;
  /**
   * 在系统浏览器中打开 URL（Tauri/WebView 中 window.open 无效，由宿主走 /api/open-url）。
   */
  onOpenUrl?: (url: string) => void;
}

/** 在 sanitize 前把相对/本地路径改写成可访问 URL，避免被协议白名单剥掉 */
function rewriteMarkdownMediaHrefs(text: string, resolveUrl?: (href: string) => string): string {
  if (!resolveUrl) return text;
  return text.replace(/(!?\[[^\]]*]\()([^)\s]+)(\))/g, (full, prefix: string, href: string, suffix: string) => {
    if (/^(https?:|data:|blob:|#|mailto:)/i.test(href)) {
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
 * 媒体点击使用页内灯箱（不依赖 window.open，兼容 Tauri WebView）。
 */
export function ChatMarkdown({ content, tone = 'default', resolveUrl, onOpenUrl }: ChatMarkdownProps) {
  const text = String(content || '').trim();
  const [lightbox, setLightbox] = useState<{ href: string; kind: MediaKind; label?: string } | null>(
    null,
  );

  const handleOpen = useCallback<OpenMediaFn>(
    async (payload) => {
      if (payload.kind === 'file' && !/\.pdf(\?|#|$)/i.test(payload.href)) {
        const ok = await downloadViaBlob(payload.href, payload.label || fileNameFromUrl(payload.href));
        if (ok) return;
        // 下载失败时仍打开灯箱给出操作入口
      }
      if (payload.kind === 'link') {
        const abs = toAbsoluteUrl(payload.href);
        if (onOpenUrl) {
          onOpenUrl(abs);
          return;
        }
        window.open(abs, '_blank', 'noopener,noreferrer');
        return;
      }
      setLightbox(payload);
    },
    [onOpenUrl],
  );

  const components = useMemo(
    () => buildComponents(resolveUrl, handleOpen, onOpenUrl),
    [resolveUrl, handleOpen, onOpenUrl],
  );
  const rewritten = useMemo(
    () => rewriteMarkdownMediaHrefs(text, resolveUrl),
    [text, resolveUrl],
  );
  if (!text) return null;

  return (
    <>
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
      <MediaLightbox item={lightbox} onClose={() => setLightbox(null)} onOpenExternal={onOpenUrl} />
    </>
  );
}
