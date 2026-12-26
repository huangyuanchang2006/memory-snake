import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { createInitialGardenState, createInitialShopState } from '../lib/garden';
import { createSyntheticDemoPack } from '../lib/molt';
import { KeepsakeAlbum } from './KeepsakeAlbum';
import { RecordDock } from './RecordDock';
import { WorldStage } from './WorldStage';
import { YardShopModal } from './YardShopModal';

describe('payment entry visibility, hierarchy, and touch ergonomics', () => {
  it('renders a readable greenhouse lock/preview tab and upgraded molt card in WorldStage', () => {
    const pack = createSyntheticDemoPack();
    const completedStage = {
      ...pack.stages[0],
      completedAt: '2026-12-25T10:00:00.000Z',
      premiumScrollUnlocked: false,
    };

    const lockedHtml = renderToStaticMarkup(
      <WorldStage
        scene="attic"
        isScenePreview={false}
        greenhouseUnlocked={false}
        snakeName="小青"
        activeSnakeFruit="calm_dew"
        activeStageIndex={2}
        activeStageEntryCount={1}
        silentMode={false}
        isResponding={false}
        isRecording={false}
        latestReply={null}
        latestEntry={null}
        latestMoltNotice={completedStage}
        onSceneChange={vi.fn()}
        onTapSnake={vi.fn()}
        onOpenAlbum={vi.fn()}
        onOpenExporter={vi.fn()}
        onOpenPaywall={vi.fn()}
        onOpenArcade={vi.fn()}
        onOpenBreathwork={vi.fn()}
        onChangeReplyFruit={vi.fn()}
        onDismissReply={vi.fn()}
        onDismissMoltNotice={vi.fn()}
        onSaveSnakeName={vi.fn()}
        garden={createInitialGardenState()}
        placedDurables={[]}
        companionToast={null}
        onHarvestCrop={vi.fn().mockResolvedValue(null)}
        onOpenShop={vi.fn()}
      />,
    );

    // Entry 2: Greenhouse tab replaces invisible 4x4 dot with readable lock/preview badge & 44px target
    expect(lockedHtml).toContain('温室（¥9.90 扩展场景，可预览）');
    expect(lockedHtml).toContain('预览');
    expect(lockedHtml).not.toContain('h-1 w-1');
    expect(lockedHtml).toContain('min-h-[44px]');

    // Entry 4A: Molt completion card renders unified art (zero legacy card4), distinct primary unlock CTA, secondary preview, and free links
    expect(lockedHtml).toContain('阶段蜕皮完成');
    expect(lockedHtml).toContain('art/apple-hill.webp');
    expect(lockedHtml).not.toContain('card4-keepsake-scroll-art.webp');
    expect(lockedHtml).toContain('¥9.9 解锁');
    expect(lockedHtml).toContain('预览画卷');
    expect(lockedHtml).toContain('免费轻分享卡');
    expect(lockedHtml).toContain('翻开纪念册');
    expect(lockedHtml).toContain('收好旧皮');

    // Crisis guard keeps crisis alert visible and hides molt commercial card
    const crisisHtml = renderToStaticMarkup(
      <WorldStage
        scene="attic"
        isScenePreview={false}
        greenhouseUnlocked={false}
        snakeName="小青"
        activeSnakeFruit="calm_dew"
        activeStageIndex={2}
        activeStageEntryCount={1}
        silentMode={false}
        isResponding={false}
        isRecording={false}
        latestReply={{
          entryId: 'crisis-1',
          fruitType: 'evening_wind',
          reply: '请先联系可靠的人或专业热线。',
          isCrisis: true,
          crisisResources: [{ name: '希望热线', phone: '400-161-9995', hours: '24小时' }],
          mode: 'crisis_guard',
        }}
        latestEntry={null}
        latestMoltNotice={completedStage}
        onSceneChange={vi.fn()}
        onTapSnake={vi.fn()}
        onOpenAlbum={vi.fn()}
        onOpenExporter={vi.fn()}
        onOpenPaywall={vi.fn()}
        onOpenArcade={vi.fn()}
        onOpenBreathwork={vi.fn()}
        onChangeReplyFruit={vi.fn()}
        onDismissReply={vi.fn()}
        onDismissMoltNotice={vi.fn()}
        onSaveSnakeName={vi.fn()}
        garden={createInitialGardenState()}
        placedDurables={[]}
        companionToast={null}
        onHarvestCrop={vi.fn().mockResolvedValue(null)}
        onOpenShop={vi.fn()}
      />,
    );
    expect(crisisHtml).toContain('免费人工求助热线');
    expect(crisisHtml).not.toContain('¥9.9 解锁');
  });

  it('renders greenhouse preview dock with clear primary/secondary CTAs and 44px touch targets', () => {
    const html = renderToStaticMarkup(
      <RecordDock
        isScenePreview
        onReturn={vi.fn()}
        onUnlock={vi.fn()}
        aiMode="fallback"
        silentMode={false}
        isSubmitting={false}
        composerOpen={false}
        onComposerOpenChange={vi.fn()}
        onRecordingChange={vi.fn()}
        onToggleSilentMode={vi.fn()}
        onSubmitThought={vi.fn().mockResolvedValue(true)}
      />,
    );

    expect(html).toContain('雨夜温室预览');
    expect(html).toContain('含 3 盆室内植物、双档风灯雨声与限定货架');
    expect(html).toContain('3 盆双倍鳞光');
    expect(html).toContain('呼吸伴雨声');
    expect(html).toContain('限定小物与画框');
    expect(html).toContain('¥9.90 解锁温室');
    expect(html).toContain('返回继续记录');
    expect(html).toContain('bg-[#8F382E]');
    expect(html.match(/min-h-\[44px\]/g)?.length).toBeGreaterThanOrEqual(2);
    expect(html).not.toMatch(/<textarea|<input/);

    const afterRainHtml = renderToStaticMarkup(
      <RecordDock
        isScenePreview
        rainPreviewCompleted
        onReturn={vi.fn()}
        onUnlock={vi.fn()}
        aiMode="fallback"
        silentMode={false}
        isSubmitting={false}
        composerOpen={false}
        onComposerOpenChange={vi.fn()}
        onRecordingChange={vi.fn()}
        onToggleSilentMode={vi.fn()}
        onSubmitThought={vi.fn().mockResolvedValue(true)}
      />,
    );
    expect(afterRainHtml).toContain('试听雨声已结束，买断可常驻伴雨与呼吸');
  });

  it('renders KeepsakeAlbum locked and unlocked cards with 3:4 portrait framing and 44px actions', () => {
    const pack = createSyntheticDemoPack();
    const lockedHtml = renderToStaticMarkup(
      <KeepsakeAlbum
        snakeName="小青"
        stages={pack.stages}
        entries={pack.entries}
        onClose={vi.fn()}
        onOpenExporter={vi.fn()}
        onOpenPaywall={vi.fn()}
        onUpdateEntryFruit={vi.fn()}
        onUpdateEntryCleanedText={vi.fn()}
        onDeleteEntry={vi.fn()}
        onClearAll={vi.fn()}
      />,
    );

    expect(lockedHtml).toContain('aspect-[3/4]');
    expect(lockedHtml).toContain('art/apple-hill.webp');
    expect(lockedHtml).not.toContain('card4-keepsake-scroll-art.webp');
    expect(lockedHtml).not.toContain('card3-molt-teal-swatch.webp');
    expect(lockedHtml).toContain('¥9.90');
    expect(lockedHtml).toContain('先预览版式');
    expect(lockedHtml).toContain('¥9.9 解锁');
    expect(lockedHtml).toContain('免费轻分享卡');
    expect(lockedHtml).toContain('免费导出 Markdown');
    expect(lockedHtml).toContain('免费导出 JSON');
    expect(lockedHtml).toContain('role="tablist"');

    const unlockedStages = pack.stages.map((stage, i) =>
      i === 0 ? { ...stage, premiumScrollUnlocked: true, unlockedOrderNo: 'SS20260001' } : stage,
    );
    const unlockedHtml = renderToStaticMarkup(
      <KeepsakeAlbum
        snakeName="小青"
        stages={unlockedStages}
        entries={pack.entries}
        onClose={vi.fn()}
        onOpenExporter={vi.fn()}
        onOpenPaywall={vi.fn()}
        onUpdateEntryFruit={vi.fn()}
        onUpdateEntryCleanedText={vi.fn()}
        onDeleteEntry={vi.fn()}
        onClearAll={vi.fn()}
      />,
    );

    expect(unlockedHtml).toContain('精装套装已装订 ✓');
    expect(unlockedHtml).toContain('导出长卷');
    expect(unlockedHtml).toContain('导出明信片');
  });

  it('renders YardShopModal greenhouse exclusive shelf guide card when locked and glimmer controls when unlocked', () => {
    const lockedHtml = renderToStaticMarkup(
      <YardShopModal
        greenhouseUnlocked={false}
        onUnlock={vi.fn()}
        dewLeaves={20}
        shop={createInitialShopState()}
        snakeName="小青"
        onBuyItem={vi.fn().mockResolvedValue({ ok: true })}
        onFeedSnack={vi.fn().mockResolvedValue({ ok: true })}
        onTogglePlaceDurable={vi.fn().mockResolvedValue(true)}
        onClose={vi.fn()}
      />,
    );

    expect(lockedHtml).toContain('温室限定货架');
    expect(lockedHtml).toContain('¥9.90 解锁雨夜温室');
    expect(lockedHtml).toContain('了解解锁');
    expect(lockedHtml).toContain('温室专属');
    expect(lockedHtml).toContain('min-h-[44px]');

    const unlockedHtml = renderToStaticMarkup(
      <YardShopModal
        greenhouseUnlocked
        onUnlock={vi.fn()}
        dewLeaves={80}
        shop={createInitialShopState()}
        snakeName="小青"
        onBuyItem={vi.fn().mockResolvedValue({ ok: true })}
        onFeedSnack={vi.fn().mockResolvedValue({ ok: true })}
        onTogglePlaceDurable={vi.fn().mockResolvedValue(true)}
        onClose={vi.fn()}
      />,
    );

    expect(unlockedHtml).toContain('已解锁 · 鳞光兑换');
    expect(unlockedHtml).not.toContain('¥9.90 解锁雨夜温室');
    expect(unlockedHtml).not.toContain('了解解锁');
  });
});
