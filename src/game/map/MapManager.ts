import { GAME_CONFIG } from '../config';
import {
  BridgeZone,
  BushZone,
  MapLandmark,
  MapObstacle,
  Vec2,
  WaterZone,
} from '../types';
import { BiomeManager } from './BiomeManager';
import { CollisionManager } from './CollisionManager';
import { EnvironmentalEffectsManager, WaterfallFeature } from './EnvironmentalEffectsManager';
import { ForestCanopyZone, ForestConcealmentManager } from './ForestConcealmentManager';
import { GuardManager, GuardSpawnConfig } from './GuardManager';
import { LootSpawnManager, LootSpawnPoint, WeaponSpawnPoint } from './LootSpawnManager';
import { ClearingZone, DecorativeProp, REGION_STATIC_DATA } from './regionsConfig';
import { IceZone, InteriorZone, TerrainManager } from './TerrainManager';

export interface HouseRoofVisual {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  roofColor: string;
  trimColor: string;
  label: string;
}

export class MapManager {
  public readonly width = GAME_CONFIG.WORLD_WIDTH;
  public readonly height = GAME_CONFIG.WORLD_HEIGHT;

  public biomeManager: BiomeManager;
  public terrainManager: TerrainManager;
  public concealmentManager: ForestConcealmentManager;
  public collisionManager: CollisionManager;
  public lootSpawnManager: LootSpawnManager;
  public guardManager: GuardManager;
  public effectsManager: EnvironmentalEffectsManager;

  public obstacles: MapObstacle[] = [];
  public bushes: BushZone[] = [];
  public waterZones: WaterZone[] = [];
  public bridges: BridgeZone[] = [];
  public iceZones: IceZone[] = [];
  public interiorZones: InteriorZone[] = [];
  public canopyZones: ForestCanopyZone[] = [];
  public houseRoofs: HouseRoofVisual[] = [];
  public waterfalls: WaterfallFeature[] = [];
  public landmarks: MapLandmark[] = [];
  public clearings: ClearingZone[] = [];
  public decorativeProps: DecorativeProp[] = [];
  public spawnPoints: Vec2[] = [];
  public museumTeamSpawns: [Vec2[], Vec2[], Vec2[]] = [[], [], []];

  private obsSeq = 1;

  constructor() {
    this.biomeManager = new BiomeManager();
    const { weaponSpawns, lootSpawns, guardConfigs } = this.buildWorld();
    this.terrainManager = new TerrainManager(
      this.biomeManager,
      this.iceZones,
      this.interiorZones,
      this.waterZones,
      this.bridges
    );
    this.collisionManager = new CollisionManager(
      this.width,
      this.height,
      this.obstacles,
      this.terrainManager
    );
    this.concealmentManager = new ForestConcealmentManager(this.canopyZones);
    this.lootSpawnManager = new LootSpawnManager(weaponSpawns, lootSpawns);
    this.guardManager = new GuardManager(guardConfigs);
    this.effectsManager = new EnvironmentalEffectsManager(this.biomeManager, this.waterfalls);
  }

  private addRectObstacle(
    id: string,
    type: MapObstacle['type'],
    x: number,
    y: number,
    width: number,
    height: number,
    biome: MapLandmark['biome'],
    opts?: { destructible?: boolean; hp?: number; variant?: number }
  ): void {
    this.obstacles.push({
      id,
      type,
      x,
      y,
      radius: Math.max(width, height) * 0.5,
      width,
      height,
      shape: 'rect',
      destructible: opts?.destructible ?? false,
      hp: opts?.hp ?? 99999,
      maxHp: opts?.hp ?? 99999,
      hitFlash: 0,
      variant: opts?.variant ?? 0,
      biome,
      blocksMovement: true,
      blocksSight: type !== 'glass_display',
    });
  }

  private addCircleObstacle(
    type: MapObstacle['type'],
    x: number,
    y: number,
    radius: number,
    biome: MapLandmark['biome'],
    opts?: { id?: string; destructible?: boolean; hp?: number; variant?: number }
  ): void {
    this.obstacles.push({
      id: opts?.id ?? `obs_${this.obsSeq++}`,
      type,
      x,
      y,
      radius,
      shape: 'circle',
      destructible: opts?.destructible ?? false,
      hp: opts?.hp ?? 99999,
      maxHp: opts?.hp ?? 99999,
      hitFlash: 0,
      variant: opts?.variant ?? 0,
      biome,
      blocksMovement: true,
      blocksSight: true,
    });
  }

  private addEnterableBuilding(
    idPrefix: string,
    x: number,
    y: number,
    w: number,
    h: number,
    doorSide: 'south' | 'north' | 'west' | 'east',
    doorWidth: number,
    wallThickness: number,
    biome: MapLandmark['biome'],
    floorColor: string,
    roofColor: string,
    trimColor: string,
    label: string
  ): void {
    this.interiorZones.push({
      id: `${idPrefix}_interior`,
      x: x + wallThickness,
      y: y + wallThickness,
      width: w - wallThickness * 2,
      height: h - wallThickness * 2,
      floorColor,
      label,
    });

    this.houseRoofs.push({
      id: `${idPrefix}_roof`,
      x,
      y,
      width: w,
      height: h,
      roofColor,
      trimColor,
      label,
    });

    const halfH = h * 0.5;

    if (doorSide === 'north') {
      const segW = (w - doorWidth) * 0.5;
      this.addRectObstacle(`${idPrefix}_n1`, 'house_wall', x, y, segW, wallThickness, biome);
      this.addRectObstacle(`${idPrefix}_n2`, 'house_wall', x + segW + doorWidth, y, segW, wallThickness, biome);
    } else {
      this.addRectObstacle(`${idPrefix}_n`, 'house_wall', x, y, w, wallThickness, biome);
    }

    if (doorSide === 'south') {
      const segW = (w - doorWidth) * 0.5;
      this.addRectObstacle(`${idPrefix}_s1`, 'house_wall', x, y + h - wallThickness, segW, wallThickness, biome);
      this.addRectObstacle(`${idPrefix}_s2`, 'house_wall', x + segW + doorWidth, y + h - wallThickness, segW, wallThickness, biome);
    } else {
      this.addRectObstacle(`${idPrefix}_s`, 'house_wall', x, y + h - wallThickness, w, wallThickness, biome);
    }

    if (doorSide === 'west') {
      const segH = (h - doorWidth) * 0.5;
      this.addRectObstacle(`${idPrefix}_w1`, 'house_wall', x, y + wallThickness, wallThickness, segH - wallThickness, biome);
      this.addRectObstacle(`${idPrefix}_w2`, 'house_wall', x, y + halfH + doorWidth * 0.5, wallThickness, segH - wallThickness, biome);
    } else {
      this.addRectObstacle(`${idPrefix}_w`, 'house_wall', x, y + wallThickness, wallThickness, h - wallThickness * 2, biome);
    }

    if (doorSide === 'east') {
      const segH = (h - doorWidth) * 0.5;
      this.addRectObstacle(`${idPrefix}_e1`, 'house_wall', x + w - wallThickness, y + wallThickness, wallThickness, segH - wallThickness, biome);
      this.addRectObstacle(`${idPrefix}_e2`, 'house_wall', x + w - wallThickness, y + halfH + doorWidth * 0.5, wallThickness, segH - wallThickness, biome);
    } else {
      this.addRectObstacle(`${idPrefix}_e`, 'house_wall', x + w - wallThickness, y + wallThickness, wallThickness, h - wallThickness * 2, biome);
    }
  }

  private buildWorld(): {
    weaponSpawns: WeaponSpawnPoint[];
    lootSpawns: LootSpawnPoint[];
    guardConfigs: GuardSpawnConfig[];
  } {
    const data = REGION_STATIC_DATA;

    this.landmarks = data.landmarks.map((l) => ({ ...l }));
    this.clearings = data.clearings.map((c) => ({ ...c }));
    this.decorativeProps = data.decorativeProps.map((p) => ({ ...p }));
    this.canopyZones = data.canopyZones.map((z) => ({ ...z }));
    this.waterZones = data.waterZones.map((w) => ({ ...w }));
    this.bridges = data.bridges.map((b) => ({ ...b }));
    this.iceZones = data.iceZones.map((i) => ({ ...i }));
    this.waterfalls = data.waterfalls.map((wf) => ({ ...wf }));
    this.bushes = data.bushes.map((b) => ({ ...b }));
    this.spawnPoints = data.spawnPoints.map((s) => ({ ...s }));
    this.museumTeamSpawns = [
      data.museumTeamSpawns[0].map((s) => ({ ...s })),
      data.museumTeamSpawns[1].map((s) => ({ ...s })),
      data.museumTeamSpawns[2].map((s) => ({ ...s })),
    ];

    // Interiors: Village houses + Cave + Museum + Igloo
    for (const b of data.buildings) {
      this.addEnterableBuilding(
        b.idPrefix,
        b.x,
        b.y,
        b.width,
        b.height,
        b.doorSide,
        b.doorWidth,
        b.wallThickness,
        b.biome,
        b.floorColor,
        b.roofColor,
        b.trimColor,
        b.label
      );
    }

    this.interiorZones.push(
      { id: 'museum_main_hall', ...data.museumMainInterior },
      { id: 'forest_cave_interior', ...data.caveInterior },
      { id: 'arctic_igloo_interior', ...data.iglooInterior }
    );

    // Rectangular & Circular Static Obstacles
    for (const ro of data.rectObstacles) {
      this.addRectObstacle(ro.id, ro.type, ro.x, ro.y, ro.width, ro.height, ro.biome, {
        destructible: ro.destructible,
        hp: ro.hp,
        variant: ro.variant,
      });
    }
    for (const co of data.circleObstacles) {
      this.addCircleObstacle(co.type, co.x, co.y, co.radius, co.biome, {
        id: co.id,
        destructible: co.destructible,
        hp: co.hp,
        variant: co.variant,
      });
    }

    // Crystal Igloo curved perimeter walls (16 segments with South doorway opening)
    const iglooCenterX = data.iglooInterior.x + data.iglooInterior.width * 0.5;
    const iglooCenterY = data.iglooInterior.y + data.iglooInterior.height * 0.5;
    const iglooR = 152;
    const iglooSegments = 16;
    for (let i = 0; i < iglooSegments; i++) {
      const angle = (i / iglooSegments) * Math.PI * 2;
      if (Math.abs(angle - Math.PI * 0.5) < 0.44) continue;
      this.addCircleObstacle(
        'igloo_wall',
        iglooCenterX + Math.cos(angle) * iglooR,
        iglooCenterY + Math.sin(angle) * iglooR,
        28,
        'arctic'
      );
    }

    // Deterministic LCG for ~190 varied Forest trees avoiding clearings, cave, stump, ponds, bridges
    const caveX = data.caveInterior.x + data.caveInterior.width * 0.5;
    const caveY = data.caveInterior.y + data.caveInterior.height * 0.5;
    const stumpX = 1080;
    const stumpY = 1920;

    let seed = 918273;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const isClearForestSpot = (x: number, y: number): boolean => {
      if (x < 160 || x > 1810 || y < 860 || y > 3220) return true;
      if (Math.hypot(x - caveX, y - caveY) < 175) return true;
      if (Math.hypot(x - stumpX, y - stumpY) < 135) return true;
      if (Math.hypot(x - 560, y - 2540) < 160) return true;
      if (Math.hypot(x - 1500, y - 1145) < 140) return true;
      if (Math.hypot(x - 1840, y - 2090) < 160) return true;
      for (const clr of this.clearings) {
        if (Math.hypot(x - clr.x, y - clr.y) < clr.radius * 0.62) return true;
      }
      return this.biomeManager.getBiomeAt(x, y) !== 'forest';
    };

    let forestTreesAdded = 0;
    for (const cz of this.canopyZones) {
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2 + rand() * 0.35;
        const r = 55 + rand() * (cz.radius - 45);
        const tx = Math.round(cz.x + Math.cos(a) * r);
        const ty = Math.round(cz.y + Math.sin(a) * r);
        if (isClearForestSpot(tx, ty)) continue;
        const tooClose = this.obstacles.some((o) => Math.hypot(o.x - tx, o.y - ty) < 76);
        if (!tooClose) {
          this.addCircleObstacle('tree', tx, ty, 20 + Math.floor(rand() * 13), 'forest', {
            variant: Math.floor(rand() * 3),
          });
          forestTreesAdded++;
        }
      }
    }

    let attempts = 0;
    while (forestTreesAdded < 186 && attempts < 1800) {
      attempts++;
      const tx = 180 + rand() * 1620;
      const ty = 880 + rand() * 2300;
      if (isClearForestSpot(tx, ty)) continue;
      const tooClose = this.obstacles.some((o) => Math.hypot(o.x - tx, o.y - ty) < 84);
      if (!tooClose) {
        this.addCircleObstacle('tree', Math.round(tx), Math.round(ty), 19 + Math.floor(rand() * 13), 'forest', {
          variant: Math.floor(rand() * 3),
        });
        forestTreesAdded++;
      }
    }

    // Destructible Crates & Explosive Barrels along Crossroads
    const cratesAndBarrels: [number, number, 'crate' | 'barrel'][] = [
      [1640, 1480, 'crate'], [1700, 1540, 'barrel'],
      [3100, 1520, 'crate'], [3160, 1580, 'barrel'],
      [1720, 2940, 'crate'], [1780, 3000, 'barrel'],
      [3040, 2920, 'crate'], [2980, 2980, 'barrel'],
      [2200, 2820, 'crate'], [2600, 2820, 'crate'],
    ];
    for (const [cx, cy, ctype] of cratesAndBarrels) {
      this.addCircleObstacle(ctype, cx, cy, ctype === 'barrel' ? 18 : 20, this.biomeManager.getBiomeAt(cx, cy), {
        destructible: true,
        hp: ctype === 'barrel' ? 140 : 220,
      });
    }

    return {
      weaponSpawns: data.weaponSpawns.map((w) => ({ ...w })),
      lootSpawns: data.lootSpawns.map((l) => ({ ...l })),
      guardConfigs: data.guardConfigs.map((g) => ({
        ...g,
        patrolRoute: g.patrolRoute.map((pt) => ({ ...pt })),
        waterEntryPoint: g.waterEntryPoint ? { ...g.waterEntryPoint } : undefined,
      })),
    };
  }
}
