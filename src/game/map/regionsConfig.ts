import { BiomeId } from './BiomeManager';
import { WaterfallFeature } from './EnvironmentalEffectsManager';
import { ForestCanopyZone } from './ForestConcealmentManager';
import { GuardSpawnConfig } from './GuardManager';
import { LootQuality, LootSpawnPoint, WeaponSpawnPoint } from './LootSpawnManager';
import { IceZone } from './TerrainManager';
import { BridgeZone, BushZone, MapLandmark, MapObstacle, Vec2, WaterZone } from '../types';

export interface BiomeLootProfile {
  weights: Record<'low' | 'medium' | 'high', number>;
  respawnTime: number;
  maxGoldenCount: number;
}

export const BIOME_LOOT_TABLES: Record<BiomeId, BiomeLootProfile> = {
  forest: {
    weights: { low: 0.2, medium: 0.7, high: 0.1 },
    respawnTime: 18,
    maxGoldenCount: 0,
  },
  arctic: {
    weights: { low: 0.05, medium: 0.2, high: 0.75 },
    respawnTime: 17,
    maxGoldenCount: 0,
  },
  savannah: {
    weights: { low: 0.75, medium: 0.22, high: 0.03 },
    respawnTime: 20,
    maxGoldenCount: 0,
  },
  museum: {
    weights: { low: 0.05, medium: 0.15, high: 0.8 },
    respawnTime: 16,
    maxGoldenCount: 1,
  },
  village: {
    weights: { low: 0.45, medium: 0.15, high: 0.4 },
    respawnTime: 18,
    maxGoldenCount: 0,
  },
};

export interface BuildingBlueprint {
  idPrefix: string;
  x: number;
  y: number;
  width: number;
  height: number;
  doorSide: 'south' | 'north' | 'west' | 'east';
  doorWidth: number;
  wallThickness: number;
  biome: BiomeId;
  floorColor: string;
  roofColor: string;
  trimColor: string;
  label: string;
}

export interface DecorativeProp {
  id: string;
  kind:
    | 'bench'
    | 'flowerbed'
    | 'lamp'
    | 'rug'
    | 'table'
    | 'counter'
    | 'fossil_case'
    | 'relic_pedestal'
    | 'carpet'
    | 'gem_cluster'
    | 'hearth';
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  accentColor?: string;
  biome: BiomeId;
}

export interface ClearingZone {
  id: string;
  x: number;
  y: number;
  radius: number;
  biome: BiomeId;
  tone: string;
}

export interface RegionStaticData {
  landmarks: MapLandmark[];
  clearings: ClearingZone[];
  decorativeProps: DecorativeProp[];
  canopyZones: ForestCanopyZone[];
  buildings: BuildingBlueprint[];
  waterZones: WaterZone[];
  bridges: BridgeZone[];
  iceZones: IceZone[];
  waterfalls: WaterfallFeature[];
  bushes: BushZone[];
  rectObstacles: Array<{
    id: string;
    type: MapObstacle['type'];
    x: number;
    y: number;
    width: number;
    height: number;
    biome: BiomeId;
    destructible?: boolean;
    hp?: number;
    variant?: number;
  }>;
  circleObstacles: Array<{
    id?: string;
    type: MapObstacle['type'];
    x: number;
    y: number;
    radius: number;
    biome: BiomeId;
    destructible?: boolean;
    hp?: number;
    variant?: number;
  }>;
  weaponSpawns: WeaponSpawnPoint[];
  lootSpawns: LootSpawnPoint[];
  guardConfigs: GuardSpawnConfig[];
  spawnPoints: Vec2[];
  museumTeamSpawns: [Vec2[], Vec2[], Vec2[]];
  caveInterior: { x: number; y: number; width: number; height: number; floorColor: string; label: string };
  museumMainInterior: { x: number; y: number; width: number; height: number; floorColor: string; label: string };
  iglooInterior: { x: number; y: number; width: number; height: number; floorColor: string; label: string };
}

export function rollBiomeLootQuality(biome: BiomeId, rng = Math.random): LootQuality {
  const table = BIOME_LOOT_TABLES[biome].weights;
  const r = rng();
  if (r < table.low) return 'low';
  if (r < table.low + table.medium) return 'medium';
  return 'high';
}

export const REGION_STATIC_DATA: RegionStaticData = {
  landmarks: [
    { name: 'Village Fountain & Twin Islands', x: 2400, y: 680, biome: 'village' },
    { name: 'Grand Museum Exhibition', x: 2400, y: 2090, biome: 'museum' },
    { name: 'Hidden Forest Cave', x: 760, y: 1120, biome: 'forest' },
    { name: 'Ancient Golden Stump', x: 1080, y: 1920, biome: 'forest' },
    { name: 'Savannah Canyon Waterfall', x: 3660, y: 1020, biome: 'savannah' },
    { name: 'Arctic Frozen Lake & Igloo', x: 2400, y: 3740, biome: 'arctic' },
  ],

  clearings: [
    { id: 'clr_forest_stump', x: 1080, y: 1920, radius: 185, biome: 'forest', tone: 'rgba(132, 204, 22, 0.24)' },
    { id: 'clr_forest_cave', x: 760, y: 1220, radius: 165, biome: 'forest', tone: 'rgba(101, 163, 13, 0.22)' },
    { id: 'clr_forest_glade', x: 1120, y: 2660, radius: 175, biome: 'forest', tone: 'rgba(163, 230, 53, 0.2)' },
    { id: 'clr_forest_pond', x: 560, y: 2540, radius: 195, biome: 'forest', tone: 'rgba(74, 222, 128, 0.18)' },
  ],

  canopyZones: [
    { id: 'canopy_nw_grove', x: 820, y: 1520, radius: 250, label: 'Emerald North Canopy' },
    { id: 'canopy_mid_north', x: 1260, y: 1640, radius: 240, label: 'Mossy Ridge Canopy' },
    { id: 'canopy_west_heart', x: 740, y: 2080, radius: 265, label: 'Deep West Canopy' },
    { id: 'canopy_east_thicket', x: 1320, y: 2180, radius: 250, label: 'Museum Border Thicket' },
    { id: 'canopy_south_grove', x: 920, y: 2600, radius: 250, label: 'Twilight South Canopy' },
    { id: 'canopy_se_glade', x: 1420, y: 2680, radius: 220, label: 'Sunlit Glade Canopy' },
  ],

  buildings: [
    {
      idPrefix: 'house_nw',
      x: 1560,
      y: 290,
      width: 230,
      height: 185,
      doorSide: 'south',
      doorWidth: 82,
      wallThickness: 20,
      biome: 'village',
      floorColor: '#FEF3C7',
      roofColor: '#EA580C',
      trimColor: '#7C2D12',
      label: 'Baker House',
    },
    {
      idPrefix: 'house_sw',
      x: 1760,
      y: 560,
      width: 210,
      height: 175,
      doorSide: 'east',
      doorWidth: 80,
      wallThickness: 20,
      biome: 'village',
      floorColor: '#FFEDD5',
      roofColor: '#C2410C',
      trimColor: '#7C2D12',
      label: 'Timber Inn',
    },
    {
      idPrefix: 'house_ne',
      x: 3010,
      y: 290,
      width: 230,
      height: 185,
      doorSide: 'south',
      doorWidth: 82,
      wallThickness: 20,
      biome: 'village',
      floorColor: '#FEF9C3',
      roofColor: '#0F766E',
      trimColor: '#134E4A',
      label: 'Market Villa',
    },
    {
      idPrefix: 'house_se',
      x: 2830,
      y: 560,
      width: 210,
      height: 175,
      doorSide: 'west',
      doorWidth: 80,
      wallThickness: 20,
      biome: 'village',
      floorColor: '#FCE7F3',
      roofColor: '#BE185D',
      trimColor: '#831843',
      label: 'Town Hall',
    },
  ],

  decorativeProps: [
    // Village House Interiors (Rugs, Tables, Counters)
    { id: 'prop_nw_rug', kind: 'rug', x: 1625, y: 342, width: 100, height: 76, color: '#F59E0B', accentColor: '#FEF3C7', biome: 'village' },
    { id: 'prop_nw_counter', kind: 'counter', x: 1595, y: 320, width: 62, height: 22, color: '#78350F', accentColor: '#FDBA74', biome: 'village' },
    { id: 'prop_sw_rug', kind: 'rug', x: 1815, y: 605, width: 92, height: 74, color: '#EA580C', accentColor: '#FFEDD5', biome: 'village' },
    { id: 'prop_sw_table', kind: 'table', x: 1805, y: 592, width: 42, height: 34, color: '#92400E', accentColor: '#FDE68A', biome: 'village' },
    { id: 'prop_ne_rug', kind: 'rug', x: 3075, y: 342, width: 100, height: 76, color: '#0D9488', accentColor: '#CCFBF1', biome: 'village' },
    { id: 'prop_ne_counter', kind: 'counter', x: 3120, y: 320, width: 62, height: 22, color: '#115E59', accentColor: '#99F6E4', biome: 'village' },
    { id: 'prop_se_rug', kind: 'rug', x: 2885, y: 605, width: 92, height: 74, color: '#DB2777', accentColor: '#FCE7F3', biome: 'village' },
    { id: 'prop_se_table', kind: 'table', x: 2945, y: 592, width: 44, height: 36, color: '#831843', accentColor: '#FBCFE8', biome: 'village' },

    // Village Plaza Benches, Flowerbeds & Lamps around Central Fountain
    { id: 'prop_vil_bench_w', kind: 'bench', x: 2265, y: 552, width: 22, height: 56, color: '#92400E', accentColor: '#D97706', biome: 'village' },
    { id: 'prop_vil_bench_e', kind: 'bench', x: 2513, y: 552, width: 22, height: 56, color: '#92400E', accentColor: '#D97706', biome: 'village' },
    { id: 'prop_vil_bench_n', kind: 'bench', x: 2372, y: 492, width: 56, height: 20, color: '#92400E', accentColor: '#D97706', biome: 'village' },
    { id: 'prop_vil_flower_nw', kind: 'flowerbed', x: 2070, y: 490, width: 54, height: 32, color: '#15803D', accentColor: '#F472B6', biome: 'village' },
    { id: 'prop_vil_flower_ne', kind: 'flowerbed', x: 2676, y: 490, width: 54, height: 32, color: '#15803D', accentColor: '#FACC15', biome: 'village' },
    { id: 'prop_vil_lamp_w', kind: 'lamp', x: 2145, y: 650, width: 14, height: 14, color: '#FDE047', accentColor: '#334155', biome: 'village' },
    { id: 'prop_vil_lamp_e', kind: 'lamp', x: 2655, y: 650, width: 14, height: 14, color: '#FDE047', accentColor: '#334155', biome: 'village' },

    // Museum Exhibit Rooms (Carpets, Fossil Cases, Relic Pedestals)
    { id: 'prop_mus_carpet_main', kind: 'carpet', x: 2235, y: 1900, width: 330, height: 380, color: 'rgba(190, 18, 60, 0.26)', accentColor: 'rgba(250, 204, 21, 0.65)', biome: 'museum' },
    { id: 'prop_mus_carpet_axis', kind: 'carpet', x: 2335, y: 1686, width: 130, height: 808, color: 'rgba(190, 18, 60, 0.24)', accentColor: 'rgba(250, 204, 21, 0.5)', biome: 'museum' },
    { id: 'prop_mus_fossil_nw', kind: 'fossil_case', x: 1945, y: 1845, width: 64, height: 36, color: '#78350F', accentColor: '#FEF3C7', biome: 'museum' },
    { id: 'prop_mus_fossil_ne', kind: 'fossil_case', x: 2790, y: 1845, width: 64, height: 36, color: '#78350F', accentColor: '#FEF3C7', biome: 'museum' },
    { id: 'prop_mus_relic_sw', kind: 'relic_pedestal', x: 1960, y: 2290, width: 38, height: 38, color: '#475569', accentColor: '#38BDF8', biome: 'museum' },
    { id: 'prop_mus_relic_se', kind: 'relic_pedestal', x: 2802, y: 2290, width: 38, height: 38, color: '#475569', accentColor: '#FACC15', biome: 'museum' },

    // Forest Cave Glowing Crystals & Arctic Igloo Warm Hearth Rug
    { id: 'prop_cave_gems', kind: 'gem_cluster', x: 730, y: 1095, width: 36, height: 24, color: '#38BDF8', accentColor: '#A855F7', biome: 'forest' },
    { id: 'prop_igloo_hearth', kind: 'hearth', x: 2400, y: 3740, width: 88, height: 88, color: '#0284C7', accentColor: '#BAE6FD', biome: 'arctic' },
  ],

  waterZones: [
    // Twin-Island Village Lake
    { id: 'water_vil_west', shape: 'rect', x: 1540, y: 920, width: 220, height: 500, biome: 'village' },
    { id: 'water_vil_ln', shape: 'rect', x: 1760, y: 860, width: 490, height: 140, biome: 'village' },
    { id: 'water_vil_ls', shape: 'rect', x: 1760, y: 1290, width: 490, height: 150, biome: 'village' },
    { id: 'water_vil_center', shape: 'rect', x: 2250, y: 860, width: 300, height: 580, biome: 'village' },
    { id: 'water_vil_rn', shape: 'rect', x: 2550, y: 860, width: 490, height: 140, biome: 'village' },
    { id: 'water_vil_rs', shape: 'rect', x: 2550, y: 1290, width: 490, height: 150, biome: 'village' },
    { id: 'water_vil_east', shape: 'rect', x: 3040, y: 920, width: 220, height: 500, biome: 'village' },

    // Forest Pond
    { id: 'water_forest_pond', shape: 'circle', x: 560, y: 2540, radius: 108, biome: 'forest' },

    // Savannah River & Waterfall Basin
    { id: 'water_sav_pool_n', shape: 'circle', x: 3660, y: 1170, radius: 175, biome: 'savannah' },
    { id: 'water_sav_ch1', shape: 'rect', x: 3340, y: 1290, width: 165, height: 760, biome: 'savannah' },
    { id: 'water_sav_bend', shape: 'rect', x: 3340, y: 2050, width: 320, height: 165, biome: 'savannah' },
    { id: 'water_sav_ch2', shape: 'rect', x: 3495, y: 2215, width: 165, height: 860, biome: 'savannah' },

    // Arctic Frozen Lake Channels & Southern Pool
    { id: 'water_arctic_w_inlet', shape: 'rect', x: 1150, y: 3320, width: 145, height: 840, biome: 'arctic' },
    { id: 'water_arctic_e_inlet', shape: 'rect', x: 3505, y: 3320, width: 145, height: 840, biome: 'arctic' },
    { id: 'water_arctic_s_pool', shape: 'rect', x: 1450, y: 4230, width: 1900, height: 155, biome: 'arctic' },
  ],

  bridges: [
    // Village Bridges
    { id: 'bridge_village_west_bank', x: 1500, y: 1090, width: 280, height: 110, vertical: false },
    { id: 'bridge_village_east_bank', x: 3020, y: 1090, width: 280, height: 110, vertical: false },
    { id: 'bridge_village_center_ns', x: 2330, y: 830, width: 140, height: 640, vertical: true },
    { id: 'bridge_village_left_mid', x: 2220, y: 1090, width: 140, height: 110, vertical: false },
    { id: 'bridge_village_right_mid', x: 2440, y: 1090, width: 140, height: 110, vertical: false },

    // Savannah Bridges
    { id: 'bridge_savannah_north', x: 3310, y: 1810, width: 225, height: 120, vertical: false },
    { id: 'bridge_savannah_south', x: 3465, y: 2660, width: 225, height: 120, vertical: false },

    // Arctic Bridges
    { id: 'bridge_arctic_west', x: 1120, y: 3680, width: 210, height: 120, vertical: false },
    { id: 'bridge_arctic_east', x: 3470, y: 3680, width: 210, height: 120, vertical: false },
    { id: 'bridge_arctic_south', x: 2330, y: 4200, width: 140, height: 215, vertical: true },
  ],

  iceZones: [
    { id: 'ice_main_center', x: 2400, y: 3740, radius: 580 },
    { id: 'ice_main_west', x: 1760, y: 3740, radius: 460 },
    { id: 'ice_main_east', x: 3040, y: 3740, radius: 460 },
  ],

  waterfalls: [
    { id: 'wf_savannah_cliff', x: 3580, y: 940, width: 160, height: 115 },
    { id: 'wf_arctic_south', x: 2320, y: 4520, width: 160, height: 110 },
  ],

  bushes: [
    // Village Bushes
    { id: 'bush_vil_w_plaza', x: 1650, y: 760, radius: 46, biome: 'village' },
    { id: 'bush_vil_e_plaza', x: 3150, y: 760, radius: 46, biome: 'village' },
    { id: 'bush_vil_isl_l', x: 2100, y: 1190, radius: 46, biome: 'village' },
    { id: 'bush_vil_isl_r', x: 2700, y: 1190, radius: 46, biome: 'village' },

    // Museum Courtyard Bushes
    { id: 'bush_mus_nw', x: 1790, y: 1740, radius: 48, biome: 'museum' },
    { id: 'bush_mus_ne', x: 3010, y: 1740, radius: 48, biome: 'museum' },
    { id: 'bush_mus_sw', x: 2060, y: 2630, radius: 50, biome: 'museum' },
    { id: 'bush_mus_se', x: 2740, y: 2630, radius: 50, biome: 'museum' },

    // Forest Dense Interconnected Bushes
    { id: 'bush_forest_0', x: 820, y: 1520, radius: 72, biome: 'forest' },
    { id: 'bush_forest_1', x: 1260, y: 1660, radius: 68, biome: 'forest' },
    { id: 'bush_forest_2', x: 740, y: 2080, radius: 74, biome: 'forest' },
    { id: 'bush_forest_3', x: 1320, y: 2180, radius: 70, biome: 'forest' },
    { id: 'bush_forest_4', x: 920, y: 2600, radius: 68, biome: 'forest' },
    { id: 'bush_forest_5', x: 1080, y: 1750, radius: 52, biome: 'forest' },
    { id: 'bush_forest_6', x: 620, y: 1420, radius: 50, biome: 'forest' },
    { id: 'bush_forest_7', x: 1440, y: 1820, radius: 52, biome: 'forest' },
    { id: 'bush_forest_8', x: 560, y: 2280, radius: 50, biome: 'forest' },
    { id: 'bush_forest_9', x: 1480, y: 2660, radius: 54, biome: 'forest' },
    { id: 'bush_forest_10', x: 820, y: 2900, radius: 52, biome: 'forest' },
    { id: 'bush_forest_11', x: 960, y: 1560, radius: 56, biome: 'forest' },
    { id: 'bush_forest_12', x: 1180, y: 2420, radius: 54, biome: 'forest' },

    // Savannah Small Bushes next to Waterfall & River
    { id: 'bush_sav_wf_1', x: 3440, y: 1120, radius: 46, biome: 'savannah' },
    { id: 'bush_sav_wf_2', x: 3890, y: 1140, radius: 46, biome: 'savannah' },
    { id: 'bush_sav_mid', x: 3740, y: 1740, radius: 44, biome: 'savannah' },
    { id: 'bush_sav_south', x: 3770, y: 2490, radius: 48, biome: 'savannah' },
    { id: 'bush_sav_east', x: 4140, y: 2150, radius: 44, biome: 'savannah' },

    // Arctic: 2 Large Bushes
    { id: 'bush_arctic_1', x: 960, y: 3580, radius: 76, biome: 'arctic' },
    { id: 'bush_arctic_2', x: 3840, y: 3580, radius: 76, biome: 'arctic' },
  ],

  caveInterior: {
    x: 690,
    y: 1062,
    width: 140,
    height: 116,
    floorColor: '#1E293B',
    label: 'Hidden Forest Cave',
  },

  museumMainInterior: {
    x: 1906,
    y: 1686,
    width: 988,
    height: 808,
    floorColor: '#EDE9FE',
    label: 'Grand Museum Hall',
  },

  iglooInterior: {
    x: 2282,
    y: 3622,
    width: 236,
    height: 236,
    floorColor: '#E0F2FE',
    label: 'Central Crystal Igloo',
  },

  rectObstacles: [
    // Village Market Stalls
    { id: 'vil_stall_w', type: 'display_stand', x: 2160, y: 420, width: 74, height: 42, biome: 'village' },
    { id: 'vil_stall_e', type: 'display_stand', x: 2566, y: 420, width: 74, height: 42, biome: 'village' },

    // Museum Outer Perimeter Walls (1880..2920 x 1660..2520, wt 26, doorGap 150)
    { id: 'mus_n1', type: 'wall', x: 1880, y: 1660, width: 445, height: 26, biome: 'museum' },
    { id: 'mus_n2', type: 'wall', x: 2475, y: 1660, width: 445, height: 26, biome: 'museum' },
    { id: 'mus_s1', type: 'wall', x: 1880, y: 2494, width: 445, height: 26, biome: 'museum' },
    { id: 'mus_s2', type: 'wall', x: 2475, y: 2494, width: 445, height: 26, biome: 'museum' },
    { id: 'mus_w1', type: 'wall', x: 1880, y: 1686, width: 26, height: 329, biome: 'museum' },
    { id: 'mus_w2', type: 'wall', x: 1880, y: 2165, width: 26, height: 329, biome: 'museum' },
    { id: 'mus_e1', type: 'wall', x: 2894, y: 1686, width: 26, height: 329, biome: 'museum' },
    { id: 'mus_e2', type: 'wall', x: 2894, y: 2165, width: 26, height: 329, biome: 'museum' },

    // Museum Multi-Room Exhibit Wing Partitions (clear doorways between North/South/West/East/Center rooms)
    { id: 'mus_part_w1', type: 'wall', x: 2130, y: 1744, width: 24, height: 195, biome: 'museum' },
    { id: 'mus_part_w2', type: 'wall', x: 2130, y: 2241, width: 24, height: 195, biome: 'museum' },
    { id: 'mus_part_e1', type: 'wall', x: 2646, y: 1744, width: 24, height: 195, biome: 'museum' },
    { id: 'mus_part_e2', type: 'wall', x: 2646, y: 2241, width: 24, height: 195, biome: 'museum' },
    { id: 'mus_room_nw', type: 'wall', x: 1965, y: 2075, width: 110, height: 22, biome: 'museum' },
    { id: 'mus_room_ne', type: 'wall', x: 2725, y: 2075, width: 110, height: 22, biome: 'museum' },

    // Museum Exhibit Display Stands
    { id: 'mus_stand_w', type: 'display_stand', x: 1970, y: 1980, width: 66, height: 42, biome: 'museum' },
    { id: 'mus_stand_e', type: 'display_stand', x: 2764, y: 1980, width: 66, height: 42, biome: 'museum' },

    // Glass-Protected Golden Weapon Vault in Center of Museum
    {
      id: 'museum_glass_display',
      type: 'glass_display',
      x: 2360,
      y: 2050,
      width: 80,
      height: 80,
      biome: 'museum',
      destructible: true,
      hp: 360,
    },

    // Forest Fallen Logs
    { id: 'forest_log_0', type: 'log', x: 960, y: 1340, width: 102, height: 28, biome: 'forest' },
    { id: 'forest_log_1', type: 'log', x: 1480, y: 1980, width: 30, height: 100, biome: 'forest' },
    { id: 'forest_log_2', type: 'log', x: 740, y: 2320, width: 106, height: 30, biome: 'forest' },
    { id: 'forest_log_3', type: 'log', x: 1180, y: 2820, width: 98, height: 28, biome: 'forest' },
    { id: 'forest_log_4', type: 'log', x: 520, y: 1720, width: 92, height: 28, biome: 'forest' },

    // Savannah Canyon Flat-Topped Mesas
    { id: 'sav_mesa_1', type: 'mesa', x: 3850, y: 1460, width: 165, height: 130, biome: 'savannah' },
    { id: 'sav_mesa_2', type: 'mesa', x: 4160, y: 1520, width: 175, height: 140, biome: 'savannah' },
    { id: 'sav_mesa_3', type: 'mesa', x: 3880, y: 1840, width: 150, height: 135, biome: 'savannah' },
    { id: 'sav_mesa_4', type: 'mesa', x: 4220, y: 1920, width: 180, height: 145, biome: 'savannah' },
    { id: 'sav_mesa_5', type: 'mesa', x: 3920, y: 2280, width: 165, height: 135, biome: 'savannah' },
    { id: 'sav_mesa_6', type: 'mesa', x: 4280, y: 2380, width: 160, height: 140, biome: 'savannah' },
    { id: 'sav_mesa_7', type: 'mesa', x: 3880, y: 2680, width: 170, height: 130, biome: 'savannah' },
  ],

  circleObstacles: [
    // Village Fountain, Island Trees, Plaza Trees & Chests
    { id: 'village_central_fountain', type: 'fountain', x: 2400, y: 580, radius: 56, biome: 'village' },
    { type: 'tree', x: 1940, y: 1085, radius: 28, biome: 'village', variant: 0 },
    { type: 'tree', x: 2860, y: 1085, radius: 28, biome: 'village', variant: 0 },
    { type: 'tree', x: 1420, y: 430, radius: 26, biome: 'village', variant: 2 },
    { type: 'tree', x: 1920, y: 240, radius: 26, biome: 'village', variant: 0 },
    { type: 'tree', x: 2880, y: 240, radius: 26, biome: 'village', variant: 2 },
    { type: 'tree', x: 3380, y: 430, radius: 26, biome: 'village', variant: 0 },
    { type: 'tree', x: 3340, y: 700, radius: 24, biome: 'village', variant: 2 },
    { type: 'tree', x: 1460, y: 700, radius: 24, biome: 'village', variant: 0 },
    { type: 'tree', x: 2180, y: 230, radius: 24, biome: 'village', variant: 2 },
    { type: 'tree', x: 2620, y: 230, radius: 24, biome: 'village', variant: 0 },
    { type: 'chest', x: 2400, y: 725, radius: 22, biome: 'village', destructible: true, hp: 200 },
    { type: 'chest', x: 2020, y: 1210, radius: 22, biome: 'village', destructible: true, hp: 200 },
    { type: 'chest', x: 2780, y: 1210, radius: 22, biome: 'village', destructible: true, hp: 200 },

    // Museum Pillars, Twin Golden Lions & Chests
    { type: 'pillar', x: 2260, y: 1900, radius: 22, biome: 'museum' },
    { type: 'pillar', x: 2540, y: 1900, radius: 22, biome: 'museum' },
    { type: 'pillar', x: 2260, y: 2280, radius: 22, biome: 'museum' },
    { type: 'pillar', x: 2540, y: 2280, radius: 22, biome: 'museum' },
    { type: 'pillar', x: 2000, y: 1775, radius: 22, biome: 'museum' },
    { type: 'pillar', x: 2000, y: 2370, radius: 22, biome: 'museum' },
    { type: 'pillar', x: 2800, y: 1775, radius: 22, biome: 'museum' },
    { type: 'pillar', x: 2800, y: 2370, radius: 22, biome: 'museum' },
    { id: 'mus_lion_w', type: 'lion_statue', x: 2245, y: 2575, radius: 28, biome: 'museum' },
    { id: 'mus_lion_e', type: 'lion_statue', x: 2555, y: 2575, radius: 28, biome: 'museum' },
    { type: 'chest', x: 2240, y: 1775, radius: 22, biome: 'museum', destructible: true, hp: 220 },
    { type: 'chest', x: 2560, y: 1775, radius: 22, biome: 'museum', destructible: true, hp: 220 },

    // Forest Cave Entrance Rocks, Golden Stump, Normal Stumps, Rocks & Chests
    { type: 'cave', x: 680, y: 1094, radius: 36, biome: 'forest' },
    { type: 'cave', x: 840, y: 1094, radius: 36, biome: 'forest' },
    { type: 'cave', x: 760, y: 1048, radius: 46, biome: 'forest' },
    { id: 'forest_golden_stump', type: 'golden_stump', x: 1080, y: 1920, radius: 46, biome: 'forest', destructible: true, hp: 420 },
    { type: 'stump', x: 680, y: 1740, radius: 20, biome: 'forest' },
    { type: 'stump', x: 1340, y: 1480, radius: 20, biome: 'forest' },
    { type: 'stump', x: 1480, y: 2460, radius: 20, biome: 'forest' },
    { type: 'stump', x: 640, y: 2880, radius: 20, biome: 'forest' },
    { type: 'stump', x: 980, y: 2360, radius: 20, biome: 'forest' },
    { type: 'stump', x: 1240, y: 1980, radius: 20, biome: 'forest' },
    { type: 'rock', x: 520, y: 1280, radius: 36, biome: 'forest' },
    { type: 'rock', x: 1160, y: 1180, radius: 32, biome: 'forest' },
    { type: 'rock', x: 440, y: 2080, radius: 38, biome: 'forest' },
    { type: 'rock', x: 1560, y: 2940, radius: 34, biome: 'forest' },
    { type: 'chest', x: 910, y: 1920, radius: 22, biome: 'forest', destructible: true, hp: 200 },
    { type: 'chest', x: 804, y: 1148, radius: 20, biome: 'forest', destructible: true, hp: 200 },

    // Savannah Waterfall Cliff Rocks, Acacias, Rocks & Chests
    { type: 'rock', x: 3540, y: 975, radius: 40, biome: 'savannah' },
    { type: 'rock', x: 3780, y: 975, radius: 40, biome: 'savannah' },
    { type: 'tree', x: 3990, y: 1280, radius: 28, biome: 'savannah', variant: 3 },
    { type: 'tree', x: 4390, y: 1720, radius: 30, biome: 'savannah', variant: 3 },
    { type: 'tree', x: 3740, y: 2120, radius: 26, biome: 'savannah', variant: 3 },
    { type: 'tree', x: 4120, y: 2580, radius: 28, biome: 'savannah', variant: 3 },
    { type: 'tree', x: 4420, y: 2820, radius: 28, biome: 'savannah', variant: 3 },
    { type: 'tree', x: 3200, y: 2480, radius: 26, biome: 'savannah', variant: 3 },
    { type: 'rock', x: 4440, y: 1320, radius: 34, biome: 'savannah' },
    { type: 'rock', x: 3220, y: 1520, radius: 32, biome: 'savannah' },
    { type: 'rock', x: 4150, y: 2820, radius: 36, biome: 'savannah' },
    { type: 'rock', x: 3240, y: 2860, radius: 34, biome: 'savannah' },
    { type: 'chest', x: 4050, y: 1700, radius: 22, biome: 'savannah', destructible: true, hp: 200 },
    { type: 'chest', x: 4110, y: 2480, radius: 22, biome: 'savannah', destructible: true, hp: 200 },

    // Arctic Icebergs, Pines & Chests
    { type: 'iceberg', x: 1660, y: 3520, radius: 44, biome: 'arctic' },
    { type: 'iceberg', x: 1920, y: 3960, radius: 48, biome: 'arctic' },
    { type: 'iceberg', x: 2140, y: 3360, radius: 42, biome: 'arctic' },
    { type: 'iceberg', x: 2680, y: 3380, radius: 44, biome: 'arctic' },
    { type: 'iceberg', x: 2890, y: 3960, radius: 48, biome: 'arctic' },
    { type: 'iceberg', x: 3160, y: 3520, radius: 44, biome: 'arctic' },
    { type: 'iceberg', x: 1520, y: 3880, radius: 46, biome: 'arctic' },
    { type: 'iceberg', x: 3280, y: 3880, radius: 46, biome: 'arctic' },
    { type: 'iceberg', x: 2080, y: 4120, radius: 40, biome: 'arctic' },
    { type: 'iceberg', x: 2720, y: 4120, radius: 40, biome: 'arctic' },
    { type: 'tree', x: 620, y: 3420, radius: 28, biome: 'arctic', variant: 1 },
    { type: 'tree', x: 760, y: 3840, radius: 30, biome: 'arctic', variant: 1 },
    { type: 'tree', x: 920, y: 4120, radius: 28, biome: 'arctic', variant: 1 },
    { type: 'tree', x: 1340, y: 4460, radius: 28, biome: 'arctic', variant: 1 },
    { type: 'tree', x: 1760, y: 4520, radius: 26, biome: 'arctic', variant: 1 },
    { type: 'tree', x: 2060, y: 4480, radius: 28, biome: 'arctic', variant: 1 },
    { type: 'tree', x: 2740, y: 4480, radius: 28, biome: 'arctic', variant: 1 },
    { type: 'tree', x: 3040, y: 4520, radius: 26, biome: 'arctic', variant: 1 },
    { type: 'tree', x: 3460, y: 4460, radius: 28, biome: 'arctic', variant: 1 },
    { type: 'tree', x: 3880, y: 4120, radius: 28, biome: 'arctic', variant: 1 },
    { type: 'tree', x: 4040, y: 3840, radius: 30, biome: 'arctic', variant: 1 },
    { type: 'tree', x: 4180, y: 3420, radius: 28, biome: 'arctic', variant: 1 },
    { type: 'tree', x: 1480, y: 3260, radius: 26, biome: 'arctic', variant: 1 },
    { type: 'tree', x: 3320, y: 3260, radius: 26, biome: 'arctic', variant: 1 },
    { type: 'chest', x: 1840, y: 3680, radius: 22, biome: 'arctic', destructible: true, hp: 220 },
    { type: 'chest', x: 2960, y: 3680, radius: 22, biome: 'arctic', destructible: true, hp: 220 },
  ],

  weaponSpawns: [
    // Village: High inside houses & around fountain, mixed on islands
    { id: 'wp_vil_house_nw', biome: 'village', x: 1695, y: 400, quality: 'high', weaponCategory: 'shotgun', spawnProbability: 0.92, reservedForFutureSystem: true, label: 'Baker House Armory' },
    { id: 'wp_vil_house_ne', biome: 'village', x: 3105, y: 400, quality: 'high', weaponCategory: 'bomb', spawnProbability: 0.92, reservedForFutureSystem: true, label: 'Market Villa Armory' },
    { id: 'wp_vil_fountain_spear', biome: 'village', x: 2400, y: 485, quality: 'high', weaponCategory: 'spear', spawnProbability: 0.9, reservedForFutureSystem: true, label: 'Fountain Plaza Spear' },
    { id: 'wp_vil_isl_left', biome: 'village', x: 2060, y: 1090, quality: 'medium', weaponCategory: 'spear', spawnProbability: 0.85, reservedForFutureSystem: true, label: 'West Island Shrine' },
    { id: 'wp_vil_isl_right', biome: 'village', x: 2740, y: 1090, quality: 'low', weaponCategory: 'bow', spawnProbability: 0.85, reservedForFutureSystem: true, label: 'East Island Shrine' },

    // Museum: 1 Golden inside Glass Vault + high-tier exhibit wing spawns
    { id: 'wp_museum_golden_display', biome: 'museum', x: 2400, y: 2090, quality: 'golden', weaponCategory: 'any', spawnProbability: 1.0, reservedForFutureSystem: true, label: 'Golden Exhibition Vault' },
    { id: 'wp_museum_west_wing', biome: 'museum', x: 2000, y: 1910, quality: 'high', weaponCategory: 'bow', spawnProbability: 0.92, reservedForFutureSystem: true, label: 'West Gallery Bow' },
    { id: 'wp_museum_east_wing', biome: 'museum', x: 2800, y: 1910, quality: 'high', weaponCategory: 'shotgun', spawnProbability: 0.92, reservedForFutureSystem: true, label: 'East Gallery Shotgun' },
    { id: 'wp_museum_sw_wing', biome: 'museum', x: 2000, y: 2220, quality: 'high', weaponCategory: 'spear', spawnProbability: 0.92, reservedForFutureSystem: true, label: 'West Reliquary Spear' },
    { id: 'wp_museum_se_wing', biome: 'museum', x: 2800, y: 2220, quality: 'high', weaponCategory: 'bomb', spawnProbability: 0.92, reservedForFutureSystem: true, label: 'East Reliquary Grenade' },

    // Forest: Mostly Medium spawns
    { id: 'wp_forest_bow', biome: 'forest', x: 840, y: 1520, quality: 'medium', weaponCategory: 'bow', spawnProbability: 0.85, reservedForFutureSystem: true, label: 'Forest Ranger Bow' },
    { id: 'wp_forest_spear', biome: 'forest', x: 1320, y: 2180, quality: 'medium', weaponCategory: 'spear', spawnProbability: 0.85, reservedForFutureSystem: true, label: 'Thicket Spear Rack' },
    { id: 'wp_forest_bomb', biome: 'forest', x: 920, y: 2600, quality: 'medium', weaponCategory: 'bomb', spawnProbability: 0.82, reservedForFutureSystem: true, label: 'Hollow Grenade Stash' },
    { id: 'wp_forest_shotgun', biome: 'forest', x: 1240, y: 1660, quality: 'medium', weaponCategory: 'shotgun', spawnProbability: 0.8, reservedForFutureSystem: true, label: 'Mossy Shotgun Cache' },

    // Savannah: Mostly Low spawns
    { id: 'wp_sav_shotgun', biome: 'savannah', x: 4070, y: 1410, quality: 'low', weaponCategory: 'shotgun', spawnProbability: 0.78, reservedForFutureSystem: true, label: 'Canyon Outpost Shotgun' },
    { id: 'wp_sav_bow', biome: 'savannah', x: 4090, y: 2110, quality: 'low', weaponCategory: 'bow', spawnProbability: 0.78, reservedForFutureSystem: true, label: 'Mesa Ridge Bow' },
    { id: 'wp_sav_spear', biome: 'savannah', x: 3790, y: 2880, quality: 'low', weaponCategory: 'spear', spawnProbability: 0.78, reservedForFutureSystem: true, label: 'Riverbank Spear' },

    // Arctic: Guaranteed all 4 weapon categories inside/around the Crystal Igloo (High quality)
    { id: 'wp_arctic_bow', biome: 'arctic', x: 2342, y: 3700, quality: 'high', weaponCategory: 'bow', spawnProbability: 1.0, reservedForFutureSystem: true, label: 'Igloo Bow Rack' },
    { id: 'wp_arctic_spear', biome: 'arctic', x: 2458, y: 3700, quality: 'high', weaponCategory: 'spear', spawnProbability: 1.0, reservedForFutureSystem: true, label: 'Igloo Spear Rack' },
    { id: 'wp_arctic_shotgun', biome: 'arctic', x: 2342, y: 3782, quality: 'high', weaponCategory: 'shotgun', spawnProbability: 1.0, reservedForFutureSystem: true, label: 'Igloo Shotgun Case' },
    { id: 'wp_arctic_bomb', biome: 'arctic', x: 2458, y: 3782, quality: 'high', weaponCategory: 'bomb', spawnProbability: 1.0, reservedForFutureSystem: true, label: 'Igloo Grenade Crate' },
  ],

  lootSpawns: [
    { id: 'loot_vil_fountain', biome: 'village', x: 2400, y: 668, quality: 'high', spawnProbability: 0.9, reservedForFutureSystem: true, label: 'Central Fountain Supply' },
    { id: 'loot_vil_house_sw', biome: 'village', x: 1865, y: 648, quality: 'high', spawnProbability: 0.88, reservedForFutureSystem: true, label: 'Timber Inn Cache' },
    { id: 'loot_vil_house_se', biome: 'village', x: 2935, y: 648, quality: 'high', spawnProbability: 0.88, reservedForFutureSystem: true, label: 'Town Hall Vault' },
    { id: 'loot_museum_north', biome: 'museum', x: 2400, y: 1790, quality: 'high', spawnProbability: 0.92, reservedForFutureSystem: true, label: 'Blue Dome Rotunda' },
    { id: 'loot_museum_south', biome: 'museum', x: 2400, y: 2380, quality: 'high', spawnProbability: 0.92, reservedForFutureSystem: true, label: 'South Foyer Vault' },
    { id: 'loot_forest_cave', biome: 'forest', x: 760, y: 1136, quality: 'high', spawnProbability: 0.94, reservedForFutureSystem: true, label: 'Cave Treasure Stash' },
    { id: 'loot_forest_stump', biome: 'forest', x: 1148, y: 1920, quality: 'golden', spawnProbability: 0.85, reservedForFutureSystem: true, label: 'Golden Stump Relic' },
    { id: 'loot_sav_1', biome: 'savannah', x: 3760, y: 1360, quality: 'low', spawnProbability: 0.72, reservedForFutureSystem: true, label: 'Waterfall Basin Crate' },
    { id: 'loot_sav_2', biome: 'savannah', x: 4320, y: 2150, quality: 'low', spawnProbability: 0.72, reservedForFutureSystem: true, label: 'Mesa Canyon Cache' },
    { id: 'loot_arctic_igloo_center', biome: 'arctic', x: 2400, y: 3740, quality: 'high', spawnProbability: 0.95, reservedForFutureSystem: true, label: 'Igloo Core Supply' },
    { id: 'loot_arctic_west_ice', biome: 'arctic', x: 1620, y: 3740, quality: 'high', spawnProbability: 0.85, reservedForFutureSystem: true, label: 'West Iceberg Cache' },
    { id: 'loot_arctic_east_ice', biome: 'arctic', x: 3180, y: 3740, quality: 'high', spawnProbability: 0.85, reservedForFutureSystem: true, label: 'East Iceberg Cache' },
  ],

  guardConfigs: [
    // Village: 3 Guards
    {
      id: 'guard_village_1',
      name: 'Fountain Constable',
      biome: 'village',
      patrolRoute: [
        { x: 2240, y: 580 },
        { x: 2400, y: 440 },
        { x: 2560, y: 580 },
        { x: 2400, y: 740 },
      ],
      detectionRange: 280,
      attackRange: 62,
      attackDamage: 105,
      attackCooldown: 1.1,
      maxHp: 960,
      speed: 192,
      color: '#6366F1',
      accentColor: '#3730A3',
    },
    {
      id: 'guard_village_2',
      name: 'West Island Warden',
      biome: 'village',
      patrolRoute: [
        { x: 1850, y: 1150 },
        { x: 2150, y: 1120 },
        { x: 2140, y: 1230 },
        { x: 1860, y: 1220 },
      ],
      detectionRange: 270,
      attackRange: 62,
      attackDamage: 100,
      attackCooldown: 1.1,
      maxHp: 920,
      speed: 188,
      color: '#818CF8',
      accentColor: '#312E81',
    },
    {
      id: 'guard_village_3',
      name: 'East Island Warden',
      biome: 'village',
      patrolRoute: [
        { x: 2640, y: 1140 },
        { x: 2950, y: 1140 },
        { x: 2940, y: 1230 },
        { x: 2650, y: 1230 },
      ],
      detectionRange: 270,
      attackRange: 62,
      attackDamage: 100,
      attackCooldown: 1.1,
      maxHp: 920,
      speed: 188,
      color: '#A78BFA',
      accentColor: '#4C1D95',
    },

    // Museum: 3 Stronger Guardians around Exhibits & Golden Vault
    {
      id: 'guard_museum_1',
      name: 'Curator Enforcer',
      biome: 'museum',
      patrolRoute: [
        { x: 2230, y: 1930 },
        { x: 2570, y: 1930 },
        { x: 2570, y: 2260 },
        { x: 2230, y: 2260 },
      ],
      detectionRange: 330,
      attackRange: 66,
      attackDamage: 145,
      attackCooldown: 0.98,
      maxHp: 1380,
      speed: 205,
      color: '#F59E0B',
      accentColor: '#B45309',
    },
    {
      id: 'guard_museum_2',
      name: 'West Wing Sentinel',
      biome: 'museum',
      patrolRoute: [
        { x: 1980, y: 1760 },
        { x: 2060, y: 1760 },
        { x: 2060, y: 2410 },
        { x: 1980, y: 2410 },
      ],
      detectionRange: 305,
      attackRange: 64,
      attackDamage: 130,
      attackCooldown: 1.0,
      maxHp: 1220,
      speed: 198,
      color: '#FBBF24',
      accentColor: '#92400E',
    },
    {
      id: 'guard_museum_3',
      name: 'East Wing Sentinel',
      biome: 'museum',
      patrolRoute: [
        { x: 2740, y: 1760 },
        { x: 2820, y: 1760 },
        { x: 2820, y: 2410 },
        { x: 2740, y: 2410 },
      ],
      detectionRange: 305,
      attackRange: 64,
      attackDamage: 130,
      attackCooldown: 1.0,
      maxHp: 1220,
      speed: 198,
      color: '#FBBF24',
      accentColor: '#92400E',
    },

    // Forest: 2 Guards
    {
      id: 'guard_forest_1',
      name: 'Woodland Warden',
      biome: 'forest',
      patrolRoute: [
        { x: 940, y: 1760 },
        { x: 1240, y: 1760 },
        { x: 1240, y: 2120 },
        { x: 940, y: 2120 },
      ],
      detectionRange: 275,
      attackRange: 62,
      attackDamage: 105,
      attackCooldown: 1.15,
      maxHp: 950,
      speed: 185,
      color: '#22C55E',
      accentColor: '#15803D',
    },
    {
      id: 'guard_forest_2',
      name: 'Cave Keeper',
      biome: 'forest',
      patrolRoute: [
        { x: 650, y: 1220 },
        { x: 880, y: 1220 },
        { x: 880, y: 1380 },
        { x: 650, y: 1380 },
      ],
      detectionRange: 280,
      attackRange: 62,
      attackDamage: 110,
      attackCooldown: 1.1,
      maxHp: 980,
      speed: 185,
      color: '#4ADE80',
      accentColor: '#166534',
    },

    // Savannah: 2 River-Emerging Guards
    {
      id: 'guard_savannah_water_1',
      name: 'River Stalker Guard',
      biome: 'savannah',
      canEnterWater: true,
      waterEntryPoint: { x: 3420, y: 1580 },
      patrolRoute: [
        { x: 3420, y: 1540 },
        { x: 3680, y: 1620 },
        { x: 3680, y: 1960 },
        { x: 3420, y: 2080 },
      ],
      detectionRange: 275,
      attackRange: 62,
      attackDamage: 95,
      attackCooldown: 1.15,
      maxHp: 900,
      speed: 194,
      color: '#F59E0B',
      accentColor: '#78350F',
    },
    {
      id: 'guard_savannah_water_2',
      name: 'Canyon Ford Guard',
      biome: 'savannah',
      canEnterWater: true,
      waterEntryPoint: { x: 3570, y: 2440 },
      patrolRoute: [
        { x: 3570, y: 2400 },
        { x: 3790, y: 2460 },
        { x: 3780, y: 2780 },
        { x: 3570, y: 2820 },
      ],
      detectionRange: 270,
      attackRange: 62,
      attackDamage: 95,
      attackCooldown: 1.15,
      maxHp: 900,
      speed: 192,
      color: '#FB923C',
      accentColor: '#9A3412',
    },

    // Arctic: 2 Guards
    {
      id: 'guard_arctic_1',
      name: 'Frost Warden',
      biome: 'arctic',
      patrolRoute: [
        { x: 2400, y: 3940 },
        { x: 2630, y: 3740 },
        { x: 2400, y: 3530 },
        { x: 2170, y: 3740 },
      ],
      detectionRange: 300,
      attackRange: 64,
      attackDamage: 120,
      attackCooldown: 1.05,
      maxHp: 1100,
      speed: 195,
      color: '#38BDF8',
      accentColor: '#0284C7',
    },
    {
      id: 'guard_arctic_2',
      name: 'Glacier Sentinel',
      biome: 'arctic',
      patrolRoute: [
        { x: 1580, y: 3680 },
        { x: 1920, y: 3680 },
        { x: 1920, y: 3820 },
        { x: 1580, y: 3820 },
      ],
      detectionRange: 280,
      attackRange: 62,
      attackDamage: 110,
      attackCooldown: 1.1,
      maxHp: 980,
      speed: 190,
      color: '#7DD3FC',
      accentColor: '#0369A1',
    },
  ],

  spawnPoints: [
    { x: 2400, y: 420 },  // Village North Plaza
    { x: 1460, y: 540 },  // Village West Approach
    { x: 3340, y: 540 },  // Village East Approach
    { x: 1850, y: 1180 }, // Village West Island
    { x: 2950, y: 1180 }, // Village East Island
    { x: 2400, y: 1560 }, // Museum North Plaza
    { x: 2400, y: 2680 }, // Museum South Courtyard
    { x: 1760, y: 2090 }, // Museum West Courtyard
    { x: 3040, y: 2090 }, // Museum East Courtyard
    { x: 760, y: 1280 },  // Forest Cave Mouth
    { x: 1160, y: 1520 }, // Forest North Glade
    { x: 640, y: 1920 },  // Forest West Woods
    { x: 1180, y: 2240 }, // Forest Heart
    { x: 820, y: 2740 },  // Forest South Glade
    { x: 4100, y: 1280 }, // Savannah North Mesa
    { x: 4280, y: 1740 }, // Savannah East Canyon
    { x: 3760, y: 2060 }, // Savannah Riverbank
    { x: 4260, y: 2660 }, // Savannah SE Plain
    { x: 2400, y: 3380 }, // Arctic North Ice Shore
    { x: 1760, y: 3740 }, // Arctic West Lake
    { x: 3040, y: 3740 }, // Arctic East Lake
    { x: 960, y: 3740 },  // Arctic West Snow Shore
    { x: 3840, y: 3740 }, // Arctic East Snow Shore
    { x: 2400, y: 4060 }, // Arctic Igloo Forecourt
  ],

  // Museum Team Battle Spawn Clusters (Team 0 North/West, Team 1 East/South, Team 2 Courtyard Flanks)
  museumTeamSpawns: [
    [
      { x: 2330, y: 1560 },
      { x: 2470, y: 1560 },
      { x: 2240, y: 1510 },
      { x: 2560, y: 1510 },
      { x: 2040, y: 1720 },
      { x: 2400, y: 1720 },
      { x: 1990, y: 1810 },
    ],
    [
      { x: 2330, y: 2620 },
      { x: 2470, y: 2620 },
      { x: 2180, y: 2660 },
      { x: 2620, y: 2660 },
      { x: 2400, y: 2440 },
      { x: 2760, y: 2360 },
      { x: 2040, y: 2360 },
    ],
    [
      { x: 1760, y: 2020 },
      { x: 1760, y: 2160 },
      { x: 3040, y: 2020 },
      { x: 3040, y: 2160 },
      { x: 1980, y: 2140 },
      { x: 2820, y: 2140 },
      { x: 1820, y: 1900 },
    ],
  ],
};
