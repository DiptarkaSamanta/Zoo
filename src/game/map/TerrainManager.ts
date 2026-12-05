import { BiomeManager } from './BiomeManager';
import { TerrainMaterial } from './BiomeManager';
import { BridgeZone, WaterZone } from '../types';

export interface IceZone {
  id: string;
  x: number;
  y: number;
  radius: number;
}

export interface InteriorZone {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  floorColor: string;
  label: string;
}

export interface MaterialPhysics {
  material: TerrainMaterial;
  friction: number; // higher = snappier stop, lower = slippery ice
  turnRate: number; // 1 = instant, <1 = sluggish turning on ice
  speedMult: number;
}

export class TerrainManager {
  private biomeManager: BiomeManager;
  public iceZones: IceZone[] = [];
  public interiorZones: InteriorZone[] = [];
  public waterZones: WaterZone[] = [];
  public bridges: BridgeZone[] = [];

  constructor(
    biomeManager: BiomeManager,
    iceZones: IceZone[],
    interiorZones: InteriorZone[],
    waterZones: WaterZone[],
    bridges: BridgeZone[]
  ) {
    this.biomeManager = biomeManager;
    this.iceZones = iceZones;
    this.interiorZones = interiorZones;
    this.waterZones = waterZones;
    this.bridges = bridges;
  }

  public isPointOnBridge(x: number, y: number): boolean {
    for (const b of this.bridges) {
      if (x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height) {
        return true;
      }
    }
    return false;
  }

  public isPointOnIce(x: number, y: number): boolean {
    for (const ice of this.iceZones) {
      const dx = x - ice.x;
      const dy = y - ice.y;
      if (dx * dx + dy * dy <= ice.radius * ice.radius) return true;
    }
    return false;
  }

  public isPointInInterior(x: number, y: number): InteriorZone | null {
    for (const zone of this.interiorZones) {
      if (x >= zone.x && x <= zone.x + zone.width && y >= zone.y && y <= zone.y + zone.height) {
        return zone;
      }
    }
    return null;
  }

  public isPointInWater(x: number, y: number): boolean {
    if (this.isPointOnBridge(x, y)) return false;
    if (this.isPointOnIce(x, y)) return false;
    for (const w of this.waterZones) {
      if (w.shape === 'circle' && w.radius) {
        const dx = x - w.x;
        const dy = y - w.y;
        if (dx * dx + dy * dy < w.radius * w.radius) return true;
      } else if (w.shape === 'rect' && w.width && w.height) {
        if (x >= w.x && x <= w.x + w.width && y >= w.y && y <= w.y + w.height) {
          return true;
        }
      }
    }
    return false;
  }

  public getMaterialAt(x: number, y: number): TerrainMaterial {
    if (this.isPointOnBridge(x, y)) return 'bridge';
    if (this.isPointOnIce(x, y)) return 'ice';
    if (this.isPointInInterior(x, y)) return 'interior';
    if (this.isPointInWater(x, y)) return 'water';
    const biome = this.biomeManager.getBiomeAt(x, y);
    if (biome === 'arctic') return 'snow';
    if (biome === 'savannah') return 'sand';
    if (biome === 'museum') return 'stone';
    return 'grass';
  }

  public getPhysicsAt(x: number, y: number): MaterialPhysics {
    const mat = this.getMaterialAt(x, y);
    switch (mat) {
      case 'ice':
        return {
          material: 'ice',
          friction: 1.65, // Reduced friction -> glides & slides!
          turnRate: 0.24, // Less precise turning on ice
          speedMult: 1.15,
        };
      case 'water':
        return {
          material: 'water',
          friction: 10.0,
          turnRate: 0.8,
          speedMult: 0.68,
        };
      case 'snow':
      case 'sand':
      case 'stone':
      case 'bridge':
      case 'interior':
      case 'grass':
      default:
        return {
          material: mat,
          friction: 16.0,
          turnRate: 1.0,
          speedMult: 1.0,
        };
    }
  }
}
