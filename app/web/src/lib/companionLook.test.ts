import { expect, it } from 'vitest';
import { resolveCompanionLook } from './companionLook';

it('keeps the selected skin and quiet palette independent of home and journal', () => {
  expect(resolveCompanionLook('')).toEqual({room:'A3', skin:'plum', restPalette:'happy_apple'});
  for (const room of ['A3', 'B3']) {
    expect(resolveCompanionLook('room='+room+'&skin=pear')).toEqual({room,skin:'pear',restPalette:'calm_dew'});
    expect(resolveCompanionLook('room='+room+'&skin=plum')).toEqual({room,skin:'plum',restPalette:'happy_apple'});
  }
});
