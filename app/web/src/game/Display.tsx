import { useLayoutEffect, useRef, type CSSProperties, type Ref, type ReactNode } from 'react';
import { chapterColors, drawBoard, type BoardFrame } from './board';
import { colors, skyline } from './scenery';
import { LEVELS, padScore, type GameState } from './engine';
import { gesture } from './Hardware';
import type { ArcadeInput } from './input';
import type { Direction } from './engine';

export function Display({
  screen,
  game,
  getFrame,
  turn,
  input,
  children,
  message,
  home = false,
}: {
  screen: Ref<HTMLDivElement>;
  game: GameState;
  getFrame: (time: number) => BoardFrame;
  turn: (d: Direction) => void;
  input: ArcadeInput;
  children?: ReactNode;
  message: string;
  home?: boolean;
}) {
  const board = useRef<HTMLCanvasElement>(null);
  const panorama = useRef<HTMLCanvasElement>(null);
  const frame = getFrame(performance.now());
  const p = chapterColors(colors(frame.style, frame.palette!), frame.style, game.levelIndex);
  const level = LEVELS[game.levelIndex];
  const canSwipe = game.phase === 'playing';
  useLayoutEffect(() => {
    const surface = board.current?.getContext('2d');
    const scene = panorama.current?.getContext('2d');
    if (!surface || !scene) return;
    let id = 0,
      last = -Infinity,
      sceneryAt = -Infinity;
    function paint(time: number) {
      if (!surface || !scene) return;
      const current = getFrame(time);
      if (time - last >= 25) {
        drawBoard(surface, game, p, current);
        last = time;
      }
      if (time - sceneryAt >= 105) {
        skyline(scene, p, current.style, current.nowMs, 32, Math.floor(game.levelIndex / 4));
        sceneryAt = time;
      }
      if (!current.reducedMotion && (canSwipe || !children)) id = requestAnimationFrame(paint);
    }
    paint(performance.now());
    return () => cancelAnimationFrame(id);
  });
  return (
    <div className="ss-glass">
      <div
        className="ss-screen"
        ref={screen}
        style={
          { '--board': p.board, '--ink': p.text, '--line': p.field, '--highlight': p.light } as CSSProperties
        }
      >
        {!home && (
          <>
            <div className="ss-panorama">
              <canvas ref={panorama} width="256" height="32" aria-hidden="true" />
              <strong>
                <b>{game.endless ? '∞' : padScore(game.levelIndex + 1, 2)}</b>
                {game.endless ? '经典无尽' : level.title}
              </strong>
              {game.directionQueue.length > 0 && (
                <span className="ss-buffer" aria-hidden="true">
                  {game.directionQueue.map(({ x, y }, i) => (
                    <svg
                      key={i}
                      viewBox="0 0 12 12"
                      style={{ transform: 'rotate(' + Math.atan2(y, x) + 'rad)' }}
                    >
                      <path fill="currentColor" d="M2 5H6V2H7V3H8V4H9V5H10V7H9V8H8V9H7V10H6V7H2Z" />
                    </svg>
                  ))}
                </span>
              )}
            </div>
            <div className="ss-hud">
              <span>
                得分 <b>{padScore(game.score)}</b>
              </span>
              <span>
                果实{' '}
                <b>
                  {game.applesOnLevel}
                  {!game.endless && '/' + level.target}
                </b>
              </span>
              <span data-warn={!game.endless && game.stepsLeft <= 12}>
                {game.endless ? '长度' : '余步'} <b>{game.endless ? game.snake.length : game.stepsLeft}</b>
              </span>
            </div>
            <canvas
              className="ss-board"
              width="256"
              height="256"
              ref={board}
              aria-label="像素贪吃蛇棋盘，可滑动转弯"
              {...(canSwipe ? gesture(input, turn) : {})}
            />
            <div className="ss-status" role="status">
              {message}
            </div>
          </>
        )}
        {children}
      </div>
    </div>
  );
}
