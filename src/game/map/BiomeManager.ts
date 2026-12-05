export type BiomeId = 'forest' | 'arctic' | 'savannah' | 'museum' | 'village';

export type TerrainMaterial =
  | 'grass'
  | 'snow'
  | 'ice'
  | 'sand'
  | 'stone'
  | 'water'
  | 'bridge'
  | 'interior';

export interface BiomeRegion {
  id: BiomeId;
  name: string;
  centerX: number;
  centerY: number;
  radiusX: number;
  radiusY: number;
  baseColor: string;
  accentColor: string;
  description: string;
}

export const BIOME_REGIONS: BiomeRegion[] = [
  {
    id: 'village',
    name: 'Twin-Island Village',
    centerX: 2400,
    centerY: 740,
    radiusX: 1520,
    radiusY: 780,
    baseColor: '#84CC16',
    accentColor: '#F59E0B',
    description: 'Vibrant northern plaza with central fountain, enterable homes, and twin bridged islands.',
  },
  {
    id: 'museum',
    name: 'Grand Museum',
    centerX: 2400,
    centerY: 2120,
    radiusX: 840,
    radiusY: 660,
    baseColor: '#E2E8F0',
    accentColor: '#D97706',
    description: 'Central stone palace with blue dome, lion statues, and glass-protected golden weapon.',
  },
  {
    id: 'forest',
    name: 'Emerald Forest',
    centerX: 860,
    centerY: 2080,
    radiusX: 1180,
    radiusY: 1220,
    baseColor: '#1E6B45',
    accentColor: '#14532D',
    description: 'Dense interlocking canopies concealing fighters, giant golden stump, logs, and hidden cave.',
  },
  {
    id: 'savannah',
    name: 'Sunlit Savannah',
    centerX: 3940,
    centerY: 2080,
    radiusX: 1180,
    radiusY: 1220,
    baseColor: '#F59E0B',
    accentColor: '#EA580C',
    description: 'Ochre canyon mesas, acacia trees, winding river, and cascading cliff waterfall.',
  },
  {
    id: 'arctic',
    name: 'Arctic Frost',
    centerX: 2400,
    centerY: 3820,
    radiusX: 1920,
    radiusY: 980,
    baseColor: '#DBEAFE',
    accentColor: '#93C5FD',
    description: 'Sweeping frozen lake with slippery icebergs, bridges, snowy pines, and central crystal igloo.',
  },
];

export class BiomeManager {
  public readonly regions = BIOME_REGIONS;

  public getBiomeAt(x: number, y: number): BiomeId {
    // Museum core takes priority in dead center
    const mus = this.regions[1];
    if (Math.hypot((x - mus.centerX) / mus.radiusX, (y - mus.centerY) / mus.radiusY) < 0.86) {
      return 'museum';
    }

    let bestId: BiomeId = 'forest';
    let bestNormDist = 1.25;

    for (const r of this.regions) {
      if (r.id === 'museum') continue;
      const nx = (x - r.centerX) / r.radiusX;
      const ny = (y - r.centerY) / r.radiusY;
      const normDist = Math.hypot(nx, ny);
      if (normDist < bestNormDist) {
        bestNormDist = normDist;
        bestId = r.id;
      }
    }
    return bestId;
  }

  public getBiomeInfo(id: BiomeId): BiomeRegion {
    return this.regions.find((r) => r.id === id) ?? this.regions[4];
  }
}
