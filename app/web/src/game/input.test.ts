import { describe, expect, it } from 'vitest';
import { queueDirection, startLevelState, stepGame } from './engine';
import { ArcadeInput, keyAction } from './input';

const up = { x: 0, y: -1 };
const down = { x: 0, y: 1 };
const left = { x: -1, y: 0 };
const right = { x: 1, y: 0 };
const press = (clientX: number, clientY: number, pointerId = 1) => ({
  clientX,
  clientY,
  pointerId,
  isPrimary: pointerId === 1,
  button: 0,
});

describe('board swipes', () => {
  it.each([
    [220, 10],
    [300, 12],
    [450, 14],
  ])('uses a short dead zone for a %ipx board', (width, threshold) => {
    const input = new ArcadeInput();
    input.beginSwipe(press(100, 90), width);
    expect(input.move(press(100 + threshold - 1, 87))).toBeNull();
    expect(input.end(press(100 + threshold, 87))).toEqual(right);
    expect(input.move(press(100, 70))).toBeNull();
  });

  it('captures a short flick even without any intermediate events', () => {
    const input = new ArcadeInput();
    input.beginSwipe(press(20, 35), 320);
    expect(input.end(press(18, 20))).toEqual(up);
    input.beginSwipe(press(80, 70), 320);
    expect(input.end(press(83, 72))).toBeNull();
  });

  it('turns twice in a single stroke without repeating along a straight run', () => {
    const input = new ArcadeInput();
    input.beginSwipe(press(100, 180), 300);
    const turns = [
      input.move(press(102, 168)),
      input.move(press(101, 145)),
      input.move(press(103, 134)),
      input.move(press(91, 134)),
      input.end(press(73, 136)),
    ].filter((dir) => dir !== null);
    expect(turns).toEqual([up, left]);

    const start = startLevelState(0, 0, 'wrap', () => 0);
    const queued = turns.reduce(queueDirection, start);
    const next = stepGame(queued, 'wrap', 0).state;
    expect(next.direction).toEqual(up);
    expect(stepGame(next, 'wrap', 0).state.direction).toEqual(left);
  });

  it('does not choose a random axis near the diagonal or bias a later turn', () => {
    const input = new ArcadeInput();
    input.beginSwipe(press(20, 10), 300);
    expect(input.move(press(33, 22))).toBeNull();
    expect(input.move(press(50, 38))).toBeNull();
    expect(input.move(press(52, 51))).toEqual(down);
  });

  it('follows fractional touch samples up to a corner, even on a shallow diagonal', () => {
    const input = new ArcadeInput();
    input.beginSwipe(press(100, 90), 300);
    expect(input.move(press(104.5, 75))).toEqual(up);
    expect(input.move(press(105.1, 73))).toBeNull();
    expect(input.end(press(93.1, 73))).toEqual(left);
  });

  it('ignores right-clicks and prevents another pointer from stealing the gesture', () => {
    const input = new ArcadeInput();
    input.beginSwipe({ ...press(0, 0), button: 2 }, 320);
    expect(input.move(press(100, 100))).toBeNull();
    input.beginSwipe(press(90, 90), 320);
    input.beginSwipe(press(40, 80, 2), 320);
    expect(input.end(press(90, 80, 2))).toBeNull();
    expect(input.end(press(90, 65))).toEqual(up);
  });
});

describe('direction pad', () => {
  const pad = { left: 30, top: 420, width: 150, height: 138 };

  it('starts on press, glides across the centre without pausing and changes wings', () => {
    const input = new ArcadeInput();
    expect(input.beginPad(press(105, 443), pad, up)).toEqual(up);
    expect(input.move(press(105, 460))).toBeNull();
    expect(input.move(press(105, 489))).toBeNull();
    expect(input.move(press(151, 489))).toEqual(right);
    expect(input.move(press(138, 521))).toBeNull();
    expect(input.end(press(101, 535))).toEqual(down);
  });

  it('lets two thumbs overlap without losing either press and ignores drags far outside', () => {
    const input = new ArcadeInput();
    expect(input.beginPad(press(104, 443), pad, up)).toEqual(up);
    expect(input.beginPad(press(52, 489, 2), pad, left)).toEqual(left);
    input.cancel(1);
    expect(input.move(press(45, 490))).toBeNull();
    expect(input.move(press(105, 618, 2))).toBeNull();
    expect(input.end(press(105, 535, 2))).toEqual(down);
  });

  it('clears all active pointers on pause, blur or a scene change', () => {
    const input = new ArcadeInput();
    input.beginSwipe(press(100, 90), 300);
    input.beginPad(press(115, 445, 2), pad, up);
    input.cancel();
    expect(input.end(press(100, 40))).toBeNull();
    expect(input.end(press(48, 490, 2))).toBeNull();
  });
});

describe('keyboard', () => {
  const key = (value: string, overrides: Partial<KeyboardEvent> = {}) =>
    keyAction({ key: value, ...overrides } as KeyboardEvent);

  it('maps arrows, WASD, confirm and escape', () => {
    expect(['w', 'A', 's', 'D'].map((k) => key(k))).toEqual([up, left, down, right]);
    expect(['ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'].map((k) => key(k))).toEqual([
      up,
      left,
      down,
      right,
    ]);
    expect([' ', 'Enter', 'Escape', 'Tab'].map((k) => key(k))).toEqual([
      'confirm',
      'confirm',
      'escape',
      null,
    ]);
  });

  it('leaves focused controls, system shortcuts, editing and held keys alone', () => {
    const button = { closest: (selector: string) => selector.includes('button') } as unknown as HTMLElement;
    expect(key('Enter', { target: button })).toBeNull();
    expect(key(' ', { target: button })).toBeNull();
    expect(key('ArrowUp', { target: button })).toEqual(up);
    expect(key('d', { target: { isContentEditable: true } as HTMLElement })).toBeNull();
    for (const prop of ['metaKey', 'ctrlKey', 'altKey', 'defaultPrevented', 'isComposing', 'repeat']) {
      expect(key('w', { [prop]: true })).toBeNull();
    }
  });
});
