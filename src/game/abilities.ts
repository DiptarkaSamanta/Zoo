import { audio } from './audio';
import { isPointInBush, resolveCircleMovement } from './collision';
import { isFighterPrimalActive } from './combat/DamageSystem';
import { spawnEffect, spawnFloatingText, spawnParticle, spawnParticleBurst } from './effects';
import { ArenaMap } from './map';
import {
  Fighter,
  FloatingText,
  GroundHazard,
  Particle,
  Projectile,
  SafeZoneState,
  VisualEffect,
} from './types';

export interface AbilitySimAPI {
  fighters: Fighter[];
  projectiles: Projectile[];
  hazards: GroundHazard[];
  effects: VisualEffect[];
  particles?: Particle[];
  floatingTexts: FloatingText[];
  map: ArenaMap;
  safeZone: SafeZoneState;
  applyDamage: (
    target: Fighter,
    rawDamage: number,
    attacker: Fighter | null,
    weaponName: string,
    isExplosive?: boolean,
    silent?: boolean,
    isCrit?: boolean,
    isAbility?: boolean
  ) => void;
  applyKnockback: (target: Fighter, fx: number, fy: number) => void;
  healFighter: (target: Fighter, amount: number, overhealShield?: boolean) => void;
  grantShield: (target: Fighter, amount: number) => void;
  spawnMinion: (
    owner: Fighter,
    kind: 'rat' | 'star' | 'bee' | 'gigi' | 'crow' | 'joey',
    x: number,
    y: number
  ) => void;
  soundVolumeForPoint: (x: number, y: number) => number;
}

let abSeq = 1;

export function activateSpecialAbility(
  fighter: Fighter,
  aimX: number,
  aimY: number,
  sim: AbilitySimAPI
): boolean {
  if (!fighter.alive || fighter.stunTimer > 0) return false;

  // Multi-charge abilities (Molly Double Jump, Skippy Hop Hop Hop, Edna Spiky Traps)
  if (fighter.abilityMaxCharges > 1) {
    if (fighter.abilityCharges <= 0) return false;
    fighter.abilityCharges -= 1;
    if (fighter.abilityTimer <= 0) {
      fighter.abilityTimer = fighter.abilityMaxCooldown;
    }
  } else {
    if (fighter.abilityTimer > 0) return false;
    let cd = fighter.abilityMaxCooldown;
    if (fighter.charDef.id === 'phil') cd *= 0.85; // Big Brain passive
    if (fighter.charDef.id === 'ravi' && fighter.hp / fighter.maxHp >= 0.6) cd *= 0.78;
    fighter.abilityTimer = cd;
  }

  fighter.revealedTimer = Math.max(fighter.revealedTimer, 0.9);
  fighter.abilityAnimTimer = 0.38;
  const vol = sim.soundVolumeForPoint(fighter.x, fighter.y);
  audio.playAbility(vol);

  const dx = aimX - fighter.x;
  const dy = aimY - fighter.y;
  const distToAim = Math.hypot(dx, dy) || 1;
  const dirX = dx / distToAim;
  const dirY = dy / distToAim;
  fighter.angle = Math.atan2(dirY, dirX);

  const c = fighter.charDef;
  const primal = isFighterPrimalActive(fighter);
  if (sim.particles) {
    spawnParticleBurst(sim.particles, fighter.x, fighter.y, 5, c.primaryColor, {
      minSpeed: 40,
      maxSpeed: 120,
      minSize: 3,
      maxSize: 5.5,
      life: 0.32,
      shape: 'spark',
    });
  }

  switch (c.abilityType) {
    case 'wrestle_slam': {
      // Bali: Wrestling Combo + Shield + Finalization Frenzy (Primal)
      const range = c.abilityRange;
      spawnEffect(sim.effects, 'smash', fighter.x, fighter.y, range, 0.42, '#F59E0B');
      sim.grantShield(fighter, 320);
      if (primal) {
        fighter.frenzyTimer = Math.max(fighter.frenzyTimer, 4.0);
        spawnFloatingText(sim.floatingTexts, fighter.x, fighter.y, 'WRESTLE FRENZY!', '#FBBF24', 1.05);
      } else {
        spawnFloatingText(sim.floatingTexts, fighter.x, fighter.y, 'WRESTLING COMBO!', '#FBBF24', 1.0);
      }
      for (const other of sim.fighters) {
        if (!other.alive || other.id === fighter.id || other.ownerId === fighter.id) continue;
        const d = Math.hypot(other.x - fighter.x, other.y - fighter.y);
        if (d <= range) {
          sim.applyDamage(other, 250, fighter, c.activeName, false, false, false, true);
          sim.applyKnockback(
            other,
            ((other.x - fighter.x) / (d || 1)) * 340,
            ((other.y - fighter.y) / (d || 1)) * 340
          );
        }
      }
      break;
    }

    case 'log_barrier': {
      // Betsy: Constructible & upgradeable log barriers (Lv1 -> Lv2 -> Lv3) + Reflexive Barriers (Primal)
      const wx = fighter.x + dirX * 68;
      const wy = fighter.y + dirY * 68;
      const pos = resolveCircleMovement({ x: wx, y: wy }, 22, sim.map);
      const existingWall = sim.hazards.find(
        (h) => h.type === 'wall' && h.ownerId === fighter.id && Math.hypot(h.x - pos.x, h.y - pos.y) <= 88
      );
      if (existingWall && (existingWall.level ?? 1) < 3) {
        existingWall.level = (existingWall.level ?? 1) + 1;
        existingWall.maxHp = (existingWall.maxHp ?? 650) + 350;
        existingWall.hp = existingWall.maxHp;
        existingWall.radius = Math.min(46, existingWall.radius + 6);
        existingWall.life = 18;
        existingWall.maxLife = 18;
        existingWall.reflects = primal;
        spawnEffect(sim.effects, 'ring', existingWall.x, existingWall.y, existingWall.radius + 18, 0.3, '#F59E0B');
        spawnFloatingText(
          sim.floatingTexts,
          existingWall.x,
          existingWall.y,
          `BARRIER LV.${existingWall.level}!`,
          '#FCD34D',
          1.05
        );
      } else {
        const myWalls = sim.hazards.filter((h) => h.type === 'wall' && h.ownerId === fighter.id);
        if (myWalls.length >= 3) {
          const oldest = myWalls[0];
          const idx = sim.hazards.indexOf(oldest);
          if (idx >= 0) sim.hazards.splice(idx, 1);
        }
        sim.hazards.push({
          id: `wall_${abSeq++}`,
          ownerId: fighter.id,
          type: 'wall',
          x: pos.x,
          y: pos.y,
          radius: 30,
          damage: 0,
          hp: 650,
          maxHp: 650,
          life: 16,
          maxLife: 16,
          tickTimer: 0,
          reflects: primal,
          level: 1,
          color: '#92400E',
        });
        spawnEffect(sim.effects, 'dust', pos.x, pos.y, 40, 0.3, '#D97706');
      }
      if (sim.particles) {
        spawnParticleBurst(sim.particles, pos.x, pos.y, 8, '#D97706', {
          minSpeed: 55,
          maxSpeed: 140,
          minSize: 3.5,
          maxSize: 6.5,
          life: 0.38,
          shape: 'chunk',
        });
      }
      break;
    }

    case 'jump_smash': {
      // Bruce: Leap + Smash (Primal: Attracting Smash pulls enemies inward on land)
      const jumpDist = Math.min(c.abilityRange, Math.max(100, distToAim));
      const dest = resolveCircleMovement(
        { x: fighter.x + dirX * jumpDist, y: fighter.y + dirY * jumpDist },
        fighter.radius,
        sim.map
      );
      fighter.airborneType = 'smash';
      fighter.airborneDuration = 0.5;
      fighter.airborneTimer = 0.5;
      fighter.airborneStartX = fighter.x;
      fighter.airborneStartY = fighter.y;
      fighter.airborneEndX = dest.x;
      fighter.airborneEndY = dest.y;
      break;
    }

    case 'stampede_charge': {
      // Buck: Stampede + Attracting Stomp (Primal: pulls enemies inward at charge start)
      if (primal) {
        for (const other of sim.fighters) {
          if (!other.alive || other.id === fighter.id || other.ownerId === fighter.id) continue;
          const d = Math.hypot(other.x - fighter.x, other.y - fighter.y);
          if (d <= 165 && d > 20) {
            const pullPos = resolveCircleMovement(
              { x: fighter.x + ((other.x - fighter.x) / d) * 45, y: fighter.y + ((other.y - fighter.y) / d) * 45 },
              other.radius,
              sim.map
            );
            other.x = pullPos.x;
            other.y = pullPos.y;
          }
        }
        spawnEffect(sim.effects, 'ring', fighter.x, fighter.y, 165, 0.3, '#A8A29E');
      }
      fighter.dashTimer = 0.34;
      fighter.dashType = 'stampede';
      fighter.dashVx = dirX * 920;
      fighter.dashVy = dirY * 920;
      fighter.dashHitIds.clear();
      break;
    }

    case 'flight_toggle': {
      // Buddy: Toggle Ground/Flight + Bitter Taste poison cloud (Primal)
      fighter.flightMode = !fighter.flightMode;
      if (primal) {
        sim.hazards.push({
          id: `pois_${abSeq++}`,
          ownerId: fighter.id,
          type: 'poison',
          x: fighter.x,
          y: fighter.y,
          radius: 95,
          damage: 45,
          life: 3.5,
          maxLife: 3.5,
          tickTimer: 0,
          color: '#84CC16',
        });
        spawnEffect(sim.effects, 'poison', fighter.x, fighter.y, 95, 0.4, '#84CC16');
      } else {
        spawnEffect(sim.effects, 'ring', fighter.x, fighter.y, 70, 0.3, '#FCD34D');
      }
      spawnFloatingText(
        sim.floatingTexts,
        fighter.x,
        fighter.y,
        fighter.flightMode ? 'FLIGHT MODE' : 'GROUND POWER',
        '#FCD34D',
        1.0
      );
      break;
    }

    case 'euca_leap': {
      // Caly: Euca-Leap perch + Boost from Above (Primal)
      const leapDist = Math.min(c.abilityRange, Math.max(95, distToAim));
      const dest = resolveCircleMovement(
        { x: fighter.x + dirX * leapDist, y: fighter.y + dirY * leapDist },
        fighter.radius,
        sim.map
      );
      fighter.airborneType = 'leap';
      fighter.airborneDuration = 0.42;
      fighter.airborneTimer = 0.42;
      fighter.airborneStartX = fighter.x;
      fighter.airborneStartY = fighter.y;
      fighter.airborneEndX = dest.x;
      fighter.airborneEndY = dest.y;
      break;
    }

    case 'coconut_chaos': {
      // Dercy: Throws debuff coconuts; The Big One (Primal) stuns on every 3rd
      fighter.coconutCount += 1;
      const isBigOne = primal && fighter.coconutCount % 3 === 0;
      const roll = Math.random();
      sim.projectiles.push({
        id: `coco_${abSeq++}`,
        ownerId: fighter.id,
        x: fighter.x + dirX * 26,
        y: fighter.y + dirY * 26,
        startX: fighter.x,
        startY: fighter.y,
        vx: dirX * 780,
        vy: dirY * 780,
        radius: isBigOne ? 14 : 10,
        damage: isBigOne ? 245 : 175,
        range: c.abilityRange,
        traveled: 0,
        weaponId: 'bomb',
        pattern: 'coconut',
        color: isBigOne ? '#F59E0B' : '#92400E',
        trailColor: '#FDE68A',
        splashRadius: 0,
        knockback: 140,
        slowFactor: roll < 0.35 ? 0.38 : 0,
        slowDuration: 2.0,
        poisonDps: roll >= 0.35 && roll < 0.7 ? 26 : 0,
        poisonDuration: 2.5,
        stunDuration: isBigOne ? 1.1 : 0,
        blindDuration: 0,
        weakDuration: roll >= 0.7 ? 2.5 : 0,
        stinkDuration: 0,
        pullToOwner: false,
        grappleOwner: false,
        hitIds: new Set(),
        life: 1.1,
      });
      break;
    }

    case 'rolling_thunder': {
      // Dillo: Rolling Thunder + Meteor Crash (Primal)
      fighter.dashTimer = 0.4;
      fighter.dashType = 'roll';
      fighter.dashVx = dirX * 860;
      fighter.dashVy = dirY * 860;
      fighter.dashHitIds.clear();
      sim.grantShield(fighter, 220);
      break;
    }

    case 'charge_chomp': {
      // Donna: Charge n' Chomp
      fighter.dashTimer = 0.28;
      fighter.dashType = 'bite';
      fighter.dashVx = dirX * 960;
      fighter.dashVy = dirY * 960;
      fighter.dashHitIds.clear();
      break;
    }

    case 'king_roar': {
      // Duke: Roar + King's Roar extended 360 shockwave (Primal)
      const range = primal ? c.abilityRange : c.abilityRange * 0.72;
      spawnEffect(sim.effects, 'roar', fighter.x, fighter.y, range, 0.45, '#F59E0B');
      fighter.rageTimer = Math.max(fighter.rageTimer, 3.2);
      for (const other of sim.fighters) {
        if (!other.alive || other.id === fighter.id || other.ownerId === fighter.id) continue;
        const d = Math.hypot(other.x - fighter.x, other.y - fighter.y);
        if (d <= range) {
          sim.applyDamage(other, primal ? 230 : 185, fighter, primal ? c.primalName : c.activeName, false, false, false, true);
          other.stunTimer = Math.max(other.stunTimer, primal ? 0.9 : 0.6);
          sim.applyKnockback(
            other,
            ((other.x - fighter.x) / (d || 1)) * 320,
            ((other.y - fighter.y) / (d || 1)) * 320
          );
        }
      }
      break;
    }

    case 'claw_grapple': {
      // Earl: Gentleman's Grasp + Pinching Grasp (Primal crushing impact)
      sim.projectiles.push({
        id: `claw_${abSeq++}`,
        ownerId: fighter.id,
        x: fighter.x + dirX * 26,
        y: fighter.y + dirY * 26,
        startX: fighter.x,
        startY: fighter.y,
        vx: dirX * 980,
        vy: dirY * 980,
        radius: 13,
        damage: primal ? 225 : 145,
        range: c.abilityRange,
        traveled: 0,
        weaponId: 'spear',
        pattern: 'hook',
        color: '#EF4444',
        trailColor: '#FCA5A5',
        splashRadius: 0,
        knockback: 0,
        slowFactor: 0,
        slowDuration: 0,
        poisonDps: 0,
        poisonDuration: 0,
        stunDuration: primal ? 0.55 : 0.25,
        blindDuration: 0,
        weakDuration: 0,
        stinkDuration: 0,
        pullToOwner: true,
        grappleOwner: false,
        hitIds: new Set(),
        life: 0.7,
      });
      break;
    }

    case 'spiky_trap': {
      // Edna: Spiky Traps (5 charges, places hidden slowing thorn trap)
      const pos = resolveCircleMovement(
        { x: fighter.x + dirX * 58, y: fighter.y + dirY * 58 },
        18,
        sim.map
      );
      sim.hazards.push({
        id: `quill_${abSeq++}`,
        ownerId: fighter.id,
        type: 'quill',
        x: pos.x,
        y: pos.y,
        radius: 38,
        damage: 215,
        life: 22,
        maxLife: 22,
        tickTimer: 0,
        armedTimer: 0.3,
        color: '#D97706',
      });
      spawnEffect(sim.effects, 'ring', pos.x, pos.y, 44, 0.28, '#F59E0B');
      break;
    }

    case 'sneak_strike': {
      // Elaine: Pounce + Stealth + Fear the Unseen (Primal)
      fighter.stealthTimer = 3.2;
      fighter.revealedTimer = 0;
      fighter.dashTimer = 0.24;
      fighter.dashType = 'bite';
      fighter.dashVx = dirX * 980;
      fighter.dashVy = dirY * 980;
      fighter.dashHitIds.clear();
      spawnEffect(sim.effects, 'smoke', fighter.x, fighter.y, 44, 0.35, '#A855F7');
      break;
    }

    case 'ink_splash': {
      // Faye: Ink-redible Splash blind + slow + Pain-ted defense break (Primal) + 4-Weapon Chameleon Arsenal
      const range = c.abilityRange;
      fighter.chameleonWeaponTimer = 8.5;
      if (!fighter.chameleonSlot) {
        fighter.chameleonSlot = {
          weaponId: 'shotgun',
          variant: 'burst',
          ammo: 2,
          maxAmmo: 2,
          reloading: false,
          reloadTimer: 0,
          reloadDuration: 1.1,
          refillDelayTimer: 0,
          refillTimer: 0,
          refillDuration: 1.25,
          cooldownTimer: 0,
          maxCooldown: 0.78,
        };
      } else {
        fighter.chameleonSlot.ammo = fighter.chameleonSlot.maxAmmo;
        fighter.chameleonSlot.reloading = false;
      }
      spawnEffect(sim.effects, 'explosion', fighter.x, fighter.y, range, 0.45, '#EC4899');
      if (sim.particles) {
        spawnParticleBurst(sim.particles, fighter.x, fighter.y, 14, '#A855F7', {
          minSpeed: 80,
          maxSpeed: 230,
          minSize: 4,
          maxSize: 8.5,
          life: 0.48,
          shape: 'circle',
        });
        spawnParticleBurst(sim.particles, fighter.x, fighter.y, 8, '#EC4899', {
          minSpeed: 60,
          maxSpeed: 170,
          minSize: 3.5,
          maxSize: 6.5,
          life: 0.44,
          shape: 'circle',
        });
      }
      spawnFloatingText(sim.floatingTexts, fighter.x, fighter.y, '4TH WEAPON UNLOCKED!', '#F472B6', 1.05);
      sim.hazards.push({
        id: `ink_${abSeq++}`,
        ownerId: fighter.id,
        type: 'ink',
        x: fighter.x,
        y: fighter.y,
        radius: range * 0.85,
        damage: 20,
        life: 4.0,
        maxLife: 4.0,
        tickTimer: 0,
        color: '#9D174D',
      });
      for (const other of sim.fighters) {
        if (!other.alive || other.id === fighter.id || other.ownerId === fighter.id) continue;
        if (Math.hypot(other.x - fighter.x, other.y - fighter.y) <= range) {
          sim.applyDamage(other, 195, fighter, c.activeName, false, false, false, true);
          other.blindTimer = Math.max(other.blindTimer, 2.4);
          other.slowAmount = Math.max(other.slowAmount, 0.38);
          other.slowTimer = Math.max(other.slowTimer, 2.6);
          if (primal) {
            other.armorBreakTimer = Math.max(other.armorBreakTimer, 3.5);
          }
        }
      }
      break;
    }

    case 'blood_chomp': {
      // Finn: Lunge bite + heal
      fighter.dashTimer = 0.25;
      fighter.dashType = 'bite';
      fighter.dashVx = dirX * 980;
      fighter.dashVy = dirY * 980;
      fighter.dashHitIds.clear();
      break;
    }

    case 'hydro_pull': {
      // Frank: Hydro Launcher water ball powered up by absorbed waterCharge
      const chargeBonus = fighter.waterCharge > 0 ? 55 : 0;
      sim.projectiles.push({
        id: `hydro_${abSeq++}`,
        ownerId: fighter.id,
        x: fighter.x + dirX * 28,
        y: fighter.y + dirY * 28,
        startX: fighter.x,
        startY: fighter.y,
        vx: dirX * 760,
        vy: dirY * 760,
        radius: fighter.waterCharge > 0 ? 17 : 14,
        damage: 215 + chargeBonus,
        range: c.abilityRange + (fighter.waterCharge > 0 ? 55 : 0),
        traveled: 0,
        weaponId: 'bomb',
        pattern: 'water',
        color: '#38BDF8',
        trailColor: '#BAE6FD',
        splashRadius: 0,
        knockback: 0,
        slowFactor: 0.35,
        slowDuration: 2.0,
        poisonDps: 0,
        poisonDuration: 0,
        stunDuration: 0,
        blindDuration: 0,
        weakDuration: 0,
        stinkDuration: 0,
        pullToOwner: true,
        grappleOwner: false,
        hitIds: new Set(),
        life: 0.95,
      });
      break;
    }

    case 'frost_slide': {
      // Fuzzy: Belly Slide + Icy Trail (Primal)
      fighter.dashTimer = 0.38;
      fighter.dashType = 'snow';
      fighter.dashVx = dirX * 860;
      fighter.dashVy = dirY * 860;
      fighter.dashHitIds.clear();
      fighter.speedBoostTimer = 2.0;
      fighter.speedBoostAmount = 0.25;
      break;
    }

    case 'vampire_flight': {
      // Henry: Vampire Flight over obstacles + life drain (Primal Crimson Feast extends range & drain)
      const maxFlightRange = primal ? c.abilityRange * 1.25 : c.abilityRange;
      const flyDist = Math.min(maxFlightRange, Math.max(130, distToAim));
      const dest = resolveCircleMovement(
        { x: fighter.x + dirX * flyDist, y: fighter.y + dirY * flyDist },
        fighter.radius,
        sim.map
      );
      fighter.airborneType = 'swoop';
      fighter.airborneDuration = 0.45;
      fighter.airborneTimer = 0.45;
      fighter.airborneStartX = fighter.x;
      fighter.airborneStartY = fighter.y;
      fighter.airborneEndX = dest.x;
      fighter.airborneEndY = dest.y;
      fighter.dashHitIds.clear();
      for (const other of sim.fighters) {
        if (!other.alive || other.id === fighter.id || other.ownerId === fighter.id) continue;
        if (fighter.teamId !== undefined && other.teamId === fighter.teamId) continue;
        if (Math.hypot(other.x - fighter.x, other.y - fighter.y) <= 520) {
          other.revealedTimer = Math.max(other.revealedTimer, 2.5);
          other.forestRevealTimer = Math.max(other.forestRevealTimer, 2.5);
        }
      }
      break;
    }

    case 'poison_pounce': {
      // Iris: Pounce & Pitch venomous lunge + Neurotoxin (Primal)
      fighter.dashTimer = 0.27;
      fighter.dashType = 'bite';
      fighter.dashVx = dirX * 950;
      fighter.dashVy = dirY * 950;
      fighter.dashHitIds.clear();
      break;
    }

    case 'alpha_howl': {
      // Jack: Dinner Time Howl buffs Jack & allies + Alpha Howl Fear (Primal)
      const range = c.abilityRange;
      spawnEffect(sim.effects, 'roar', fighter.x, fighter.y, range, 0.45, '#94A3B8');
      fighter.frenzyTimer = Math.max(fighter.frenzyTimer, 4.2);
      fighter.speedBoostTimer = Math.max(fighter.speedBoostTimer, 4.2);
      fighter.speedBoostAmount = Math.max(fighter.speedBoostAmount, 0.25);
      for (const other of sim.fighters) {
        if (!other.alive || other.id === fighter.id) continue;
        if (other.ownerId === fighter.id) {
          other.frenzyTimer = Math.max(other.frenzyTimer, 4.0);
          other.speedBoostTimer = Math.max(other.speedBoostTimer, 4.0);
          other.speedBoostAmount = Math.max(other.speedBoostAmount, 0.22);
          continue;
        }
        if (primal && Math.hypot(other.x - fighter.x, other.y - fighter.y) <= range) {
          sim.applyDamage(other, 150, fighter, c.primalName, false, false, false, true);
          other.fearTimer = Math.max(other.fearTimer, 1.4);
          other.fearSourceX = fighter.x;
          other.fearSourceY = fighter.y;
        }
      }
      break;
    }

    case 'brisk_whiskers': {
      // Jade: Brisk Whiskers speed + rapid attacks
      fighter.whiskerTimer = 4.2;
      fighter.whiskerStacks = Math.min(5, fighter.whiskerStacks + 2);
      spawnEffect(sim.effects, 'slash', fighter.x, fighter.y, 58, 0.25, '#FB923C', { angle: fighter.angle });
      break;
    }

    case 'acrobatic_bounce': {
      // Joy: Acrobatic bounce + Stink (+ Life of the Party heal on kill)
      const bounceDist = Math.min(c.abilityRange, Math.max(110, distToAim));
      const dest = resolveCircleMovement(
        { x: fighter.x + dirX * bounceDist, y: fighter.y + dirY * bounceDist },
        fighter.radius,
        sim.map
      );
      fighter.airborneType = 'bounce';
      fighter.airborneDuration = 0.42;
      fighter.airborneTimer = 0.42;
      fighter.airborneStartX = fighter.x;
      fighter.airborneStartY = fighter.y;
      fighter.airborneEndX = dest.x;
      fighter.airborneEndY = dest.y;
      break;
    }

    case 'camouflage': {
      // Larry: Camouflage invisibility
      fighter.stealthTimer = 4.5;
      fighter.revealedTimer = 0;
      spawnEffect(sim.effects, 'smoke', fighter.x, fighter.y, 44, 0.35, '#10B981');
      spawnFloatingText(sim.floatingTexts, fighter.x, fighter.y, 'CAMOUFLAGE', '#34D399', 1.0);
      break;
    }

    case 'snow_charge': {
      // Lennon: Snow Charge + Heavy Charge path damage (Primal)
      fighter.dashTimer = 0.36;
      fighter.dashType = 'snow';
      fighter.dashVx = dirX * 840;
      fighter.dashVy = dirY * 840;
      fighter.dashHitIds.clear();
      break;
    }

    case 'heal_eggs': {
      // Lizzy: Eggs that heal self/allies or damage enemies (+ Thick Yolk speed/slow in Primal)
      for (let i = 0; i < 2; i++) {
        const a = fighter.angle + (i === 0 ? -0.35 : 0.35);
        const pos = resolveCircleMovement(
          { x: fighter.x + Math.cos(a) * 58, y: fighter.y + Math.sin(a) * 58 },
          16,
          sim.map
        );
        sim.hazards.push({
          id: `egg_${abSeq++}`,
          ownerId: fighter.id,
          type: 'egg',
          x: pos.x,
          y: pos.y,
          radius: 30,
          damage: 210,
          heal: 240,
          life: 16,
          maxLife: 16,
          tickTimer: 0,
          armedTimer: 0.4,
          color: '#F472B6',
        });
      }
      break;
    }

    case 'rat_swarm': {
      // Louie: Tooth and Claws rat surge (up to 3 independent mice) + shield
      sim.grantShield(fighter, 220);
      const existingRats = sim.fighters.filter(
        (m) => m.alive && m.ownerId === fighter.id && m.minionKind === 'rat'
      ).length;
      const toSpawn = Math.max(0, Math.min(2, 3 - existingRats));
      for (let i = 0; i < toSpawn; i++) {
        const pos = resolveCircleMovement(
          { x: fighter.x + (i === 0 ? -42 : 42), y: fighter.y + 32 },
          14,
          sim.map
        );
        sim.spawnMinion(fighter, 'rat', pos.x, pos.y);
      }
      for (const m of sim.fighters) {
        if (m.alive && m.ownerId === fighter.id && m.minionKind === 'rat') {
          m.frenzyTimer = 4.5;
          m.speedBoostTimer = 4.0;
          m.speedBoostAmount = 0.25;
        }
      }
      break;
    }

    case 'steal_strike': {
      // Max: Finders Keepers dash steal + Master Bandit (Primal)
      fighter.dashTimer = 0.24;
      fighter.dashType = 'canny';
      fighter.dashVx = dirX * 940;
      fighter.dashVy = dirY * 940;
      fighter.dashHitIds.clear();
      break;
    }

    case 'sky_stretch': {
      // Milo: Emergency Stretch invulnerability
      fighter.invulnTimer = 1.65;
      spawnEffect(sim.effects, 'ring', fighter.x, fighter.y, 64, 0.35, '#FB7185');
      spawnFloatingText(sim.floatingTexts, fighter.x, fighter.y, 'STRETCH DODGE!', '#FDA4AF', 1.0);
      break;
    }

    case 'double_jump':
    case 'hyper_hop': {
      // Molly Double Jump / Skippy Hop Hop Hop + Don't follow me! (Primal)
      const hopDist = Math.min(c.abilityRange, Math.max(120, distToAim));
      const dest = resolveCircleMovement(
        { x: fighter.x + dirX * hopDist, y: fighter.y + dirY * hopDist },
        fighter.radius,
        sim.map
      );
      if (c.abilityType === 'hyper_hop' && primal) {
        for (const other of sim.fighters) {
          if (!other.alive || other.id === fighter.id || other.ownerId === fighter.id) continue;
          if (Math.hypot(other.x - fighter.x, other.y - fighter.y) <= 135) {
            other.slowAmount = Math.max(other.slowAmount, 0.4);
            other.slowTimer = Math.max(other.slowTimer, 1.6);
          }
        }
        spawnEffect(sim.effects, 'ring', fighter.x, fighter.y, 130, 0.28, '#F472B6');
      }
      fighter.airborneType = 'hop';
      fighter.airborneDuration = 0.3;
      fighter.airborneTimer = 0.3;
      fighter.airborneStartX = fighter.x;
      fighter.airborneStartY = fighter.y;
      fighter.airborneEndX = dest.x;
      fighter.airborneEndY = dest.y;
      break;
    }

    case 'venom_vise': {
      // Nico: Venomous Vise
      fighter.dashTimer = 0.27;
      fighter.dashType = 'bite';
      fighter.dashVx = dirX * 940;
      fighter.dashVy = dirY * 940;
      fighter.dashHitIds.clear();
      break;
    }

    case 'burrow_swim': {
      // Nina: Underground Swimming + Treasure Hunting passive vigor + Seismic Expert (Primal)
      const burrowDist = Math.min(c.abilityRange, Math.max(120, distToAim));
      const dest = resolveCircleMovement(
        { x: fighter.x + dirX * burrowDist, y: fighter.y + dirY * burrowDist },
        fighter.radius,
        sim.map
      );
      sim.healFighter(fighter, 140);
      fighter.airborneType = 'burrow';
      fighter.airborneDuration = 0.58;
      fighter.airborneTimer = 0.58;
      fighter.airborneStartX = fighter.x;
      fighter.airborneStartY = fighter.y;
      fighter.airborneEndX = dest.x;
      fighter.airborneEndY = dest.y;
      spawnEffect(sim.effects, 'dust', fighter.x, fighter.y, 44, 0.35, '#78716C');
      break;
    }

    case 'fox_dash': {
      // Nix: Dash + Knockback Dash (Primal)
      fighter.dashTimer = 0.24;
      fighter.dashType = 'dash';
      fighter.dashVx = dirX * 1020;
      fighter.dashVy = dirY * 1020;
      fighter.dashHitIds.clear();
      break;
    }

    case 'eat_grass': {
      // Ollie: Eat Grass heal + Slow Digestion (Primal)
      const healAmt = isPointInBush(fighter.x, fighter.y, sim.map) ? 440 : 300;
      sim.healFighter(fighter, healAmt);
      if (primal) {
        fighter.songTimer = Math.max(fighter.songTimer, 4.0);
        fighter.songMode = 0; // HoT regen mode
        fighter.frenzyTimer = Math.max(fighter.frenzyTimer, 2.0);
      }
      spawnEffect(sim.effects, 'ring', fighter.x, fighter.y, 75, 0.38, '#4ADE80');
      spawnFloatingText(sim.floatingTexts, fighter.x, fighter.y, `+${healAmt} HP`, '#4ADE80', 1.1);
      break;
    }

    case 'blinding_spit': {
      // Paco: Blinding Spit + Spit'n'Tears Weak (Primal)
      sim.projectiles.push({
        id: `spit_${abSeq++}`,
        ownerId: fighter.id,
        x: fighter.x + dirX * 26,
        y: fighter.y + dirY * 26,
        startX: fighter.x,
        startY: fighter.y,
        vx: dirX * 900,
        vy: dirY * 900,
        radius: 10,
        damage: 215,
        range: c.abilityRange,
        traveled: 0,
        weaponId: 'bow',
        pattern: 'spit',
        color: '#F8FAFC',
        trailColor: '#CBD5E1',
        splashRadius: 0,
        knockback: 110,
        slowFactor: 0,
        slowDuration: 0,
        poisonDps: 0,
        poisonDuration: 0,
        stunDuration: 0,
        blindDuration: 2.5,
        weakDuration: primal ? 3.0 : 0,
        stinkDuration: 0,
        pullToOwner: false,
        grappleOwner: false,
        hitIds: new Set(),
        life: 0.9,
      });
      break;
    }

    case 'tag_kick': {
      // Paolo: Tag, you're IT! kick + sprint + Stunning Kickstarter (Primal)
      const range = primal ? c.abilityRange * 0.8 : c.abilityRange * 0.62;
      spawnEffect(sim.effects, 'slash', fighter.x, fighter.y, range * 0.55, 0.25, '#F8FAFC', { angle: fighter.angle });
      for (const other of sim.fighters) {
        if (!other.alive || other.id === fighter.id || other.ownerId === fighter.id) continue;
        const d = Math.hypot(other.x - fighter.x, other.y - fighter.y);
        if (d <= range) {
          sim.applyDamage(other, 235, fighter, primal ? c.primalName : c.activeName, false, false, false, true);
          if (primal) {
            other.stunTimer = Math.max(other.stunTimer, 0.85);
          }
          sim.applyKnockback(
            other,
            ((other.x - fighter.x) / (d || 1)) * 450,
            ((other.y - fighter.y) / (d || 1)) * 450
          );
        }
      }
      fighter.speedBoostTimer = Math.max(fighter.speedBoostTimer, 2.4);
      fighter.speedBoostAmount = Math.max(fighter.speedBoostAmount, 0.38);
      break;
    }

    case 'high_ground': {
      // Pepper: High Ground extended range + vision (reveals hidden enemies across canopy & bushes)
      fighter.highGroundTimer = 4.2;
      spawnEffect(sim.effects, 'ring', fighter.x, fighter.y, 120, 0.38, '#FBBF24');
      spawnFloatingText(sim.floatingTexts, fighter.x, fighter.y, 'HIGH GROUND', '#FDE047', 1.05);
      for (const other of sim.fighters) {
        if (!other.alive || other.id === fighter.id || other.ownerId === fighter.id) continue;
        if (fighter.teamId !== undefined && other.teamId === fighter.teamId) continue;
        if (Math.hypot(other.x - fighter.x, other.y - fighter.y) <= 950) {
          other.revealedTimer = Math.max(other.revealedTimer, 4.2);
          other.forestRevealTimer = Math.max(other.forestRevealTimer, 4.2);
        }
      }
      break;
    }

    case 'canny_dash': {
      // Phil: Canny Collector dash + teammate support + Coup de Grace execute (Primal)
      for (const ally of sim.fighters) {
        if (!ally.alive || ally.id === fighter.id) continue;
        if (ally.ownerId === fighter.id && Math.hypot(ally.x - fighter.x, ally.y - fighter.y) <= 240) {
          sim.healFighter(ally, 140);
        }
      }
      fighter.dashTimer = 0.28;
      fighter.dashType = 'canny';
      fighter.dashVx = dirX * 940;
      fighter.dashVy = dirY * 940;
      fighter.dashHitIds.clear();
      break;
    }

    case 'scary_crow': {
      // Poe: Scary Crow + Nightmare Ambush 3 quill traps (Primal)
      const pos = resolveCircleMovement(
        { x: fighter.x + dirX * 70, y: fighter.y + dirY * 70 },
        20,
        sim.map
      );
      sim.hazards.push({
        id: `crow_${abSeq++}`,
        ownerId: fighter.id,
        type: 'scarecrow',
        x: pos.x,
        y: pos.y,
        radius: 175,
        damage: 90,
        hp: 420,
        maxHp: 420,
        life: 11,
        maxLife: 11,
        tickTimer: 0,
        color: '#818CF8',
      });
      for (const other of sim.fighters) {
        if (!other.alive || other.id === fighter.id || other.ownerId === fighter.id) continue;
        if (fighter.teamId !== undefined && other.teamId === fighter.teamId) continue;
        if (Math.hypot(other.x - pos.x, other.y - pos.y) <= 520) {
          other.revealedTimer = Math.max(other.revealedTimer, 3.0);
          other.forestRevealTimer = Math.max(other.forestRevealTimer, 3.0);
        }
      }
      if (primal) {
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2 + fighter.angle;
          sim.hazards.push({
            id: `quill_${abSeq++}`,
            ownerId: fighter.id,
            type: 'quill',
            x: pos.x + Math.cos(a) * 54,
            y: pos.y + Math.sin(a) * 54,
            radius: 30,
            damage: 170,
            life: 11,
            maxLife: 11,
            tickTimer: 0,
            armedTimer: 0.35,
            color: '#6366F1',
          });
        }
      }
      break;
    }

    case 'bomb_dive': {
      // Quinn: Bomb Dive belly flop (+ Chilling stun in Primal)
      const diveDist = Math.min(c.abilityRange, Math.max(85, distToAim));
      const dest = resolveCircleMovement(
        { x: fighter.x + dirX * diveDist, y: fighter.y + dirY * diveDist },
        fighter.radius,
        sim.map
      );
      fighter.airborneType = 'smash';
      fighter.airborneDuration = 0.44;
      fighter.airborneTimer = 0.44;
      fighter.airborneStartX = fighter.x;
      fighter.airborneStartY = fighter.y;
      fighter.airborneEndX = dest.x;
      fighter.airborneEndY = dest.y;
      break;
    }

    case 'mesmerize': {
      // Ravi: Mesmerize aim disruption + Face my good side projectile reflection (Primal)
      const range = c.abilityRange;
      if (primal) {
        fighter.invulnTimer = Math.max(fighter.invulnTimer, 2.0);
      }
      spawnEffect(sim.effects, 'ring', fighter.x, fighter.y, range, 0.45, '#14B8A6');
      for (const other of sim.fighters) {
        if (!other.alive || other.id === fighter.id || other.ownerId === fighter.id) continue;
        if (Math.hypot(other.x - fighter.x, other.y - fighter.y) <= range) {
          sim.applyDamage(other, 175, fighter, c.activeName, false, false, false, true);
          other.weakTimer = Math.max(other.weakTimer, 2.5);
          other.blindTimer = Math.max(other.blindTimer, 1.6);
        }
      }
      break;
    }

    case 'poison_pound': {
      // Rocky: Poison Pound + Amped Anger bonus per hit enemy (Primal)
      const range = c.abilityRange;
      spawnEffect(sim.effects, 'poison', fighter.x, fighter.y, range, 0.45, '#22C55E');
      let hits = 0;
      for (const other of sim.fighters) {
        if (!other.alive || other.id === fighter.id || other.ownerId === fighter.id) continue;
        if (Math.hypot(other.x - fighter.x, other.y - fighter.y) <= range) hits += 1;
      }
      const bonus = primal ? 1 + hits * 0.18 : 1;
      for (const other of sim.fighters) {
        if (!other.alive || other.id === fighter.id || other.ownerId === fighter.id) continue;
        if (Math.hypot(other.x - fighter.x, other.y - fighter.y) <= range) {
          sim.applyDamage(other, 230 * bonus, fighter, primal ? c.primalName : c.activeName, false, false, false, true);
          other.poisonDps = Math.max(other.poisonDps, 28);
          other.poisonTimer = Math.max(other.poisonTimer, 3.0);
          other.poisonAttackerId = fighter.id;
        }
      }
      sim.hazards.push({
        id: `pois_${abSeq++}`,
        ownerId: fighter.id,
        type: 'poison',
        x: fighter.x,
        y: fighter.y,
        radius: range * 0.78,
        damage: 42,
        life: 4.0,
        maxLife: 4.0,
        tickTimer: 0,
        color: '#22C55E',
      });
      break;
    }

    case 'tongue_kiss': {
      // Romeo: Just A Little Kiss tongue grapple
      sim.projectiles.push({
        id: `tongue_${abSeq++}`,
        ownerId: fighter.id,
        x: fighter.x + dirX * 26,
        y: fighter.y + dirY * 26,
        startX: fighter.x,
        startY: fighter.y,
        vx: dirX * 1050,
        vy: dirY * 1050,
        radius: 12,
        damage: 210,
        range: c.abilityRange,
        traveled: 0,
        weaponId: 'spear',
        pattern: 'hook',
        color: '#F472B6',
        trailColor: '#FBCFE8',
        splashRadius: 0,
        knockback: 0,
        slowFactor: 0,
        slowDuration: 0,
        poisonDps: 24,
        poisonDuration: 2.5,
        stunDuration: 1.0,
        blindDuration: 0,
        weakDuration: 0,
        stinkDuration: 0,
        pullToOwner: false,
        grappleOwner: true,
        hitIds: new Set(),
        life: 0.6,
      });
      break;
    }

    case 'horn_erang': {
      // Rubie: Horn-erang + Double Horn-erangs (Primal)
      const offsets = primal ? [-0.22, 0.22] : [0];
      for (const offset of offsets) {
        const a = fighter.angle + offset;
        sim.projectiles.push({
          id: `boom_${abSeq++}`,
          ownerId: fighter.id,
          x: fighter.x + Math.cos(a) * 26,
          y: fighter.y + Math.sin(a) * 26,
          startX: fighter.x,
          startY: fighter.y,
          vx: Math.cos(a) * 700,
          vy: Math.sin(a) * 700,
          radius: 14,
          damage: 165,
          range: c.abilityRange,
          traveled: 0,
          weaponId: 'spear',
          pattern: 'boomerang',
          color: '#D97706',
          trailColor: '#FDE047',
          splashRadius: 0,
          knockback: 50,
          slowFactor: 0.35,
          slowDuration: 1.8,
          poisonDps: 0,
          poisonDuration: 0,
          stunDuration: 0,
          blindDuration: 0,
          weakDuration: 0,
          stinkDuration: 0,
          pullToOwner: false,
          grappleOwner: false,
          hitIds: new Set(),
          life: 2.2,
        });
      }
      break;
    }

    case 'iron_shell': {
      // Shelly: Shell invulnerability + Reflexive Shell reflect (Primal)
      fighter.shellTimer = 3.8;
      fighter.invulnTimer = Math.max(fighter.invulnTimer, 3.8);
      spawnEffect(sim.effects, 'ring', fighter.x, fighter.y, 70, 0.35, '#10B981');
      spawnFloatingText(
        sim.floatingTexts,
        fighter.x,
        fighter.y,
        primal ? 'REFLEX SHELL' : 'IRON SHELL',
        '#34D399',
        1.05
      );
      break;
    }

    case 'arm_recall': {
      // Stella: Recall starfish arms to heal + Overheal Shield (Primal)
      let recalled = 0;
      for (const f of sim.fighters) {
        if (f.alive && f.ownerId === fighter.id && f.minionKind === 'star') {
          f.alive = false;
          recalled += 1;
          spawnEffect(sim.effects, 'ring', f.x, f.y, 38, 0.25, '#F97316');
        }
      }
      const healAmount = 190 + recalled * 170;
      sim.healFighter(fighter, healAmount, primal);
      spawnEffect(sim.effects, 'ring', fighter.x, fighter.y, 90, 0.35, '#FB923C');
      break;
    }

    case 'rude_swoop': {
      // Steve: Rude Swoop + Brash Landing (Primal)
      const diveDist = Math.min(c.abilityRange, Math.max(120, distToAim));
      const dest = resolveCircleMovement(
        { x: fighter.x + dirX * diveDist, y: fighter.y + dirY * diveDist },
        fighter.radius,
        sim.map
      );
      fighter.airborneType = 'swoop';
      fighter.airborneDuration = 0.58;
      fighter.airborneTimer = 0.58;
      fighter.airborneStartX = fighter.x;
      fighter.airborneStartY = fighter.y;
      fighter.airborneEndX = dest.x;
      fighter.airborneEndY = dest.y;
      break;
    }

    case 'honey_turret': {
      // Suzy: Honeycombat bee hive turret + autonomous bees
      const pos = resolveCircleMovement(
        { x: fighter.x + dirX * 66, y: fighter.y + dirY * 66 },
        20,
        sim.map
      );
      sim.hazards.push({
        id: `hive_${abSeq++}`,
        ownerId: fighter.id,
        type: 'hive',
        x: pos.x,
        y: pos.y,
        radius: 210,
        damage: 78,
        hp: 460,
        maxHp: 460,
        life: 14,
        maxLife: 14,
        tickTimer: 0,
        beeCooldown: 0.4,
        color: '#FACC15',
      });
      spawnEffect(sim.effects, 'ring', pos.x, pos.y, 70, 0.32, '#FACC15');
      break;
    }

    case 'gigi_rhythm': {
      // Tony: Compelling Rhythm dashes live Gigi outward, strikes foes, heals Tony + Speed Flow trail (Primal)
      sim.healFighter(fighter, 220);
      fighter.speedBoostTimer = Math.max(fighter.speedBoostTimer, 3.2);
      fighter.speedBoostAmount = Math.max(fighter.speedBoostAmount, 0.28);
      const gigi = sim.fighters.find(
        (m) => m.alive && m.ownerId === fighter.id && m.minionKind === 'gigi'
      );
      const originX = gigi ? gigi.x : fighter.x;
      const originY = gigi ? gigi.y : fighter.y;
      const dashTarget = resolveCircleMovement(
        { x: originX + dirX * 145, y: originY + dirY * 145 },
        14,
        sim.map
      );
      if (gigi) {
        gigi.x = dashTarget.x;
        gigi.y = dashTarget.y;
        gigi.frenzyTimer = Math.max(gigi.frenzyTimer, 3.5);
        spawnEffect(sim.effects, 'ring', gigi.x, gigi.y, 130, 0.35, '#C084FC');
      }
      if (primal) {
        sim.hazards.push({
          id: `music_${abSeq++}`,
          ownerId: fighter.id,
          type: 'music',
          x: (originX + dashTarget.x) * 0.5,
          y: (originY + dashTarget.y) * 0.5,
          radius: 90,
          damage: 0,
          life: 4.5,
          maxLife: 4.5,
          tickTimer: 0,
          color: '#A78BFA',
        });
      }
      for (const other of sim.fighters) {
        if (!other.alive || other.id === fighter.id || other.ownerId === fighter.id) continue;
        if (
          Math.hypot(other.x - dashTarget.x, other.y - dashTarget.y) <= c.abilityRange * 0.65 ||
          Math.hypot(other.x - fighter.x, other.y - fighter.y) <= c.abilityRange * 0.55
        ) {
          sim.applyDamage(other, 185, fighter, c.activeName, false, false, false, true);
        }
      }
      spawnEffect(sim.effects, 'ring', fighter.x, fighter.y, 155, 0.35, '#A78BFA');
      break;
    }

    case 'snowballs': {
      // Ursula: Ice Creamed + Brain Freeze snowball (Primal: heavier slow + CD delay)
      sim.projectiles.push({
        id: `snow_${abSeq++}`,
        ownerId: fighter.id,
        x: fighter.x + dirX * 28,
        y: fighter.y + dirY * 28,
        startX: fighter.x,
        startY: fighter.y,
        vx: dirX * 820,
        vy: dirY * 820,
        radius: 12,
        damage: 195,
        range: c.abilityRange,
        traveled: 0,
        weaponId: 'bomb',
        pattern: 'snowball',
        color: '#E0F2FE',
        trailColor: '#38BDF8',
        splashRadius: 0,
        knockback: 90,
        slowFactor: primal ? 0.45 : 0.25,
        slowDuration: primal ? 2.6 : 1.8,
        poisonDps: 0,
        poisonDuration: 0,
        stunDuration: 0,
        blindDuration: 0,
        weakDuration: 0,
        stinkDuration: 0,
        pullToOwner: false,
        grappleOwner: false,
        hitIds: new Set(),
        life: 0.9,
      });
      break;
    }

    case 'fortissimo': {
      // Wanda: Fortissimo team/ally shield + damage + Crescendo shield strip (Primal)
      const range = c.abilityRange;
      spawnEffect(sim.effects, 'roar', fighter.x, fighter.y, range, 0.45, '#38BDF8');
      let bonusShield = 420;
      for (const other of sim.fighters) {
        if (!other.alive || other.id === fighter.id) continue;
        if (other.ownerId === fighter.id) {
          if (Math.hypot(other.x - fighter.x, other.y - fighter.y) <= range) {
            sim.grantShield(other, 220);
          }
          continue;
        }
        if (Math.hypot(other.x - fighter.x, other.y - fighter.y) <= range) {
          if (primal && other.shield > 0) {
            bonusShield += Math.min(200, other.shield * 0.5);
            other.shield = 0;
            spawnEffect(sim.effects, 'shield_break', other.x, other.y, other.radius + 20, 0.3, '#38BDF8');
          }
          sim.applyDamage(other, 200, fighter, primal ? c.primalName : c.activeName, false, false, false, true);
        }
      }
      sim.grantShield(fighter, bonusShield);
      break;
    }

    case 'performer_songs': {
      // Yara: 3 selectable songs (0=Healing, 1=Speed, 2=Damage) + Show Stopper all 3 simultaneously (Primal)
      fighter.songMode = (fighter.songMode + 1) % 3;
      fighter.songTimer = 4.8;
      if (primal) {
        sim.healFighter(fighter, 220);
        fighter.frenzyTimer = Math.max(fighter.frenzyTimer, 4.5);
        fighter.speedBoostTimer = Math.max(fighter.speedBoostTimer, 4.5);
        fighter.speedBoostAmount = Math.max(fighter.speedBoostAmount, 0.28);
        spawnFloatingText(sim.floatingTexts, fighter.x, fighter.y, 'SHOW STOPPER!', '#FACC15', 1.15);
      } else if (fighter.songMode === 0) {
        sim.healFighter(fighter, 240);
        spawnFloatingText(sim.floatingTexts, fighter.x, fighter.y, 'HEALING SONG', '#34D399', 1.05);
      } else if (fighter.songMode === 1) {
        fighter.speedBoostTimer = Math.max(fighter.speedBoostTimer, 4.8);
        fighter.speedBoostAmount = Math.max(fighter.speedBoostAmount, 0.32);
        spawnFloatingText(sim.floatingTexts, fighter.x, fighter.y, 'SPEED SONG', '#38BDF8', 1.05);
      } else {
        fighter.frenzyTimer = Math.max(fighter.frenzyTimer, 4.8);
        spawnFloatingText(sim.floatingTexts, fighter.x, fighter.y, 'POWER SONG', '#FB7185', 1.05);
      }
      spawnEffect(sim.effects, 'ring', fighter.x, fighter.y, c.abilityRange, 0.45, '#38BDF8');
      if (sim.particles) {
        const noteColor = primal ? '#FACC15' : fighter.songMode === 0 ? '#34D399' : fighter.songMode === 1 ? '#38BDF8' : '#FB7185';
        spawnParticleBurst(sim.particles, fighter.x, fighter.y, 7, noteColor, {
          minSpeed: 40,
          maxSpeed: 110,
          minSize: 6,
          maxSize: 9,
          life: 0.65,
          shape: 'note',
          label: '♫',
        });
      }
      break;
    }

    case 'horn_charge': {
      // Zac: Forthright Charge
      fighter.dashTimer = 0.36;
      fighter.dashType = 'horn';
      fighter.dashVx = dirX * 930;
      fighter.dashVy = dirY * 930;
      fighter.dashHitIds.clear();
      break;
    }
  }

  return true;
}

export function updateFighterAbilityStates(
  fighter: Fighter,
  dt: number,
  sim: AbilitySimAPI
): void {
  const c = fighter.charDef;
  const primal = isFighterPrimalActive(fighter);

  // Passive continuous behaviors
  fighter.outOfCombatTimer += dt;
  fighter.auraPassiveTimer -= dt;
  fighter.clawPassiveTimer -= dt;
  fighter.minionSpawnTimer -= dt;
  fighter.pacoAvoidTimer += dt;

  // Generic out-of-combat shield regen if character has shieldRegenRate (excluding Zac's custom threshold check below)
  if (
    !fighter.isMinion &&
    c.id !== 'zac' &&
    c.id !== 'dillo' &&
    (c.shieldRegenRate ?? 0) > 0 &&
    fighter.outOfCombatTimer > 3.5 &&
    fighter.shield < fighter.maxShield
  ) {
    sim.grantShield(fighter, (c.shieldRegenRate ?? 0) * dt);
  }

  // Dillo: Shell Recharge while moving
  if (c.id === 'dillo' && Math.hypot(fighter.vx, fighter.vy) > 40) {
    sim.grantShield(fighter, 48 * dt);
  }

  // Zac: Armored Skin out of combat shield regen
  if (c.id === 'zac' && fighter.outOfCombatTimer > 3.5 && fighter.shield < 350) {
    sim.grantShield(fighter, 95 * dt);
  }

  // Lizzy: Out of combat Regeneration
  if (c.id === 'lizzy' && fighter.outOfCombatTimer > 3.0) {
    sim.healFighter(fighter, 75 * dt);
  }

  // Quinn: Submersed Spa (heal in water or when standing still)
  if (c.id === 'quinn' && (fighter.inWater || Math.hypot(fighter.vx, fighter.vy) < 12)) {
    sim.healFighter(fighter, (fighter.inWater ? 140 : 70) * dt);
  }

  // Frank: Liquid Refreshments (water absorption + heal)
  if (c.id === 'frank') {
    if (fighter.inWater) {
      fighter.waterCharge = Math.min(1, fighter.waterCharge + dt * 0.9);
      sim.healFighter(fighter, 105 * dt);
      if (sim.particles && Math.random() < dt * 10) {
        const ang = Math.random() * Math.PI * 2;
        const dist = fighter.radius + 24;
        spawnParticle(sim.particles, {
          x: fighter.x + Math.cos(ang) * dist,
          y: fighter.y + Math.sin(ang) * dist,
          vx: -Math.cos(ang) * 75,
          vy: -Math.sin(ang) * 75,
          size: 4.5,
          endSize: 1.5,
          color: '#38BDF8',
          alpha: 0.88,
          life: 0.34,
          maxLife: 0.34,
          shape: 'circle',
        });
      }
    } else if (fighter.waterCharge > 0) {
      fighter.waterCharge = Math.max(0, fighter.waterCharge - dt * 0.14);
    }
  }

  // Rocky: Rampant Rage Berserk regeneration while frenzied + ember trail
  if (c.id === 'rocky' && fighter.frenzyTimer > 0) {
    sim.healFighter(fighter, 40 * dt);
    if (sim.particles && Math.random() < dt * 11) {
      spawnParticle(sim.particles, {
        x: fighter.x + (Math.random() - 0.5) * fighter.radius * 1.4,
        y: fighter.y + (Math.random() - 0.5) * fighter.radius * 1.4,
        vx: (Math.random() - 0.5) * 30,
        vy: -55 - Math.random() * 40,
        size: 4.5,
        endSize: 1,
        color: Math.random() < 0.5 ? '#EF4444' : '#FACC15',
        alpha: 0.9,
        life: 0.38,
        maxLife: 0.38,
        shape: 'spark',
      });
    }
  }

  // Yara: Continuous floating musical notes while singing
  if (c.id === 'yara' && fighter.songTimer > 0 && sim.particles && Math.random() < dt * 5.5) {
    const noteCol = primal ? '#FACC15' : fighter.songMode === 0 ? '#34D399' : fighter.songMode === 1 ? '#38BDF8' : '#FB7185';
    spawnParticle(sim.particles, {
      x: fighter.x + (Math.random() - 0.5) * fighter.radius * 1.8,
      y: fighter.y - 6,
      vx: (Math.random() - 0.5) * 36,
      vy: -44 - Math.random() * 25,
      size: 7.5,
      endSize: 7.5,
      color: noteCol,
      alpha: 0.95,
      life: 0.65,
      maxLife: 0.65,
      shape: 'note',
      label: Math.random() < 0.5 ? '♪' : '♫',
    });
  }

  // Buddy: Wind slipstream sparkles while gliding in flight mode
  if (c.id === 'buddy' && fighter.flightMode && sim.particles && Math.hypot(fighter.vx, fighter.vy) > 40 && Math.random() < dt * 10) {
    spawnParticle(sim.particles, {
      x: fighter.x - Math.cos(fighter.angle) * (fighter.radius * 0.8),
      y: fighter.y - Math.sin(fighter.angle) * (fighter.radius * 0.8),
      vx: -fighter.vx * 0.25,
      vy: -fighter.vy * 0.25,
      size: 3.5,
      endSize: 0.8,
      color: '#BAE6FD',
      alpha: 0.72,
      life: 0.26,
      maxLife: 0.26,
      shape: 'spark',
    });
  }

  // Jack: Pack Leader passive aura empowering nearby allies/minions
  if (c.id === 'jack' && fighter.auraPassiveTimer <= 0) {
    fighter.auraPassiveTimer = 1.2;
    for (const ally of sim.fighters) {
      if (ally.alive && ally.ownerId === fighter.id && Math.hypot(ally.x - fighter.x, ally.y - fighter.y) <= 260) {
        ally.frenzyTimer = Math.max(ally.frenzyTimer, 1.5);
      }
    }
  }

  // Yara: Encore passive extends song timer when nearby fighters exist
  if (c.id === 'yara' && fighter.songTimer > 0) {
    const hasNearby = sim.fighters.some(
      (o) => o.alive && o.id !== fighter.id && Math.hypot(o.x - fighter.x, o.y - fighter.y) <= 240
    );
    if (hasNearby) {
      fighter.songTimer = Math.min(5.5, fighter.songTimer + dt * 0.25);
    }
  }

  // Lennon: Thick Blubber shield below 50% HP
  if (c.id === 'lennon' && fighter.hp < fighter.maxHp * 0.5 && fighter.chargeRechargeTimer <= 0) {
    sim.grantShield(fighter, 350);
    fighter.chargeRechargeTimer = 14.0;
    spawnFloatingText(sim.floatingTexts, fighter.x, fighter.y, 'THICK BLUBBER!', '#BAE6FD', 1.0);
  }
  if (fighter.chargeRechargeTimer > 0) {
    fighter.chargeRechargeTimer -= dt;
  }

  // Louie: Rats! periodic rat minion spawn (up to 3 independent mice)
  if (c.id === 'louie' && fighter.minionSpawnTimer <= 0) {
    fighter.minionSpawnTimer = 6.0;
    const count = sim.fighters.filter(
      (f) => f.alive && f.ownerId === fighter.id && f.minionKind === 'rat'
    ).length;
    if (count < 3) {
      const pos = resolveCircleMovement({ x: fighter.x + 30, y: fighter.y + 30 }, 14, sim.map);
      sim.spawnMinion(fighter, 'rat', pos.x, pos.y);
    }
  }

  // Tony: Gigi Beak Beat passive periodic heal & peck
  if (c.id === 'tony' && fighter.auraPassiveTimer <= 0) {
    fighter.auraPassiveTimer = 1.6;
    sim.healFighter(fighter, 48);
    for (const other of sim.fighters) {
      if (!other.alive || other.id === fighter.id || other.ownerId === fighter.id) continue;
      if (Math.hypot(other.x - fighter.x, other.y - fighter.y) <= 170) {
        sim.applyDamage(other, 65, fighter, 'Beak Beat', false, false, false, true);
        break;
      }
    }
  }

  // Jade: Claw Away auto-slash close enemies (+ Longer Whiskers in Primal)
  if (c.id === 'jade' && fighter.clawPassiveTimer <= 0) {
    let hit = false;
    for (const other of sim.fighters) {
      if (!other.alive || other.id === fighter.id || other.ownerId === fighter.id) continue;
      if (Math.hypot(other.x - fighter.x, other.y - fighter.y) <= 95) {
        sim.applyDamage(other, 105, fighter, 'Claw Away', false, false, false, true);
        hit = true;
      }
    }
    if (hit) {
      fighter.clawPassiveTimer = 1.35;
      spawnEffect(sim.effects, 'slash', fighter.x, fighter.y, 55, 0.2, '#FB923C', { angle: fighter.angle });
      if (primal && fighter.whiskerTimer > 0) fighter.whiskerTimer += 1.0;
    }
  }

  // Romeo: Tragic Allure continuous close poison aura + Frank Rumbling Walk slow aura (Primal)
  if (
    (c.id === 'romeo' || (c.id === 'frank' && primal && fighter.hp > fighter.maxHp * 0.7)) &&
    fighter.auraPassiveTimer <= 0
  ) {
    fighter.auraPassiveTimer = 0.6;
    for (const other of sim.fighters) {
      if (!other.alive || other.id === fighter.id || other.ownerId === fighter.id) continue;
      if (Math.hypot(other.x - fighter.x, other.y - fighter.y) <= 130) {
        if (c.id === 'romeo') {
          other.poisonDps = Math.max(other.poisonDps, 24);
          other.poisonTimer = Math.max(other.poisonTimer, 1.4);
          other.poisonAttackerId = fighter.id;
        } else {
          other.slowAmount = Math.max(other.slowAmount, 0.28);
          other.slowTimer = Math.max(other.slowTimer, 0.9);
        }
      }
    }
  }

  // Dercy: Back off, Buddy auto close knockback
  if (c.id === 'dercy' && fighter.clawPassiveTimer <= 0) {
    for (const other of sim.fighters) {
      if (!other.alive || other.id === fighter.id || other.ownerId === fighter.id) continue;
      const d = Math.hypot(other.x - fighter.x, other.y - fighter.y);
      if (d <= 82) {
        fighter.clawPassiveTimer = 3.2;
        sim.applyKnockback(
          other,
          ((other.x - fighter.x) / (d || 1)) * 320,
          ((other.y - fighter.y) / (d || 1)) * 320
        );
        spawnEffect(sim.effects, 'ring', fighter.x, fighter.y, 85, 0.25, '#F59E0B');
        break;
      }
    }
  }

  // Dash movement updates
  if (fighter.dashTimer > 0) {
    fighter.dashTimer -= dt;
    const nextPos = resolveCircleMovement(
      { x: fighter.x + fighter.dashVx * dt, y: fighter.y + fighter.dashVy * dt },
      fighter.radius,
      sim.map
    );
    const blockedWall =
      Math.hypot(nextPos.x - (fighter.x + fighter.dashVx * dt), nextPos.y - (fighter.y + fighter.dashVy * dt)) > 6;
    fighter.x = nextPos.x;
    fighter.y = nextPos.y;

    // Dash trail particles (Nix fast dash afterimages, Buck charging dust, Frost snow trail)
    if (sim.particles && Math.random() < dt * 28) {
      if (fighter.dashType === 'dash') {
        spawnParticle(sim.particles, {
          x: fighter.x,
          y: fighter.y,
          vx: 0,
          vy: 0,
          size: fighter.radius * 0.86,
          endSize: fighter.radius * 0.5,
          color: c.primaryColor,
          alpha: 0.48,
          life: 0.22,
          maxLife: 0.22,
          shape: 'afterimage',
        });
      } else if (fighter.dashType === 'stampede' || fighter.dashType === 'horn' || fighter.dashType === 'roll') {
        spawnParticle(sim.particles, {
          x: fighter.x + (Math.random() - 0.5) * 14,
          y: fighter.y + (Math.random() - 0.5) * 14,
          vx: -fighter.dashVx * 0.12,
          vy: -fighter.dashVy * 0.12,
          size: 5.5,
          endSize: 1.5,
          color: '#D6D3D1',
          alpha: 0.72,
          life: 0.32,
          maxLife: 0.32,
          shape: 'circle',
        });
      }
    }

    // Fuzzy Icy Trail during Slide (Primal)
    if (c.id === 'fuzzy' && primal) {
      sim.hazards.push({
        id: `ice_${abSeq++}`,
        ownerId: fighter.id,
        type: 'ice',
        x: fighter.x,
        y: fighter.y,
        radius: 32,
        damage: 14,
        life: 3.0,
        maxLife: 3.0,
        tickTimer: 0,
        color: '#38BDF8',
      });
    }

    for (const other of sim.fighters) {
      if (
        !other.alive ||
        other.id === fighter.id ||
        other.ownerId === fighter.id ||
        fighter.dashHitIds.has(other.id)
      ) {
        continue;
      }
      if (other.airborneTimer > 0 && other.airborneType === 'swoop') continue;
      const d = Math.hypot(other.x - fighter.x, other.y - fighter.y);
      if (d <= fighter.radius + other.radius + 18) {
        fighter.dashHitIds.add(other.id);

        if (fighter.dashType === 'stampede') {
          sim.applyDamage(other, 230, fighter, c.activeName, false, false, false, true);
          const behind = resolveCircleMovement(
            { x: fighter.x - Math.cos(fighter.angle) * 78, y: fighter.y - Math.sin(fighter.angle) * 78 },
            other.radius,
            sim.map
          );
          other.x = behind.x;
          other.y = behind.y;
          other.stunTimer = Math.max(other.stunTimer, 0.55);
        } else if (fighter.dashType === 'roll') {
          const isPrimary = fighter.dashHitIds.size === 1;
          sim.applyDamage(
            other,
            isPrimary && primal ? 275 : 200,
            fighter,
            primal ? c.primalName : c.activeName,
            false,
            false,
            false,
            true
          );
          other.slowAmount = Math.max(other.slowAmount, 0.42);
          other.slowTimer = Math.max(other.slowTimer, 2.0);
          if (isPrimary && primal) other.stunTimer = Math.max(other.stunTimer, 0.9);
          sim.applyKnockback(other, (fighter.dashVx / 860) * 320, (fighter.dashVy / 860) * 320);
        } else if (fighter.dashType === 'bite') {
          if (c.id === 'elaine') {
            sim.applyDamage(other, 240, fighter, c.activeName, false, false, false, true);
            if (primal) {
              other.fearTimer = Math.max(other.fearTimer, 1.35);
              other.fearSourceX = fighter.x;
              other.fearSourceY = fighter.y;
            }
          } else if (c.id === 'finn') {
            sim.applyDamage(other, 265, fighter, c.activeName, false, false, false, true);
            sim.healFighter(fighter, 210);
          } else if (c.id === 'iris' || c.id === 'nico') {
            sim.applyDamage(other, 235, fighter, c.activeName, false, false, false, true);
            other.poisonDps = Math.max(other.poisonDps, 32);
            other.poisonTimer = Math.max(other.poisonTimer, 3.5);
            other.poisonAttackerId = fighter.id;
            if (c.id === 'iris' && primal) {
              other.slowAmount = Math.max(other.slowAmount, 0.3);
              other.slowTimer = Math.max(other.slowTimer, 2.0);
            }
            if (c.id === 'nico') {
              other.stinkTimer = Math.max(other.stinkTimer, 4.0);
              fighter.markedTargetId = other.id;
              fighter.markedTimer = 4.5;
            }
          } else {
            sim.applyDamage(other, 240, fighter, c.activeName, false, false, false, true);
            other.stunTimer = Math.max(other.stunTimer, 0.8);
          }
        } else if (fighter.dashType === 'canny') {
          if (c.id === 'phil') {
            if (primal && other.hp / other.maxHp <= 0.2) {
              sim.applyDamage(other, other.hp + 100, fighter, c.primalName, false, false, true, true);
            } else {
              sim.applyDamage(other, 220, fighter, c.activeName, false, false, false, true);
              sim.applyKnockback(other, (fighter.dashVx / 940) * 320, (fighter.dashVy / 940) * 320);
            }
          } else if (c.id === 'max') {
            sim.applyDamage(other, 210, fighter, c.activeName, false, false, false, true);
            const stolen = Math.min(180, other.shield);
            if (stolen > 0) {
              other.shield -= stolen;
              sim.grantShield(fighter, stolen);
            }
            if (primal) {
              sim.healFighter(fighter, 160);
              fighter.frenzyTimer = Math.max(fighter.frenzyTimer, 2.4);
            }
            other.weakTimer = Math.max(other.weakTimer, 2.2);
            other.antiHealTimer = Math.max(other.antiHealTimer, 2.6);
          }
        } else if (fighter.dashType === 'snow') {
          if (c.id === 'lennon' && !primal) {
            // Base Snow Charge saves damage for endpoint frost burst
            continue;
          }
          sim.applyDamage(
            other,
            c.id === 'lennon' ? 235 : 140,
            fighter,
            primal ? c.primalName : c.activeName,
            false,
            false,
            false,
            true
          );
          other.slowAmount = Math.max(other.slowAmount, 0.48);
          other.slowTimer = Math.max(other.slowTimer, 2.2);
          sim.applyKnockback(other, (fighter.dashVx / 840) * 340, (fighter.dashVy / 840) * 340);
        } else if (fighter.dashType === 'horn') {
          sim.applyDamage(other, blockedWall ? 330 : 240, fighter, c.activeName, false, false, false, true);
          other.stunTimer = Math.max(other.stunTimer, blockedWall ? 1.1 : 0.6);
          sim.applyKnockback(other, (fighter.dashVx / 930) * 440, (fighter.dashVy / 930) * 440);
        } else if (fighter.dashType === 'dash' && primal) {
          sim.applyDamage(other, 185, fighter, c.primalName, false, false, false, true);
          sim.applyKnockback(other, (fighter.dashVx / 1020) * 360, (fighter.dashVy / 1020) * 360);
        }
      }
    }

    if (fighter.dashTimer <= 0) {
      if (fighter.dashType === 'snow' && c.id === 'lennon') {
        spawnEffect(sim.effects, 'frost', fighter.x, fighter.y, 145, 0.35, '#38BDF8');
        for (const other of sim.fighters) {
          if (!other.alive || other.id === fighter.id || other.ownerId === fighter.id) continue;
          if (Math.hypot(other.x - fighter.x, other.y - fighter.y) <= 145) {
            if (!fighter.dashHitIds.has(other.id)) {
              sim.applyDamage(other, 175, fighter, c.activeName, false, false, false, true);
            }
            other.slowAmount = Math.max(other.slowAmount, 0.48);
            other.slowTimer = Math.max(other.slowTimer, 2.2);
          }
        }
      }
      fighter.dashType = 'none';
      fighter.abilityCompleteTimer = 0.32;
    }
  }

  // Airborne movement updates (Smash, Leap, Swoop, Burrow, Hop, Bounce)
  if (fighter.airborneTimer > 0) {
    fighter.airborneTimer -= dt;
    const progress = Math.min(1, 1 - fighter.airborneTimer / fighter.airborneDuration);
    fighter.x = fighter.airborneStartX + (fighter.airborneEndX - fighter.airborneStartX) * progress;
    fighter.y = fighter.airborneStartY + (fighter.airborneEndY - fighter.airborneStartY) * progress;

    // Nina burrow dirt trail & Henry bat-flight shadow particles
    if (sim.particles && Math.random() < dt * 22) {
      if (fighter.airborneType === 'burrow') {
        spawnParticle(sim.particles, {
          x: fighter.x + (Math.random() - 0.5) * 18,
          y: fighter.y + (Math.random() - 0.5) * 18,
          vx: (Math.random() - 0.5) * 35,
          vy: (Math.random() - 0.5) * 35,
          size: 6,
          endSize: 2,
          color: '#78716C',
          alpha: 0.8,
          life: 0.35,
          maxLife: 0.35,
          shape: 'chunk',
        });
      } else if (fighter.airborneType === 'swoop' && c.id === 'henry') {
        spawnParticle(sim.particles, {
          x: fighter.x,
          y: fighter.y - 24,
          vx: (Math.random() - 0.5) * 40,
          vy: 20,
          size: 4.5,
          endSize: 1.2,
          color: '#A855F7',
          alpha: 0.72,
          life: 0.28,
          maxLife: 0.28,
          shape: 'spark',
        });
      }
    }

    // Henry drains enemies passed underneath mid-flight
    if (fighter.airborneType === 'swoop' && c.id === 'henry') {
      for (const other of sim.fighters) {
        if (
          !other.alive ||
          other.id === fighter.id ||
          other.ownerId === fighter.id ||
          fighter.dashHitIds.has(other.id)
        ) {
          continue;
        }
        if (Math.hypot(other.x - fighter.x, other.y - fighter.y) <= 72) {
          fighter.dashHitIds.add(other.id);
          sim.applyDamage(other, 130, fighter, c.activeName, false, false, false, true);
          sim.healFighter(fighter, primal ? 115 : 75);
          if (sim.particles) {
            spawnParticleBurst(sim.particles, other.x, other.y, 6, '#EF4444', {
              minSpeed: 40,
              maxSpeed: 120,
              minSize: 3,
              maxSize: 5.5,
              life: 0.35,
              shape: 'spark',
            });
          }
        }
      }
    }

    if (fighter.airborneTimer <= 0) {
      const landed = resolveCircleMovement({ x: fighter.x, y: fighter.y }, fighter.radius, sim.map);
      fighter.x = landed.x;
      fighter.y = landed.y;

      if (fighter.airborneType === 'smash') {
        const radius = c.id === 'quinn' ? 165 : 175;
        spawnEffect(sim.effects, 'smash', fighter.x, fighter.y, radius, 0.42, c.primaryColor);
        if (sim.particles) {
          spawnParticleBurst(sim.particles, fighter.x, fighter.y, 12, c.id === 'quinn' ? '#7DD3FC' : '#A8A29E', {
            minSpeed: 80,
            maxSpeed: 220,
            minSize: 4,
            maxSize: 8,
            life: 0.45,
            shape: 'chunk',
          });
        }
        audio.playExplosion(sim.soundVolumeForPoint(fighter.x, fighter.y) * 0.7);
        for (const other of sim.fighters) {
          if (!other.alive || other.id === fighter.id || other.ownerId === fighter.id) continue;
          const d = Math.hypot(other.x - fighter.x, other.y - fighter.y);
          if (d <= radius) {
            sim.applyDamage(
              other,
              c.id === 'bruce' ? 275 : 230,
              fighter,
              primal ? c.primalName : c.activeName,
              false,
              false,
              false,
              true
            );
            if (c.id === 'bruce' && primal) {
              other.x += (fighter.x - other.x) * 0.45;
              other.y += (fighter.y - other.y) * 0.45;
            } else if (c.id === 'quinn') {
              other.slowAmount = Math.max(other.slowAmount, 0.5);
              other.slowTimer = Math.max(other.slowTimer, 2.2);
              if (primal) {
                other.stunTimer = Math.max(other.stunTimer, 0.75);
              }
            }
          }
        }
      } else if (fighter.airborneType === 'swoop') {
        if (c.id === 'henry') {
          spawnEffect(sim.effects, 'ring', fighter.x, fighter.y, 130, 0.35, '#8B5CF6');
          for (const other of sim.fighters) {
            if (!other.alive || other.id === fighter.id || other.ownerId === fighter.id) continue;
            if (Math.hypot(other.x - fighter.x, other.y - fighter.y) <= 135) {
              sim.applyDamage(other, primal ? 210 : 175, fighter, c.activeName, false, false, false, true);
              sim.healFighter(fighter, primal ? 165 : 105);
            }
          }
        } else {
          // Steve Rude Swoop + Brash Landing (Primal wide radius & damage)
          const radius = primal ? 195 : 130;
          spawnEffect(sim.effects, 'smash', fighter.x, fighter.y, radius, 0.45, '#F59E0B');
          audio.playExplosion(sim.soundVolumeForPoint(fighter.x, fighter.y) * 0.75);
          for (const other of sim.fighters) {
            if (!other.alive || other.id === fighter.id || other.ownerId === fighter.id) continue;
            const d = Math.hypot(other.x - fighter.x, other.y - fighter.y);
            if (d <= radius) {
              sim.applyDamage(
                other,
                primal ? 285 : 220,
                fighter,
                primal ? c.primalName : c.activeName,
                false,
                false,
                false,
                true
              );
              sim.applyKnockback(
                other,
                ((other.x - fighter.x) / (d || 1)) * 340,
                ((other.y - fighter.y) / (d || 1)) * 340
              );
            }
          }
        }
      } else if (fighter.airborneType === 'burrow') {
        // Nina emergence + Seismic Expert (Primal)
        const radius = primal ? 185 : 130;
        spawnEffect(sim.effects, 'smash', fighter.x, fighter.y, radius, 0.42, '#78716C');
        if (sim.particles) {
          spawnParticleBurst(sim.particles, fighter.x, fighter.y, 12, '#78716C', {
            minSpeed: 80,
            maxSpeed: 210,
            minSize: 4.5,
            maxSize: 8.5,
            life: 0.45,
            shape: 'chunk',
          });
        }
        for (const other of sim.fighters) {
          if (!other.alive || other.id === fighter.id || other.ownerId === fighter.id) continue;
          const d = Math.hypot(other.x - fighter.x, other.y - fighter.y);
          if (d <= radius) {
            sim.applyDamage(
              other,
              primal ? 280 : 215,
              fighter,
              primal ? c.primalName : c.activeName,
              false,
              false,
              false,
              true
            );
            sim.applyKnockback(
              other,
              ((other.x - fighter.x) / (d || 1)) * 300,
              ((other.y - fighter.y) / (d || 1)) * 300
            );
          }
        }
      } else if (fighter.airborneType === 'leap') {
        fighter.perchTimer = 3.0;
        if (primal) {
          fighter.speedBoostTimer = Math.max(fighter.speedBoostTimer, 2.5);
          fighter.speedBoostAmount = Math.max(fighter.speedBoostAmount, 0.3);
        }
        spawnEffect(sim.effects, 'ring', fighter.x, fighter.y, 70, 0.3, '#4ADE80');
      } else if (fighter.airborneType === 'bounce') {
        // Joy Acrobatic bounce + Stink + Life of the Party heal on kill (Primal)
        spawnEffect(sim.effects, 'poison', fighter.x, fighter.y, 120, 0.35, '#A3E635');
        for (const other of sim.fighters) {
          if (!other.alive || other.id === fighter.id || other.ownerId === fighter.id) continue;
          if (Math.hypot(other.x - fighter.x, other.y - fighter.y) <= 130) {
            sim.applyDamage(other, 225, fighter, c.activeName, false, false, false, true);
            other.stinkTimer = Math.max(other.stinkTimer, 4.5);
            if (!other.alive && primal) {
              sim.healFighter(fighter, 350);
            }
          }
        }
      }

      fighter.airborneType = 'none';
      fighter.abilityCompleteTimer = 0.32;
    }
  }
}
