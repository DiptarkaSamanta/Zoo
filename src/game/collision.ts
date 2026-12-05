import { ArenaMap } from './map';
import { BridgeZone, MapObstacle, Vec2 } from './types';

export function isPointOnBridge(x: number, y: number, bridges: BridgeZone[]): boolean {
  for (const b of bridges) {
    if (x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height) {
      return true;
    }
  }
  return false;
}

export function isPointInWater(x: number, y: number, map: ArenaMap): boolean {
  return map.terrainManager.isPointInWater(x, y);
}

export function isPointInBush(x: number, y: number, map: ArenaMap): boolean {
  for (const bush of map.bushes) {
    const dx = x - bush.x;
    const dy = y - bush.y;
    if (dx * dx + dy * dy <= bush.radius * bush.radius) return true;
  }
  return false;
}

export function resolveCircleMovement(
  pos: Vec2,
  radius: number,
  map: ArenaMap,
  ignoreObstacles = false
): Vec2 {
  return map.collisionManager.resolveCircleMovement(pos, radius, { ignoreObstacles });
}

export function findHitObstacle(
  x: number,
  y: number,
  radius: number,
  map: ArenaMap,
  canFlyOverLow: boolean
): MapObstacle | null {
  return map.collisionManager.findHitObstacle(x, y, radius, canFlyOverLow);
}

export function hasLineOfSight(x1: number, y1: number, x2: number, y2: number, map: ArenaMap): boolean {
  return map.collisionManager.hasLineOfSight(x1, y1, x2, y2);
}

export function isPointBlockedForBot(x: number, y: number, radius: number, map: ArenaMap): boolean {
  return map.collisionManager.isPointBlockedForBot(x, y, radius, false);
}
