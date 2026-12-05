import { MapManager } from './map/MapManager';

export type ArenaMap = MapManager;

export function createClassicMap(): ArenaMap {
  return new MapManager();
}
