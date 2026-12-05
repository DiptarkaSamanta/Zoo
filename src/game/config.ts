import { GameSettings, KeyBindings } from './types';

export const GAME_CONFIG = {
  WORLD_WIDTH: 4800,
  WORLD_HEIGHT: 4800,
  TOTAL_FIGHTERS: 20,
  FIGHTER_RADIUS: 24,
  CAMERA_SMOOTH: 9.5,
  BUSH_REVEAL_DISTANCE: 98,
  SHOOT_REVEAL_TIME: 1.35,
  FOREST_ATTACK_REVEAL_TIME: 1.5,
  STORM_PHASES: [
    { waitTime: 22, shrinkTime: 24, targetRadius: 2100, dps: 28 },
    { waitTime: 16, shrinkTime: 22, targetRadius: 1500, dps: 48 },
    { waitTime: 14, shrinkTime: 20, targetRadius: 960, dps: 75 },
    { waitTime: 12, shrinkTime: 18, targetRadius: 520, dps: 115 },
    { waitTime: 10, shrinkTime: 16, targetRadius: 200, dps: 165 },
    { waitTime: 8, shrinkTime: 12, targetRadius: 0, dps: 220 },
  ],
};

export const SETTINGS_STORAGE_KEY = 'wild_arena_settings_v2';

export const DEFAULT_KEYBINDS: KeyBindings = {
  up: 'w',
  down: 's',
  left: 'a',
  right: 'd',
  slot1: '1',
  slot2: '2',
  slot3: '3',
  ability: 'q',
  reload: 'r',
  zoomIn: 'x',
  zoomOut: 'z',
  toggleTilt: 'v',
  interact: 'e',
};

export const DEFAULT_SETTINGS: GameSettings = {
  masterVolume: 0.75,
  musicVolume: 0.45,
  sfxVolume: 0.85,
  graphicsQuality: 'high',
  cameraSensitivity: 1.0,
  fullscreen: false,
  tutorialSeen: false,
  keybinds: { ...DEFAULT_KEYBINDS },
};

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY) || localStorage.getItem('wild_arena_settings_v1');
    if (!raw) return { ...DEFAULT_SETTINGS, keybinds: { ...DEFAULT_KEYBINDS } };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      keybinds: {
        ...DEFAULT_KEYBINDS,
        ...(parsed?.keybinds ?? {}),
      },
    };
  } catch {
    return { ...DEFAULT_SETTINGS, keybinds: { ...DEFAULT_KEYBINDS } };
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota issues
  }
}

export function formatKeyLabel(key: string): string {
  if (!key) return '?';
  if (key === ' ') return 'SPACE';
  if (key === 'arrowup') return 'UP';
  if (key === 'arrowdown') return 'DOWN';
  if (key === 'arrowleft') return 'LEFT';
  if (key === 'arrowright') return 'RIGHT';
  return key.toUpperCase();
}

export const BOT_NAMES = [
  'Fang',
  'Maverick',
  'Koda',
  'Zara',
  'Bramble',
  'Viper',
  'Scout',
  'Pounce',
  'Talon',
  'Rumble',
  'Zephyr',
  'Claw',
  'Timber',
  'Pebble',
  'Shadow',
  'Surge',
  'Apex',
  'Drift',
  'Grit',
  'Nova',
  'Tusk',
  'Breeze',
  'Flint',
  'Echo',
];
