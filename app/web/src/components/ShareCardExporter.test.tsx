import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { createStage, createSyntheticDemoPack } from '../lib/molt';
import { BotanicalAssetFallback, ShareCardExporter } from './ShareCardExporter';

describe('ShareCardExporter unified artwork, layout ergonomics, and privacy boundaries', () => {
  it('renders single-line >=44px top tabs with backward-compatible ARIA names and mobile-safe input', () => {
    const pack = createSyntheticDemoPack();
    const stage = { ...pack.stages[0], premiumScrollUnlocked: true };
    const html = renderToStaticMarkup(
      <ShareCardExporter
        stage={stage}
        entries={pack.entries.filter((e) => e.stageId === stage.id)}
        snakeName={pack.snakeName}
        greenhouseUnlocked
        onOpenPaywall={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    // Dialog & header landmarks required by delivery.mjs & payment.mjs
    expect(html).toContain('aria-label="分享卡与精装回忆画卷导出"');
    expect(html).toContain('第 1 阶段 · 轻分享卡与精装画卷');
    expect(html).toContain('max-h-[90dvh]');

    // Top 3 tabs use a 3-column single-row grid with >=44px touch targets & preserved ARIA labels
    expect(html).toContain('grid-cols-3');
    expect(html).toContain('aria-label="免费轻分享卡"');
    expect(html).toContain('aria-label="精装回忆画卷 ✓"');
    expect(html).toContain('aria-label="3 套定制明信片 ✓"');
    expect(html).toContain('min-h-[44px]');
    expect(html).toContain('whitespace-nowrap');

    // Caption input uses 16px on mobile to prevent iOS Safari auto-zoom
    expect(html).toContain('text-[16px]');

    // Free card eliminates legacy card3-molt-teal-swatch texture and offers 3:4 / 9:16 switcher
    expect(html).not.toContain('card3-molt-teal-swatch.webp');
    expect(html).toContain('aria-label="画幅比例切换"');
    expect(html).toContain('3:4 标本画幅');
    expect(html).toContain('9:16 竖屏海报');

    // Free card defaults to deprivatized (never exposes rawText or cleanedText)
    for (const entry of pack.entries) {
      expect(html).not.toContain(entry.rawText);
      expect(html).not.toContain(entry.cleanedText);
    }
    expect(html).toContain('【合成示例】');
    expect(html).toContain('https://www.snack-snake.site/');
  });

  it('unifies keepsake scroll artwork on current R05 apple-hill and orchard apples with empty img alt', () => {
    const pack = createSyntheticDemoPack();
    const unlockedStage = { ...pack.stages[0], premiumScrollUnlocked: true };
    const html = renderToStaticMarkup(
      <ShareCardExporter
        stage={unlockedStage}
        entries={pack.entries.filter((e) => e.stageId === unlockedStage.id)}
        snakeName={pack.snakeName}
        initialTab="premium_scroll"
        onOpenPaywall={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    // Uses current R05 apple-hill artwork instead of legacy card4 / snake-*.webp
    expect(html).toContain('art/apple-hill.webp');
    expect(html).not.toContain('card4-keepsake-scroll-art.webp');
    expect(html).not.toContain('snake-calm_dew.webp');
    expect(html).not.toContain('snake-happy_apple.webp');

    // Never leaks raw alt strings onto image tags
    expect(html).not.toContain('alt="精装水彩回忆画卷卷首"');
    expect(html).toContain('art/orchard/');

    // Scroll variant controls remain single-line >=44px and preserve selector labels
    expect(html).toContain('aria-label="去私密留白分享版"');
    expect(html).toContain('含文字私藏版');
    expect(html).toContain('导出高清 PNG');

    // Sub-switchers with layoutId pills sit in a fixed header strip BEFORE the scrollable pane
    const switcherIdx = html.indexOf('aria-label="画卷版本切换"');
    const scrollPaneIdx = html.indexOf('overflow-y-auto');
    expect(switcherIdx).toBeGreaterThan(-1);
    expect(scrollPaneIdx).toBeGreaterThan(switcherIdx);
  });

  it('unifies attic postcard on current cave house room (pet/A3.webp) instead of legacy bg-attic-day.webp', () => {
    const pack = createSyntheticDemoPack();
    const unlockedStage = { ...pack.stages[0], premiumScrollUnlocked: true };
    const html = renderToStaticMarkup(
      <ShareCardExporter
        stage={unlockedStage}
        entries={pack.entries.filter((e) => e.stageId === unlockedStage.id)}
        snakeName={pack.snakeName}
        initialTab="postcards"
        onOpenPaywall={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(html).toContain('art/pet/A3.webp');
    expect(html).not.toContain('bg-attic-day.webp');
    expect(html).toContain('复古窗景');
    expect(html).toContain('手账拼贴风');
    expect(html).toContain('极简色卡风');
  });

  it('hides PNG export button and renders frosted scroll veil and 12% postcard specimen watermark when locked', () => {
    const stage = createStage(2, '2026-12-25T10:00:00.000Z');
    const scrollHtml = renderToStaticMarkup(
      <ShareCardExporter
        stage={stage}
        entries={[]}
        snakeName="小青"
        initialTab="premium_scroll"
        onOpenPaywall={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(scrollHtml).toContain('样张试阅');
    expect(scrollHtml).toContain('data-locked-veil="scroll"');
    expect(scrollHtml).toContain('样张试阅封缄');
    expect(scrollHtml).toContain('前往支付页（¥9.90）');
    expect(scrollHtml).not.toContain('导出高清 PNG');

    const postcardHtml = renderToStaticMarkup(
      <ShareCardExporter
        stage={stage}
        entries={[]}
        snakeName="小青"
        initialTab="postcards"
        onOpenPaywall={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(postcardHtml).toContain('data-locked-veil="postcard"');
    expect(postcardHtml).toContain('SPECIMEN · SNACKSNAKE');
    expect(postcardHtml).toContain('fill-opacity="0.12"');
    expect(postcardHtml).not.toContain('导出高清 PNG');
  });

  it('renders BotanicalAssetFallback as pure warm inline SVG without broken <img> or [?] glyphs', () => {
    const html = renderToStaticMarkup(
      <BotanicalAssetFallback label="富士苹果" tone="#FBECE9" accent="#E56747" compact />,
    );

    expect(html).toContain('data-asset-fallback="true"');
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="富士苹果"');
    expect(html).toContain('<svg');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('[?]');
  });
});
