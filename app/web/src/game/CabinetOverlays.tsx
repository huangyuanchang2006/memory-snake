import {
  BOUNDARY_OPTIONS,
  LEVELS,
  PACE_OPTIONS,
  padScore,
  type ArcadeThemeMode,
  type BoundaryMode,
  type GameState,
  type SpeedMultiplier,
} from './engine';
import { ARCADE_THEME_LABELS, ARCADE_THEME_MODES } from './palettes';

const SPEEDS: SpeedMultiplier[] = [0.75, 1, 1.5, 2];
const BOUNDARIES: BoundaryMode[] = ['solid', 'wrap'];

interface CabinetOverlaysProps {
  gameState: GameState;
  bestScore: number;
  speedMultiplier: SpeedMultiplier;
  boundaryMode: BoundaryMode;
  themeMode: ArcadeThemeMode;
  moltPaletteLabel: string;
  resetCampaign: () => void;
  showMenuView: (phase: 'home' | 'mode' | 'settings') => void;
  backFromSettings: () => void;
  handleThemeChange: (theme: ArcadeThemeMode) => void;
  handleBoundaryChange: (mode: BoundaryMode) => void;
  handleSpeedChange: (speed: SpeedMultiplier) => void;
  togglePause: () => void;
  continueToNextLevel: () => void;
}

export function CabinetOverlays({
  gameState,
  bestScore,
  speedMultiplier,
  boundaryMode,
  themeMode,
  moltPaletteLabel,
  resetCampaign,
  showMenuView,
  backFromSettings,
  handleThemeChange,
  handleBoundaryChange,
  handleSpeedChange,
  togglePause,
  continueToNextLevel,
}: CabinetOverlaysProps) {
  switch (gameState.phase) {
    case 'playing':
      return null;

    case 'home':
      return (
        <div key="home" className="nokia-overlay" role="dialog" aria-label="游戏首页">
          <div className="nokia-mono mb-1 text-[10px] tracking-[0.14em] opacity-75">
            NOKIA 6230
          </div>
          <h2 className="nokia-mono m-0 text-3xl font-bold tracking-tight">Snake</h2>
          <p className="nokia-mono my-2.5 text-[11px] leading-relaxed opacity-90">
            清掉苹果，接住信号果。
            <br />
            独立小游戏 · 无任务压力
          </p>
          <div className="grid w-full max-w-[168px] gap-2">
            <button type="button" className="nokia-btn" onClick={resetCampaign}>
              Start game
            </button>
            <button
              type="button"
              className="nokia-btn nokia-btn-quiet"
              onClick={() => showMenuView('mode')}
            >
              Mode / 主题与边界
            </button>
            <button
              type="button"
              className="nokia-btn nokia-btn-quiet"
              onClick={() => showMenuView('settings')}
            >
              Pace / 速度
            </button>
          </div>
          <span className="nokia-mono mt-2.5 text-[9px] opacity-75">
            12 关 · {PACE_OPTIONS[speedMultiplier].lowercase} {speedMultiplier}x ·{' '}
            {BOUNDARY_OPTIONS[boundaryMode].zhLabel}
          </span>
        </div>
      );

    case 'mode':
      return (
        <div key="mode" className="nokia-overlay" role="dialog" aria-label="色板与边界模式">
          <div className="nokia-mono mb-1 text-[10px] tracking-[0.14em] opacity-75">MODE</div>
          <h2 className="nokia-mono mb-2 text-lg font-bold">画面与边界</h2>

          <div className="mb-2.5 w-full max-w-[230px]">
            <span className="nokia-mono mb-1 block text-[9px] uppercase tracking-widest opacity-75">
              LCD Palette
            </span>
            <div className="grid grid-cols-3 gap-1">
              {ARCADE_THEME_MODES.map((theme) => (
                <button
                  key={theme}
                  type="button"
                  className="nokia-chip px-0.5 py-2 text-[10px]"
                  data-selected={String(themeMode === theme)}
                  aria-pressed={themeMode === theme}
                  onClick={() => handleThemeChange(theme)}
                >
                  <strong className="block leading-tight">{ARCADE_THEME_LABELS[theme]}</strong>
                  {theme === 'molt' && (
                    <span className="block truncate text-[8px] opacity-80" title={moltPaletteLabel}>
                      {moltPaletteLabel}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>

          <div className="mb-3 w-full max-w-[230px]">
            <span className="nokia-mono mb-1 block text-[9px] uppercase tracking-widest opacity-75">
              Boundary
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {BOUNDARIES.map((mode) => (
                <button
                  key={mode}
                  type="button"
                  className="nokia-chip px-1.5 py-2 text-[10px]"
                  data-selected={String(boundaryMode === mode)}
                  aria-pressed={boundaryMode === mode}
                  onClick={() => handleBoundaryChange(mode)}
                >
                  <strong className="block">{BOUNDARY_OPTIONS[mode].zhLabel}</strong>
                  <span className="text-[8px] opacity-80">
                    {BOUNDARY_OPTIONS[mode].label}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            className="nokia-btn nokia-btn-quiet"
            onClick={backFromSettings}
          >
            Back
          </button>
        </div>
      );

    case 'settings':
      return (
        <div key="settings" className="nokia-overlay" role="dialog" aria-label="速度档位设置">
          <div className="nokia-mono mb-1 text-[10px] tracking-[0.14em] opacity-75">
            SETTINGS
          </div>
          <h2 className="nokia-mono mb-1 text-xl font-bold">Pace</h2>
          <p className="nokia-mono mb-2.5 text-[10px] opacity-80">选择 4 档移动速度</p>
          <div className="mb-3 grid w-full max-w-[210px] grid-cols-2 gap-1.5">
            {SPEEDS.map((pace) => (
              <button
                key={pace}
                type="button"
                className="nokia-chip px-2 py-2 text-[11px]"
                data-selected={String(speedMultiplier === pace)}
                aria-pressed={speedMultiplier === pace}
                onClick={() => handleSpeedChange(pace)}
              >
                <strong className="block">{pace}x</strong>
                <span className="text-[9px] opacity-80">
                  {PACE_OPTIONS[pace].label} · {PACE_OPTIONS[pace].zhLabel}
                </span>
              </button>
            ))}
          </div>
          <button
            type="button"
            className="nokia-btn nokia-btn-quiet"
            onClick={backFromSettings}
          >
            Back
          </button>
        </div>
      );

    case 'paused':
      return (
        <div key="paused" className="nokia-overlay" role="dialog" aria-label="游戏已暂停">
          <h2 className="nokia-mono mb-2 text-xl font-bold">Paused</h2>
          <div className="grid w-full max-w-[168px] gap-1.5">
            <button type="button" className="nokia-btn" onClick={togglePause}>
              Resume
            </button>
            <button
              type="button"
              className="nokia-btn nokia-btn-quiet"
              onClick={() => showMenuView('mode')}
            >
              Mode / 主题与边界
            </button>
            <button
              type="button"
              className="nokia-btn nokia-btn-quiet"
              onClick={() => showMenuView('settings')}
            >
              Pace / 速度
            </button>
            <button
              type="button"
              className="nokia-btn nokia-btn-quiet"
              onClick={() => showMenuView('home')}
            >
              Home / 结束本局
            </button>
          </div>
        </div>
      );

    case 'levelTransition':
    case 'over':
    case 'complete': {
      const nextLevel = LEVELS[gameState.levelIndex + 1];
      return (
        <div key="result" className="nokia-overlay" role="dialog" aria-live="polite">
          <div className="nokia-mono mb-1 text-[10px] tracking-[0.14em] opacity-75">
            {gameState.phase === 'levelTransition'
              ? 'LEVEL CLEAR'
              : gameState.phase === 'complete'
                ? 'CAMPAIGN CLEAR'
                : gameState.endReason || 'GAME OVER'}
          </div>
          <h2 className="nokia-mono m-0 text-2xl font-bold">
            {gameState.phase === 'levelTransition'
              ? `Level ${String(gameState.levelIndex + 1).padStart(2, '0')}`
              : gameState.phase === 'complete'
                ? 'You made it'
                : gameState.isNewBest
                  ? 'New best'
                  : 'Again?'}
          </h2>
          <p className="nokia-mono my-2.5 text-[11px] leading-relaxed">
            round {padScore(gameState.levelScore)}
            <br />
            total {padScore(gameState.score)} · best {padScore(bestScore)}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              className="nokia-btn"
              onClick={
                gameState.phase === 'levelTransition' ? continueToNextLevel : resetCampaign
              }
            >
              {gameState.phase === 'levelTransition' ? 'Continue' : 'Play again'}
            </button>
            <button
              type="button"
              className="nokia-btn nokia-btn-quiet"
              onClick={() => showMenuView('home')}
            >
              Home
            </button>
          </div>
          <span className="nokia-mono mt-2 text-[9px] opacity-75">
            {gameState.phase === 'levelTransition' && nextLevel
              ? `next: ${nextLevel.name.toLowerCase()}`
              : 'Enter / 空格或点击继续'}
          </span>
        </div>
      );
    }
  }
}
