import { TerrainManager } from './TerrainManager';
import { MapObstacle, Vec2 } from '../types';

export type CollisionLayer = 'character' | 'environment' | 'guard' | 'projectile';

export class CollisionManager {
  public readonly worldWidth: number;
  public readonly worldHeight: number;
  private readonly cellSize = 240;
  private grid = new Map<string, MapObstacle[]>();
  private obstacles: MapObstacle[] = [];
  private terrain: TerrainManager;

  constructor(
    worldWidth: number,
    worldHeight: number,
    obstacles: MapObstacle[],
    terrain: TerrainManager
  ) {
    this.worldWidth = worldWidth;
    this.worldHeight = worldHeight;
    this.terrain = terrain;
    this.rebuildIndex(obstacles);
  }

  public rebuildIndex(obstacles: MapObstacle[]): void {
    this.obstacles = obstacles;
    this.grid.clear();
    for (const obs of obstacles) {
      if (obs.blocksMovement === false && obs.blocksSight === false) continue;
      const bounds = this.getObstacleBounds(obs);
      const minCx = Math.floor(bounds.minX / this.cellSize);
      const maxCx = Math.floor(bounds.maxX / this.cellSize);
      const minCy = Math.floor(bounds.minY / this.cellSize);
      const maxCy = Math.floor(bounds.maxY / this.cellSize);

      for (let cx = minCx; cx <= maxCx; cx++) {
        for (let cy = minCy; cy <= maxCy; cy++) {
          const key = `${cx}_${cy}`;
          let bucket = this.grid.get(key);
          if (!bucket) {
            bucket = [];
            this.grid.set(key, bucket);
          }
          bucket.push(obs);
        }
      }
    }
  }

  public removeObstacle(obs: MapObstacle): void {
    const idx = this.obstacles.indexOf(obs);
    if (idx !== -1) {
      this.obstacles.splice(idx, 1);
      this.rebuildIndex(this.obstacles);
    }
  }

  private getObstacleBounds(obs: MapObstacle): { minX: number; minY: number; maxX: number; maxY: number } {
    if (obs.shape === 'rect' && obs.width && obs.height) {
      return {
        minX: obs.x,
        minY: obs.y,
        maxX: obs.x + obs.width,
        maxY: obs.y + obs.height,
      };
    }
    return {
      minX: obs.x - obs.radius,
      minY: obs.y - obs.radius,
      maxX: obs.x + obs.radius,
      maxY: obs.y + obs.radius,
    };
  }

  public queryObstacles(x: number, y: number, radius: number): MapObstacle[] {
    const minCx = Math.floor((x - radius) / this.cellSize);
    const maxCx = Math.floor((x + radius) / this.cellSize);
    const minCy = Math.floor((y - radius) / this.cellSize);
    const maxCy = Math.floor((y + radius) / this.cellSize);
    const seen = new Set<string>();
    const results: MapObstacle[] = [];

    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cy = minCy; cy <= maxCy; cy++) {
        const bucket = this.grid.get(`${cx}_${cy}`);
        if (!bucket) continue;
        for (const obs of bucket) {
          if (!seen.has(obs.id)) {
            seen.add(obs.id);
            results.push(obs);
          }
        }
      }
    }
    return results;
  }

  public resolveCircleMovement(
    pos: Vec2,
    radius: number,
    options?: { ignoreObstacles?: boolean; canEnterWater?: boolean }
  ): Vec2 {
    const ignoreObstacles = options?.ignoreObstacles ?? false;
    const canEnterWater = options?.canEnterWater ?? false;

    let x = Math.max(radius + 16, Math.min(this.worldWidth - radius - 16, pos.x));
    let y = Math.max(radius + 16, Math.min(this.worldHeight - radius - 16, pos.y));

    if (ignoreObstacles) {
      return { x, y };
    }

    for (let pass = 0; pass < 2; pass++) {
      const nearby = this.queryObstacles(x, y, radius + 120);
      for (const obs of nearby) {
        if (obs.blocksMovement === false) continue;

        if (obs.shape === 'circle') {
          const hitR = obs.type === 'tree' ? obs.radius * 0.62 : obs.radius;
          const dx = x - obs.x;
          const dy = y - obs.y;
          const minDist = radius + hitR;
          const distSq = dx * dx + dy * dy;
          if (distSq < minDist * minDist) {
            const dist = Math.sqrt(distSq) || 0.001;
            const overlap = minDist - dist;
            x += (dx / dist) * overlap;
            y += (dy / dist) * overlap;
          }
        } else if (obs.width && obs.height) {
          const closestX = Math.max(obs.x, Math.min(x, obs.x + obs.width));
          const closestY = Math.max(obs.y, Math.min(y, obs.y + obs.height));
          const dx = x - closestX;
          const dy = y - closestY;
          const distSq = dx * dx + dy * dy;
          if (distSq < radius * radius) {
            if (distSq > 0.0001) {
              const dist = Math.sqrt(distSq);
              const overlap = radius - dist;
              x += (dx / dist) * overlap;
              y += (dy / dist) * overlap;
            } else {
              const leftPen = x - obs.x;
              const rightPen = obs.x + obs.width - x;
              const topPen = y - obs.y;
              const bottomPen = obs.y + obs.height - y;
              const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);
              if (minPen === leftPen) x = obs.x - radius;
              else if (minPen === rightPen) x = obs.x + obs.width + radius;
              else if (minPen === topPen) y = obs.y - radius;
              else y = obs.y + obs.height + radius;
            }
          }
        }
      }

      if (!canEnterWater && !this.terrain.isPointOnBridge(x, y)) {
        for (const w of this.terrain.waterZones) {
          if (w.shape === 'circle' && w.radius) {
            const dx = x - w.x;
            const dy = y - w.y;
            const minDist = radius + w.radius;
            const distSq = dx * dx + dy * dy;
            if (distSq < minDist * minDist) {
              const dist = Math.sqrt(distSq) || 0.001;
              const candidateX = w.x + (dx / dist) * minDist;
              const candidateY = w.y + (dy / dist) * minDist;
              if (!this.terrain.isPointOnBridge(candidateX, candidateY)) {
                x = candidateX;
                y = candidateY;
              }
            }
          } else if (w.shape === 'rect' && w.width && w.height) {
            const cx = Math.max(w.x, Math.min(x, w.x + w.width));
            const cy = Math.max(w.y, Math.min(y, w.y + w.height));
            const dx = x - cx;
            const dy = y - cy;
            const distSq = dx * dx + dy * dy;
            if (distSq < radius * radius) {
              if (distSq > 0.0001) {
                const dist = Math.sqrt(distSq);
                const overlap = radius - dist;
                x += (dx / dist) * overlap;
                y += (dy / dist) * overlap;
              } else {
                const leftPen = x - w.x;
                const rightPen = w.x + w.width - x;
                const topPen = y - w.y;
                const bottomPen = w.y + w.height - y;
                const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);
                if (minPen === leftPen) x = w.x - radius;
                else if (minPen === rightPen) x = w.x + w.width + radius;
                else if (minPen === topPen) y = w.y - radius;
                else y = w.y + w.height + radius;
              }
            }
          }
        }
      }
    }

    x = Math.max(radius + 16, Math.min(this.worldWidth - radius - 16, x));
    y = Math.max(radius + 16, Math.min(this.worldHeight - radius - 16, y));
    return { x, y };
  }

  public findHitObstacle(
    x: number,
    y: number,
    radius: number,
    canFlyOverLow: boolean
  ): MapObstacle | null {
    const nearby = this.queryObstacles(x, y, radius + 90);
    for (const obs of nearby) {
      if (obs.blocksMovement === false) continue;
      if (
        canFlyOverLow &&
        (obs.type === 'rock' ||
          obs.type === 'crate' ||
          obs.type === 'barrel' ||
          obs.type === 'chest' ||
          obs.type === 'golden_stump' ||
          obs.type === 'lion_statue' ||
          obs.type === 'stump' ||
          obs.type === 'log' ||
          obs.type === 'display_stand')
      ) {
        continue;
      }
      if (obs.shape === 'circle') {
        const hitR = obs.type === 'tree' ? obs.radius * 0.62 : obs.radius;
        const dx = x - obs.x;
        const dy = y - obs.y;
        const hitDist = radius + hitR;
        if (dx * dx + dy * dy <= hitDist * hitDist) return obs;
      } else if (obs.width && obs.height) {
        const cx = Math.max(obs.x, Math.min(x, obs.x + obs.width));
        const cy = Math.max(obs.y, Math.min(y, obs.y + obs.height));
        const dx = x - cx;
        const dy = y - cy;
        if (dx * dx + dy * dy <= radius * radius) return obs;
      }
    }
    return null;
  }

  public hasLineOfSight(x1: number, y1: number, x2: number, y2: number): boolean {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) return true;
    const steps = Math.min(34, Math.ceil(dist / 36));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const px = x1 + dx * t;
      const py = y1 + dy * t;
      if (this.findHitObstacle(px, py, 6, false)) {
        return false;
      }
    }
    return true;
  }

  public isPointBlockedForBot(x: number, y: number, radius: number, canEnterWater = false): boolean {
    if (
      x < radius + 24 ||
      x > this.worldWidth - radius - 24 ||
      y < radius + 24 ||
      y > this.worldHeight - radius - 24
    ) {
      return true;
    }
    if (!canEnterWater && this.terrain.isPointInWater(x, y)) return true;
    if (this.findHitObstacle(x, y, radius, false)) return true;
    return false;
  }
}
