import { useEffect, useRef } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import type { SnakeThemePalette } from '../types/domain';
import type { MoodWeights } from './engine';
import { useArcade } from './useArcade';
import { Display } from './Display';
import { Deck, TopBar } from './Hardware';
import { CabinetOverlays } from './CabinetOverlays';
import './cabinet.css';

export interface NokiaSnakeCabinetProps {
  demo?: boolean;
  activeMoltPalette: SnakeThemePalette;
  moodWeights?: MoodWeights;
  onExit?: () => void;
}

export function NokiaSnakeCabinet({ activeMoltPalette, moodWeights, onExit, demo }: NokiaSnakeCabinetProps) {
  const machine = useRef<HTMLElement>(null);
  const embedded = !!onExit;
  useEffect(() => {
    if (!embedded) return;
    const previous = document.activeElement;
    machine.current?.focus({ preventScroll: true });
    return () => {
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
    };
  }, [embedded]);
  const arcade = useArcade(activeMoltPalette, moodWeights, onExit, demo);
  const { game, input, turn, playing, panel, open, sound, confirm, secondary } = arcade;
  const reduced = useReducedMotion();
  const home = game.phase === 'home';
  const action = panel
    ? '确认'
    : playing
      ? '暂停'
      : home
        ? '开始'
        : game.phase === 'paused'
          ? '继续'
          : game.phase === 'levelTransition'
            ? '下关'
            : '再来';
  const back = panel ? '返回' : home ? '选关' : arcade.final ? '主页' : '设置';
  const away = { opacity: 0, scale: 0.28, x: '22vw', y: '20vh' };
  return (
    <motion.section
      className="ss-machine"
      ref={machine}
      tabIndex={-1}
      onKeyDown={(e) => {
        if (!embedded || e.key !== 'Tab') return;
        const keys = e.currentTarget.querySelectorAll('button:not(:disabled)');
        const first = keys[0] as HTMLButtonElement,
          last = keys[keys.length - 1] as HTMLButtonElement;
        if (e.shiftKey && (e.target === first || e.target === e.currentTarget)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && e.target === last) {
          e.preventDefault();
          first.focus();
        }
      }}
      aria-label="SnackSnake 像素贪吃蛇机台"
      initial={onExit && !reduced ? away : false}
      animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
      exit={reduced ? undefined : away}
      transition={{ duration: 0.31, ease: [0.22, 1, 0.36, 1] }}
    >
      <TopBar
        exit={onExit}
        settings={() => open(panel === 'settings' ? null : 'settings')}
        sound={sound}
        toggleSound={() => arcade.setFlag('sound', !sound)}
      />
      <Display
        screen={arcade.screen}
        game={game}
        getFrame={arcade.frame}
        input={input}
        turn={turn}
        home={home}
        message={arcade.status}
      >
        {!playing && (!arcade.final || arcade.showResult || panel) && <CabinetOverlays arcade={arcade} />}
      </Display>
      <Deck
        input={input}
        turn={turn}
        action={action}
        back={back}
        playing={playing}
        primary={confirm}
        secondary={secondary}
      />
    </motion.section>
  );
}
