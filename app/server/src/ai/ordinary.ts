// Shared with the browser. Both callers screen for crisis support before this point.
const keywords = {
  calm_dew: /平静|放空|释然|惬意|安心|安静|放松|\b(?:calm|peaceful|relaxed|relieved|at ease)\b/giu,
  evening_wind: /累|疲惫|委屈|难过|伤心|失落|孤单|想哭|\b(?:tired|exhausted|sad|lonely|hurt|downhearted)\b/giu,
  amber_pinecone: /焦虑|紧张|担心|不安|压力|烦躁|心烦|思绪很乱|脑子很乱|\b(?:anxious|worried|overwhelmed|stressed|stress|nervous|restless)\b/giu,
  happy_apple: /开心|高兴|快乐|轻快|小确幸|惊喜|幸福|\b(?:happy|joyful|excited|delighted|proud|thrilled)\b/giu,
};

export type EmotionFruitType = keyof typeof keywords;
export const fruitTypes = Object.keys(keywords) as EmotionFruitType[];

// Keep the existing fruit mapping even when a situation calls for a gesture alone.
const situations = [
  [/好累|很累|有点累|累坏|累了|疲惫/, 'evening_wind', '一起歇会儿吧。'],
  [/思绪很乱|脑子很乱|事情太多/, 'amber_pinecone', ''],
  [/终于[^。！？]{0,25}(?:做完|完成|交完|搞定|写完)了/, 'happy_apple', '总算忙完这件事啦。'],
  [/(?:很好吃|好好吃|美味|好吃的).{0,5}蛋糕|蛋糕.{0,5}(?:真好吃|很好吃)/, 'happy_apple', '这蛋糕听着就甜。'],
  [/晚风/, 'calm_dew', '我喜欢晚风。'],
  [/放空|发呆/, 'calm_dew', '一起发会儿呆吧。'],
] as const;

export function ordinaryResponse(normalized: string, silentMode?: boolean) {
  let fruitType: EmotionFruitType = 'calm_dew';
  let highestScore = 0;
  const text = normalized.toLowerCase();
  for (const candidate of fruitTypes) {
    const score = new Set(text.match(keywords[candidate])).size;
    if (score > highestScore) {
      fruitType = candidate;
      highestScore = score;
    }
  }

  const negated = /不是|没有|并不|没能|不再|没做完|不觉得|不怎么|不太/.test(text);
  const detail = negated ? undefined : situations.find(([pattern, type]) =>
    (!highestScore || fruitType === type) && pattern.test(text));
  if (detail) fruitType = detail[1];

  let reply: string = detail?.[2] ?? '';
  if (!negated && fruitType === 'happy_apple' && /晒了?太阳/.test(text)) reply = '我也喜欢晒太阳。';
  return { fruitType, reply: silentMode ? '' : reply };
}

// Apply to ordinary dialogue only. Never rewrite diary text or crisis support.
// A rejected line disappears in full so a partial sentence never becomes dialogue.
const nonDialogue = [
  /小蛇|蛇蛇|吐信|尾尖|尾巴|蹭了蹭|(?:安静|静静|默默)地?陪着?你|[（(【*].*[）)】*]/,
  /(?:我|它|青梨|梅子|轻轻|悄悄|慢慢|静静|^).{0,5}(?:靠近|靠过来|凑近|贴近|蜷|伸出|点.{0,2}头|眨.{0,2}眼|抬.{0,2}头|歪.{0,2}头)/,
  /(?:稳稳|轻轻|温柔|好好)地?接住|接住了?(?:你|这|那|所有)|被.{0,4}接住/,
  /不是.+(?:而是|只是)|无需.+只需|(?:不用|不需要|不必).+(?:只要|也不|才能|就好)|作为(?:一个)?(?:AI|人工智能)/i,
  /(?:我|被).{0,6}(?:听见|看见|听到)了|听见你话里|这片刻就这样|听起来这一刻|这一团思绪|在这里不用藏起来|我在这[儿里]陪你/,
  /你已经.{0,5}(?:很棒|很好|够好|很努力)|(?:情绪|感受).{0,5}(?:值得|允许|有效|正常)|谢谢你愿意|我会一直陪|一切都会好|你并?不孤单/,
  /^(?:我在(?:这[儿里])?|我在听|抱抱你?|辛苦了|加油|没关系|我懂你?)$/,
];
const englishStockPhrases = /\b(?:the (?:little )?snake|as an ai|your feelings are valid|i hear you|you(?:'re| are) not alone)\b/i;

export function cleanOrdinaryReply(reply: string): string {
  const line = reply.trim();
  if (!line || Array.from(line).length > 40 || /[\r\n?？]/.test(line) || englishStockPhrases.test(line)) return '';
  const compact = line.normalize('NFKC').replace(/[\s\p{Cf},。.!、“”「」]/gu, '');
  return !/[\p{L}\p{N}]/u.test(compact) || nonDialogue.some((pattern) => pattern.test(compact)) ? '' : line;
}
