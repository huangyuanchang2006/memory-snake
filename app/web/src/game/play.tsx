import { createRoot } from 'react-dom/client';
import { NokiaSnakeCabinet } from './NokiaSnakeCabinet';
import { MOLT_SNAKE_PALETTES } from './palettes';

// Local player uses a fixed sample palette, with no journal, store or backend.
createRoot(document.getElementById('arcade')!).render(
  <NokiaSnakeCabinet activeMoltPalette={MOLT_SNAKE_PALETTES.calm_dew} />,
);
