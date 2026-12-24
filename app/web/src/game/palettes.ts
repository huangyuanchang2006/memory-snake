import type { EmotionFruitType, SnakeThemePalette } from '../types/domain';
import type { ArcadeThemeMode } from './engine';

export const CLASSIC_SNAKE_PALETTE: SnakeThemePalette = {
  id: 'classic',
  label: '经典诺基亚绿',
  screen: '#9bbd78',
  grid: 'rgba(36, 67, 53, 0.12)',
  wall: '#18352d',
  tail: '#2f5c49',
  apple: '#b7483a',
  gold: '#d1a63d',
  leaf: '#e0edaa',
  goldLeaf: '#f4df8b',
  highlight: 'rgba(214, 227, 155, 0.16)',
};

export const VINTAGE_MONO_PALETTE: SnakeThemePalette = {
  id: 'vintage',
  label: '泛黄黑白',
  screen: '#ECE4CD',
  grid: 'rgba(30, 27, 22, 0.12)',
  wall: '#1E1B16',
  tail: '#544D42',
  apple: '#1E1B16',
  gold: '#544D42',
  leaf: '#ECE4CD',
  goldLeaf: '#ECE4CD',
  highlight: '#817663',
};

export const ARCADE_THEME_MODES = ['mint', 'night', 'classic', 'vintage', 'molt'] as const;

export const ARCADE_THEME_LABELS: Record<ArcadeThemeMode, string> = {
  mint: '果园',
  night: '夜航',
  classic: '绿屏',
  vintage: '旧纸',
  molt: '蜕皮',
};

export const MOLT_SNAKE_PALETTES: Record<EmotionFruitType, SnakeThemePalette> = {
  happy_apple: {
    id: 'happy_apple',
    label: '富士苹果 · 暖珊瑚',
    screen: '#D9E4C5',
    grid: 'rgba(143, 56, 46, 0.12)',
    wall: '#8F382E',
    tail: '#C96458',
    apple: '#B84237',
    gold: '#D1A03A',
    leaf: '#F2F6DF',
    goldLeaf: '#F8E7A6',
    highlight: 'rgba(242, 246, 223, 0.24)',
  },
  calm_dew: {
    id: 'calm_dew',
    label: '青苹果 · 茶青哑光',
    screen: '#B9CFC9',
    grid: 'rgba(42, 77, 80, 0.12)',
    wall: '#2A4D50',
    tail: '#4F7E7B',
    apple: '#C15E52',
    gold: '#C99E48',
    leaf: '#E3F0EC',
    goldLeaf: '#F2E3B1',
    highlight: 'rgba(227, 240, 236, 0.22)',
  },
  evening_wind: {
    id: 'evening_wind',
    label: '深红蛇果 · 柔雾暮蓝',
    screen: '#C5CED8',
    grid: 'rgba(48, 67, 89, 0.12)',
    wall: '#304359',
    tail: '#6C849E',
    apple: '#B9646A',
    gold: '#C9A45A',
    leaf: '#E7EDF4',
    goldLeaf: '#F3E5BE',
    highlight: 'rgba(231, 237, 244, 0.22)',
  },
  amber_pinecone: {
    id: 'amber_pinecone',
    label: '金冠苹果 · 暖雾陶土',
    screen: '#DFD3BE',
    grid: 'rgba(82, 59, 38, 0.13)',
    wall: '#523B26',
    tail: '#9E7349',
    apple: '#A84E3B',
    gold: '#C4953F',
    leaf: '#F6EFE1',
    goldLeaf: '#F7E7B8',
    highlight: 'rgba(246, 239, 225, 0.24)',
  },
};

export const FRUIT_META: Record<
  EmotionFruitType,
  { name: string; moltLabel: string; mood: string; fruitColor: string; softColor: string; moltColor: string }
> = {
  happy_apple: {
    name: '富士苹果',
    moltLabel: '暖珊瑚',
    mood: '开心 / 轻快 / 小确幸',
    fruitColor: '#e56747',
    softColor: '#FBECE9',
    moltColor: '#D47463',
  },
  calm_dew: {
    name: '青苹果',
    moltLabel: '茶青哑光',
    mood: '平静 / 放空 / 释然',
    fruitColor: '#94b65e',
    softColor: '#edf4df',
    moltColor: '#4F7E7B',
  },
  evening_wind: {
    name: '深红蛇果',
    moltLabel: '柔雾暮蓝',
    mood: '疲惫 / 委屈 / 难过',
    fruitColor: '#a8444b',
    softColor: '#fae9eb',
    moltColor: '#6C849E',
  },
  amber_pinecone: {
    name: '金冠苹果',
    moltLabel: '暖雾陶土',
    mood: '焦虑 / 思绪杂乱',
    fruitColor: '#efbb43',
    softColor: '#fff4d4',
    moltColor: '#B98B5B',
  },
};
