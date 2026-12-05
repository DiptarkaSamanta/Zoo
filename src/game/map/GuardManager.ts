import { BiomeId } from './BiomeManager';
import { CollisionManager } from './CollisionManager';
import { ForestConcealmentManager } from './ForestConcealmentManager';
import { GuardAI, GuardAttackEvent } from './GuardAI';
import { TerrainManager } from './TerrainManager';
import { Fighter, GuardEntity, Vec2 } from '../types';

export interface GuardSpawnConfig {
  id: string;
  name: string;
  biome: BiomeId;
  patrolRoute: Vec2[];
  detectionRange: number;
  attackRange: number;
  attackDamage: number;
  attackCooldown: number;
  maxHp: number;
  speed: number;
  canEnterWater?: boolean;
  waterEntryPoint?: Vec2;
  color: string;
  accentColor: string;
}

export class GuardManager {
  public guards: GuardEntity[] = [];

  constructor(configs: GuardSpawnConfig[] = []) {
    this.guards = configs.map((cfg) => ({
      id: cfg.id,
      name: cfg.name,
      biome: cfg.biome,
      x: cfg.patrolRoute[0]?.x ?? 0,
      y: cfg.patrolRoute[0]?.y ?? 0,
      vx: 0,
      vy: 0,
      radius: 22,
      angle: 0,
      hp: cfg.maxHp,
      maxHp: cfg.maxHp,
      state: 'PATROL',
      patrolRoute: cfg.patrolRoute,
      patrolIndex: 0,
      patrolWaitTimer: 0,
      detectionRange: cfg.detectionRange,
      attackRange: cfg.attackRange,
      attackDamage: cfg.attackDamage,
      attackCooldown: cfg.attackCooldown,
      attackTimer: 0,
      speed: cfg.speed,
      targetId: null,
      alertTimer: 0,
      canEnterWater: cfg.canEnterWater ?? false,
      waterEntryPoint: cfg.waterEntryPoint,
      color: cfg.color,
      accentColor: cfg.accentColor,
      hitFlash: 0,
      respawnTimer: 0,
    }));
  }

  public update(
    dt: number,
    fighters: Fighter[],
    collision: CollisionManager,
    terrain: TerrainManager,
    concealment: ForestConcealmentManager,
    onAttack: (evt: GuardAttackEvent) => void
  ): void {
    for (const guard of this.guards) {
      GuardAI.updateGuard(guard, dt, fighters, collision, terrain, concealment, onAttack);
    }
  }

  public damageGuard(guard: GuardEntity, amount: number): boolean {
    if (guard.state === 'DEFEAT') return false;
    guard.hp = Math.max(0, guard.hp - amount);
    guard.hitFlash = 0.14;
    if (guard.hp <= 0) {
      guard.state = 'DEFEAT';
      guard.respawnTimer = 25;
      return true;
    }
    return false;
  }

  public getAliveGuards(): GuardEntity[] {
    return this.guards.filter((g) => g.state !== 'DEFEAT');
  }
}
