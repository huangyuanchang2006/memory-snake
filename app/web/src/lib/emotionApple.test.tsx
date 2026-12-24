import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { FruitIcon } from '../components/EmotionApple';
import { KeepsakeAlbum } from '../components/KeepsakeAlbum';
import { ShareCardExporter } from '../components/ShareCardExporter';
import { YardShopModal } from '../components/YardShopModal';
import { ARCADE_FRUIT_STYLE } from '../game/engine';
import { FRUIT_META, MOLT_SNAKE_PALETTES } from '../game/palettes';
import { createInitialShopState } from './garden';
import { createStage, createSyntheticDemoPack, FRUIT_ORDER } from './molt';
import { exportEntriesToJson, exportEntriesToMarkdown } from './export';

describe('mood apples and independent molt colors', () => {
  it('keeps legacy IDs and stage colors while naming apples consistently across surfaces', () => {
    expect(FRUIT_ORDER).toEqual(['happy_apple','calm_dew','evening_wind','amber_pinecone']);
    const names = ['富士苹果', '青苹果', '深红蛇果', '金冠苹果'];
    expect(FRUIT_ORDER.map(id => FRUIT_META[id].moltColor)).toEqual(['#D47463','#4F7E7B','#6C849E','#B98B5B']);
    const demo = createSyntheticDemoPack();
    const markdown = exportEntriesToMarkdown(demo);
    const json = JSON.parse(exportEntriesToJson(demo));
    expect(json.entries).toEqual(demo.entries);
    for (const [index, id] of FRUIT_ORDER.entries()) {
      expect(FRUIT_META[id].name).toBe(names[index]);
      expect(ARCADE_FRUIT_STYLE[id].label).toBe(names[index]);
      expect(MOLT_SNAKE_PALETTES[id].label).toContain(FRUIT_META[id].moltLabel);
      expect(renderToStaticMarkup(<FruitIcon fruitType={id} />)).toContain(names[index]);
      expect(markdown).toContain(names[index]);
    }
  });

  it('never adds a fifth emotion or an invented molt to an empty stage', () => {
    const stage = createStage(1,'2026-12-23T12:00:00Z');
    const empty = { snakeName:'小青', entries:[], stages:[stage] };
    expect(exportEntriesToMarkdown(empty)).not.toContain('青苹果');
    const card = renderToStaticMarkup(<ShareCardExporter {...empty} stage={stage}
      onClose={vi.fn()} onOpenPaywall={vi.fn()} />);
    expect(card).not.toContain('青苹果');
    expect(card).not.toContain('第 1 次蜕皮');
    expect(card).toContain('生长手记');
  });

  it('shows the finished stage before the newly empty page and keeps paid exports after deletion', () => {
    const pack = createSyntheticDemoPack();
    const stages = [pack.stages[0], createStage(2,'2026-12-23T12:00:00Z')];
    const render = () => renderToStaticMarkup(<KeepsakeAlbum snakeName="小青" stages={stages}
      entries={pack.entries.filter(entry=>entry.stageId===stages[0].id)}
      onOpenExporter={vi.fn()} onOpenPaywall={vi.fn()} onClose={vi.fn()} onUpdateEntryFruit={vi.fn()}
      onUpdateEntryCleanedText={vi.fn()} onDeleteEntry={vi.fn()} onClearAll={vi.fn()} />);
    expect(render()).toContain('第 1 阶段');
    expect(render()).not.toContain('第 2 阶段');
    pack.entries=[];
    stages[0].premiumScrollUnlocked=true;
    expect(render()).toContain('导出长卷');
    expect(render()).toContain('导出明信片');
  });
});

describe('Glimmer shop', () => {
  it('prices the first snack in Glimmers and disables exchange at 99 servings', () => {
    const shop=createInitialShopState();
    const render=()=>renderToStaticMarkup(<YardShopModal greenhouseUnlocked={false}
      onUnlock={vi.fn()} dewLeaves={5} shop={shop} snakeName="小青" onBuyItem={vi.fn()}
      onFeedSnack={vi.fn()} onTogglePlaceDurable={vi.fn()} onClose={vi.fn()} />);
    const exchange = /<button[^>]+aria-label="用 5 枚鳞光换取烤苹果片"[^>]*>/;
    const initial=render();
    expect(initial).toContain('5 鳞光');
    expect(initial).not.toContain('露叶');
    expect(initial).toMatch(exchange);
    expect(initial.match(exchange)?.[0]).not.toContain('disabled');
    shop.consumables.baked_apple_chips=99;
    expect(render().match(exchange)?.[0]).toContain('disabled');
  });
});
