// Review overrides change the artwork only. The journal never decides the base skin.
export function resolveCompanionLook(search: string) {
  const options = new URLSearchParams(search);
  const skin = options.get('skin') === 'pear' ? 'pear' : 'plum';
  return {
    skin,
    room: options.get('room') === 'B3' ? 'B3' : 'A3',
    // Existing rest illustrations use fruit IDs as palette names.
    restPalette: skin === 'pear' ? 'calm_dew' : 'happy_apple',
  } as const;
}
export const companionLook = resolveCompanionLook(typeof window === 'undefined' ? '' : window.location.search);
