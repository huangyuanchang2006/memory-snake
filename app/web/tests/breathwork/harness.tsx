// In-memory fixture for entitlement changes. Never imports or updates the world store.
import { createRoot } from 'react-dom/client';
import { useState } from 'react';
import BreathworkModal from '../../src/components/BreathworkModal';
import { rainAudio } from '../../src/lib/rainAudio';
import '../../src/index.css';

function Harness() {
  const [open, setOpen] = useState(true);
  const [silent, setSilent] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  Object.assign(window, { setUnlocked, setSilent, rainState: rainAudio.getSnapshot });
  return open && <BreathworkModal silentMode={silent} greenhouseUnlocked={unlocked} snakeName="小豆"
    activeSnakeFruit="happy_apple" onClose={() => setOpen(false)} onRecordCalmEntry={async () => true} />;
}
createRoot(document.getElementById('root')!).render(<Harness />);
