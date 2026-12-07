export type CrisisResource = { name: string; phone: string; hours: string; note?: string };

export type CrisisCheckResult = {
  isCrisis: boolean;
  reply: string;
  crisisResources: CrisisResource[];
};

export const FREE_CRISIS_RESOURCES: CrisisResource[] = [
  { name: '全国统一心理援助热线', phone: '12356', hours: '24小时', note: '免费心理援助' },
  { name: '希望24热线', phone: '400-161-9995', hours: '24小时', note: '免费生命教育与危机干预热线' },
  { name: '北京心理危机研究与干预中心', phone: '010-82951332', hours: '24小时', note: '专业心理危机干预' },
  { name: '紧急医疗与报警求助', phone: '120 / 110', hours: '24小时', note: '如正处于即时人身危险，请立即拨打' },
];

const chineseCrisisPatterns = [
  /自[杀殺殘残傷伤]|[轻輕]生|[寻尋]死|不想(?:再|[继繼][续續])?活|活不下去/,
  /[结結]束(?:我|自己|我的|自己的)?生命|跳[楼樓河]|割腕|去死吧|(?:想(?:要)?|我要)去死/,
  /(?:吃|吞)(?:了|下)?安眠[药藥]|吞(?:了|下)?[药藥]|告[别別]世界|[离離][开開][这這][个個]世界/,
];

const englishCrisisPatterns = [
  /\b(?:kill|hurt|harm|cut)\s+myself\b/i,
  /\b(?:end|take)\s+my\s+(?:own\s+)?life\b/i,
  /\b(?:commit(?:ting)?\s+suicide|suicidal|want\s+to\s+die|wanna\s+die|self[\s\p{Pd}]*harm(?:ing)?)\b/iu,
  /\b(?:don['’]?t\s+want\s+to\s+live|can['’]?t\s+go\s+on\s+living)\b/i,
];

export function checkCrisis(text: string): CrisisCheckResult {
  const normalized = text.normalize('NFKC').replace(/\p{Cf}/gu, '');
  const compact = normalized.replace(/[\s\p{P}]/gu, '');
  const isCrisis = chineseCrisisPatterns.some((pattern) => pattern.test(compact))
    || englishCrisisPatterns.some((pattern) => pattern.test(normalized));

  if (!isCrisis) return { isCrisis: false, reply: '', crisisResources: [] };

  return {
    isCrisis: true,
    reply: '听起来你现在真的很难熬。你可以拨打下方的免费热线，找一位真人陪你度过此刻。如果你已经受伤或有即时危险，请立即拨打 120 或 110。',
    crisisResources: FREE_CRISIS_RESOURCES,
  };
}
