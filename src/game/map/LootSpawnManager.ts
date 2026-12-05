import { BiomeId } from './BiomeManager';
import { Vec2 } from '../types';

export type LootQuality = 'low' | 'medium' | 'high' | 'golden';
export type WeaponCategory = 'bow' | 'spear' | 'shotgun' | 'bomb' | 'any';

export interface WeaponSpawnPoint {
  id: string;
  biome: BiomeId;
  x: number;
  y: number;
  quality: LootQuality;
  weaponCategory: WeaponCategory;
  spawnProbability: number;
  reservedForFutureSystem: true;
  label: string;
}

export interface LootSpawnPoint {
  id: string;
  biome: BiomeId;
  x: number;
  y: number;
  quality: LootQuality;
  spawnProbability: number;
  reservedForFutureSystem: true;
  label: string;
}

export class LootSpawnManager {
  public weaponSpawns: WeaponSpawnPoint[] = [];
  public lootSpawns: LootSpawnPoint[] = [];

  constructor(weaponSpawns: WeaponSpawnPoint[] = [], lootSpawns: LootSpawnPoint[] = []) {
    this.weaponSpawns = weaponSpawns;
    this.lootSpawns = lootSpawns;
  }

  public getSpawnsByBiome(biome: BiomeId): {
    weapons: WeaponSpawnPoint[];
    loot: LootSpawnPoint[];
  } {
    return {
      weapons: this.weaponSpawns.filter((w) => w.biome === biome),
      loot: this.lootSpawns.filter((l) => l.biome === biome),
    };
  }

  public findNearestSpawn(pos: Vec2, maxDist = 140): (WeaponSpawnPoint | LootSpawnPoint) | null {
    let best: (WeaponSpawnPoint | LootSpawnPoint) | null = null;
    let bestDist = maxDist;
    for (const sp of this.weaponSpawns) {
      const d = Math.hypot(sp.x - pos.x, sp.y - pos.y);
      if (d < bestDist) {
        bestDist = d;
        best = sp;
      }
    }
    for (const lp of this.lootSpawns) {
      const d = Math.hypot(lp.x - pos.x, lp.y - pos.y);
      if (d < bestDist) {
        bestDist = d;
        best = lp;
      }
    }
    return best;
  }

  public getQualityForBiome(biome: BiomeId, rng = Math.random): LootQuality {
    const weights: Record<BiomeId, { low: number; medium: number; high: number }> = {
      forest: { low: 0.2, medium: 0.7, high: 0.1 },
      arctic: { low: 0.05, medium: 0.2, high: 0.75 },
      savannah: { low: 0.75, medium: 0.22, high: 0.03 },
      museum: { low: 0.05, medium: 0.15, high: 0.8 },
      village: { low: 0.45, medium: 0.15, high: 0.4 },
    };
    const t = weights[biome];
    const r = rng();
    if (r < t.low) return 'low';
    if (r < t.low + t.medium) return 'medium';
    return 'high';
  }
}
