export type EmotionFruitType =
  | 'happy_apple'     // 开心/轻快 -> 红苹果
  | 'calm_dew'        // 平静/放空 -> 青露果（茶青哑光）
  | 'evening_wind'    // 疲惫/委屈/难过 -> 晚风果（柔雾暮蓝）
  | 'amber_pinecone'; // 焦虑/杂乱 -> 琥珀松果（暖雾陶土）

export type DlcSceneId = 'greenhouse';
export type SceneId = 'attic' | 'yard' | DlcSceneId;
export type OrderSku = 'stage_keepsake_scroll' | 'scene_dlc_greenhouse';

export interface JournalEntry {
  id: string;
  createdAt: string;           // ISO 8601
  source: 'voice' | 'text';
  rawText: string;             // 原始输入/原始 ASR 转写（永久保留，用户可查可删）
  cleanedText: string;         // 错字轻校版（允许用户手动编辑或切回 rawText）
  fruitType: EmotionFruitType; // 可由用户轻点改选
  reply: string;               // <=40字克制短回应（纯静默模式可隐藏）
  stageId: string;             // 归属的蜕皮阶段 ID
  isSyntheticDemo?: boolean;   // 标记合成体验数据
  needsFruitReview?: boolean;  // 旧记录缺少有效果实，保留原文等待用户更正
}

export interface MoltStage {
  id: string;
  index: number;               // 第 N 次蜕皮
  startedAt: string;
  completedAt?: string;        // 完成蜕皮后填充
  dominantFruit: EmotionFruitType;
  fruitCounts: Record<EmotionFruitType, number>;
  premiumScrollUnlocked: boolean; // 仅在服务端验签/查单确认付款后置 true
  unlockedOrderNo?: string;
}

export interface SnakeThemePalette {
  id: 'classic' | 'vintage' | EmotionFruitType;
  label: string;
  screen: string;
  grid: string;
  wall: string;
  tail: string;
  apple: string;
  gold: string;
  leaf: string;
  goldLeaf: string;
  highlight: string;
}

export type OrderStatus = 'CREATED' | 'PAID' | 'CLOSED' | 'REFUNDED';

export interface OrderRecord {
  outTradeNo: string;
  sku: OrderSku;
  stageId?: string;
  sceneId?: DlcSceneId;
  totalAmount: string;         // 固定两位小数，如 "9.90"
  subject: string;
  status: OrderStatus;
  alipayTradeNo?: string;
  createdAt?: string;          // 只有本地订单账本提供创建时间
  paidAt?: string;
}

export interface HealthResponse {
  ok: true;
  aiMode: 'siliconflow' | 'fallback';
  payMode: 'sandbox' | 'production' | 'unconfigured';
}

export interface CrisisResource {
  name: string;
  phone: string;
  hours: string;
  note?: string;
}

export interface RespondResponse {
  isCrisis: boolean;
  cleanedText: string;
  fruitType: EmotionFruitType;
  reply: string;
  crisisResources?: CrisisResource[];
  mode: 'crisis_guard' | 'siliconflow' | 'fallback';
}

