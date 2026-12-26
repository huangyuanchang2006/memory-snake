import { toPng } from 'html-to-image';

export type ExportErrorCode =
  | 'asset_load'
  | 'webkit_render'
  | 'canvas_memory'
  | 'share_aborted'
  | 'unknown';

export const EXPORT_ERROR_MESSAGES: Record<ExportErrorCode, string> = {
  asset_load: '部分插画未能加载完成，请重试加载后再导出。',
  webkit_render: '浏览器暂未完成画面绘制，请再点一次重试导出。',
  canvas_memory: '这张长卷内容较长，设备内存暂不支持高清绘制，请重试或改用精简版。',
  share_aborted: '已取消系统分享，你仍可长按下方成图保存到相册。',
  unknown: '导出图片时遇到异常，请稍后重试。',
};

export class ExportImageError extends Error {
  readonly code: ExportErrorCode;
  readonly userMessage: string;
  readonly retryable: boolean;
  readonly failedAssets: string[];
  readonly cause?: unknown;

  constructor(
    code: ExportErrorCode,
    options?: {
      message?: string;
      userMessage?: string;
      retryable?: boolean;
      failedAssets?: string[];
      cause?: unknown;
    },
  ) {
    const userMessage = options?.userMessage ?? EXPORT_ERROR_MESSAGES[code];
    super(options?.message ?? userMessage);
    this.name = 'ExportImageError';
    this.code = code;
    this.userMessage = userMessage;
    this.retryable = options?.retryable ?? code !== 'share_aborted';
    this.failedAssets = options?.failedAssets ?? [];
    this.cause = options?.cause;
  }
}

export function classifyExportError(err: unknown): ExportImageError {
  if (err instanceof ExportImageError) {
    return err;
  }

  const name = err instanceof Error ? err.name : typeof err === 'object' && err && 'name' in err ? String((err as { name: unknown }).name) : '';
  const rawMessage =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
        ? err
        : typeof err === 'object' && err && 'message' in err
          ? String((err as { message: unknown }).message)
          : '';
  const combined = `${name} ${rawMessage}`.toLowerCase();

  if (name === 'AbortError' || combined.includes('share canceled') || combined.includes('share cancelled') || combined.includes('aborted')) {
    return new ExportImageError('share_aborted', { cause: err, retryable: true });
  }

  if (
    combined.includes('data:,') ||
    combined.includes('canvas') && (combined.includes('memory') || combined.includes('area') || combined.includes('size') || combined.includes('exceed') || combined.includes('limit')) ||
    combined.includes('out of memory') ||
    combined.includes('quotaexceeded')
  ) {
    return new ExportImageError('canvas_memory', { cause: err });
  }

  if (
    combined.includes('fetch') ||
    combined.includes('network') ||
    combined.includes('404') ||
    combined.includes('non-image') ||
    combined.includes('asset') ||
    combined.includes('decode') ||
    combined.includes('image load') ||
    combined.includes('load image')
  ) {
    return new ExportImageError('asset_load', { cause: err });
  }

  if (
    name === 'SecurityError' ||
    name === 'InvalidStateError' ||
    combined.includes('foreignobject') ||
    combined.includes('tainted') ||
    combined.includes('webkit') ||
    combined.includes('svg') ||
    combined.includes('blank png')
  ) {
    return new ExportImageError('webkit_render', { cause: err });
  }

  return new ExportImageError('unknown', {
    message: rawMessage || EXPORT_ERROR_MESSAGES.unknown,
    cause: err,
  });
}

// Verified-only caches: failures, empty strings, and non-image responses are NEVER cached.
const verifiedDataUrlCache = new Map<string, string>();
const verifiedSpriteFrameCache = new Map<string, string>();

export function clearVerifiedAssetCache(): void {
  verifiedDataUrlCache.clear();
  verifiedSpriteFrameCache.clear();
}

export function getVerifiedAssetCacheSize(): number {
  return verifiedDataUrlCache.size;
}

export function getCachedAssetDataUrl(
  assetUrl: string,
  options?: { baseURI?: string; envBaseUrl?: string },
): string | null {
  if (isValidImageDataUrl(assetUrl)) return assetUrl;
  const resolvedUrl = resolveExportAssetUrl(assetUrl, options);
  const cached = verifiedDataUrlCache.get(resolvedUrl);
  return cached && isValidImageDataUrl(cached) ? cached : null;
}

export function getCachedSpriteFrameDataUrl(
  sheetAssetPath: string,
  frameIndex: number,
  totalFrames = 9,
  options?: { baseURI?: string; envBaseUrl?: string },
): string | null {
  const resolvedUrl = resolveExportAssetUrl(sheetAssetPath, options);
  const cached = verifiedSpriteFrameCache.get(`${resolvedUrl}#${frameIndex}/${totalFrames}`);
  return cached && isValidPngDataUrl(cached) ? cached : null;
}

export function isValidImageDataUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed.startsWith('data:image/')) return false;
  const commaIndex = trimmed.indexOf(',');
  if (commaIndex === -1) return false;
  const payload = trimmed.slice(commaIndex + 1).trim();
  return payload.length >= 16;
}

export function isValidPngDataUrl(value: unknown, minPayloadChars = 64): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed.startsWith('data:image/png;base64,')) return false;
  const payload = trimmed.slice('data:image/png;base64,'.length).trim();
  return payload.length >= minPayloadChars;
}

/**
 * Normalize app root URL so relative `art/...` assets resolve reliably even on
 * nested routes like `/payment/result` or `/payment/result/` as well as subpath
 * hosts (e.g. GitHub Pages `/memory-snake/`).
 */
export function normalizeArtBaseHref(
  baseURI?: string,
  envBaseUrl: string = typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL
    ? import.meta.env.BASE_URL
    : './',
): string | null {
  const effectiveBaseURI =
    baseURI ??
    (typeof document !== 'undefined' && document.baseURI
      ? document.baseURI
      : typeof window !== 'undefined' && window.location?.href
        ? window.location.href
        : null);

  if (!effectiveBaseURI) return null;

  try {
    const parsed = new URL(effectiveBaseURI);
    // Strip nested payment result paths so `./art/...` never resolves under `/payment/result/art/...`
    let pathname = parsed.pathname.replace(/\/payment(?:\/result)?\/?$/, '/');
    if (!pathname.endsWith('/')) {
      const lastSlash = pathname.lastIndexOf('/');
      pathname = lastSlash >= 0 ? pathname.slice(0, lastSlash + 1) : '/';
    }
    if (envBaseUrl && envBaseUrl.startsWith('/') && envBaseUrl !== '/') {
      pathname = envBaseUrl.endsWith('/') ? envBaseUrl : `${envBaseUrl}/`;
    }
    return `${parsed.origin}${pathname}`;
  } catch {
    return null;
  }
}

export function resolveExportAssetUrl(
  assetPath: string,
  options?: { baseURI?: string; envBaseUrl?: string },
): string {
  const trimmed = assetPath.trim();
  if (!trimmed) return '';
  if (/^(?:data:|blob:|https?:\/\/)/i.test(trimmed)) {
    return trimmed;
  }

  const envBase =
    options?.envBaseUrl ??
    (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL
      ? import.meta.env.BASE_URL
      : './');

  const cleaned = trimmed.replace(/^(?:\.\/)+/, '').replace(/^\/+/, '');
  const baseHref = normalizeArtBaseHref(options?.baseURI, envBase);
  if (baseHref) {
    try {
      return new URL(cleaned, baseHref).href;
    } catch {
      // fall through to relative fallback
    }
  }

  const prefix = envBase.endsWith('/') ? envBase : `${envBase}/`;
  return `${prefix}${cleaned}`;
}

export function inferImageMimeFromUrl(url: string): string {
  const clean = url.split(/[?#]/)[0]?.toLowerCase() ?? '';
  if (clean.endsWith('.webp')) return 'image/webp';
  if (clean.endsWith('.png')) return 'image/png';
  if (clean.endsWith('.jpg') || clean.endsWith('.jpeg')) return 'image/jpeg';
  if (clean.endsWith('.svg')) return 'image/svg+xml';
  if (clean.endsWith('.gif')) return 'image/gif';
  if (clean.endsWith('.avif')) return 'image/avif';
  return '';
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function blobToDataUrl(blob: Blob, fallbackMime: string): Promise<string> {
  const mime = blob.type && blob.type.startsWith('image/') ? blob.type : fallbackMime;
  if (!mime.startsWith('image/')) {
    throw new ExportImageError('asset_load', {
      message: `Non-image MIME type: ${blob.type || 'empty'}`,
    });
  }

  if (typeof FileReader !== 'undefined') {
    const raw = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('FileReader failed to read image blob'));
      reader.onloadend = () => {
        if (typeof reader.result === 'string') {
          resolve(reader.result);
        } else {
          reject(new Error('FileReader produced empty result'));
        }
      };
      reader.readAsDataURL(blob);
    });
    if (raw.startsWith('data:image/')) {
      return raw;
    }
    const comma = raw.indexOf(',');
    if (comma !== -1) {
      return `data:${mime};base64,${raw.slice(comma + 1)}`;
    }
  }

  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  if (bytes.length === 0) {
    throw new ExportImageError('asset_load', { message: 'Image blob is empty' });
  }
  return `data:${mime};base64,${bytesToBase64(bytes)}`;
}

export interface FetchAssetOptions {
  maxRetries?: number;
  retryDelayMs?: number;
  bypassCache?: boolean;
  fetchImpl?: typeof fetch;
  baseURI?: string;
  envBaseUrl?: string;
}

function sleep(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Fetch an image asset and convert it into a verified `data:image/...` URL.
 * Retries transient errors without cache-busting query strings and NEVER caches failures.
 */
export async function fetchAssetAsDataUrl(
  assetUrl: string,
  options: FetchAssetOptions = {},
): Promise<string> {
  if (isValidImageDataUrl(assetUrl)) {
    return assetUrl;
  }

  const resolvedUrl = resolveExportAssetUrl(assetUrl, {
    baseURI: options.baseURI,
    envBaseUrl: options.envBaseUrl,
  });
  if (!resolvedUrl) {
    throw new ExportImageError('asset_load', {
      message: 'Empty asset URL',
      failedAssets: [assetUrl],
    });
  }

  if (!options.bypassCache) {
    const cached = verifiedDataUrlCache.get(resolvedUrl);
    if (cached && isValidImageDataUrl(cached)) {
      return cached;
    }
  }

  const fetchFn = options.fetchImpl ?? (typeof fetch === 'function' ? fetch : undefined);
  if (!fetchFn) {
    throw new ExportImageError('asset_load', {
      message: 'fetch API is unavailable',
      failedAssets: [resolvedUrl],
    });
  }

  const maxRetries = options.maxRetries ?? 2;
  const retryDelayMs = options.retryDelayMs ?? 140;
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await fetchFn(resolvedUrl, {
        cache: attempt === 0 ? 'default' : 'no-store',
        credentials: 'same-origin',
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} while loading ${resolvedUrl}`);
      }
      const headerMime = (response.headers?.get?.('content-type') ?? '').split(';')[0].trim().toLowerCase();
      // Reject SPA HTML fallback responses (e.g. text/html returned with HTTP 200 on bad relative path).
      if (headerMime && !headerMime.startsWith('image/') && headerMime !== 'application/octet-stream') {
        throw new Error(`Non-image response (${headerMime}) for ${resolvedUrl}`);
      }
      const blob = await response.blob();
      if (!blob || blob.size === 0) {
        throw new Error(`Empty image payload for ${resolvedUrl}`);
      }
      const fallbackMime =
        headerMime.startsWith('image/') ? headerMime : inferImageMimeFromUrl(resolvedUrl);
      const dataUrl = await blobToDataUrl(blob, fallbackMime);
      if (!isValidImageDataUrl(dataUrl)) {
        throw new Error(`Invalid data URL produced for ${resolvedUrl}`);
      }
      verifiedDataUrlCache.set(resolvedUrl, dataUrl);
      return dataUrl;
    } catch (err) {
      lastError = err;
      if (attempt < maxRetries) {
        await sleep(retryDelayMs * (attempt + 1));
      }
    }
  }

  throw new ExportImageError('asset_load', {
    message: `Failed to fetch image asset ${resolvedUrl}`,
    failedAssets: [resolvedUrl],
    cause: lastError,
  });
}

export interface DecodedAssetResult {
  url: string;
  dataUrl: string;
  width: number;
  height: number;
}

export interface PreloadAssetOptions extends FetchAssetOptions {
  /** Convert decoded raster to a capped PNG data URL for rock-solid WebKit SVG foreignObject paint. */
  rasterizeToPng?: boolean;
  maxEdgePx?: number;
  createImageImpl?: () => HTMLImageElement;
}

async function loadAndDecodeHtmlImage(
  src: string,
  createImageImpl?: () => HTMLImageElement,
): Promise<HTMLImageElement> {
  const img = createImageImpl ? createImageImpl() : new Image();
  img.decoding = 'sync';

  await new Promise<void>((resolve, reject) => {
    let settled = false;
    let started = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    const fail = (reason: unknown) => {
      if (settled) return;
      settled = true;
      reject(reason instanceof Error ? reason : new Error('Image load error'));
    };
    const startDecode = () => {
      if (started || settled) return;
      started = true;
      img.onload = null;
      img.onerror = null;
      if (typeof img.decode === 'function') {
        img.decode().then(done, fail);
      } else {
        done();
      }
    };

    img.onload = startDecode;
    img.onerror = () => fail(new Error(`Image load failed for ${src.slice(0, 64)}`));
    img.src = src;

    // Handle images already synchronously complete (e.g. cached data URLs)
    if (img.complete && img.naturalWidth > 0) {
      startDecode();
    }
  });

  if (img.naturalWidth <= 0 || img.naturalHeight <= 0) {
    throw new Error('Decoded image has zero dimensions');
  }
  return img;
}

function tryRasterizeImageToPng(img: HTMLImageElement, maxEdgePx = 960): string | null {
  if (typeof document === 'undefined') return null;
  try {
    const srcW = img.naturalWidth;
    const srcH = img.naturalHeight;
    if (srcW <= 0 || srcH <= 0) return null;
    const scale = Math.min(1, maxEdgePx / Math.max(srcW, srcH));
    const width = Math.max(1, Math.round(srcW * scale));
    const height = Math.max(1, Math.round(srcH * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, width, height);
    const pngUrl = canvas.toDataURL('image/png');
    return isValidPngDataUrl(pngUrl) ? pngUrl : null;
  } catch {
    return null;
  }
}

/**
 * Fetch, verify, and decode an image asset via `img.decode()`.
 * Never caches failures; guarantees `naturalWidth > 0`.
 */
export async function preloadAndDecodeImage(
  assetUrl: string,
  options: PreloadAssetOptions = {},
): Promise<DecodedAssetResult> {
  const resolvedUrl = resolveExportAssetUrl(assetUrl, {
    baseURI: options.baseURI,
    envBaseUrl: options.envBaseUrl,
  });

  const rawDataUrl = await fetchAssetAsDataUrl(resolvedUrl, options);
  const canDecode = typeof Image !== 'undefined' || Boolean(options.createImageImpl);

  if (!canDecode) {
    return { url: resolvedUrl, dataUrl: rawDataUrl, width: 0, height: 0 };
  }

  try {
    const img = await loadAndDecodeHtmlImage(rawDataUrl, options.createImageImpl);
    let finalDataUrl = rawDataUrl;

    // On WebKit or when explicitly requested, rasterize WebP to a capped PNG data URL
    // so SVG <foreignObject> never hits WebKit's async WebP paint delay.
    if (options.rasterizeToPng && rawDataUrl.startsWith('data:image/webp')) {
      const png = tryRasterizeImageToPng(img, options.maxEdgePx ?? 960);
      if (png) {
        finalDataUrl = png;
        verifiedDataUrlCache.set(resolvedUrl, png);
      }
    }

    return {
      url: resolvedUrl,
      dataUrl: finalDataUrl,
      width: img.naturalWidth,
      height: img.naturalHeight,
    };
  } catch (err) {
    // Evict if decode proved the bytes were corrupt or unreadable.
    verifiedDataUrlCache.delete(resolvedUrl);
    throw new ExportImageError('asset_load', {
      message: `Image decode failed for ${resolvedUrl}`,
      failedAssets: [resolvedUrl],
      cause: err,
    });
  }
}

/**
 * Extract one frame from a vertical sprite sheet (e.g. `art/pet/plum.webp`, 9 frames)
 * into a standalone verified `data:image/png` so WebKit SVG foreignObject never
 * misrenders CSS `background-size: 100% 900%`.
 */
export async function extractSpriteFrameDataUrl(
  sheetAssetPath: string,
  frameIndex: number,
  totalFrames = 9,
  options: PreloadAssetOptions = {},
): Promise<string | null> {
  const resolvedUrl = resolveExportAssetUrl(sheetAssetPath, {
    baseURI: options.baseURI,
    envBaseUrl: options.envBaseUrl,
  });
  const cacheKey = `${resolvedUrl}#${frameIndex}/${totalFrames}`;
  if (!options.bypassCache) {
    const cached = verifiedSpriteFrameCache.get(cacheKey);
    if (cached && isValidPngDataUrl(cached)) {
      return cached;
    }
  }

  const sheetDataUrl = await fetchAssetAsDataUrl(resolvedUrl, options);
  if (typeof document === 'undefined' || (typeof Image === 'undefined' && !options.createImageImpl)) {
    return null;
  }

  const img = await loadAndDecodeHtmlImage(sheetDataUrl, options.createImageImpl);
  const clampedFrame = Math.max(0, Math.min(totalFrames - 1, Math.floor(frameIndex)));
  const frameWidth = img.naturalWidth;
  const frameHeight = Math.floor(img.naturalHeight / totalFrames);
  if (frameWidth <= 0 || frameHeight <= 0) {
    return null;
  }

  const canvas = document.createElement('canvas');
  canvas.width = frameWidth;
  canvas.height = frameHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return null;
  }

  ctx.clearRect(0, 0, frameWidth, frameHeight);
  ctx.drawImage(
    img,
    0,
    clampedFrame * frameHeight,
    frameWidth,
    frameHeight,
    0,
    0,
    frameWidth,
    frameHeight,
  );
  const pngUrl = canvas.toDataURL('image/png');
  if (!isValidPngDataUrl(pngUrl)) {
    return null;
  }

  verifiedSpriteFrameCache.set(cacheKey, pngUrl);
  return pngUrl;
}

const CSS_URL_PATTERN = /url\(\s*(['"]?)([^'")]+?)\1\s*\)/g;

export function extractCssUrls(cssValue: string): string[] {
  const urls: string[] = [];
  if (!cssValue || cssValue === 'none') return urls;
  CSS_URL_PATTERN.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = CSS_URL_PATTERN.exec(cssValue)) !== null) {
    const candidate = match[2]?.trim();
    if (candidate && !candidate.startsWith('data:')) {
      urls.push(candidate);
    }
  }
  return urls;
}

export async function inlineCssBackgroundUrls(
  cssValue: string,
  options: PreloadAssetOptions = {},
): Promise<string> {
  const urls = extractCssUrls(cssValue);
  if (urls.length === 0) return cssValue;

  let result = cssValue;
  const uniqueUrls = Array.from(new Set(urls));
  for (const rawUrl of uniqueUrls) {
    const decoded = await preloadAndDecodeImage(rawUrl, options);
    result = result.replace(CSS_URL_PATTERN, (full, _quote, captured) => {
      if (captured.trim() === rawUrl) {
        return `url("${decoded.dataUrl}")`;
      }
      return full;
    });
  }
  return result;
}

/**
 * Walk every `<img>` and CSS `background`/`background-image` inside `root`,
 * explicitly converting all non-data URLs into verified `data:` URLs before
 * `html-to-image` touches the tree — completely bypassing `html-to-image`'s
 * poisoned internal failure cache.
 *
 * Returns a `restore()` callback that MUST be called in `finally`.
 */
export async function inlineNodeImagesForExport(
  root: HTMLElement,
  options: PreloadAssetOptions = {},
): Promise<{ inlinedCount: number; restore: () => void }> {
  const restorers: Array<() => void> = [];
  let inlinedCount = 0;

  const restore = () => {
    for (let i = restorers.length - 1; i >= 0; i--) {
      try {
        restorers[i]();
      } catch {
        // best-effort DOM restoration
      }
    }
  };

  try {
    const elements: HTMLElement[] = [root, ...Array.from(root.querySelectorAll<HTMLElement>('*'))];

    // 1. Inline all <img> elements and wait for decode
    for (const el of elements) {
      if (el.tagName !== 'IMG') continue;
      const img = el as HTMLImageElement;
      const explicitAssetSrc = img.getAttribute('data-asset-src')?.trim();
      const rawSrc = explicitAssetSrc || img.getAttribute('src')?.trim() || img.currentSrc || img.src;
      if (!rawSrc) continue;

      if (isValidImageDataUrl(img.src)) {
        if (typeof img.decode === 'function' && img.complete && img.naturalWidth > 0) {
          await img.decode().catch(() => undefined);
        }
        continue;
      }

      const prevSrcAttr = img.getAttribute('src');
      const prevSrcsetAttr = img.getAttribute('srcset');
      const decoded = await preloadAndDecodeImage(rawSrc, options);

      restorers.push(() => {
        if (prevSrcAttr === null) img.removeAttribute('src');
        else img.setAttribute('src', prevSrcAttr);
        if (prevSrcsetAttr === null) img.removeAttribute('srcset');
        else img.setAttribute('srcset', prevSrcsetAttr);
      });

      img.removeAttribute('srcset');
      img.setAttribute('src', decoded.dataUrl);
      if (typeof img.decode === 'function') {
        await img.decode().catch(() => undefined);
      }
      inlinedCount += 1;
    }

    // 2. Inline all CSS background / background-image url(...) rules
    for (const el of elements) {
      const inlineBg = el.style?.background;
      const inlineBgImage = el.style?.backgroundImage;
      const computedBgImage =
        typeof window !== 'undefined' && typeof window.getComputedStyle === 'function'
          ? window.getComputedStyle(el).backgroundImage
          : '';

      if (inlineBg && extractCssUrls(inlineBg).length > 0) {
        const original = inlineBg;
        const inlined = await inlineCssBackgroundUrls(inlineBg, options);
        restorers.push(() => {
          el.style.background = original;
        });
        el.style.background = inlined;
        inlinedCount += 1;
      } else if (inlineBgImage && extractCssUrls(inlineBgImage).length > 0) {
        const original = inlineBgImage;
        const inlined = await inlineCssBackgroundUrls(inlineBgImage, options);
        restorers.push(() => {
          el.style.backgroundImage = original;
        });
        el.style.backgroundImage = inlined;
        inlinedCount += 1;
      } else if (computedBgImage && extractCssUrls(computedBgImage).length > 0) {
        const original = el.style.backgroundImage;
        const inlined = await inlineCssBackgroundUrls(computedBgImage, options);
        restorers.push(() => {
          el.style.backgroundImage = original;
        });
        el.style.backgroundImage = inlined;
        inlinedCount += 1;
      }
    }

    return { inlinedCount, restore };
  } catch (err) {
    restore();
    throw classifyExportError(err);
  }
}

export interface ExportPlatformInfo {
  isWebKit: boolean;
  isIOS: boolean;
  isMobile: boolean;
  canShareFiles: boolean;
}

export function detectExportPlatform(
  nav: Partial<Navigator> | undefined = typeof navigator !== 'undefined' ? navigator : undefined,
): ExportPlatformInfo {
  const ua = nav?.userAgent ?? '';
  const platform = nav?.platform ?? '';
  const maxTouchPoints = nav?.maxTouchPoints ?? 0;

  const isIOS =
    /iP(hone|ad|od)/i.test(ua) ||
    (/Macintosh/i.test(ua) && maxTouchPoints > 1) ||
    /iP(hone|ad|od)/i.test(platform);
  const isSafariEngine =
    /AppleWebKit/i.test(ua) &&
    !/Chrome|CriOS|Chromium|Edg|OPR|Android/i.test(ua);
  const isWebKit = isIOS || isSafariEngine;
  const isMobile = isIOS || /Android|Mobile|iPhone|iPad/i.test(ua) || maxTouchPoints > 1;

  let canShareFiles = false;
  if (
    nav &&
    typeof nav.share === 'function' &&
    typeof nav.canShare === 'function' &&
    typeof File !== 'undefined'
  ) {
    try {
      const probe = new File([new Uint8Array([137, 80, 78, 71])], 'probe.png', {
        type: 'image/png',
      });
      canShareFiles = Boolean(nav.canShare({ files: [probe] }));
    } catch {
      canShareFiles = false;
    }
  }

  return { isWebKit, isIOS, isMobile, canShareFiles };
}

export function dataUrlToPngBlob(dataUrl: string): Blob {
  if (!isValidPngDataUrl(dataUrl, 4)) {
    throw new ExportImageError('webkit_render', {
      message: 'Exported data URL is not a valid PNG',
    });
  }
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  let bytes: Uint8Array<ArrayBuffer>;
  if (typeof atob === 'function') {
    const binary = atob(base64);
    bytes = new Uint8Array(new ArrayBuffer(binary.length));
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
  } else {
    const buf = Buffer.from(base64, 'base64');
    bytes = new Uint8Array(new ArrayBuffer(buf.length));
    bytes.set(buf);
  }
  return new Blob([bytes], { type: 'image/png' });
}

export function dataUrlToPngFile(dataUrl: string, filename: string): File {
  const blob = dataUrlToPngBlob(dataUrl);
  return new File([blob], filename, { type: 'image/png' });
}

export function computeSafePixelRatio(
  width: number,
  height: number,
  requestedRatio: number,
  isWebKit: boolean,
): number {
  if (width <= 0 || height <= 0) return requestedRatio;
  // iOS Safari / WebKit enforces strict total canvas pixel area caps (~16.7M on older devices).
  const maxPixels = isWebKit ? 10_000_000 : 24_000_000;
  const maxEdge = isWebKit ? 4096 : 8192;
  let ratio = requestedRatio;
  if (width * ratio > maxEdge) {
    ratio = Math.min(ratio, maxEdge / width);
  }
  if (height * ratio > maxEdge) {
    ratio = Math.min(ratio, maxEdge / height);
  }
  const area = width * height * ratio * ratio;
  if (area > maxPixels) {
    ratio = Math.min(ratio, Math.sqrt(maxPixels / (width * height)));
  }
  return Math.max(1, Math.round(ratio * 100) / 100);
}

async function waitAnimationFrames(count: number): Promise<void> {
  if (typeof requestAnimationFrame !== 'function') return;
  for (let i = 0; i < count; i++) {
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  }
}

export interface ExportNodeToPngOptions {
  pixelRatio?: number;
  backgroundColor?: string;
  maxRetries?: number;
  retryDelayMs?: number;
  fetchImpl?: typeof fetch;
  baseURI?: string;
  toPngImpl?: typeof toPng;
  platform?: ExportPlatformInfo;
  minValidDataUrlChars?: number;
}

export interface ExportNodeResult {
  dataUrl: string;
  blob: Blob;
  pixelRatio: number;
  passes: number;
}

/**
 * Overhauled WebKit/iOS Safari-safe PNG exporter:
 * 1. Walks & inlines every `<img>` and CSS `background-image` to verified `data:` URLs
 *    using our own non-poisoned cache + retry logic.
 * 2. Invokes `toPng` with `cacheBust: false` and `skipFonts: true` (zero external fetches).
 * 3. Runs a clean SVG `<foreignObject>` warm-up pass on WebKit/Safari so the very first
 *    export never drops embedded images.
 * 4. Automatically downgrades `pixelRatio` on canvas memory errors and classifies every failure.
 */
export async function exportNodeToPng(
  node: HTMLElement,
  options: ExportNodeToPngOptions = {},
): Promise<ExportNodeResult> {
  const platform = options.platform ?? detectExportPlatform();
  const renderFn = options.toPngImpl ?? toPng;
  const backgroundColor = options.backgroundColor ?? '#FAF5EB';
  const minValidChars = options.minValidDataUrlChars ?? 64;

  const width = node.offsetWidth || node.clientWidth || 380;
  const height = node.offsetHeight || node.clientHeight || 520;
  const requestedRatio = options.pixelRatio ?? 2;
  const primaryRatio = computeSafePixelRatio(width, height, requestedRatio, platform.isWebKit);

  const { restore } = await inlineNodeImagesForExport(node, {
    maxRetries: options.maxRetries ?? 2,
    retryDelayMs: options.retryDelayMs ?? 140,
    fetchImpl: options.fetchImpl,
    baseURI: options.baseURI,
    rasterizeToPng: platform.isWebKit,
  });

  try {
    await waitAnimationFrames(platform.isWebKit ? 2 : 1);

    const runRender = async (ratio: number): Promise<{ dataUrl: string; passes: number }> => {
      const renderOptions = {
        pixelRatio: ratio,
        cacheBust: false,
        backgroundColor,
        skipFonts: true,
      };

      if (!platform.isWebKit) {
        const dataUrl = await renderFn(node, renderOptions);
        if (dataUrl === 'data:,') {
          throw new ExportImageError('canvas_memory', { message: 'Canvas returned empty data:,' });
        }
        if (!isValidPngDataUrl(dataUrl, minValidChars)) {
          throw new ExportImageError('webkit_render', {
            message: 'Blank PNG produced during export',
          });
        }
        return { dataUrl, passes: 1 };
      }

      // WebKit/Safari SVG <foreignObject> warm-up: first pass primes WebKit's SVG image
      // decoder cache; second pass captures painted images; optional 3rd pass if byte length
      // grew significantly (>5%), capping total passes at 3.
      let bestUrl = '';
      let passes = 0;
      const maxPasses = 3;

      for (let i = 0; i < maxPasses; i++) {
        passes += 1;
        const candidate = await renderFn(node, renderOptions);
        if (candidate === 'data:,') {
          throw new ExportImageError('canvas_memory', { message: 'WebKit canvas returned data:,' });
        }
        const prevLen = bestUrl.length;
        if (candidate.length >= prevLen) {
          bestUrl = candidate;
        }
        // Always execute at least 2 passes on WebKit so pass 1 warms SVG foreignObject decoding.
        if (i === 0) {
          await waitAnimationFrames(1);
          continue;
        }
        // Stabilized once growth between pass 2 and pass 1 is modest and valid PNG is ready.
        if (prevLen > 0 && candidate.length <= prevLen * 1.05 && isValidPngDataUrl(bestUrl, minValidChars)) {
          break;
        }
        await waitAnimationFrames(1);
      }

      if (!isValidPngDataUrl(bestUrl, minValidChars)) {
        throw new ExportImageError('webkit_render', {
          message: 'WebKit produced an empty or invalid PNG',
        });
      }
      return { dataUrl: bestUrl, passes };
    };

    try {
      const { dataUrl, passes } = await runRender(primaryRatio);
      return {
        dataUrl,
        blob: dataUrlToPngBlob(dataUrl),
        pixelRatio: primaryRatio,
        passes,
      };
    } catch (firstErr) {
      const classified = classifyExportError(firstErr);
      if (classified.code === 'canvas_memory' && primaryRatio > 1) {
        const { dataUrl, passes } = await runRender(1);
        return {
          dataUrl,
          blob: dataUrlToPngBlob(dataUrl),
          pixelRatio: 1,
          passes,
        };
      }
      throw classified;
    }
  } finally {
    restore();
  }
}

export function triggerPngDownload(dataUrl: string, filename: string): void {
  const link = document.createElement('a');
  link.download = filename;
  link.rel = 'noopener';

  let objectUrl: string | null = null;
  if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    try {
      const blob = dataUrlToPngBlob(dataUrl);
      objectUrl = URL.createObjectURL(blob);
      link.href = objectUrl;
    } catch {
      link.href = dataUrl;
    }
  } else {
    link.href = dataUrl;
  }

  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  if (objectUrl && typeof window !== 'undefined') {
    window.setTimeout(() => {
      try {
        URL.revokeObjectURL(objectUrl!);
      } catch {
        // ignore
      }
    }, 10_000);
  }
}

export async function sharePngViaSystemSheet(
  dataUrl: string,
  filename: string,
  title: string,
  nav: Partial<Navigator> | undefined = typeof navigator !== 'undefined' ? navigator : undefined,
): Promise<'shared' | 'unsupported'> {
  if (!nav || typeof nav.share !== 'function' || typeof File === 'undefined') {
    return 'unsupported';
  }
  const file = dataUrlToPngFile(dataUrl, filename);
  if (typeof nav.canShare === 'function') {
    let supported = false;
    try {
      supported = Boolean(nav.canShare({ files: [file] }));
    } catch {
      supported = false;
    }
    if (!supported) {
      return 'unsupported';
    }
  }

  try {
    await nav.share({ files: [file], title });
    return 'shared';
  } catch (err) {
    throw classifyExportError(err);
  }
}
