import type { CrisisResource, EmotionFruitType, JournalEntry, RespondResponse } from '../types/domain';
import { FRUIT_ORDER } from './molt';

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function hasText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function isEmotionFruit(value: unknown): value is EmotionFruitType {
  return FRUIT_ORDER.some((fruit) => fruit === value);
}

function isCrisisResource(value: unknown): value is CrisisResource {
  return isObject(value) && hasText(value.name) && hasText(value.phone) && hasText(value.hours)
    && (value.note === undefined || typeof value.note === 'string');
}

export function isCompanionResponse(value: unknown): value is RespondResponse {
  if (!isObject(value) || !hasText(value.cleanedText) || !isEmotionFruit(value.fruitType)
    || typeof value.reply !== 'string') return false;

  const resources = value.crisisResources;
  if (value.isCrisis === true) {
    return value.mode === 'crisis_guard' && hasText(value.reply)
      && Array.isArray(resources) && resources.length > 0 && resources.every(isCrisisResource);
  }
  // Silent mode and the model parser can both produce an empty ordinary reply.
  return value.isCrisis === false && (value.mode === 'fallback' || value.mode === 'siliconflow')
    && (resources === undefined || (Array.isArray(resources) && resources.length === 0));
}

export function isJournalEntry(value: unknown): value is JournalEntry {
  return isObject(value) && hasText(value.id) && hasText(value.stageId)
    && hasText(value.createdAt) && Number.isFinite(Date.parse(value.createdAt))
    && (value.source === 'text' || value.source === 'voice')
    && hasText(value.rawText) && hasText(value.cleanedText) && typeof value.reply === 'string'
    && isEmotionFruit(value.fruitType)
    && (value.isSyntheticDemo === undefined || typeof value.isSyntheticDemo === 'boolean')
    && (value.needsFruitReview === undefined || typeof value.needsFruitReview === 'boolean');
}
