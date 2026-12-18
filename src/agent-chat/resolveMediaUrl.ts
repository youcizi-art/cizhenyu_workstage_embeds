export interface CreateAgentMediaUrlResolverOptions {
  /**
   * 将工作区相对路径（或已规范化的 path）转为宿主可 fetch 的 URL。
   * 例如：`(path) => /api/projects/${id}/asset?path=${encodeURIComponent(path)}`
   */
  toAssetUrl: (workspacePath: string) => string;
  /** 可选：预览/沙箱源站，同源绝对链接会改写为 toAssetUrl */
  previewOrigin?: string | null;
  /** 可选：若 href 已是资源 API（含此片段）则原样返回，避免二次编码 */
  assetUrlMarker?: string;
}

/**
 * 创建会话 Markdown 媒体链接解析器（平台通用）。
 * 宿主只需提供 `toAssetUrl`；路径规范化、file:// 剥离、预览站同源改写均在此完成。
 */
export function createAgentMediaUrlResolver(
  options: CreateAgentMediaUrlResolverOptions,
): (href: string) => string {
  const { toAssetUrl, previewOrigin = null, assetUrlMarker } = options;

  return (href: string): string => {
    const raw = String(href || '').trim();
    if (!raw) return raw;

    if (/^(data:|blob:)/i.test(raw)) return raw;

    if (/^https?:\/\//i.test(raw)) {
      if (previewOrigin) {
        const origin = previewOrigin.replace(/\/$/, '');
        if (raw === origin || raw.startsWith(`${origin}/`)) {
          const path = raw.slice(origin.length).replace(/^\//, '');
          return toAssetUrl(path || 'index.html');
        }
      }
      return raw;
    }

    if (assetUrlMarker && raw.includes(assetUrlMarker)) return raw;
    if (raw.includes('/asset?path=') || /\/asset(?:\?|$)/.test(raw)) return raw;

    let path = raw
      .replace(/^file:\/\/\/?/i, '')
      .replace(/\\/g, '/')
      .replace(/^\.\//, '');

    if (path.startsWith('/') && !/^[A-Za-z]:\//.test(path)) {
      path = path.replace(/^\/+/, '');
    }

    return toAssetUrl(path);
  };
}
