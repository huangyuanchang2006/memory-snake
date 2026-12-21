import type { Direction } from './engine';

// Both native and React pointer events supply these CSS-pixel coordinates.
type Sample = Pick<PointerEvent, 'pointerId' | 'clientX' | 'clientY'>;
type Press = Sample & Pick<PointerEvent, 'button' | 'isPrimary'>;
type Bounds = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>;
type Swipe = {
  id: number;
  x: number;
  y: number;
  threshold: number;
  last?: Direction;
};
type PadTouch = { bounds: Bounds; last: Direction };

function cardinal(dx: number, dy: number): Direction {
  return Math.abs(dx) > Math.abs(dy) ? { x: Math.sign(dx), y: 0 } : { x: 0, y: Math.sign(dy) };
}

function same(a: Direction, b?: Direction): boolean {
  return a.x === b?.x && a.y === b.y;
}

function swipeTurn(swipe: Swipe, { clientX, clientY }: Sample): Direction | null {
  const dx = clientX - swipe.x;
  const dy = clientY - swipe.y;
  const major = Math.max(Math.abs(dx), Math.abs(dy));
  const minor = Math.min(Math.abs(dx), Math.abs(dy));

  // Follow the finger along a straight run. This leaves almost no residual
  // displacement from the old axis when a second stroke turns the corner.
  const dir = cardinal(dx, dy);
  if (same(dir, swipe.last) && minor <= major * 0.6) {
    swipe.x = clientX;
    swipe.y = clientY;
    return null;
  }
  if (Math.round(major) < swipe.threshold) return null;
  // A near-diagonal is ambiguous. Don't let a long one bias the next stroke.
  if (major < minor * 1.25) {
    if (major >= swipe.threshold * 1.5) {
      swipe.x = clientX;
      swipe.y = clientY;
    }
    return null;
  }
  swipe.x = clientX;
  swipe.y = clientY;
  if (same(dir, swipe.last)) return null;
  swipe.last = dir;
  return dir;
}

function padTurn(touch: PadTouch, { clientX, clientY }: Sample): Direction | null {
  const { left, top, width, height } = touch.bounds;
  const x = (2 * (clientX - left)) / width - 1;
  const y = (2 * (clientY - top)) / height - 1;
  const extent = Math.max(Math.abs(x), Math.abs(y));
  // Only a fresh press on the centre button can pause. Stay neutral there,
  // around the diagonal seams and when a captured pointer leaves the pad.
  if (extent <= 1 / 3 || extent > 1.2 || Math.abs(Math.abs(x) - Math.abs(y)) < 0.1) return null;
  const dir = cardinal(x, y);
  if (same(dir, touch.last)) return null;
  touch.last = dir;
  return dir;
}

/** Gesture recognition only. The engine owns reversal checks and the turn queue. */
export class ArcadeInput {
  private swipe?: Swipe;
  private pads = new Map<number, PadTouch>();

  beginSwipe(e: Press, boardWidth: number): Direction | null {
    if (e.button !== 0 || !e.isPrimary || this.swipe) return null;
    this.swipe = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      threshold: Math.min(14, Math.max(10, Math.round(boardWidth / 25))),
    };
    return null;
  }

  beginPad(e: Press, bounds: Bounds, dir: Direction): Direction | null {
    // Two thumbs can tap separate buttons before the first lifts.
    if (e.button !== 0 || bounds.width <= 0 || bounds.height <= 0) return null;
    this.pads.set(e.pointerId, { bounds, last: dir });
    return dir;
  }

  move(e: Sample): Direction | null {
    if (this.swipe?.id === e.pointerId) return swipeTurn(this.swipe, e);
    const pad = this.pads.get(e.pointerId);
    return pad ? padTurn(pad, e) : null;
  }

  end(e: Sample): Direction | null {
    // Short flicks may arrive as just down + up, without a move sample.
    const dir = this.move(e);
    this.cancel(e.pointerId);
    return dir;
  }

  cancel(pointerId?: number): void {
    if (pointerId === undefined || this.swipe?.id === pointerId) this.swipe = undefined;
    if (pointerId === undefined) this.pads.clear();
    else this.pads.delete(pointerId);
  }
}

export function keyAction(e: KeyboardEvent): Direction | 'escape' | 'confirm' | null {
  if (e.defaultPrevented || e.repeat || e.isComposing || e.altKey || e.metaKey || e.ctrlKey) return null;
  const target = e.target as HTMLElement | null;
  if (target?.isContentEditable || target?.closest?.('input, textarea, select, [role="textbox"]'))
    return null;
  switch (e.key.toLowerCase()) {
    case 'arrowup':
    case 'w':
      return { x: 0, y: -1 };
    case 'arrowdown':
    case 's':
      return { x: 0, y: 1 };
    case 'arrowleft':
    case 'a':
      return { x: -1, y: 0 };
    case 'arrowright':
    case 'd':
      return { x: 1, y: 0 };
    case 'escape':
      return 'escape';
    case 'enter':
    case ' ':
      return target?.closest?.('button, a[href], summary, [role="button"]') ? null : 'confirm';
    default:
      return null;
  }
}
