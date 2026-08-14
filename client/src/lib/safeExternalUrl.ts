const LOCAL_HTTP_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Normalize destinations that AgentCoolie is allowed to open outside the app. */
export function safeExternalUrl(value: unknown, allowMailto = false): string | null {
  if (typeof value !== "string" || !value.trim()) return null;

  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol === "https:") return parsed.href;
    if (allowMailto && parsed.protocol === "mailto:") return parsed.href;
    if (import.meta.env.DEV && parsed.protocol === "http:" && LOCAL_HTTP_HOSTS.has(parsed.hostname)) {
      return parsed.href;
    }
  } catch {
    return null;
  }

  return null;
}

/** Accept only canonical YouTube destinations from tool output. */
export function safeYoutubeUrl(value: unknown): string | null {
  const safe = safeExternalUrl(value);
  if (!safe) return null;
  const parsed = new URL(safe);
  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
  if (host === "youtu.be") {
    const videoId = parsed.pathname.split("/").filter(Boolean)[0] || "";
    return /^[A-Za-z0-9_-]{6,20}$/.test(videoId)
      ? `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`
      : null;
  }
  if (host !== "youtube.com" && host !== "m.youtube.com") return null;
  if (parsed.pathname === "/results") {
    const query = parsed.searchParams.get("search_query") || "";
    return query ? `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}` : null;
  }
  const videoId = parsed.pathname === "/watch"
    ? parsed.searchParams.get("v") || ""
    : /^\/(?:shorts|embed)\//.test(parsed.pathname)
      ? parsed.pathname.split("/").filter(Boolean)[1] || ""
      : "";
  return /^[A-Za-z0-9_-]{6,20}$/.test(videoId)
    ? `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`
    : null;
}

export function safeAttachmentUrl(value: unknown, mime?: unknown): string | null {
  if (typeof value !== "string") return null;
  if (value.startsWith("blob:")) return value;
  const normalizedMime = typeof mime === "string" ? mime.toLowerCase().trim() : "";
  const safeDataMime = /^(image\/(png|jpeg|gif|webp)|audio\/(webm|mpeg|ogg|wav)|application\/pdf)$/;
  if (
    safeDataMime.test(normalizedMime)
    && value.startsWith(`data:${normalizedMime};base64,`)
    && /^data:[a-z0-9/+.-]+;base64,[a-z0-9+/=\s]+$/i.test(value)
  ) {
    return value;
  }
  return safeExternalUrl(value);
}
