import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  EXPORT_ERROR_MESSAGES,
  ExportImageError,
  classifyExportError,
  clearVerifiedAssetCache,
  computeSafePixelRatio,
  dataUrlToPngBlob,
  dataUrlToPngFile,
  detectExportPlatform,
  exportNodeToPng,
  extractCssUrls,
  fetchAssetAsDataUrl,
  getCachedAssetDataUrl,
  getVerifiedAssetCacheSize,
  inlineCssBackgroundUrls,
  inlineNodeImagesForExport,
  isValidImageDataUrl,
  isValidPngDataUrl,
  normalizeArtBaseHref,
  preloadAndDecodeImage,
  resolveExportAssetUrl,
  sharePngViaSystemSheet,
  triggerPngDownload,
} from './exportImage';

const TINY_PNG_BYTES = new Uint8Array([
  137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0,
  0, 0, 31, 21, 196, 137, 0, 0, 0, 13, 73, 68, 65, 84, 120, 156, 99, 248, 255, 255, 63, 0, 5, 254,
  2, 254, 167, 53, 129, 132, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130,
]);

const VALID_PNG_DATA_URL = `data:image/png;base64,${Buffer.from(TINY_PNG_BYTES).toString('base64')}`;
const LARGER_PNG_DATA_URL = `data:image/png;base64,${Buffer.from(
  new Uint8Array([...TINY_PNG_BYTES, ...new Uint8Array(120).fill(65)]),
).toString('base64')}`;

function makeImageResponse(
  bytes: Uint8Array<ArrayBuffer> = TINY_PNG_BYTES,
  contentType = 'image/webp',
  status = 200,
): Response {
  const copy = new Uint8Array(new ArrayBuffer(bytes.length));
  copy.set(bytes);
  const blob = new Blob([copy], { type: contentType });
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers({ 'content-type': contentType }),
    blob: async () => blob,
  } as unknown as Response;
}

function makeFakeElement(
  tagName: string,
  opts?: {
    attrs?: Record<string, string>;
    style?: { background?: string; backgroundImage?: string };
    children?: FakeElement[];
    naturalWidth?: number;
    naturalHeight?: number;
    complete?: boolean;
    decodeImpl?: () => Promise<void>;
  },
) {
  const attrs = new Map<string, string>(Object.entries(opts?.attrs ?? {}));
  const style = {
    background: opts?.style?.background ?? '',
    backgroundImage: opts?.style?.backgroundImage ?? '',
  };
  const children = opts?.children ?? [];

  const el: FakeElement = {
    tagName: tagName.toUpperCase(),
    style,
    offsetWidth: 380,
    offsetHeight: 540,
    clientWidth: 380,
    clientHeight: 540,
    naturalWidth: opts?.naturalWidth ?? 144,
    naturalHeight: opts?.naturalHeight ?? 144,
    complete: opts?.complete ?? true,
    get src() {
      return attrs.get('src') ?? '';
    },
    set src(value: string) {
      attrs.set('src', value);
    },
    get currentSrc() {
      return attrs.get('src') ?? '';
    },
    getAttribute(name: string) {
      return attrs.has(name) ? attrs.get(name)! : null;
    },
    setAttribute(name: string, value: string) {
      attrs.set(name, value);
    },
    removeAttribute(name: string) {
      attrs.delete(name);
    },
    querySelectorAll() {
      const flat: FakeElement[] = [];
      const walk = (nodes: FakeElement[]) => {
        for (const n of nodes) {
          flat.push(n);
          walk(n._children);
        }
      };
      walk(children);
      return flat;
    },
    decode: opts?.decodeImpl ?? vi.fn(async () => undefined),
    _children: children,
  };
  return el;
}

interface FakeElement {
  tagName: string;
  style: { background: string; backgroundImage: string };
  offsetWidth: number;
  offsetHeight: number;
  clientWidth: number;
  clientHeight: number;
  naturalWidth: number;
  naturalHeight: number;
  complete: boolean;
  src: string;
  currentSrc: string;
  getAttribute: (name: string) => string | null;
  setAttribute: (name: string, value: string) => void;
  removeAttribute: (name: string) => void;
  querySelectorAll: () => FakeElement[];
  decode: () => Promise<void>;
  _children: FakeElement[];
}

describe('exportImage URL normalization & validation', () => {
  beforeEach(() => {
    clearVerifiedAssetCache();
  });

  it('normalizes relative art paths safely across /, /payment/result, /payment/result/ and subpath hosts', () => {
    expect(
      resolveExportAssetUrl('./art/apple-hill.webp', {
        baseURI: 'https://www.snack-snake.site/',
        envBaseUrl: './',
      }),
    ).toBe('https://www.snack-snake.site/art/apple-hill.webp');

    expect(
      resolveExportAssetUrl('./art/orchard/happy_apple.webp', {
        baseURI: 'https://www.snack-snake.site/payment/result?out_trade_no=SS20260001',
        envBaseUrl: './',
      }),
    ).toBe('https://www.snack-snake.site/art/orchard/happy_apple.webp');

    expect(
      resolveExportAssetUrl('art/pet/plum.webp', {
        baseURI: 'https://www.snack-snake.site/payment/result/',
        envBaseUrl: './',
      }),
    ).toBe('https://www.snack-snake.site/art/pet/plum.webp');

    expect(
      resolveExportAssetUrl('./art/pet/A3.webp', {
        baseURI: 'https://user.github.io/memory-snake/payment/result',
        envBaseUrl: './',
      }),
    ).toBe('https://user.github.io/memory-snake/art/pet/A3.webp');

    expect(normalizeArtBaseHref('https://www.snack-snake.site/index.html', './')).toBe(
      'https://www.snack-snake.site/',
    );
  });

  it('preserves data:, blob:, and http(s) URLs and falls back cleanly in SSR', () => {
    expect(resolveExportAssetUrl(VALID_PNG_DATA_URL)).toBe(VALID_PNG_DATA_URL);
    expect(resolveExportAssetUrl('blob:https://www.snack-snake.site/123')).toBe(
      'blob:https://www.snack-snake.site/123',
    );
    expect(resolveExportAssetUrl('https://cdn.example.com/a.webp')).toBe(
      'https://cdn.example.com/a.webp',
    );
    expect(resolveExportAssetUrl('art/apple-hill.webp', { envBaseUrl: './' })).toBe(
      './art/apple-hill.webp',
    );
    expect(isValidImageDataUrl(VALID_PNG_DATA_URL)).toBe(true);
    expect(isValidImageDataUrl('data:image/png;base64,')).toBe(false);
    expect(isValidImageDataUrl('data:text/html;base64,PGh0bWw+PC9odG1sPg==')).toBe(false);
    expect(isValidPngDataUrl(VALID_PNG_DATA_URL)).toBe(true);
    expect(isValidPngDataUrl('data:,')).toBe(false);
  });
});

describe('fetchAssetAsDataUrl & zero failure cache poisoning', () => {
  beforeEach(() => {
    clearVerifiedAssetCache();
  });

  it('retries transient fetch errors without cache-busting query strings and caches only valid data URLs', async () => {
    const requestedUrls: string[] = [];
    let attempt = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      requestedUrls.push(String(input));
      attempt += 1;
      if (attempt === 1) {
        return makeImageResponse(new Uint8Array(), 'image/webp', 503);
      }
      return makeImageResponse(TINY_PNG_BYTES, 'image/webp', 200);
    }) as unknown as typeof fetch;

    const dataUrl = await fetchAssetAsDataUrl('./art/apple-hill.webp', {
      baseURI: 'https://www.snack-snake.site/',
      fetchImpl: fetchMock,
      maxRetries: 2,
      retryDelayMs: 0,
    });

    expect(dataUrl.startsWith('data:image/webp;base64,')).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    // Must NEVER mangle URLs with ?timestamp cacheBust query strings
    expect(requestedUrls).toEqual([
      'https://www.snack-snake.site/art/apple-hill.webp',
      'https://www.snack-snake.site/art/apple-hill.webp',
    ]);
    expect(getVerifiedAssetCacheSize()).toBe(1);

    // Subsequent call uses verified cache without re-fetching
    const cachedUrl = await fetchAssetAsDataUrl('./art/apple-hill.webp', {
      baseURI: 'https://www.snack-snake.site/',
      fetchImpl: fetchMock,
    });
    expect(cachedUrl).toBe(dataUrl);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(
      getCachedAssetDataUrl('./art/apple-hill.webp', { baseURI: 'https://www.snack-snake.site/' }),
    ).toBe(dataUrl);
  });

  it('proves NO failure cache poisoning: recovers cleanly after all retries fail and network returns', async () => {
    let online = false;
    const fetchMock = vi.fn(async () => {
      if (!online) {
        throw new Error('Network offline');
      }
      return makeImageResponse(TINY_PNG_BYTES, 'image/png', 200);
    }) as unknown as typeof fetch;

    await expect(
      fetchAssetAsDataUrl('./art/orchard/calm_dew.webp', {
        baseURI: 'https://www.snack-snake.site/',
        fetchImpl: fetchMock,
        maxRetries: 1,
        retryDelayMs: 0,
      }),
    ).rejects.toMatchObject({
      name: 'ExportImageError',
      code: 'asset_load',
    });

    // Failure must NEVER poison cache
    expect(getVerifiedAssetCacheSize()).toBe(0);

    // Network recovers -> retry succeeds immediately!
    online = true;
    const recovered = await fetchAssetAsDataUrl('./art/orchard/calm_dew.webp', {
      baseURI: 'https://www.snack-snake.site/',
      fetchImpl: fetchMock,
      maxRetries: 0,
      retryDelayMs: 0,
    });
    expect(isValidImageDataUrl(recovered)).toBe(true);
    expect(getVerifiedAssetCacheSize()).toBe(1);
  });

  it('rejects HTTP 200 text/html SPA fallback responses as asset_load errors', async () => {
    const htmlBytes = new TextEncoder().encode('<!doctype html><html><body>SPA</body></html>');
    const fetchMock = vi.fn(async () =>
      makeImageResponse(htmlBytes, 'text/html; charset=utf-8', 200),
    ) as unknown as typeof fetch;

    await expect(
      fetchAssetAsDataUrl('./art/missing.webp', {
        baseURI: 'https://www.snack-snake.site/',
        fetchImpl: fetchMock,
        maxRetries: 0,
      }),
    ).rejects.toMatchObject({
      code: 'asset_load',
    });
    expect(getVerifiedAssetCacheSize()).toBe(0);
  });
});

describe('preloadAndDecodeImage', () => {
  beforeEach(() => {
    clearVerifiedAssetCache();
  });

  it('fetches and awaits img.decode() and returns decoded dimensions', async () => {
    const decodeSpy = vi.fn(async () => undefined);
    const fetchMock = vi.fn(async () =>
      makeImageResponse(TINY_PNG_BYTES, 'image/webp', 200),
    ) as unknown as typeof fetch;

    const createImageImpl = () => {
      let currentSrc = '';
      let isComplete = false;
      const fakeImg: {
        decoding: string;
        naturalWidth: number;
        naturalHeight: number;
        readonly complete: boolean;
        decode: () => Promise<void>;
        onload: ((ev: Event) => void) | null;
        onerror: ((ev: Event) => void) | null;
        src: string;
      } = {
        decoding: 'async',
        naturalWidth: 144,
        naturalHeight: 144,
        get complete() {
          return isComplete;
        },
        decode: decodeSpy,
        onload: null,
        onerror: null,
        get src() {
          return currentSrc;
        },
        set src(value: string) {
          currentSrc = value;
          isComplete = true;
          queueMicrotask(() => fakeImg.onload?.(new Event('load')));
        },
      };
      return fakeImg as unknown as HTMLImageElement;
    };

    const result = await preloadAndDecodeImage('./art/orchard/happy_apple.webp', {
      baseURI: 'https://www.snack-snake.site/',
      fetchImpl: fetchMock,
      createImageImpl,
    });

    expect(decodeSpy).toHaveBeenCalledTimes(1);
    expect(result.width).toBe(144);
    expect(result.height).toBe(144);
    expect(isValidImageDataUrl(result.dataUrl)).toBe(true);
  });

  it('evicts verified cache and throws asset_load when img.decode() rejects so retry can recover', async () => {
    let corrupt = true;
    const fetchMock = vi.fn(async () =>
      makeImageResponse(TINY_PNG_BYTES, 'image/webp', 200),
    ) as unknown as typeof fetch;

    const createImageImpl = () => {
      let isComplete = false;
      const fakeImg: {
        decoding: string;
        naturalWidth: number;
        naturalHeight: number;
        readonly complete: boolean;
        decode: () => Promise<void>;
        onload: ((ev: Event) => void) | null;
        onerror: ((ev: Event) => void) | null;
        src: string;
      } = {
        decoding: 'async',
        naturalWidth: 144,
        naturalHeight: 144,
        get complete() {
          return isComplete;
        },
        decode: async () => {
          if (corrupt) throw new Error('DOMException: decode failed');
        },
        onload: null,
        onerror: null,
        get src() {
          return '';
        },
        set src(_value: string) {
          isComplete = true;
          queueMicrotask(() => fakeImg.onload?.(new Event('load')));
        },
      };
      return fakeImg as unknown as HTMLImageElement;
    };

    await expect(
      preloadAndDecodeImage('./art/corrupt.webp', {
        baseURI: 'https://www.snack-snake.site/',
        fetchImpl: fetchMock,
        createImageImpl,
        maxRetries: 0,
      }),
    ).rejects.toMatchObject({ code: 'asset_load' });
    expect(getVerifiedAssetCacheSize()).toBe(0);

    corrupt = false;
    const recovered = await preloadAndDecodeImage('./art/corrupt.webp', {
      baseURI: 'https://www.snack-snake.site/',
      fetchImpl: fetchMock,
      createImageImpl,
      maxRetries: 0,
    });
    expect(recovered.width).toBe(144);
    expect(getVerifiedAssetCacheSize()).toBe(1);
  });
});

describe('inlineNodeImagesForExport & exportNodeToPng pipeline', () => {
  beforeEach(() => {
    clearVerifiedAssetCache();
  });

  it('extracts and inlines CSS background urls and DOM <img> tags, then restores original DOM cleanly', async () => {
    expect(extractCssUrls('linear-gradient(#000, #fff), url("./art/bg-greenhouse-rain.webp")')).toEqual([
      './art/bg-greenhouse-rain.webp',
    ]);
    expect(extractCssUrls(`url("${VALID_PNG_DATA_URL}")`)).toEqual([]);

    const fetchMock = vi.fn(async () =>
      makeImageResponse(TINY_PNG_BYTES, 'image/webp', 200),
    ) as unknown as typeof fetch;

    const inlinedCss = await inlineCssBackgroundUrls(
      'linear-gradient(#284a50, #355759), url(./art/bg-greenhouse-rain.webp)',
      { baseURI: 'https://www.snack-snake.site/', fetchImpl: fetchMock },
    );
    expect(inlinedCss).toContain('url("data:image/webp;base64,');

    const imgDecode = vi.fn(async () => undefined);
    const imgChild = makeFakeElement('img', {
      attrs: { src: './art/orchard/happy_apple.webp', srcset: './art/orchard/happy_apple.webp 2x' },
      decodeImpl: imgDecode,
    });
    const bgChild = makeFakeElement('div', {
      style: { backgroundImage: 'url("./art/card3-molt-teal-swatch.webp")' },
    });
    const root = makeFakeElement('div', { children: [imgChild, bgChild] });

    const { inlinedCount, restore } = await inlineNodeImagesForExport(
      root as unknown as HTMLElement,
      { baseURI: 'https://www.snack-snake.site/', fetchImpl: fetchMock },
    );

    expect(inlinedCount).toBe(2);
    expect(imgChild.getAttribute('src')?.startsWith('data:image/webp;base64,')).toBe(true);
    expect(imgChild.getAttribute('srcset')).toBeNull();
    expect(bgChild.style.backgroundImage).toContain('data:image/webp;base64,');
    expect(imgDecode).toHaveBeenCalledTimes(1);

    restore();
    expect(imgChild.getAttribute('src')).toBe('./art/orchard/happy_apple.webp');
    expect(imgChild.getAttribute('srcset')).toBe('./art/orchard/happy_apple.webp 2x');
    expect(bgChild.style.backgroundImage).toBe('url("./art/card3-molt-teal-swatch.webp")');
  });

  it('calls toPng with cacheBust: false and performs WebKit warm-up passes until output stabilizes', async () => {
    const fetchMock = vi.fn(async () =>
      makeImageResponse(TINY_PNG_BYTES, 'image/webp', 200),
    ) as unknown as typeof fetch;
    const imgChild = makeFakeElement('img', { attrs: { src: './art/apple-hill.webp' } });
    const root = makeFakeElement('div', { children: [imgChild] });

    const observedOptions: Array<Record<string, unknown>> = [];
    let callNum = 0;
    const toPngMock = vi.fn(async (node: HTMLElement, opts?: Record<string, unknown>) => {
      observedOptions.push(opts ?? {});
      // Verify <img> was already inlined to data URL BEFORE html-to-image ran!
      const el = node as unknown as FakeElement;
      expect(el._children[0].getAttribute('src')?.startsWith('data:image/')).toBe(true);
      callNum += 1;
      // Pass 1 simulates WebKit pre-paint smaller output; Pass 2 & 3 stabilize at full size
      return callNum === 1 ? VALID_PNG_DATA_URL : LARGER_PNG_DATA_URL;
    });

    const result = await exportNodeToPng(root as unknown as HTMLElement, {
      baseURI: 'https://www.snack-snake.site/',
      fetchImpl: fetchMock,
      toPngImpl: toPngMock as unknown as typeof import('html-to-image').toPng,
      platform: { isWebKit: true, isIOS: true, isMobile: true, canShareFiles: true },
    });

    expect(result.dataUrl).toBe(LARGER_PNG_DATA_URL);
    expect(result.passes).toBe(3);
    expect(result.blob.type).toBe('image/png');
    expect(observedOptions.every((o) => o.cacheBust === false && o.skipFonts === true)).toBe(true);
    // Original DOM attribute restored after export
    expect(imgChild.getAttribute('src')).toBe('./art/apple-hill.webp');
  });

  it('downgrades pixelRatio from 2 to 1 on canvas_memory (data:,) and succeeds on fallback', async () => {
    const root = makeFakeElement('div');
    const seenRatios: number[] = [];
    const toPngMock = vi.fn(async (_node: HTMLElement, opts?: { pixelRatio?: number }) => {
      const ratio = opts?.pixelRatio ?? 1;
      seenRatios.push(ratio);
      if (ratio > 1) return 'data:,';
      return VALID_PNG_DATA_URL;
    });

    const result = await exportNodeToPng(root as unknown as HTMLElement, {
      pixelRatio: 2,
      toPngImpl: toPngMock as unknown as typeof import('html-to-image').toPng,
      platform: { isWebKit: false, isIOS: false, isMobile: false, canShareFiles: false },
    });

    expect(seenRatios).toEqual([2, 1]);
    expect(result.pixelRatio).toBe(1);
    expect(result.dataUrl).toBe(VALID_PNG_DATA_URL);
  });

  it('classifies blank PNG as webkit_render and clamps extreme WebKit canvas pixel ratio', async () => {
    expect(computeSafePixelRatio(380, 3200, 2, true)).toBeLessThan(2);
    expect(computeSafePixelRatio(380, 520, 2, true)).toBe(2);

    const root = makeFakeElement('div');
    const toPngMock = vi.fn(async () => 'data:image/png;base64,short');

    await expect(
      exportNodeToPng(root as unknown as HTMLElement, {
        toPngImpl: toPngMock as unknown as typeof import('html-to-image').toPng,
        platform: { isWebKit: false, isIOS: false, isMobile: false, canShareFiles: false },
      }),
    ).rejects.toMatchObject({ code: 'webkit_render' });
  });
});

describe('typed export error classification & platform save/share helpers', () => {
  const originalDocument = globalThis.document;
  const originalUrlCreate = URL.createObjectURL;
  const originalUrlRevoke = URL.revokeObjectURL;

  afterEach(() => {
    if (originalDocument === undefined) {
      delete (globalThis as { document?: unknown }).document;
    } else {
      Object.defineProperty(globalThis, 'document', { value: originalDocument, configurable: true });
    }
    URL.createObjectURL = originalUrlCreate;
    URL.revokeObjectURL = originalUrlRevoke;
  });

  it('classifies all 5 structured export error codes with actionable Chinese user messages', () => {
    const abortErr = Object.assign(new Error('Share canceled'), { name: 'AbortError' });
    expect(classifyExportError(abortErr)).toMatchObject({
      code: 'share_aborted',
      userMessage: EXPORT_ERROR_MESSAGES.share_aborted,
    });

    expect(classifyExportError(new Error('Canvas area exceeded limit'))).toMatchObject({
      code: 'canvas_memory',
      userMessage: EXPORT_ERROR_MESSAGES.canvas_memory,
    });

    expect(classifyExportError(new Error('Failed to fetch resource 404'))).toMatchObject({
      code: 'asset_load',
      userMessage: EXPORT_ERROR_MESSAGES.asset_load,
    });

    const secErr = Object.assign(new Error('Tainted canvas'), { name: 'SecurityError' });
    expect(classifyExportError(secErr)).toMatchObject({
      code: 'webkit_render',
      userMessage: EXPORT_ERROR_MESSAGES.webkit_render,
    });

    expect(classifyExportError(new Error('something unexpected'))).toMatchObject({
      code: 'unknown',
      userMessage: EXPORT_ERROR_MESSAGES.unknown,
    });

    const existing = new ExportImageError('asset_load', { failedAssets: ['a.webp'] });
    expect(classifyExportError(existing)).toBe(existing);
  });

  it('detects iOS Safari, desktop Chrome, and Web Share API file support', () => {
    const iosShareNav: Partial<Navigator> = {
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
      maxTouchPoints: 5,
      share: vi.fn(async () => undefined),
      canShare: vi.fn(() => true),
    };
    expect(detectExportPlatform(iosShareNav)).toEqual({
      isWebKit: true,
      isIOS: true,
      isMobile: true,
      canShareFiles: true,
    });

    const chromeDesktopNav: Partial<Navigator> = {
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      maxTouchPoints: 0,
    };
    expect(detectExportPlatform(chromeDesktopNav)).toEqual({
      isWebKit: false,
      isIOS: false,
      isMobile: false,
      canShareFiles: false,
    });
  });

  it('converts PNG data URL to File/Blob, invokes Web Share on iOS, and maps AbortError to share_aborted', async () => {
    const blob = dataUrlToPngBlob(VALID_PNG_DATA_URL);
    expect(blob.type).toBe('image/png');
    expect(blob.size).toBe(TINY_PNG_BYTES.length);

    const file = dataUrlToPngFile(VALID_PNG_DATA_URL, 'snacksnake-stage1-share-card.png');
    expect(file.name).toBe('snacksnake-stage1-share-card.png');
    expect(file.type).toBe('image/png');

    const shareSpy = vi.fn(async () => undefined);
    const outcome = await sharePngViaSystemSheet(
      VALID_PNG_DATA_URL,
      'snacksnake-stage1-share-card.png',
      'SnackSnake · 第 1 阶段轻分享卡',
      {
        share: shareSpy,
        canShare: vi.fn(() => true),
      },
    );
    expect(outcome).toBe('shared');
    expect(shareSpy).toHaveBeenCalledTimes(1);

    const unsupported = await sharePngViaSystemSheet(
      VALID_PNG_DATA_URL,
      'snacksnake-stage1-share-card.png',
      'SnackSnake',
      {
        share: vi.fn(),
        canShare: vi.fn(() => false),
      },
    );
    expect(unsupported).toBe('unsupported');

    await expect(
      sharePngViaSystemSheet(VALID_PNG_DATA_URL, 'test.png', 'SnackSnake', {
        share: vi.fn(async () => {
          throw Object.assign(new Error('User aborted share'), { name: 'AbortError' });
        }),
        canShare: vi.fn(() => true),
      }),
    ).rejects.toMatchObject({ code: 'share_aborted' });
  });

  it('triggers anchor download with object URL on desktop / non-Web-Share browsers', () => {
    const clickSpy = vi.fn();
    const fakeAnchor = { download: '', href: '', rel: '', click: clickSpy };
    const appendSpy = vi.fn();
    const removeSpy = vi.fn();

    Object.defineProperty(globalThis, 'document', {
      value: {
        createElement: vi.fn(() => fakeAnchor),
        body: { appendChild: appendSpy, removeChild: removeSpy },
      },
      configurable: true,
    });
    URL.createObjectURL = vi.fn(() => 'blob:https://www.snack-snake.site/export-1');
    URL.revokeObjectURL = vi.fn();

    triggerPngDownload(VALID_PNG_DATA_URL, 'snacksnake-stage1-share-card.png');
    expect(fakeAnchor.download).toBe('snacksnake-stage1-share-card.png');
    expect(fakeAnchor.href).toBe('blob:https://www.snack-snake.site/export-1');
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(appendSpy).toHaveBeenCalledWith(fakeAnchor);
    expect(removeSpy).toHaveBeenCalledWith(fakeAnchor);
  });
});
