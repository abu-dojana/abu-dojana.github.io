export type ResolvedEmbed =
  | { kind: 'iframe'; src: string; provider: string; title: string }
  | { kind: 'video'; src: string; title: string }
  | { kind: 'audio'; src: string; title: string }
  | { kind: 'link'; href: string; host: string };

const SAFE_ID = /^[A-Za-z0-9_-]{3,64}$/;
const NUMERIC_ID = /^\d{4,20}$/;

function isSafeLocalPath(url: string): boolean {
  return /^\/(?!\/)/.test(url) && !/[\r\n]/.test(url);
}

export function resolveEmbed(rawUrl: string, fallbackTitle = 'Embedded media'): ResolvedEmbed | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  if (isSafeLocalPath(trimmed)) {
    if (/\.(mp4|webm|ogv)(?:$|[?#])/i.test(trimmed)) {
      return { kind: 'video', src: trimmed, title: fallbackTitle };
    }
    if (/\.(mp3|wav|ogg|m4a|flac)(?:$|[?#])/i.test(trimmed)) {
      return { kind: 'audio', src: trimmed, title: fallbackTitle };
    }
    return { kind: 'link', href: trimmed, host: 'Local file' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  const parts = parsed.pathname.split('/').filter(Boolean);

  // YouTube
  if (host === 'youtu.be' && parts[0] && SAFE_ID.test(parts[0])) {
    return {
      kind: 'iframe',
      src: `https://www.youtube-nocookie.com/embed/${parts[0]}`,
      provider: 'YouTube',
      title: fallbackTitle || 'YouTube video',
    };
  }
  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
    let videoId = '';
    if (parts[0] === 'watch') {
      videoId = parsed.searchParams.get('v') || '';
    } else if ((parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live') && parts[1]) {
      videoId = parts[1];
    }
    if (videoId && SAFE_ID.test(videoId)) {
      return {
        kind: 'iframe',
        src: `https://www.youtube-nocookie.com/embed/${videoId}`,
        provider: 'YouTube',
        title: fallbackTitle || 'YouTube video',
      };
    }
  }

  // Vimeo
  if (host === 'vimeo.com' && parts[0] && NUMERIC_ID.test(parts[0])) {
    return {
      kind: 'iframe',
      src: `https://player.vimeo.com/video/${parts[0]}`,
      provider: 'Vimeo',
      title: fallbackTitle || 'Vimeo video',
    };
  }
  if (host === 'player.vimeo.com' && parts[0] === 'video' && parts[1] && NUMERIC_ID.test(parts[1])) {
    return {
      kind: 'iframe',
      src: `https://player.vimeo.com/video/${parts[1]}`,
      provider: 'Vimeo',
      title: fallbackTitle || 'Vimeo video',
    };
  }

  // Loom
  if (host === 'loom.com' && (parts[0] === 'share' || parts[0] === 'embed') && parts[1] && SAFE_ID.test(parts[1])) {
    return {
      kind: 'iframe',
      src: `https://www.loom.com/embed/${parts[1]}`,
      provider: 'Loom',
      title: fallbackTitle || 'Loom video',
    };
  }

  // Figma
  if (
    host === 'figma.com' &&
    parts[0] &&
    ['file', 'design', 'proto', 'board', 'slides', 'deck'].includes(parts[0])
  ) {
    return {
      kind: 'iframe',
      src: `https://www.figma.com/embed?embed_host=share&url=${encodeURIComponent(parsed.toString())}`,
      provider: 'Figma',
      title: fallbackTitle || 'Figma embed',
    };
  }

  // CodePen
  if (
    host === 'codepen.io' &&
    parts[0] &&
    (parts[1] === 'pen' || parts[1] === 'embed') &&
    parts[2] &&
    SAFE_ID.test(parts[2])
  ) {
    return {
      kind: 'iframe',
      src: `https://codepen.io/${encodeURIComponent(parts[0])}/embed/${parts[2]}?default-tab=result`,
      provider: 'CodePen',
      title: fallbackTitle || 'CodePen demo',
    };
  }

  // Google Drive / Docs / Slides
  if (host === 'drive.google.com' && parts[0] === 'file' && parts[1] === 'd' && parts[2] && SAFE_ID.test(parts[2])) {
    return {
      kind: 'iframe',
      src: `https://drive.google.com/file/d/${parts[2]}/preview`,
      provider: 'Google Drive',
      title: fallbackTitle || 'Google Drive preview',
    };
  }
  if (host === 'docs.google.com' && parts[1] === 'd' && parts[2] && SAFE_ID.test(parts[2])) {
    if (parts[0] === 'presentation') {
      return {
        kind: 'iframe',
        src: `https://docs.google.com/presentation/d/${parts[2]}/embed`,
        provider: 'Google Slides',
        title: fallbackTitle || 'Google Slides',
      };
    }
    if (parts[0] === 'document' || parts[0] === 'spreadsheets') {
      return {
        kind: 'iframe',
        src: `https://docs.google.com/${parts[0]}/d/${parts[2]}/preview`,
        provider: parts[0] === 'document' ? 'Google Docs' : 'Google Sheets',
        title: fallbackTitle || 'Google document',
      };
    }
  }

  // Safe external link fallback (no arbitrary iframe injection)
  return {
    kind: 'link',
    href: parsed.toString(),
    host,
  };
}
