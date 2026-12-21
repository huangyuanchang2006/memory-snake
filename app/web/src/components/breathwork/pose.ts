// Analytic curves in session time. Pauses, frame drops and reduced motion never accumulate drift.
const ease = (t: number) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};
function rise(t: number, start: number, end: number) {
  return ease((t - start) / (end - start));
}
function gesture(t: number, start: number, peak: number, end: number) {
  return rise(t, start, peak) - rise(t, peak, end);
}

export function restPose(elapsedMs: number, totalMs: number, still = false, waitingMs = 0) {
  const t = elapsedMs / 1000;
  const left = (totalMs - elapsedMs) / 1000;
  if (still) return { eyes: 0, lift: 0, flank: 0.32, shoulder: 0.32, tail: 0, settle: 0, gaze: 0 };

  // The pet breathes on its own. Uneven intervals and a long low rest keep it off the player's beat.
  const chest = (time: number) => {
    const phase = (time + 0.53 * Math.sin(time * 0.31) + 0.2 * Math.sin(time * 0.68)) / 7.9;
    return gesture(phase - Math.floor(phase), 0, 0.32, 0.88);
  };
  const wake = 1 - rise(left, 0.2, 4.65);
  const rest = t % 91;
  const settle = (rise(rest, 25.9, 29) - rise(rest, 42.5, 47)) * (1 - wake);
  const snooze = rise(t, 2.4, 4.1);
  const clock = t + waitingMs / 1000;
  const waitingBlink = gesture(clock % 13.7, 5.3, 5.48, 5.84);
  const blink = Math.max(gesture(t, 0.85, 0.98, 1.21), waitingBlink * (1 - rise(t, 0, 0.5)));
  const stir = gesture(rest, 25.5, 26.65, 28.7) + gesture(rest, 42.5, 43.95, 46.6);
  // A second tiny movement follows the first after the tip has settled.
  const local = t % 73;
  const tail = gesture(local, 15, 16.18, 18.3) + 0.3 * gesture(local, 18.5, 18.97, 19.9)
    + 0.62 * gesture(local, 47.1, 48.2, 50.8) + 0.36 * gesture(rest, 28.1, 28.8, 30.5);
  return {
    eyes: Math.max((1 - snooze) * (1 - blink), 1 - rise(left, 0.65, 3.1)),
    lift: (1 - snooze) * 0.66 + stir * 0.39 * (1 - wake) + wake,
    flank: chest(clock),
    shoulder: chest(clock - 0.42),
    tail: tail * (1 - wake),
    settle, gaze: rise(t, 1.36, 2.2) * (1 - wake) - 0.52 * gesture(left, 0.18, 1.22, 2.2),
  };
}
export type RestPose = ReturnType<typeof restPose>;
