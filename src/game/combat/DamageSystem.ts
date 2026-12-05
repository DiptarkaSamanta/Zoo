import { audio } from '../audio';
import { resolveCircleMovement } from '../collision';
import { spawnEffect, spawnFloatingText, spawnParticleBurst } from '../effects';
import { ArenaMap } from '../map';
import {
  BarrierRuleConfig,
  Fighter,
  FloatingText,
  KillFeedItem,
  Particle,
  Projectile,
  VisualEffect,
} from '../types';
import { WEAPONS } from '../weapons';

export const DEFAULT_BARRIER_RULES: BarrierRuleConfig = {
  blocksWeapons: true,
  blocksAbilities: true,
  blocksExplosives: true,
  blocksMelee: true,
};

export interface DamageContext {
  fighters: Fighter[];
  effects: VisualEffect[];
  particles?: Particle[];
  floatingTexts: FloatingText[];
  killFeed: KillFeedItem[];
  map: ArenaMap;
  matchTime: number;
  barrierRules?: BarrierRuleConfig;
  getPlayer: () => Fighter | null;
  soundVolumeForPoint: (x: number, y: number) => number;
  spawnMinion: (owner: Fighter, kind: 'rat' | 'star' | 'bee' | 'gigi' | 'crow' | 'joey', x: number, y: number) => void;
  nextEntityId: (prefix: string) => string;
}

export function isFighterPrimalActive(f: Fighter | null | undefined): boolean {
  if (!f) return true;
  if (f.primalEnabled !== undefined) return f.primalEnabled;
  return f.charDef.primalEnabled ?? true;
}

export function areTeammates(a: Fighter | null | undefined, b: Fighter | null | undefined): boolean {
  if (!a || !b) return false;
  if (a.id === b.id || a.ownerId === b.id || b.ownerId === a.id) return true;
  if (a.ownerId !== undefined && a.ownerId === b.ownerId) return true;
  return a.teamId !== undefined && b.teamId !== undefined && a.teamId === b.teamId;
}

export function calculateProjectileDamage(
  p: Projectile,
  target: Fighter,
  owner: Fighter | null,
  distFromExplosionCenter?: number
): number {
  let dmg = p.damage;

  // Shotgun per-pellet distance falloff (effective close range -> reduced at max range)
  if (p.pattern === 'shotgun') {
    const ratio = Math.max(0, Math.min(1, p.traveled / Math.max(1, p.range)));
    const minFloor = p.minFalloff ?? 0.4;
    const falloff = 1 - ratio * (1 - minFloor);
    dmg *= falloff;
  }

  // Grenade circular blast radius falloff
  if (distFromExplosionCenter !== undefined && p.splashRadius > 0) {
    const maxR = p.splashRadius + target.radius;
    const ratio = Math.max(0, Math.min(1, distFromExplosionCenter / Math.max(1, maxR)));
    dmg *= 1 - ratio * 0.52;
  }

  // Character combat passives & Primal Instincts
  if (owner?.charDef.id === 'rubie') {
    dmg *= 1 + Math.min(0.25, (p.traveled / Math.max(1, p.range)) * 0.25);
  }
  if (owner?.charDef.id === 'joy' && target.stinkTimer > 0) {
    dmg *= 1.3;
  }
  if (owner?.charDef.id === 'steve' && target.hp / target.maxHp < 0.5) {
    dmg *= 1.2;
  }
  if (
    owner?.charDef.id === 'nico' &&
    isFighterPrimalActive(owner) &&
    (target.poisonTimer > 0 || target.stinkTimer > 0)
  ) {
    dmg *= 1.15;
  }

  return Math.max(1, dmg);
}

function canBarrierBlockAttack(
  rules: BarrierRuleConfig,
  options?: {
    isExplosive?: boolean;
    isAbility?: boolean;
    isMelee?: boolean;
    bypassBarrier?: boolean;
    bypassDefenses?: boolean;
  }
): boolean {
  if (options?.bypassDefenses || options?.bypassBarrier) return false;
  if (options?.isExplosive && !rules.blocksExplosives) return false;
  if (options?.isMelee && !rules.blocksMelee) return false;
  if (options?.isAbility && !rules.blocksAbilities) return false;
  if (!options?.isAbility && !options?.isMelee && !options?.isExplosive && !rules.blocksWeapons) {
    return false;
  }
  return true;
}

export function applyDefensiveDamage(
  target: Fighter,
  rawDamage: number,
  attacker: Fighter | null,
  weaponName: string,
  ctx: DamageContext,
  options?: {
    isExplosive?: boolean;
    silent?: boolean;
    isCrit?: boolean;
    isAbility?: boolean;
    isMelee?: boolean;
    bypassBarrier?: boolean;
    bypassDefenses?: boolean;
  }
): void {
  if (!target.alive) return;
  if (attacker && attacker.id !== target.id && areTeammates(attacker, target)) return;
  const silent = options?.silent ?? false;
  const isCrit = options?.isCrit ?? false;
  const bypassDefenses = options?.bypassDefenses ?? false;

  if (target.invulnTimer > 0 && !silent) return;

  let scaledRaw = rawDamage;
  if (options?.isAbility && attacker) {
    scaledRaw *= attacker.charDef.abilityDamageMult ?? 1;
    scaledRaw *= attacker.charDef.damageMult ?? 1;
    if (attacker.frenzyTimer > 0) scaledRaw *= 1.25;
    if (attacker.weakTimer > 0) scaledRaw *= 0.72;
  }

  let dmg = scaledRaw / Math.max(0.75, target.charDef.defenseMult || 1);
  if (target.charDef.id === 'shelly') dmg *= 0.82; // Hard Skin 18% reduction
  if (target.armorBreakTimer > 0) dmg *= 1.25;

  target.outOfCombatTimer = 0;
  target.pacoAvoidTimer = 0;

  // Reactive passives when struck directly
  if (!silent) {
    if (target.charDef.id === 'duke' || target.charDef.id === 'buck') {
      target.rageTimer = Math.max(target.rageTimer, 2.5);
      if (target.charDef.id === 'buck') target.abilityTimer = Math.max(0, target.abilityTimer - 0.6);
    }
    if (target.charDef.id === 'edna' && attacker && attacker.id !== target.id) {
      if (Math.hypot(attacker.x - target.x, attacker.y - target.y) <= 135) {
        applyDefensiveDamage(attacker, dmg * 0.25, target, 'Spiky Touch', ctx, { silent: true });
        if (isFighterPrimalActive(target)) {
          applyFighterKnockback(attacker, attacker.x - target.x, attacker.y - target.y, ctx.map);
          target.speedBoostTimer = Math.max(target.speedBoostTimer, 1.8);
          target.speedBoostAmount = Math.max(target.speedBoostAmount, 0.25);
        }
      }
    }
    if (target.charDef.id === 'stella' && target.minionSpawnTimer <= 0) {
      target.minionSpawnTimer = 2.6;
      const pos = resolveCircleMovement({ x: target.x + 26, y: target.y + 26 }, 14, ctx.map);
      ctx.spawnMinion(target, 'star', pos.x, pos.y);
    }
    if (target.charDef.id === 'rocky') {
      target.angryMeter += 1;
      if (target.angryMeter >= 3) {
        target.angryMeter = 0;
        target.frenzyTimer = Math.max(target.frenzyTimer, 3.0);
      }
    }
    if (attacker && attacker.charDef.id === 'rocky' && attacker.id !== target.id) {
      attacker.angryMeter += 1;
      if (attacker.angryMeter >= 3) {
        attacker.angryMeter = 0;
        attacker.frenzyTimer = Math.max(attacker.frenzyTimer, 3.0);
      }
    }
  }

  let remaining = dmg;
  let absorbedByBarrier = 0;
  let absorbedByShield = 0;
  const barrierRules = ctx.barrierRules ?? DEFAULT_BARRIER_RULES;

  if (!bypassDefenses) {
    // 1. Special Barrier absorbs eligible damage first
    if (
      target.barrierHp > 0 &&
      target.barrierTimer > 0 &&
      remaining > 0 &&
      canBarrierBlockAttack(barrierRules, options)
    ) {
      absorbedByBarrier = Math.min(target.barrierHp, remaining);
      target.barrierHp -= absorbedByBarrier;
      remaining -= absorbedByBarrier;

      if (target.barrierHp <= 0) {
        target.barrierHp = 0;
        target.barrierTimer = 0;
        spawnEffect(ctx.effects, 'barrier_break', target.x, target.y, target.radius + 32, 0.4, '#A855F7');
        if (ctx.particles) {
          spawnParticleBurst(ctx.particles, target.x, target.y, 10, '#E879F9', {
            minSpeed: 70,
            maxSpeed: 190,
            minSize: 3.5,
            maxSize: 6.5,
            life: 0.42,
            shape: 'spark',
          });
        }
        spawnFloatingText(ctx.floatingTexts, target.x, target.y - 12, 'BARRIER SHATTERED!', '#E879F9', 1.05);
        audio.playBarrierBreak(ctx.soundVolumeForPoint(target.x, target.y));
      } else if (!silent) {
        spawnEffect(ctx.effects, 'ring', target.x, target.y, target.radius + 16, 0.16, '#E879F9');
      }
    }

    // 2. Shield absorbs remaining damage second
    if (target.shield > 0 && remaining > 0) {
      absorbedByShield = Math.min(target.shield, remaining);
      target.shield -= absorbedByShield;
      remaining -= absorbedByShield;

      if (target.shield <= 0) {
        target.shield = 0;
        spawnEffect(ctx.effects, 'shield_break', target.x, target.y, target.radius + 26, 0.36, '#38BDF8');
        if (ctx.particles) {
          spawnParticleBurst(ctx.particles, target.x, target.y, 9, '#38BDF8', {
            minSpeed: 65,
            maxSpeed: 175,
            minSize: 3,
            maxSize: 6,
            life: 0.38,
            shape: 'chunk',
          });
        }
        audio.playShieldBreak(ctx.soundVolumeForPoint(target.x, target.y));
        if (target.charDef.id === 'zac' && isFighterPrimalActive(target)) {
          target.frenzyTimer = Math.max(target.frenzyTimer, 3.5);
          spawnFloatingText(ctx.floatingTexts, target.x, target.y, 'UNBROKEN FURY!', '#F87171', 1.05);
        } else {
          spawnFloatingText(ctx.floatingTexts, target.x, target.y - 6, 'SHIELD BROKEN!', '#7DD3FC', 0.95);
        }
      } else if (!silent) {
        spawnEffect(ctx.effects, 'ring', target.x, target.y, target.radius + 12, 0.14, '#38BDF8');
      }
    }
  }

  // 3. Health absorbs final remainder
  if (remaining > 0) {
    target.hp -= remaining;
  }

  if (!silent) {
    target.hitFlash = 0.14;
    if (isCrit) {
      spawnEffect(ctx.effects, 'ring', target.x, target.y, target.radius + 22, 0.24, '#FDE047');
    }
    const display = Math.max(1, Math.round(dmg));
    const player = ctx.getPlayer();
    const nearPlayer =
      !player ||
      target.isPlayer ||
      attacker?.isPlayer ||
      Math.hypot(target.x - player.x, target.y - player.y) < 750;

    if (nearPlayer) {
      let textColor = target.isPlayer ? '#FB7185' : '#FFFFFF';
      if (isCrit) textColor = '#FDE047';
      else if (absorbedByBarrier > 0 && remaining <= 0) textColor = '#E879F9';
      else if (absorbedByShield > 0 && remaining <= 0) textColor = '#38BDF8';

      spawnFloatingText(
        ctx.floatingTexts,
        target.x,
        target.y,
        isCrit ? `CRIT ${display}!` : `${display}`,
        textColor,
        isCrit ? 1.25 : 1.0
      );
    }
  }

  if (attacker && !target.isMinion) {
    const credit = attacker.ownerId
      ? ctx.fighters.find((f) => f.id === attacker.ownerId) ?? attacker
      : attacker;
    credit.damageDealt += dmg;
  }

  if (target.hp <= 0) {
    target.hp = 0;
    target.alive = false;
    target.barrierHp = 0;
    target.barrierTimer = 0;
    target.shield = 0;
    target.isChargingBow = false;
    target.bowCharge = 0;
    spawnEffect(ctx.effects, 'death', target.x, target.y, 44, 0.48, target.charDef.primaryColor);
    if (ctx.particles) {
      spawnParticleBurst(ctx.particles, target.x, target.y, 12, target.charDef.primaryColor, {
        minSpeed: 70,
        maxSpeed: 210,
        minSize: 4,
        maxSize: 8,
        life: 0.55,
        shape: 'chunk',
      });
      spawnParticleBurst(ctx.particles, target.x, target.y, 6, '#F8FAFC', {
        minSpeed: 40,
        maxSpeed: 130,
        minSize: 3,
        maxSize: 5.5,
        life: 0.42,
        shape: 'circle',
      });
    }
    audio.playDeath(ctx.soundVolumeForPoint(target.x, target.y));

    if (!target.isMinion) {
      const credit =
        attacker && attacker.ownerId
          ? ctx.fighters.find((f) => f.id === attacker.ownerId) ?? attacker
          : attacker;
      if (credit && credit.id !== target.id) {
        credit.kills += 1;
        if (credit.charDef.id === 'buddy') {
          const missing = credit.maxHp - credit.hp;
          credit.hp += Math.min(missing, 220);
          const activeSlot =
            credit.activeWeaponIdx === 3 && credit.chameleonSlot
              ? credit.chameleonSlot
              : credit.weaponSlots[credit.activeWeaponIdx];
          if (activeSlot) {
            activeSlot.ammo = activeSlot.maxAmmo;
            activeSlot.reloading = false;
            activeSlot.refillDelayTimer = 0;
            activeSlot.refillTimer = 0;
          }
        }
      }
      ctx.killFeed.unshift({
        id: ctx.nextEntityId('kf'),
        killerName: credit ? credit.name : 'Storm Zone',
        victimName: target.name,
        weaponName: weaponName || WEAPONS.bow.name,
        isStorm: credit === null,
        timestamp: ctx.matchTime,
      });
      if (ctx.killFeed.length > 5) ctx.killFeed.pop();
    }
  }
}

export function applyFighterKnockback(
  target: Fighter,
  fx: number,
  fy: number,
  map: ArenaMap
): void {
  if (
    target.charDef.id === 'bruce' ||
    (target.charDef.id === 'frank' && (target.inWater || target.waterCharge > 0)) ||
    target.shellTimer > 0
  ) {
    return;
  }
  const mag = Math.hypot(fx, fy) || 1;
  target.knockbackTimer = 0.28;
  target.knockbackDirX = fx / mag;
  target.knockbackDirY = fy / mag;
  const pos = resolveCircleMovement(
    { x: target.x + fx * 0.24, y: target.y + fy * 0.24 },
    target.radius,
    map
  );
  target.x = pos.x;
  target.y = pos.y;
}
