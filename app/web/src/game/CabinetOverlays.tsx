import { useLayoutEffect, useRef } from 'react';
import { BOUNDARY_OPTIONS, LEVELS, padScore, type EndReason } from './engine';
import { ARCADE_THEME_LABELS, ARCADE_THEME_MODES } from './palettes';
import { Icon } from './Hardware';
import type { Arcade } from './useArcade';
import { colors } from './scenery';
import { drawTitle } from './title';

const causes: Record<EndReason, string> = {
  EDGE: '碰到边界了',
  WALL: '撞上障碍了',
  SELF: '咬到自己了',
  STEPS: '步数用完了',
};

function Title({ arcade }: { arcade: Arcade }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { frame, start, open, prefs } = arcade;
  useLayoutEffect(() => {
    const c = ref.current?.getContext('2d');
    if (!c) return;
    const { style, palette, reducedMotion } = frame(0);
    const p = colors(style, palette!);
    let id = 0,
      last = -Infinity;
    function paint(time: number) {
      if (!c) return;
      if (time - last > 85) {
        drawTitle(c, p, style, reducedMotion ? 0 : time);
        last = time;
      }
      if (!reducedMotion) id = requestAnimationFrame(paint);
    }
    paint(0);
    return () => cancelAnimationFrame(id);
  });
  return (
    <div className="ss-home">
      <canvas role="img" ref={ref} width="256" height="183" aria-label="SnackSnake" />
      <div className="ss-menu">
        <button className="ss-btn" onClick={() => start()}>
          <Icon name="play" />
          开始闯关
        </button>
        <div className="ss-row">
          <button className="ss-btn ss-light" onClick={() => start(0, true)}>
            <Icon name="endless" />
            经典无尽
          </button>
          <button className="ss-btn ss-light" onClick={() => open('levels')}>
            <Icon name="levels" />
            选关
          </button>
        </div>
        <div className="ss-best">
          闯关最高 <b>{padScore(prefs.bestScore)}</b>
          <span>{arcade.info}</span>
        </div>
      </div>
    </div>
  );
}

function MapIcon({ index }: { index: number }) {
  const level = LEVELS[index];
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" width="24" height="24" shapeRendering="crispEdges">
      {level.walls.map(({ x, y }) => (
        <rect key={x + ',' + y} x={x} y={y} width="1" height="1" fill="currentColor" />
      ))}
      {level.gates?.map(({ x, y }) => (
        <rect key={x + ',' + y} x={x} y={y} width="1" height="1" fill="#d9862f" />
      ))}
      {level.portals?.map(({ x, y }) => (
        <rect key={x + ',' + y} x={x} y={y} width="2" height="2" fill="#a464c6" />
      ))}
      <path d="M0 8h4v1H0z" fill="currentColor" />
      <path d="M3 7h2v2H3z" fill="currentColor" />
      {level.orchards[0][0] && (
        <rect x={level.orchards[0][0].x} y={level.orchards[0][0].y} width="2" height="2" fill="#da6042" />
      )}
    </svg>
  );
}

function Levels({ arcade }: { arcade: Arcade }) {
  return (
    <div className="ss-sheet ss-map">
      <h2>选择关卡</h2>
      {['果园', '河谷', '山麓'].map((name, region) => (
        <div className="ss-chapter" key={name}>
          <h3>{name}</h3>
          <div className="ss-levels">
            {LEVELS.slice(region * 4, region * 4 + 4).map(({ title }, n) => {
              const i = 4 * region + n;
              return (
                <button key={title} className="ss-btn ss-light" onClick={() => arcade.start(i)}>
                  <span>
                    <b>{padScore(i + 1, 2)}</b>
                    <MapIcon index={i} />
                  </span>
                  {title}
                </button>
              );
            })}
          </div>
        </div>
      ))}
      <button className="ss-btn" onClick={() => arcade.open(null)}>
        <Icon name="back" />
        返回
      </button>
    </div>
  );
}

function Settings({ arcade }: { arcade: Arcade }) {
  const { prefs, choose, setFlag, open } = arcade;
  return (
    <div className="ss-sheet ss-settings">
      <h2>游戏设置</h2>
      <fieldset>
        <legend>画面 {prefs.themeMode === 'molt' && ' · ' + arcade.frame(0).palette?.label}</legend>
        <div className="ss-row">
          {ARCADE_THEME_MODES.map((v) => (
            <button
              key={v}
              className="ss-btn ss-light"
              aria-pressed={prefs.themeMode === v}
              onClick={() => choose('themeMode', v)}
            >
              {ARCADE_THEME_LABELS[v]}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>速度 · 每走一格消耗一步</legend>
        <div className="ss-row">
          {([0.75, 1, 1.5, 2] as const).map((v) => (
            <button
              key={v}
              className="ss-btn ss-light"
              aria-pressed={prefs.speedMultiplier === v}
              onClick={() => choose('speedMultiplier', v)}
            >
              {v}×
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>边界</legend>
        <div className="ss-row">
          {(['wrap', 'solid'] as const).map((v) => (
            <button
              key={v}
              className="ss-btn ss-light"
              aria-pressed={prefs.boundaryMode === v}
              onClick={() => choose('boundaryMode', v)}
            >
              {BOUNDARY_OPTIONS[v].zhLabel}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="ss-row">
        <button
          className="ss-btn ss-light"
          aria-pressed={arcade.sound}
          onClick={() => setFlag('sound', !arcade.sound)}
        >
          音效 {arcade.sound ? '开' : '关'}
        </button>
        {typeof navigator.vibrate === 'function' && (
          <button
            className="ss-btn ss-light"
            aria-pressed={arcade.haptic}
            onClick={() => setFlag('haptic', !arcade.haptic)}
          >
            振动 {arcade.haptic ? '开' : '关'}
          </button>
        )}
      </div>
      <button className="ss-btn" onClick={() => open(null)}>
        <Icon name="back" />
        返回
      </button>
    </div>
  );
}

export function CabinetOverlays({ arcade }: { arcade: Arcade }) {
  const { game: s, prefs, panel, primary, open, home } = arcade;
  if (panel === 'settings') return <Settings arcade={arcade} />;
  if (panel === 'levels') return <Levels arcade={arcade} />;
  if (s.phase === 'home') return <Title arcade={arcade} />;
  if (s.phase === 'playing') return null;
  const paused = s.phase === 'paused',
    lost = s.phase === 'over',
    next = LEVELS[s.levelIndex + 1];
  return (
    <div className="ss-curtain">
      <div className="ss-dialog" role="dialog" aria-label={paused ? '游戏已暂停' : '本局结果'}>
        {!lost && !paused && (
          <svg
            className="ss-flag"
            viewBox="0 0 26 16"
            width="52"
            height="32"
            aria-hidden="true"
            shapeRendering="crispEdges"
          >
            <path fill="currentColor" d="M6 1h2v14h5v1H2v-1h4zM8 2h11v2h4v7h-7V9H8z" />
            <path fill="var(--board)" d="M9 3h9v5H9zM19 5h3v5h-3z" />
            <path fill="currentColor" d="M10 4h2v1h-2zM12 5h2v2h-2zM14 4h2v1h-2zM16 5h1v2h-1z" />
          </svg>
        )}
        <h2>
          {paused
            ? '已暂停'
            : lost
              ? causes[s.endReason!]
              : s.phase === 'complete'
                ? s.endless
                  ? '满盘了！'
                  : arcade.firstLevel === 0
                    ? '全程通关！'
                    : '登顶了！'
                : '过关了！'}
        </h2>
        {paused ? (
          <p>
            {arcade.info}
            <br />
            {s.endless ? '不限步数，越吃越长' : '吃满 ' + LEVELS[s.levelIndex].target + ' 颗果实过关'}
            <br />
            星果加 25 分，不计入果数
          </p>
        ) : (
          <p>
            {s.isNewBest ? '新纪录' : '得分'} <b>{padScore(s.score)}</b>
            {!s.isNewBest && '　最高 ' + padScore(s.endless ? arcade.endlessBest : prefs.bestScore)}
          </p>
        )}
        {s.phase === 'levelTransition' && next && <p>下一关 · {next.title}</p>}
        <button className="ss-btn" onClick={primary}>
          <Icon name={lost ? 'retry' : 'play'} />
          {paused
            ? '继续游戏'
            : lost
              ? s.endless
                ? '再玩一局'
                : '重试本关'
              : s.phase === 'complete'
                ? '再来一局'
                : '下一关'}
        </button>
        {paused && (
          <div className="ss-row">
            <button className="ss-btn ss-light" onClick={arcade.retry}>
              重新开始
            </button>
            <button className="ss-btn ss-light" onClick={() => open('settings')}>
              设置
            </button>
          </div>
        )}
        {!paused && !s.endless ? (
          <div className="ss-row">
            <button className="ss-btn ss-light" onClick={() => open('levels')}>
              选关
            </button>
            <button className="ss-btn ss-light" onClick={home}>
              返回首页
            </button>
          </div>
        ) : (
          <button className="ss-btn ss-light" onClick={home}>
            {paused ? '结束本局' : '返回首页'}
          </button>
        )}
      </div>
    </div>
  );
}
