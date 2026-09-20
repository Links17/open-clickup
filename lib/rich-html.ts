const IMAGE_URL = /\.(?:webp|png|jpe?g|gif|svg|bmp)(?:\?|#|$)/i;
const FEISHU_AVATAR = /feishucdn\.com\/static-resource\/avatar/i;

function escapeAttr(s: string) {
  return s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function isImageUrl(url: string) {
  return IMAGE_URL.test(url) || FEISHU_AVATAR.test(url);
}

/** Turn Base/markdown leftovers in stored HTML into real images, mentions, and links. */
export function hydrateRichHtml(raw: string): string {
  if (!raw) return "";
  let s = raw;
  s = s.replace(/!\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)/g, (_m, alt: string, url: string) => {
    return `<img src="${escapeAttr(url)}" alt="${escapeAttr(alt)}">`;
  });
  s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (_m, label: string, url: string) => {
    if (isImageUrl(url)) {
      const name = String(label).replace(/^@/, "");
      return `<span class="mention"><img class="mention-avatar" src="${escapeAttr(url)}" alt="">${escapeHtml(name)}</span>`;
    }
    return `<a href="${escapeAttr(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>`;
  });
  return s;
}
