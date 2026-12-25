import { cleanOrdinaryReply } from '../../../server/src/ai/ordinary';

// Older journals can contain narrated actions. Filter only the displayed reply,
// never the user's words or the original record in a data backup.
export function JournalReply({ reply, className }: { reply: string; className: string }) {
  const line = typeof reply === 'string' ? cleanOrdinaryReply(reply) : '';
  return line ? <p className={className}>小蛇：{line}</p> : null;
}
