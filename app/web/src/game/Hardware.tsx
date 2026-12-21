import { type PointerEvent } from 'react';
import type { Direction } from './engine';
import type { ArcadeInput } from './input';

type Act = () => void;
type Icon =
  | 'exit'
  | 'sound'
  | 'silent'
  | 'settings'
  | 'pause'
  | 'play'
  | 'back'
  | 'levels'
  | 'endless'
  | 'retry';
const paths: Record<Icon, string> = {
  exit: 'M5 5l14 14M5 19L19 5',
  sound: 'M3 9h4l5-5v16l-5-5H3z M16 8q4 4 0 8 M19 5q7 7 0 14',
  silent: 'M3 9h4l5-5v16l-5-5H3z M16 9l6 6M22 9l-6 6',
  settings: 'M3 7h3 M10 7h11 M8 5v4h2V5z M3 17h11 M18 17h3 M14 15h2v4h-2z',
  pause: 'M9 6v12M15 6v12',
  play: 'M7 4l12 8-12 8z',
  back: 'M11 5l-7 7 7 7 M5 12h15',
  levels: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  endless: 'M12 12C8 6 3 6 3 12s5 6 9 0 9-6 9 0-5 6-9 0Z',
  retry: 'M4 11a8 8 0 1 1 2 6M4 5v6h6',
};

export function Icon({ name }: { name: Icon }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill={name === 'play' ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={name === 'pause' ? 4 : 2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}

export function TopBar({
  exit,
  settings,
  sound,
  toggleSound,
}: {
  exit?: Act;
  settings: Act;
  sound: boolean;
  toggleSound: Act;
}) {
  return (
    <div className="ss-rail">
      <i className="ss-led" aria-hidden="true" />
      <span className="ss-wordmark" lang="en">
        SnackSnake
      </span>
      <button
        type="button"
        onClick={toggleSound}
        aria-label={sound ? '关闭音效' : '开启音效'}
        aria-pressed={sound}
      >
        <Icon name={sound ? 'sound' : 'silent'} />
      </button>
      <button type="button" onClick={settings} aria-label="游戏设置">
        <Icon name="settings" />
      </button>
      {exit && (
        <button type="button" onClick={exit} aria-label="离开机台">
          <Icon name="exit" />
        </button>
      )}
    </div>
  );
}

type Pointer = PointerEvent<HTMLElement>;
type Turn = (d: Direction) => void;

export function gesture(input: ArcadeInput, turn: Turn, direction?: Direction) {
  const handle = (d: Direction | null) => {
    if (d) turn(d);
  };
  return {
    onPointerDown(e: Pointer) {
      if (e.button !== 0) return;
      const el = e.currentTarget;
      if (e.cancelable) e.preventDefault();
      el.setPointerCapture(e.pointerId);
      if (direction) handle(input.beginPad(e, el.parentElement!.getBoundingClientRect(), direction));
      else input.beginSwipe(e, el.clientWidth);
    },
    onPointerMove(e: Pointer) {
      handle(input.move(e));
    },
    onPointerUp(e: Pointer) {
      handle(input.end(e));
    },
    onPointerCancel(e: Pointer) {
      input.cancel(e.pointerId);
    },
    onLostPointerCapture(e: Pointer) {
      input.cancel(e.pointerId);
    },
  };
}

const KEYS = [
  { name: '上', x: 0, y: -1 },
  { name: '右', x: 1, y: 0 },
  { name: '下', x: 0, y: 1 },
  { name: '左', x: -1, y: 0 },
];

export function Deck({
  input,
  turn,
  primary,
  secondary,
  playing,
  action,
  back,
}: {
  input: ArcadeInput;
  turn: Turn;
  primary: Act;
  secondary: Act;
  playing: boolean;
  action: string;
  back: string;
}) {
  return (
    <div className="ss-deck">
      <div className="ss-pad">
        {KEYS.map(({ name, x, y }, i) => (
          <button
            key={name}
            type="button"
            style={{ gridArea: 2 + y + ' / ' + (2 + x) }}
            aria-label={'向' + name + '移动'}
            {...gesture(input, turn, { x, y })}
            onClick={(e) => {
              if (!e.detail) turn({ x, y });
            }}
          >
            <svg
              width="23"
              height="23"
              viewBox="0 0 24 24"
              aria-hidden="true"
              style={{ transform: 'rotate(' + i * 90 + 'deg)' }}
            >
              <path d="M4 16V13H6V11H8V9H10V7H14V9H16V11H18V13H20V16Z" fill="currentColor" />
            </svg>
          </button>
        ))}
        <button
          className="ss-center"
          onPointerDown={(e) => e.preventDefault()}
          type="button"
          aria-label={playing ? '暂停或继续' : '确认'}
          onClick={primary}
        >
          <Icon name={playing ? 'pause' : 'play'} />
        </button>
      </div>
      <div className="ss-actions">
        <button type="button" aria-label={'B · ' + back} onClick={secondary}>
          <b>B</b>
          <span>{back}</span>
        </button>
        <button
          type="button"
          onPointerDown={(e) => e.preventDefault()}
          aria-label={'A · ' + action}
          onClick={primary}
        >
          <b>A</b>
          <span>{action}</span>
        </button>
      </div>
      <div className="ss-vent" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
        <i />
      </div>
    </div>
  );
}
