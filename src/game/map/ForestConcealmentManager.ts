import { GAME_CONFIG } from '../config';
import { Fighter, Vec2 } from '../types';

export interface ForestCanopyZone {
  id: string;
  x: number;
  y: number;
  radius: number;
  label?: string;
}

export class ForestConcealmentManager {
  public zones: ForestCanopyZone[] = [];

  constructor(zones: ForestCanopyZone[] = []) {
    this.zones = zones;
  }

  public isPointInCanopy(x: number, y: number): boolean {
    for (const z of this.zones) {
      const dx = x - z.x;
      const dy = y - z.y;
      if (dx * dx + dy * dy <= z.radius * z.radius) {
        return true;
      }
    }
    return false;
  }

  public getZoneAt(x: number, y: number): ForestCanopyZone | null {
    for (const z of this.zones) {
      const dx = x - z.x;
      const dy = y - z.y;
      if (dx * dx + dy * dy <= z.radius * z.radius) {
        return z;
      }
    }
    return null;
  }

  public updateFighterConcealment(fighter: Fighter, dt: number): void {
    if (fighter.forestRevealTimer > 0) {
      fighter.forestRevealTimer = Math.max(0, fighter.forestRevealTimer - dt);
    }
    const insideCanopy = this.isPointInCanopy(fighter.x, fighter.y);
    fighter.forestHidden = insideCanopy && fighter.forestRevealTimer <= 0;
  }

  public notifyAttackFromConcealment(fighter: Fighter): void {
    if (this.isPointInCanopy(fighter.x, fighter.y)) {
      fighter.forestRevealTimer = GAME_CONFIG.FOREST_ATTACK_REVEAL_TIME;
      fighter.forestHidden = false;
    }
  }

  /**
   * Critical Forest Visibility Mechanic:
   * - If target is in a Forest canopy zone (forestHidden === true),
   *   hide model, health bar, player name, and targeting indicators from ALL opposing players.
   * - Hidden players do NOT automatically see other hidden players.
   * - Friendly units (same owner / self) remain visible at reduced alpha.
   * - Distinct from bush concealment, though both are enforced seamlessly.
   */
  public canObserverSeeTarget(
    observer: {
      id: string;
      ownerId?: string;
      teamId?: number;
      x: number;
      y: number;
      inBush?: boolean;
      forestHidden?: boolean;
      charId?: string;
    } | null,
    target: Fighter
  ): { visible: boolean; alpha: number; concealedType: 'none' | 'forest' | 'bush' | 'stealth' } {
    if (!target.alive) return { visible: false, alpha: 0, concealedType: 'none' };

    const sameTeam =
      observer !== null && observer.teamId !== undefined && target.teamId !== undefined && observer.teamId === target.teamId;

    const isFriendly =
      observer !== null &&
      (target.id === observer.id ||
        target.ownerId === observer.id ||
        (observer.ownerId !== undefined && observer.ownerId === target.id) ||
        sameTeam);

    if (isFriendly) {
      if (target.stealthTimer > 0 || target.bushExitStealthTimer > 0) {
        return { visible: true, alpha: 0.48, concealedType: 'stealth' };
      }
      if (target.forestHidden) {
        return { visible: true, alpha: 0.56, concealedType: 'forest' };
      }
      if (target.inBush && target.revealedTimer <= 0) {
        return { visible: true, alpha: 0.54, concealedType: 'bush' };
      }
      return { visible: true, alpha: 1, concealedType: 'none' };
    }

    const dist = observer ? Math.hypot(target.x - observer.x, target.y - observer.y) : Infinity;

    const hasDetectionOverride =
      target.revealedTimer > 0 ||
      observer?.charId === 'pepper' ||
      observer?.charId === 'henry' ||
      observer?.charId === 'poe' ||
      observer?.charId === 'tony';

    // 1. Forest Canopy Concealment: hides model, HP bar, name, and targeting from all outsiders & other concealed characters unless overridden by attack/Pepper/reveal ability
    if (target.forestHidden && target.forestRevealTimer <= 0 && !hasDetectionOverride) {
      return { visible: false, alpha: 0, concealedType: 'forest' };
    }

    // 2. Active stealth & Donna water stealth
    if ((target.stealthTimer > 0 || target.bushExitStealthTimer > 0) && dist > 110) {
      return { visible: false, alpha: 0, concealedType: 'stealth' };
    }
    if (target.charDef.id === 'donna' && target.inWater && target.revealedTimer <= 0 && dist > 110) {
      return { visible: false, alpha: 0, concealedType: 'stealth' };
    }

    // 3. Bush concealment: hides from outsiders AND from other concealed players (two concealed players do not automatically see each other)
    if (target.inBush && target.revealedTimer <= 0 && !hasDetectionOverride) {
      const observerConcealed = Boolean(observer?.inBush || observer?.forestHidden);
      if (observerConcealed || dist > GAME_CONFIG.BUSH_REVEAL_DISTANCE) {
        return { visible: false, alpha: 0, concealedType: 'bush' };
      }
    }

    return { visible: true, alpha: 1, concealedType: 'none' };
  }

  public isPositionHiddenFrom(observerPos: Vec2 | null, target: Fighter): boolean {
    if (!target.alive) return true;
    if (target.forestHidden && target.forestRevealTimer <= 0 && target.revealedTimer <= 0) return true;
    if (!observerPos) return false;
    const dist = Math.hypot(target.x - observerPos.x, target.y - observerPos.y);
    if ((target.stealthTimer > 0 || target.bushExitStealthTimer > 0) && dist > 110) return true;
    if (target.inBush && target.revealedTimer <= 0 && dist > GAME_CONFIG.BUSH_REVEAL_DISTANCE) return true;
    return false;
  }
}
