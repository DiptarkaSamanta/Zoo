import { audio } from '../audio';
import { findHitObstacle, resolveCircleMovement } from '../collision';
import { GAME_CONFIG } from '../config';
import { spawnEffect, spawnFloatingText, spawnParticleBurst } from '../effects';
import { ArenaMap } from '../map';
import { Fighter, Projectile, VisualEffect, WeaponSlotState } from '../types';
import { getCharacterWeaponStats, WEAPONS } from '../weapons';
import { applyDefensiveDamage, applyFighterKnockback, areTeammates, DamageContext } from './DamageSystem';

export function getSlotTierMultiplier(tier?: 'low' | 'medium' | 'high' | 'golden'): number {
  switch (tier) {
    case 'golden':
      return 1.35;
    case 'high':
      return 1.18;
    case 'medium':
      return 1.08;
    case 'low':
    default:
      return 1.0;
  }
}

export interface WeaponFireContext extends DamageContext {
  projectiles: Projectile[];
  destroyObstacle: (obs: ArenaMap['obstacles'][number], owner: Fighter | null) => void;
  onGuardDefeated?: (guard: ArenaMap['guardManager']['guards'][number]) => void;
}

export function getFighterSlot(fighter: Fighter, idx: number): WeaponSlotState | undefined {
  if (idx === 3 && fighter.chameleonWeaponTimer > 0 && fighter.chameleonSlot) {
    return fighter.chameleonSlot;
  }
  return fighter.weaponSlots[idx];
}

export function getActiveFighterSlot(fighter: Fighter): WeaponSlotState | undefined {
  return getFighterSlot(fighter, fighter.activeWeaponIdx) ?? fighter.weaponSlots[0];
}

export function getAllFighterSlots(fighter: Fighter): WeaponSlotState[] {
  if (fighter.chameleonWeaponTimer > 0 && fighter.chameleonSlot) {
    return [...fighter.weaponSlots, fighter.chameleonSlot];
  }
  return fighter.weaponSlots;
}

export function switchWeaponSlot(fighter: Fighter, targetIdx: number): boolean {
  if (!fighter.alive) return false;
  const maxIdx = fighter.chameleonWeaponTimer > 0 && fighter.chameleonSlot ? 3 : fighter.weaponSlots.length - 1;
  if (targetIdx < 0 || targetIdx > maxIdx) return false;
  if (fighter.activeWeaponIdx === targetIdx) return false;
  // Cancel any in-progress bow draw cleanly without spending ammo
  fighter.isChargingBow = false;
  fighter.bowCharge = 0;
  fighter.activeWeaponIdx = targetIdx;
  fighter.weaponSwitchTimer = 0.26;
  if (fighter.isPlayer) {
    audio.playWeaponSwitch();
  }
  return true;
}

export function triggerManualReload(fighter: Fighter): boolean {
  if (!fighter.alive) return false;
  const slot = getActiveFighterSlot(fighter);
  if (!slot || slot.reloading || slot.ammo >= slot.maxAmmo) return false;
  fighter.isChargingBow = false;
  fighter.bowCharge = 0;
  slot.reloading = true;
  slot.reloadTimer = slot.reloadDuration;
  slot.refillDelayTimer = 0;
  slot.refillTimer = 0;
  if (fighter.isPlayer) {
    audio.playReload();
  }
  return true;
}

function tickSlotTimers(
  f: Fighter,
  slot: WeaponSlotState,
  dt: number,
  ctx: WeaponFireContext
): void {
  if (slot.cooldownTimer > 0) slot.cooldownTimer = Math.max(0, slot.cooldownTimer - dt);
  if (slot.reloading) {
    slot.reloadTimer -= dt;
    if (slot.reloadTimer <= 0) {
      slot.reloading = false;
      slot.ammo = slot.maxAmmo;
      slot.refillDelayTimer = 0;
      slot.refillTimer = 0;
    }
  } else if (slot.ammo < slot.maxAmmo) {
    if (slot.refillDelayTimer > 0) {
      slot.refillDelayTimer = Math.max(0, slot.refillDelayTimer - dt);
    } else {
      slot.refillTimer += dt;
      if (slot.refillTimer >= slot.refillDuration) {
        slot.ammo = Math.min(slot.maxAmmo, slot.ammo + 1);
        slot.refillTimer = 0;
      }
    }
  } else {
    slot.refillDelayTimer = 0;
    slot.refillTimer = 0;
  }

  // Handle burst / double-swing follow-up volleys
  if (slot.burstRemaining && slot.burstRemaining > 0) {
    slot.burstTimer = (slot.burstTimer ?? 0) - dt;
    if (slot.burstTimer <= 0) {
      slot.burstRemaining -= 1;
      slot.burstTimer = 0.13;
      const aimX = slot.burstAimX ?? f.x + Math.cos(f.angle) * 150;
      const aimY = slot.burstAimY ?? f.y + Math.sin(f.angle) * 150;
      executeWeaponVolley(f, slot, aimX, aimY, ctx, slot.burstChargeRatio ?? 0);
    }
  }
}

export function updateWeaponSlotsAndCharge(
  f: Fighter,
  dt: number,
  wantsHoldFire: boolean,
  aimX: number,
  aimY: number,
  ctx: WeaponFireContext
): void {
  // Tick all 3 slots (and Faye's chameleon slot if active) independently
  for (const slot of f.weaponSlots) {
    tickSlotTimers(f, slot, dt, ctx);
  }
  if (f.chameleonWeaponTimer > 0 && f.chameleonSlot) {
    tickSlotTimers(f, f.chameleonSlot, dt, ctx);
  }

  if (f.thrustAnimTimer > 0) f.thrustAnimTimer = Math.max(0, f.thrustAnimTimer - dt);
  if (f.lastPickupTimer > 0) f.lastPickupTimer = Math.max(0, f.lastPickupTimer - dt);

  // Cancel bow charge if stunned, dashing, airborne, or not holding a draw-bow
  const activeSlot = getActiveFighterSlot(f);
  if (
    !f.alive ||
    f.stunTimer > 0 ||
    f.fearTimer > 0 ||
    f.dashTimer > 0 ||
    f.airborneTimer > 0 ||
    !activeSlot ||
    activeSlot.weaponId !== 'bow'
  ) {
    f.isChargingBow = false;
    f.bowCharge = 0;
    return;
  }

  const stats = getCharacterWeaponStats(f.charDef, 'bow', activeSlot.variant);
  const canFireBow = !activeSlot.reloading && activeSlot.cooldownTimer <= 0 && activeSlot.ammo > 0;

  // Instant-fire bow variants (Snapshot & Rain of Arrows) fire immediately without charging
  if (stats.instantFire) {
    f.isChargingBow = false;
    f.bowCharge = 0;
    if (wantsHoldFire && canFireBow) {
      fireActiveWeapon(f, aimX, aimY, ctx, 0.35);
    }
    return;
  }

  if (wantsHoldFire && canFireBow) {
    if (!f.isChargingBow) {
      f.isChargingBow = true;
      f.bowCharge = 0;
      if (f.isPlayer) audio.playBowCharge(0.5);
    }
    f.bowCharge = Math.min(1, f.bowCharge + dt / stats.maxChargeTime);

    // Bots release automatically once reaching their randomized charge threshold
    if (!f.isPlayer && f.bowCharge >= f.botChargeGoal) {
      fireActiveWeapon(f, aimX, aimY, ctx, f.bowCharge);
      f.isChargingBow = false;
      f.bowCharge = 0;
      f.botChargeGoal = 0.28 + Math.random() * 0.58;
    }
  } else if (f.isChargingBow) {
    // Player released Attack button -> fire charged arrow
    const releaseCharge = f.bowCharge;
    f.isChargingBow = false;
    f.bowCharge = 0;
    if (canFireBow) {
      fireActiveWeapon(f, aimX, aimY, ctx, releaseCharge);
    }
  }
}

export function fireActiveWeapon(
  f: Fighter,
  aimX: number,
  aimY: number,
  ctx: WeaponFireContext,
  bowChargeRatio = 0
): boolean {
  const slot = getActiveFighterSlot(f);
  if (!slot || slot.reloading || slot.cooldownTimer > 0) return false;
  if (slot.ammo <= 0) {
    slot.reloading = true;
    slot.reloadTimer = slot.reloadDuration;
    slot.refillDelayTimer = 0;
    slot.refillTimer = 0;
    if (f.isPlayer) audio.playReload();
    return false;
  }

  const stats = getCharacterWeaponStats(f.charDef, slot.weaponId, slot.variant);

  // Reveal from bush/stealth/canopy
  f.stealthTimer = 0;
  f.bushExitStealthTimer = 0;
  f.revealedTimer = GAME_CONFIG.SHOOT_REVEAL_TIME;
  ctx.map.concealmentManager.notifyAttackFromConcealment(f);

  let cd = stats.cooldown;
  if (f.frenzyTimer > 0 || f.whiskerTimer > 0) cd *= 0.72;
  if (f.charDef.id === 'ravi' && f.hp / f.maxHp >= 0.6) cd *= 0.82;
  slot.cooldownTimer = cd;
  slot.maxCooldown = cd;
  slot.ammo -= 1;
  slot.refillDelayTimer = 0.75;
  slot.refillTimer = 0;
  f.recoil = stats.def.id === 'shotgun' ? 8.5 : 5.5;
  f.attackSwingTimer = 0.24;

  if (stats.burstCount > 1) {
    slot.burstRemaining = stats.burstCount - 1;
    slot.burstTimer = 0.13;
    slot.burstAimX = aimX;
    slot.burstAimY = aimY;
    slot.burstChargeRatio = bowChargeRatio;
  }

  if (slot.ammo <= 0) {
    slot.reloading = true;
    slot.reloadTimer = slot.reloadDuration;
    slot.refillDelayTimer = 0;
    slot.refillTimer = 0;
    if (f.isPlayer) audio.playReload();
  }

  return executeWeaponVolley(f, slot, aimX, aimY, ctx, bowChargeRatio);
}

function executeWeaponVolley(
  f: Fighter,
  slot: WeaponSlotState,
  aimX: number,
  aimY: number,
  ctx: WeaponFireContext,
  bowChargeRatio = 0
): boolean {
  const stats = getCharacterWeaponStats(f.charDef, slot.weaponId, slot.variant);
  const w = stats.def;
  f.attackSwingTimer = Math.max(f.attackSwingTimer, 0.22);

  let baseAngle = Math.atan2(aimY - f.y, aimX - f.x);
  if (f.blindTimer > 0) baseAngle += (Math.random() - 0.5) * 0.65;

  const totalRange = stats.range + (f.highGroundTimer > 0 ? 180 : 0);
  const critChance = f.charDef.critChance ?? 0;
  const isCrit =
    (f.charDef.id === 'paco' && f.pacoAvoidTimer >= 5.0) ||
    (slot.variant === 'precision_shot' && bowChargeRatio >= 0.85) ||
    (critChance > 0 && Math.random() < critChance);
  if (f.charDef.id === 'paco' && isCrit) f.pacoAvoidTimer = 0;

  let baseDmg = stats.damage * (f.charDef.weaponDamageMult ?? 1) * getSlotTierMultiplier(slot.tier);
  if (f.charDef.id === 'caly' && f.inBush) baseDmg *= 1.25;
  if (f.charDef.id === 'buddy' && !f.flightMode) baseDmg *= 1.15;
  if (f.frenzyTimer > 0) baseDmg *= 1.25;
  if (f.weakTimer > 0) baseDmg *= 0.72;
  if (isCrit) baseDmg *= f.charDef.critMult ?? 1.45;

  // Ollie: Rollback hops slightly backward on recoil
  if (f.charDef.id === 'ollie') {
    const back = resolveCircleMovement(
      { x: f.x - Math.cos(baseAngle) * 18, y: f.y - Math.sin(baseAngle) * 18 },
      f.radius,
      ctx.map
    );
    f.x = back.x;
    f.y = back.y;
  }

  // Spartan Spear forward momentum step
  if (w.id === 'spear' && slot.variant === 'spartan_spear') {
    const step = resolveCircleMovement(
      { x: f.x + Math.cos(baseAngle) * 16, y: f.y + Math.sin(baseAngle) * 16 },
      f.radius,
      ctx.map
    );
    f.x = step.x;
    f.y = step.y;
  }

  // CATEGORY B: SPEAR — Close-range Thrust (or 360-Degree Swing) vs Thrown Lance with Return Recovery
  if (w.id === 'spear') {
    const thrustDist = stats.thrustRange + (slot.variant === 'swing_360' ? 16 : 0);
    const coneHalfAngle = stats.thrustAngle;
    const closeEnemy = ctx.fighters.find((other) => {
      if (!other.alive || areTeammates(f, other)) return false;
      if (other.airborneTimer > 0) return false;
      const d = Math.hypot(other.x - f.x, other.y - f.y);
      if (d > thrustDist + other.radius) return false;
      const diff = Math.abs(
        Math.atan2(
          Math.sin(Math.atan2(other.y - f.y, other.x - f.x) - baseAngle),
          Math.cos(Math.atan2(other.y - f.y, other.x - f.x) - baseAngle)
        )
      );
      return diff <= coneHalfAngle;
    });
    const closeGuard = ctx.map.guardManager.guards.find((g) => {
      if (g.state === 'DEFEAT') return false;
      return Math.hypot(g.x - f.x, g.y - f.y) <= thrustDist + g.radius;
    });

    if (closeEnemy || closeGuard || slot.variant === 'swing_360') {
      // If swing_360 has enemies nearby, perform full 360 radial swing; if none nearby and enemy is far, allow throw
      const shouldMelee = Boolean(closeEnemy || closeGuard);
      if (shouldMelee) {
        slot.cooldownTimer = Math.min(slot.cooldownTimer, stats.cooldown * 0.74);
        f.thrustAnimTimer = 0.22;
        f.thrustAngle = baseAngle;
        if (slot.variant === 'swing_360') {
          spawnEffect(ctx.effects, 'ring', f.x, f.y, thrustDist, 0.24, '#38BDF8');
        } else {
          const tipX = f.x + Math.cos(baseAngle) * (thrustDist * 0.72);
          const tipY = f.y + Math.sin(baseAngle) * (thrustDist * 0.72);
          spawnEffect(ctx.effects, 'thrust', tipX, tipY, thrustDist * 0.55, 0.2, w.color, { angle: baseAngle });
        }
        audio.playSpearThrust(ctx.soundVolumeForPoint(f.x, f.y));

        const thrustDmg = baseDmg * (w.thrustDamageMult ?? 1.18);
        const thrustHitIds = new Set<string>();
        for (const other of ctx.fighters) {
          if (!other.alive || areTeammates(f, other) || other.airborneTimer > 0) continue;
          if (thrustHitIds.has(other.id)) continue;
          const d = Math.hypot(other.x - f.x, other.y - f.y);
          if (d <= thrustDist + other.radius) {
            const angToTarget = Math.atan2(other.y - f.y, other.x - f.x);
            const diff = Math.abs(Math.atan2(Math.sin(angToTarget - baseAngle), Math.cos(angToTarget - baseAngle)));
            if (diff <= coneHalfAngle) {
              thrustHitIds.add(other.id);
              applyDefensiveDamage(other, thrustDmg, f, 'Spear Thrust', ctx, { isCrit, isMelee: true });
              applyFighterKnockback(
                other,
                Math.cos(angToTarget) * (stats.knockback * 0.9),
                Math.sin(angToTarget) * (stats.knockback * 0.9),
                ctx.map
              );
              spawnEffect(ctx.effects, 'hit', other.x, other.y, 16, 0.16, w.color);
            }
          }
        }
        for (const guard of ctx.map.guardManager.guards) {
          if (guard.state === 'DEFEAT') continue;
          if (Math.hypot(guard.x - f.x, guard.y - f.y) <= thrustDist + guard.radius) {
            const defeated = ctx.map.guardManager.damageGuard(guard, thrustDmg);
            spawnFloatingText(ctx.floatingTexts, guard.x, guard.y, `${Math.round(thrustDmg)}`, '#FDE047', 0.95);
            if (defeated) {
              ctx.onGuardDefeated?.(guard);
            }
          }
        }
        return true;
      }
    }
  }

  const muzzleX = f.x + Math.cos(baseAngle) * (f.radius + 14);
  const muzzleY = f.y + Math.sin(baseAngle) * (f.radius + 14);
  spawnEffect(ctx.effects, 'muzzle', muzzleX, muzzleY, w.id === 'shotgun' ? 16 : 11, 0.12, w.trailColor);
  if (ctx.particles) {
    spawnParticleBurst(ctx.particles, muzzleX, muzzleY, w.id === 'shotgun' ? 6 : 3, w.trailColor, {
      minSpeed: 80,
      maxSpeed: 210,
      minSize: 2.2,
      maxSize: 4.5,
      life: 0.22,
      shape: 'spark',
      spreadAngle: w.id === 'shotgun' ? 0.85 : 0.45,
      baseAngle,
    });
  }

  if (w.id === 'bow') {
    audio.playBowRelease(bowChargeRatio, ctx.soundVolumeForPoint(f.x, f.y));
  } else {
    audio.playWeapon(w.id, ctx.soundVolumeForPoint(f.x, f.y));
  }

  // BOW VARIANTS: Rain of Arrows cluster volley
  if (w.id === 'bow' && stats.rainArrows > 0) {
    const dist = Math.min(totalRange, Math.max(120, Math.hypot(aimX - f.x, aimY - f.y)));
    const centerX = f.x + Math.cos(baseAngle) * dist;
    const centerY = f.y + Math.sin(baseAngle) * dist;
    spawnEffect(ctx.effects, 'ring', centerX, centerY, 85, 0.45, '#FB923C');

    for (let i = 0; i < stats.rainArrows; i++) {
      const ang = (i / stats.rainArrows) * Math.PI * 2 + Math.random() * 0.6;
      const rad = 18 + Math.random() * 52;
      const tx = centerX + Math.cos(ang) * rad;
      const ty = centerY + Math.sin(ang) * rad;
      const arrowDist = Math.hypot(tx - muzzleX, ty - muzzleY) || 1;
      const speed = stats.projectileSpeed * 0.92;
      ctx.projectiles.push({
        id: ctx.nextEntityId('proj'),
        ownerId: f.id,
        x: muzzleX,
        y: muzzleY,
        startX: muzzleX,
        startY: muzzleY,
        vx: ((tx - muzzleX) / arrowDist) * speed,
        vy: ((ty - muzzleY) / arrowDist) * speed,
        radius: 6.5,
        damage: baseDmg,
        range: arrowDist + 16,
        traveled: 0,
        weaponId: w.id,
        variant: slot.variant,
        pattern: 'bow',
        rainTargetX: tx,
        rainTargetY: ty,
        color: '#FBBF24',
        trailColor: '#FED7AA',
        splashRadius: 56,
        knockback: stats.knockback * 0.6,
        minFalloff: stats.minFalloff,
        bowChargeRatio: 0.75,
        slowFactor: f.charDef.id === 'fuzzy' || (f.charDef.id === 'buddy' && f.flightMode) ? 0.25 : 0,
        slowDuration: 1.4,
        poisonDps: f.charDef.id === 'iris' ? 22 : 0,
        poisonDuration: 2.2,
        stunDuration: 0,
        blindDuration: 0,
        weakDuration: 0,
        stinkDuration: 0,
        pullToOwner: false,
        grappleOwner: false,
        hitIds: new Set(),
        isCrit,
        life: 1.4,
      });
    }
    return true;
  }

  // CATEGORY C: BOW — Hold-to-charge scaling (or Multi Shot / Precision / Snapshot)
  const chargeScale = w.id === 'bow' ? 1 + bowChargeRatio * (stats.chargeDamageMult - 1) : 1;
  const speedScale = w.id === 'bow' ? 1 + bowChargeRatio * (stats.chargeSpeedMult - 1) : 1;
  const rangeBonusFromCharge = w.id === 'bow' ? bowChargeRatio * 95 : 0;

  const pellets = stats.pellets;
  for (let i = 0; i < pellets; i++) {
    let spread = 0;
    if (pellets > 1) {
      const step = i / (pellets - 1) - 0.5;
      spread = step * stats.spreadAngle + (Math.random() - 0.5) * (w.id === 'bow' ? 0.015 : 0.045);
    } else {
      spread = (Math.random() - 0.5) * stats.spreadAngle;
    }

    const angle = baseAngle + spread;
    const speed = stats.projectileSpeed * speedScale;
    const dmg = baseDmg * chargeScale;
    const effectiveMaxRange = totalRange + rangeBonusFromCharge;
    const distToAim = Math.min(effectiveMaxRange, Math.max(110, Math.hypot(aimX - f.x, aimY - f.y)));
    const flightDuration = distToAim / speed;

    ctx.projectiles.push({
      id: ctx.nextEntityId('proj'),
      ownerId: f.id,
      x: muzzleX,
      y: muzzleY,
      startX: muzzleX,
      startY: muzzleY,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: w.id === 'bow' && bowChargeRatio > 0.7 ? w.projectileSize + 1.5 : w.projectileSize,
      damage: dmg,
      range: effectiveMaxRange,
      traveled: 0,
      weaponId: w.id,
      variant: slot.variant,
      pattern: w.pattern,
      rolling: stats.rollingBomb,
      piercing: stats.piercing,
      color:
        slot.variant === 'rolling'
          ? '#F97316'
          : w.id === 'bow' && bowChargeRatio > 0.7
            ? '#FACC15'
            : w.color,
      trailColor: w.trailColor,
      splashRadius: stats.splashRadius,
      knockback: stats.knockback,
      minFalloff: stats.minFalloff,
      bowChargeRatio: w.id === 'bow' ? bowChargeRatio : undefined,
      returnSlotIdx: w.id === 'spear' ? f.activeWeaponIdx : undefined,
      returnRecovery: w.id === 'spear' ? (w.recoveryBonus ?? 0.24) : undefined,
      landed: false,
      fuseTimer: w.id === 'bomb' ? stats.fuseTime : undefined,
      maxFuseTime: w.id === 'bomb' ? stats.fuseTime : undefined,
      fuseBeepTimer: 0,
      friendlyFire: w.id === 'bomb' ? (w.friendlyFire ?? false) : false,
      slowFactor: f.charDef.id === 'fuzzy' || (f.charDef.id === 'buddy' && f.flightMode) ? 0.25 : 0,
      slowDuration: 1.4,
      poisonDps: f.charDef.id === 'iris' ? 22 : 0,
      poisonDuration: 2.2,
      stunDuration: 0,
      blindDuration: 0,
      weakDuration: 0,
      stinkDuration: 0,
      pullToOwner: false,
      grappleOwner: false,
      hitIds: new Set(),
      flightDuration: w.pattern === 'bomb' && !stats.rollingBomb ? flightDuration : undefined,
      flightElapsed: 0,
      isCrit: isCrit || (w.id === 'bow' && bowChargeRatio >= 0.9),
      life:
        w.pattern === 'bomb'
          ? stats.rollingBomb
            ? effectiveMaxRange / speed + 0.3
            : flightDuration + stats.fuseTime + 0.5
          : 2.8,
    });
  }

  return true;
}

export function detonateGrenadeOrSplash(
  p: Projectile,
  owner: Fighter | null,
  ctx: WeaponFireContext
): void {
  spawnEffect(ctx.effects, 'explosion', p.x, p.y, p.splashRadius, 0.38, p.color);
  if (ctx.particles) {
    spawnParticleBurst(ctx.particles, p.x, p.y, 12, '#F97316', {
      minSpeed: 90,
      maxSpeed: 250,
      minSize: 4,
      maxSize: 7.5,
      life: 0.45,
      shape: 'spark',
    });
    spawnParticleBurst(ctx.particles, p.x, p.y, 6, '#FDE047', {
      minSpeed: 50,
      maxSpeed: 150,
      minSize: 3,
      maxSize: 6,
      life: 0.35,
      shape: 'circle',
    });
  }
  audio.playExplosion(ctx.soundVolumeForPoint(p.x, p.y) * 0.9);

  const splashHitIds = new Set<string>();
  for (const target of ctx.fighters) {
    if (!target.alive) continue;
    if (owner && areTeammates(owner, target) && (!p.friendlyFire || target.id !== owner.id)) continue;
    if (target.airborneTimer > 0) continue;
    if (splashHitIds.has(target.id)) continue;

    const d = Math.hypot(target.x - p.x, target.y - p.y);
    if (d <= p.splashRadius + target.radius) {
      splashHitIds.add(target.id);
      const ratio = Math.min(0.52, (d / Math.max(1, p.splashRadius + target.radius)) * 0.52);
      const finalDmg = p.damage * (1 - ratio);
      applyDefensiveDamage(target, finalDmg, owner, WEAPONS[p.weaponId].name, ctx, {
        isExplosive: true,
        isCrit: p.isCrit,
      });
      if (p.knockback > 0) {
        applyFighterKnockback(
          target,
          ((target.x - p.x) / (d || 1)) * p.knockback,
          ((target.y - p.y) / (d || 1)) * p.knockback,
          ctx.map
        );
      }
    }
  }

  // Damage destructible obstacles & guards caught in blast
  for (const obs of [...ctx.map.obstacles]) {
    if (!obs.destructible) continue;
    const cx = obs.shape === 'rect' ? obs.x + (obs.width ?? 40) * 0.5 : obs.x;
    const cy = obs.shape === 'rect' ? obs.y + (obs.height ?? 40) * 0.5 : obs.y;
    if (Math.hypot(cx - p.x, cy - p.y) <= p.splashRadius + obs.radius) {
      obs.hp -= p.damage * 0.85;
      obs.hitFlash = 0.14;
      if (obs.hp <= 0) ctx.destroyObstacle(obs, owner);
    }
  }
  for (const guard of ctx.map.guardManager.guards) {
    if (guard.state === 'DEFEAT') continue;
    if (Math.hypot(guard.x - p.x, guard.y - p.y) <= p.splashRadius + guard.radius) {
      const defeated = ctx.map.guardManager.damageGuard(guard, p.damage * 0.85);
      spawnFloatingText(ctx.floatingTexts, guard.x, guard.y, `${Math.round(p.damage * 0.85)}`, '#FDE047', 0.95);
      if (defeated) {
        ctx.onGuardDefeated?.(guard);
      }
    }
  }
}

export function beginSpearReturn(p: Projectile, owner: Fighter | null): boolean {
  if (p.pattern !== 'spear' || p.returning || !owner || !owner.alive) return false;
  p.returning = true;
  p.hitIds.clear();
  p.damage *= 0.6;
  p.life = 1.6;
  return true;
}

export function handleSpearCatch(p: Projectile, owner: Fighter, effects: VisualEffect[]): void {
  const slotIdx = p.returnSlotIdx ?? owner.activeWeaponIdx;
  const slot = getFighterSlot(owner, slotIdx);
  if (slot) {
    const recovery = p.returnRecovery ?? 0.24;
    slot.cooldownTimer = Math.max(0, slot.cooldownTimer - recovery);
    if (slot.ammo < slot.maxAmmo && !slot.reloading) {
      slot.ammo = Math.min(slot.maxAmmo, slot.ammo + 1);
      if (slot.ammo >= slot.maxAmmo) {
        slot.refillDelayTimer = 0;
        slot.refillTimer = 0;
      }
    }
  }
  spawnEffect(effects, 'ring', owner.x, owner.y, owner.radius + 14, 0.2, '#38BDF8');
}

export function checkGrenadeLandingObstacle(
  p: Projectile,
  ctx: WeaponFireContext
): boolean {
  if (p.pattern !== 'bomb') return false;
  const hitObs = findHitObstacle(p.x, p.y, p.radius * 0.7, ctx.map, !p.rolling);
  if (hitObs) {
    if (p.rolling) {
      // Rolling bomb rebounds off walls/rocks
      const cx = hitObs.shape === 'rect' ? hitObs.x + (hitObs.width ?? 40) * 0.5 : hitObs.x;
      const cy = hitObs.shape === 'rect' ? hitObs.y + (hitObs.height ?? 40) * 0.5 : hitObs.y;
      if (Math.abs(p.x - cx) > Math.abs(p.y - cy)) {
        p.vx = -p.vx;
      } else {
        p.vy = -p.vy;
      }
      p.x += p.vx * 0.02;
      p.y += p.vy * 0.02;
      return true;
    }
    // High-arc cast grenade bounces off high wall and lands to tick fuse
    p.vx = 0;
    p.vy = 0;
    p.landed = true;
    return true;
  }
  return false;
}

