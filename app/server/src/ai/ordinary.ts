// Pure, browser-safe fallback. Both callers perform crisis screening before this point.
const situations = [
  [/好累|很累|累坏|累了|疲惫/, 'evening_wind', '那就先在这里歇一会儿吧。'],
  [/委屈|想哭/, 'evening_wind', '这些委屈，在这里不用藏起来。'],
  [/担心|紧张|焦虑/, 'amber_pinecone', '我在这儿，陪你待一会儿。'],
  [/思绪很乱|脑子很乱|事情太多/, 'amber_pinecone', '这一团思绪，先这样放着也好。'],
  [/终于[^。！？]{0,25}(?:做完|完成|交完|搞定|写完)了/, 'happy_apple', '这下可以松一口气了。'],
  [/(?:很好吃|好好吃|美味|好吃的).{0,5}蛋糕|蛋糕.{0,5}(?:真好吃|很好吃)/, 'happy_apple', '今天有一小块甜甜的时光。'],
  [/晚风|微风/, 'calm_dew', '把这一阵风，也留在今天吧。'],
  [/放空|发呆/, 'calm_dew', '一起安静一会儿。'],
] as const;
export function ordinaryDetail(text: string, hasMood: boolean, mood: string) {
  if (/不是|没有|并不|没能|不再|没做完|不觉得|不怎么|不太/.test(text)) return;
  return situations.find(([pattern, type]) => (!hasMood || mood === type) && pattern.test(text));
}
