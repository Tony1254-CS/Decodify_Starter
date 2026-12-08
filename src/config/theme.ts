import type { Theme, ThemeName } from '@/types';

export interface ThemeVisuals {
  label: string;
  badgeColor: string;
  tileTop: string;
  tileTopHi: string;
  tileFill: string;
  tileOneWay: string;
  tileOneWayHi: string;
  particleColor: number;
  particleMode: 'mote' | 'firefly' | 'spore' | 'spark' | 'ember';
  silhouette: 'hills' | 'crystal' | 'cyber' | 'core';
}

/**
 * Visual themes. A level picks one with `"theme": "crystal"`, `"cyber"`, etc.
 * Colours are plain numbers so you can pass them straight to Phaser.
 */
export const THEMES: Record<ThemeName, Theme> = {
  meadow: {
    sky: 0x7dc4e8,
    hillFar: 0x9fd39a,
    hillNear: 0x6fb56a,
    cloud: 0xf6fbff,
    accent: 0x3f8f4a,
  },
  cave: {
    sky: 0x191a2b,
    hillFar: 0x2b2d46,
    hillNear: 0x3a3d5c,
    cloud: 0x4b4e73,
    accent: 0x8f7bd8,
  },
  dusk: {
    sky: 0x3b2b57,
    hillFar: 0x5b3f74,
    hillNear: 0x7c4f7e,
    cloud: 0xf0b8a8,
    accent: 0xe38f5c,
  },
  crystal: {
    sky: 0x10172b,
    hillFar: 0x1d2b4f,
    hillNear: 0x283e6e,
    cloud: 0x466b9c,
    accent: 0x7ef2d0,
  },
  cyber: {
    sky: 0x0b1222,
    hillFar: 0x14243e,
    hillNear: 0x1c3557,
    cloud: 0x39d5c4,
    accent: 0x00f5d4,
  },
  core: {
    sky: 0x1c0b16,
    hillFar: 0x381326,
    hillNear: 0x541b31,
    cloud: 0xff8a5b,
    accent: 0xff5c7c,
  },
};

export const THEME_VISUALS: Record<ThemeName, ThemeVisuals> = {
  meadow: {
    label: 'MEADOW',
    badgeColor: '#7ef2d0',
    tileTop: '#4fae56',
    tileTopHi: '#6fd272',
    tileFill: '#7a5230',
    tileOneWay: '#c98a4b',
    tileOneWayHi: '#e8ab63',
    particleColor: 0xfff8d6,
    particleMode: 'mote',
    silhouette: 'hills',
  },
  dusk: {
    label: 'DUSK',
    badgeColor: '#ffb88c',
    tileTop: '#a65e7e',
    tileTopHi: '#cc7c9c',
    tileFill: '#4a3552',
    tileOneWay: '#b87654',
    tileOneWayHi: '#e09972',
    particleColor: 0xffd166,
    particleMode: 'firefly',
    silhouette: 'hills',
  },
  cave: {
    label: 'CAVE',
    badgeColor: '#b59cff',
    tileTop: '#6458a8',
    tileTopHi: '#8c7ce0',
    tileFill: '#2f324a',
    tileOneWay: '#5c668f',
    tileOneWayHi: '#8590bf',
    particleColor: 0x9a8cff,
    particleMode: 'spore',
    silhouette: 'crystal',
  },
  crystal: {
    label: 'CRYSTAL',
    badgeColor: '#7ef2d0',
    tileTop: '#249ea0',
    tileTopHi: '#7ef2d0',
    tileFill: '#26344d',
    tileOneWay: '#3a7a8c',
    tileOneWayHi: '#6ed4e8',
    particleColor: 0x7ef2d0,
    particleMode: 'spore',
    silhouette: 'crystal',
  },
  cyber: {
    label: 'CYBER',
    badgeColor: '#56e8ff',
    tileTop: '#00bfa6',
    tileTopHi: '#7ef2d0',
    tileFill: '#1a273b',
    tileOneWay: '#2d4b73',
    tileOneWayHi: '#56e8ff',
    particleColor: 0x56e8ff,
    particleMode: 'spark',
    silhouette: 'cyber',
  },
  core: {
    label: 'CORE',
    badgeColor: '#ff758f',
    tileTop: '#d63457',
    tileTopHi: '#ff859d',
    tileFill: '#2a1622',
    tileOneWay: '#8f3045',
    tileOneWayHi: '#ffd166',
    particleColor: 0xff9f5a,
    particleMode: 'ember',
    silhouette: 'core',
  },
};

export function normalizeThemeName(name?: string): ThemeName {
  if (name && name in THEMES) return name as ThemeName;
  return 'meadow';
}

export function resolveTheme(name?: string): Theme {
  return THEMES[normalizeThemeName(name)];
}

export function resolveThemeVisuals(name?: string): ThemeVisuals {
  return THEME_VISUALS[normalizeThemeName(name)];
}
