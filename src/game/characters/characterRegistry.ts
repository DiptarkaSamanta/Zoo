import { CHARACTERS, CHARACTER_MAP } from '../characters';
import { CharacterDef, CombatCategory, WeaponId, WeaponVariantId } from '../types';

const UNLOCK_STORAGE_KEY = 'wild_arena_progression_v1';

export interface CharacterValidationIssue {
  characterId: string;
  field: string;
  message: string;
}

const VALID_WEAPON_VARIANTS: Record<WeaponId, Set<WeaponVariantId>> = {
  shotgun: new Set(['burst', 'long_barrel', 'extra_ammo']),
  spear: new Set(['single_shot', 'swing_360', 'double_swing', 'focus_throw', 'spartan_spear']),
  bow: new Set(['single_shot', 'precision_shot', 'snapshot', 'rain_of_arrows', 'multi_shot']),
  bomb: new Set(['cast', 'rolling', 'extra_ammo']),
};

const ID_ALIASES: Record<string, string> = {
  olly: 'ollie',
  louis: 'louie',
  ruby: 'rubie',
};

export function validateCharacterRegistry(roster: CharacterDef[] = CHARACTERS): CharacterValidationIssue[] {
  const issues: CharacterValidationIssue[] = [];
  const seenIds = new Set<string>();

  for (const c of roster) {
    if (!c.id || !c.name) {
      issues.push({ characterId: c.id || '(missing)', field: 'id/name', message: 'Missing character ID or name' });
    }
    if (seenIds.has(c.id)) {
      issues.push({ characterId: c.id, field: 'id', message: `Duplicate character ID: ${c.id}` });
    }
    seenIds.add(c.id);

    if (!c.species) {
      issues.push({ characterId: c.id, field: 'species', message: 'Missing species' });
    }
    if (!c.combatCategory) {
      issues.push({ characterId: c.id, field: 'combatCategory', message: 'Missing combatCategory' });
    }
    if (!Array.isArray(c.weapons) || c.weapons.length !== 3) {
      issues.push({ characterId: c.id, field: 'weapons', message: 'Character must have exactly 3 weapon slots' });
    } else {
      c.weapons.forEach((wId, idx) => {
        const validSet = VALID_WEAPON_VARIANTS[wId];
        if (!validSet) {
          issues.push({ characterId: c.id, field: `weapons[${idx}]`, message: `Invalid weapon family: ${wId}` });
          return;
        }
        const variant = c.weaponVariants?.[idx];
        if (!variant || !validSet.has(variant)) {
          issues.push({
            characterId: c.id,
            field: `weaponVariants[${idx}]`,
            message: `Invalid variant "${variant}" for weapon "${wId}"`,
          });
        }
      });
    }
    if (!c.passiveName || !c.activeName || !c.primalName) {
      issues.push({ characterId: c.id, field: 'abilities', message: 'Missing passive, active, or primal ability name' });
    }
    if (c.maxHp <= 0 || c.speed <= 0 || c.maxShield < 0 || c.defenseMult <= 0) {
      issues.push({ characterId: c.id, field: 'stats', message: 'Invalid numeric character stats' });
    }
  }

  return issues;
}

export function getCharacterById(id: string): CharacterDef | undefined {
  const normalized = id.toLowerCase();
  const resolvedId = ID_ALIASES[normalized] ?? normalized;
  return CHARACTER_MAP[resolvedId];
}

export function getCharactersByCategory(category: CombatCategory | 'all'): CharacterDef[] {
  if (category === 'all') return CHARACTERS;
  return CHARACTERS.filter((c) => c.combatCategory === category);
}

export function getCharactersByLeague(maxLeague: number): CharacterDef[] {
  return CHARACTERS.filter((c) => c.unlockLeague <= maxLeague);
}

export interface ProgressionState {
  currentLeague: number;
  arcadeUnlockAll: boolean;
  unlockedIds: string[];
}

export function loadProgression(): ProgressionState {
  try {
    const raw = localStorage.getItem(UNLOCK_STORAGE_KEY);
    if (!raw) {
      return {
        currentLeague: 1,
        arcadeUnlockAll: true,
        unlockedIds: CHARACTERS.filter((c) => c.unlockLeague <= 1).map((c) => c.id),
      };
    }
    const parsed = JSON.parse(raw) as Partial<ProgressionState>;
    return {
      currentLeague: typeof parsed.currentLeague === 'number' ? parsed.currentLeague : 1,
      arcadeUnlockAll: parsed.arcadeUnlockAll ?? true,
      unlockedIds: Array.isArray(parsed.unlockedIds) ? parsed.unlockedIds : [],
    };
  } catch {
    return { currentLeague: 1, arcadeUnlockAll: true, unlockedIds: [] };
  }
}

export function saveProgression(state: ProgressionState): void {
  try {
    localStorage.setItem(UNLOCK_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota issues
  }
}

export function isCharacterUnlocked(char: CharacterDef, prog: ProgressionState): boolean {
  if (prog.arcadeUnlockAll) return true;
  return char.unlockLeague <= prog.currentLeague || prog.unlockedIds.includes(char.id);
}
