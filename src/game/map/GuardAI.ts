import { CollisionManager } from './CollisionManager';
import { ForestConcealmentManager } from './ForestConcealmentManager';
import { TerrainManager } from './TerrainManager';
import { Fighter, GuardEntity, Vec2 } from '../types';

export interface GuardAttackEvent {
  guard: GuardEntity;
  target: Fighter;
  damage: number;
}

export class GuardAI {
  public static updateGuard(
    guard: GuardEntity,
    dt: number,
    fighters: Fighter[],
    collision: CollisionManager,
    terrain: TerrainManager,
    concealment: ForestConcealmentManager,
    onAttack: (evt: GuardAttackEvent) => void
  ): void {
    if (guard.hitFlash > 0) guard.hitFlash = Math.max(0, guard.hitFlash - dt);
    if (guard.attackTimer > 0) guard.attackTimer = Math.max(0, guard.attackTimer - dt);

    if (guard.state === 'DEFEAT') {
      guard.vx = 0;
      guard.vy = 0;
      guard.respawnTimer -= dt;
      if (guard.respawnTimer <= 0) {
        guard.hp = guard.maxHp;
        const home = guard.patrolRoute[0];
        if (home) {
          guard.x = home.x;
          guard.y = home.y;
        }
        guard.patrolIndex = 0;
        guard.targetId = null;
        guard.state = 'PATROL';
      }
      return;
    }

    // Acquire nearest visible target within detection range
    let detectedTarget: Fighter | null = null;
    let bestDist = guard.detectionRange;

    for (const f of fighters) {
      if (!f.alive || f.isMinion) continue;
      if (f.airborneTimer > 0 && f.airborneType === 'swoop') continue;

      const vis = concealment.canObserverSeeTarget(
        {
          id: guard.id,
          x: guard.x,
          y: guard.y,
          inBush: false,
          forestHidden: concealment.isPointInCanopy(guard.x, guard.y),
        },
        f
      );
      if (!vis.visible) continue;

      const d = Math.hypot(f.x - guard.x, f.y - guard.y);
      if (d < bestDist) {
        bestDist = d;
        detectedTarget = f;
      }
    }

    // Current target lookup
    const currentTarget = guard.targetId
      ? fighters.find((f) => f.id === guard.targetId && f.alive) ?? null
      : null;

    const patrolOrigin = guard.patrolRoute[guard.patrolIndex] ?? guard.patrolRoute[0];
    const distFromPatrol = patrolOrigin
      ? Math.hypot(guard.x - patrolOrigin.x, guard.y - patrolOrigin.y)
      : 0;

    // 7-State FSM Transitions
    switch (guard.state) {
      case 'IDLE': {
        guard.vx = 0;
        guard.vy = 0;
        if (detectedTarget) {
          guard.targetId = detectedTarget.id;
          guard.alertTimer = 0.45;
          guard.state = 'DETECTION';
        } else {
          guard.patrolWaitTimer -= dt;
          if (guard.patrolWaitTimer <= 0) {
            guard.state = 'PATROL';
          }
        }
        break;
      }

      case 'PATROL': {
        if (detectedTarget) {
          guard.targetId = detectedTarget.id;
          guard.alertTimer = 0.42;
          guard.state = 'DETECTION';
          break;
        }
        const wp = guard.patrolRoute[guard.patrolIndex];
        if (!wp) {
          guard.state = 'IDLE';
          guard.patrolWaitTimer = 1.2;
          break;
        }
        const dist = Math.hypot(wp.x - guard.x, wp.y - guard.y);
        if (dist <= 18) {
          guard.patrolIndex = (guard.patrolIndex + 1) % guard.patrolRoute.length;
          guard.patrolWaitTimer = 0.65;
          guard.state = 'IDLE';
        } else {
          this.steerGuardToward(guard, wp, guard.speed * 0.72, dt, collision, terrain);
        }
        break;
      }

      case 'DETECTION': {
        guard.vx = 0;
        guard.vy = 0;
        if (currentTarget) {
          guard.angle = Math.atan2(currentTarget.y - guard.y, currentTarget.x - guard.x);
        }
        guard.alertTimer -= dt;
        if (!currentTarget) {
          guard.state = 'RETURN_TO_PATROL';
        } else if (guard.alertTimer <= 0) {
          guard.state = 'CHASE';
        }
        break;
      }

      case 'CHASE': {
        if (!currentTarget) {
          guard.state = 'RETURN_TO_PATROL';
          break;
        }
        const vis = concealment.canObserverSeeTarget(
          {
            id: guard.id,
            x: guard.x,
            y: guard.y,
            forestHidden: concealment.isPointInCanopy(guard.x, guard.y),
          },
          currentTarget
        );
        const distToTarget = Math.hypot(currentTarget.x - guard.x, currentTarget.y - guard.y);
        if (!vis.visible || distToTarget > guard.detectionRange * 1.65 || distFromPatrol > 680) {
          guard.targetId = null;
          guard.state = 'RETURN_TO_PATROL';
          break;
        }
        if (distToTarget <= guard.attackRange) {
          guard.state = 'ATTACK';
          break;
        }
        this.steerGuardToward(guard, currentTarget, guard.speed, dt, collision, terrain);
        break;
      }

      case 'ATTACK': {
        if (!currentTarget) {
          guard.state = 'RETURN_TO_PATROL';
          break;
        }
        const distToTarget = Math.hypot(currentTarget.x - guard.x, currentTarget.y - guard.y);
        guard.angle = Math.atan2(currentTarget.y - guard.y, currentTarget.x - guard.x);
        guard.vx = 0;
        guard.vy = 0;

        if (distToTarget > guard.attackRange * 1.2) {
          guard.state = 'CHASE';
          break;
        }
        if (guard.attackTimer <= 0) {
          guard.attackTimer = guard.attackCooldown;
          onAttack({ guard, target: currentTarget, damage: guard.attackDamage });
        }
        break;
      }

      case 'RETURN_TO_PATROL': {
        if (detectedTarget && distFromPatrol < 450) {
          guard.targetId = detectedTarget.id;
          guard.alertTimer = 0.35;
          guard.state = 'DETECTION';
          break;
        }
        const wp = guard.patrolRoute[guard.patrolIndex] ?? guard.patrolRoute[0];
        if (!wp) {
          guard.state = 'IDLE';
          break;
        }
        const dist = Math.hypot(wp.x - guard.x, wp.y - guard.y);
        if (dist <= 22) {
          guard.state = 'PATROL';
        } else {
          this.steerGuardToward(guard, wp, guard.speed * 0.85, dt, collision, terrain);
        }
        break;
      }
    }
  }

  private static steerGuardToward(
    guard: GuardEntity,
    target: Vec2,
    moveSpeed: number,
    dt: number,
    collision: CollisionManager,
    terrain: TerrainManager
  ): void {
    const desiredAngle = Math.atan2(target.y - guard.y, target.x - guard.x);
    let chosenAngle = desiredAngle;
    const probeOffsets = [0, 0.45, -0.45, 0.9, -0.9, 1.35, -1.35];

    for (const off of probeOffsets) {
      const testA = desiredAngle + off;
      const px = guard.x + Math.cos(testA) * 44;
      const py = guard.y + Math.sin(testA) * 44;
      if (!collision.isPointBlockedForBot(px, py, guard.radius, guard.canEnterWater)) {
        chosenAngle = testA;
        break;
      }
    }

    const physics = terrain.getPhysicsAt(guard.x, guard.y);
    const actualSpeed = moveSpeed * physics.speedMult;
    guard.vx = Math.cos(chosenAngle) * actualSpeed;
    guard.vy = Math.sin(chosenAngle) * actualSpeed;
    guard.angle = chosenAngle;

    const resolved = collision.resolveCircleMovement(
      { x: guard.x + guard.vx * dt, y: guard.y + guard.vy * dt },
      guard.radius,
      { canEnterWater: guard.canEnterWater }
    );
    guard.x = resolved.x;
    guard.y = resolved.y;
  }
}
