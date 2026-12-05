import {
  hasLineOfSight,
  isPointBlockedForBot,
  isPointInWater,
} from './collision';
import { areTeammates } from './combat/DamageSystem';
import { ArenaMap } from './map';
import { BotProfile, Fighter, PickupEntity, Projectile, SafeZoneState } from './types';
import { getCharacterWeaponStats } from './weapons';

export interface BotIntent {
  moveX: number;
  moveY: number;
  aimX: number;
  aimY: number;
  wantsAttack: boolean;
  wantsAbility: boolean;
  wantsReload: boolean;
  switchWeaponIdx: number;
}

export function assignBotProfile(charIndex: number): BotProfile {
  const profiles: BotProfile[] = [
    'AGGRESSIVE',
    'DEFENSIVE',
    'TACTICAL',
    'SNIPER',
    'HUNTER',
    'SURVIVOR',
  ];
  return profiles[charIndex % profiles.length];
}

function canBotSeeTarget(bot: Fighter, target: Fighter, map: ArenaMap): boolean {
  if (!target.alive || areTeammates(bot, target)) return false;
  if (target.airborneTimer > 0 && target.airborneType === 'swoop') return false;

  const vis = map.concealmentManager.canObserverSeeTarget(
    {
      id: bot.id,
      ownerId: bot.ownerId,
      teamId: bot.teamId,
      x: bot.x,
      y: bot.y,
      inBush: bot.inBush,
      forestHidden: bot.forestHidden,
      charId: bot.charDef.id,
    },
    target
  );
  if (!vis.visible) return false;

  const dist = Math.hypot(target.x - bot.x, target.y - bot.y);
  if (dist > 820) return false;
  return true;
}

function findNearestBridgeWaypoint(fromX: number, fromY: number, toX: number, toY: number, map: ArenaMap) {
  const mx = (fromX + toX) * 0.5;
  const my = (fromY + toY) * 0.5;
  if (!isPointInWater(mx, my, map) && !isPointInWater(fromX + (toX - fromX) * 0.3, fromY + (toY - fromY) * 0.3, map)) {
    return null;
  }

  let bestBridge = map.bridges[0];
  let bestScore = Infinity;
  for (const b of map.bridges) {
    const bx = b.x + b.width * 0.5;
    const by = b.y + b.height * 0.5;
    const score = Math.hypot(bx - fromX, by - fromY) + Math.hypot(toX - bx, toY - by);
    if (score < bestScore) {
      bestScore = score;
      bestBridge = b;
    }
  }
  return {
    x: bestBridge.x + bestBridge.width * 0.5,
    y: bestBridge.y + bestBridge.height * 0.5,
  };
}

function computeObstacleAvoidance(bot: Fighter, desiredAngle: number, map: ArenaMap): { x: number; y: number } {
  const probeDist = 66;
  const candidateOffsets = [0, 0.45, -0.45, 0.9, -0.9, 1.35, -1.35, 1.85, -1.85, Math.PI];

  if ((bot.aiDetourTimer ?? 0) > 0 && bot.aiDetourAngle !== undefined) {
    const dx = Math.cos(bot.aiDetourAngle);
    const dy = Math.sin(bot.aiDetourAngle);
    if (!isPointBlockedForBot(bot.x + dx * 48, bot.y + dy * 48, bot.radius, map)) {
      return { x: dx, y: dy };
    }
  }

  for (const off of candidateOffsets) {
    const a = desiredAngle + off;
    const px = bot.x + Math.cos(a) * probeDist;
    const py = bot.y + Math.sin(a) * probeDist;
    const pxNear = bot.x + Math.cos(a) * 34;
    const pyNear = bot.y + Math.sin(a) * 34;
    if (
      !isPointBlockedForBot(px, py, bot.radius, map) &&
      !isPointBlockedForBot(pxNear, pyNear, bot.radius, map)
    ) {
      return { x: Math.cos(a), y: Math.sin(a) };
    }
  }

  return { x: Math.cos(desiredAngle + Math.PI * 0.6), y: Math.sin(desiredAngle + Math.PI * 0.6) };
}

function pickBestWeaponIdxForRange(bot: Fighter, dist: number, hasLos: boolean): number {
  let bestIdx = bot.activeWeaponIdx;
  let bestScore = -Infinity;

  const slots =
    bot.chameleonWeaponTimer > 0 && bot.chameleonSlot
      ? [...bot.weaponSlots, bot.chameleonSlot]
      : bot.weaponSlots;

  slots.forEach((slot, idx) => {
    const stats = getCharacterWeaponStats(bot.charDef, slot.weaponId, slot.variant);
    const maxR = stats.range;
    let score = 0;

    if (slot.reloading || slot.ammo === 0) score -= 85;
    if (dist <= maxR) score += 100;
    else score -= (dist - maxR) * 0.4;

    if (slot.weaponId === 'shotgun' && dist < 215) score += 85;
    if (slot.weaponId === 'spear' && (dist <= 105 || (dist >= 170 && dist <= 430))) score += 65;
    if (slot.weaponId === 'bow' && dist >= 340) score += 70;
    if (slot.weaponId === 'bomb' && (!hasLos || dist < 340) && dist <= maxR) score += 80;

    if (score > bestScore) {
      bestScore = score;
      bestIdx = idx;
    }
  });

  return bestIdx;
}

function findDesiredPickup(
  bot: Fighter,
  pickups: PickupEntity[],
  safeZone: SafeZoneState,
  map: ArenaMap
): PickupEntity | null {
  const hpRatio = bot.hp / bot.maxHp;
  const shieldRatio = bot.maxShield > 0 ? bot.shield / bot.maxShield : 1;
  const lowAmmo = bot.weaponSlots.some((s) => s.ammo === 0 || s.reloading);
  let best: PickupEntity | null = null;
  let bestScore = -Infinity;

  for (const pk of pickups) {
    if (!pk.active) continue;
    if (pk.lockedByObstacleId && map.obstacles.some((o) => o.id === pk.lockedByObstacleId)) {
      continue;
    }
    if (Math.hypot(pk.x - safeZone.x, pk.y - safeZone.y) > Math.max(120, safeZone.radius - 60)) {
      continue;
    }
    const d = Math.hypot(pk.x - bot.x, pk.y - bot.y);
    if (d > 480) continue;

    let utility = 0;
    if (pk.type === 'health_box' && hpRatio < 0.72) {
      utility = (1 - hpRatio) * 520;
    } else if (pk.type === 'med_kit' && hpRatio < 0.78) {
      utility = (1 - hpRatio) * 600;
    } else if (pk.type === 'shield_box' && shieldRatio < 0.65) {
      utility = (1 - shieldRatio) * 340;
    } else if (pk.type === 'barrier_box' && bot.barrierHp <= 80) {
      utility = 310;
    } else if (pk.type === 'ammo_box' && lowAmmo) {
      utility = 290;
    } else if (pk.type.startsWith('weapon_')) {
      utility = pk.quality === 'golden' ? 480 : pk.quality === 'high' ? 260 : 120;
    }

    if (utility <= 0) continue;
    const score = utility - d * 0.55;
    if (score > bestScore) {
      bestScore = score;
      best = pk;
    }
  }

  return best;
}

export function computeBotIntent(
  bot: Fighter,
  dt: number,
  fighters: Fighter[],
  projectiles: Projectile[],
  map: ArenaMap,
  safeZone: SafeZoneState,
  pickups: PickupEntity[] = []
): BotIntent {
  if (bot.isMinion) {
    const owner = fighters.find((f) => f.id === bot.ownerId && f.alive);

    if (bot.minionKind === 'joey' && owner) {
      const ownerNeedsHp = owner.hp < owner.maxHp * 0.92;
      const ownerNeedsShield = owner.maxShield > 0 && owner.shield < owner.maxShield * 0.9;
      const ownerNeedsBarrier = owner.barrierHp < 100;
      let targetPickup: PickupEntity | null = null;
      let bestPkScore = -Infinity;
      for (const pk of pickups) {
        if (!pk.active) continue;
        if (pk.type === 'health_box' && !ownerNeedsHp) continue;
        if (pk.type === 'shield_box' && !ownerNeedsShield) continue;
        if (pk.type === 'barrier_box' && !ownerNeedsBarrier) continue;
        const distOwnerPk = Math.hypot(pk.x - owner.x, pk.y - owner.y);
        const distJoeyPk = Math.hypot(pk.x - bot.x, pk.y - bot.y);
        if (distOwnerPk > 520 && distJoeyPk > 420) continue;
        const score = (pk.type === 'health_box' && owner.hp < owner.maxHp * 0.5 ? 200 : 0) - distJoeyPk;
        if (score > bestPkScore) {
          bestPkScore = score;
          targetPickup = pk;
        }
      }
      if (targetPickup) {
        const a = Math.atan2(targetPickup.y - bot.y, targetPickup.x - bot.x);
        return {
          moveX: Math.cos(a),
          moveY: Math.sin(a),
          aimX: targetPickup.x,
          aimY: targetPickup.y,
          wantsAttack: false,
          wantsAbility: false,
          wantsReload: false,
          switchWeaponIdx: 0,
        };
      }
    }

    if (bot.minionKind === 'rat' && owner && owner.hp < owner.maxHp * 0.65) {
      // Defensive bodyguard mice orbit closer to wounded Louis to intercept nearby threats
      const closeThreat = fighters.find(
        (f) => f.alive && f.id !== bot.id && f.id !== owner.id && f.ownerId !== owner.id && Math.hypot(f.x - owner.x, f.y - owner.y) < 210
      );
      if (closeThreat) {
        const a = Math.atan2(closeThreat.y - bot.y, closeThreat.x - bot.x);
        const d = Math.hypot(closeThreat.x - bot.x, closeThreat.y - bot.y);
        return {
          moveX: d > 36 ? Math.cos(a) : 0,
          moveY: d > 36 ? Math.sin(a) : 0,
          aimX: closeThreat.x,
          aimY: closeThreat.y,
          wantsAttack: d <= 115,
          wantsAbility: false,
          wantsReload: false,
          switchWeaponIdx: 0,
        };
      }
    }

    let closestEnemy: Fighter | null = null;
    let bestDist = Infinity;
    const aggroRange = bot.minionKind === 'gigi' || bot.minionKind === 'bee' ? 580 : 520;
    for (const f of fighters) {
      if (!f.alive || areTeammates(bot, f)) continue;
      if (f.inBush && f.revealedTimer <= 0 && bot.minionKind !== 'gigi') continue;
      if (f.forestHidden && f.forestRevealTimer <= 0 && f.revealedTimer <= 0) continue;
      const d = Math.hypot(f.x - bot.x, f.y - bot.y);
      if (d < bestDist && d < aggroRange) {
        bestDist = d;
        closestEnemy = f;
      }
    }
    if (closestEnemy) {
      const a = Math.atan2(closestEnemy.y - bot.y, closestEnemy.x - bot.x);
      return {
        moveX: bestDist > 42 ? Math.cos(a) : 0,
        moveY: bestDist > 42 ? Math.sin(a) : 0,
        aimX: closestEnemy.x,
        aimY: closestEnemy.y,
        wantsAttack: bestDist <= 125,
        wantsAbility: false,
        wantsReload: false,
        switchWeaponIdx: 0,
      };
    }
    const scoutAhead = bot.minionKind === 'gigi' && owner ? 88 : 0;
    const gx = owner ? owner.x + Math.cos(owner.angle) * scoutAhead : bot.x;
    const gy = owner ? owner.y + Math.sin(owner.angle) * scoutAhead : bot.y;
    const distOwner = Math.hypot(gx - bot.x, gy - bot.y);
    const a = Math.atan2(gy - bot.y, gx - bot.x);
    return {
      moveX: distOwner > 60 ? Math.cos(a) * 0.9 : 0,
      moveY: distOwner > 60 ? Math.sin(a) * 0.9 : 0,
      aimX: gx,
      aimY: gy,
      wantsAttack: false,
      wantsAbility: false,
      wantsReload: false,
      switchWeaponIdx: 0,
    };
  }

  const moved = Math.hypot(bot.x - (bot.aiLastX ?? bot.x), bot.y - (bot.aiLastY ?? bot.y));
  if (moved < 18 * dt) {
    bot.aiStuckTimer = (bot.aiStuckTimer ?? 0) + dt;
  } else {
    bot.aiStuckTimer = Math.max(0, (bot.aiStuckTimer ?? 0) - dt * 2);
  }
  bot.aiLastX = bot.x;
  bot.aiLastY = bot.y;

  if ((bot.aiDetourTimer ?? 0) > 0) {
    bot.aiDetourTimer = (bot.aiDetourTimer ?? 0) - dt;
  }
  if ((bot.aiStuckTimer ?? 0) > 0.45) {
    bot.aiStuckTimer = 0;
    bot.aiDetourTimer = 0.85;
    bot.aiDetourAngle = Math.random() * Math.PI * 2;
    bot.aiGoalX = undefined;
  }

  const profile = bot.aiProfile ?? 'AGGRESSIVE';
  const hpRatio = bot.hp / bot.maxHp;
  const distToZone = Math.hypot(bot.x - safeZone.x, bot.y - safeZone.y);
  const effectiveZoneLimit = Math.max(90, safeZone.radius - 95);
  const inStormDanger = distToZone > effectiveZoneLimit;

  bot.aiDecisionTimer = (bot.aiDecisionTimer ?? 0) - dt;
  let target: Fighter | null = null;
  if (bot.aiTargetId) {
    target = fighters.find((f) => f.id === bot.aiTargetId && canBotSeeTarget(bot, f, map)) ?? null;
  }

  if (!target || (bot.aiDecisionTimer ?? 0) <= 0) {
    bot.aiDecisionTimer = 0.45 + Math.random() * 0.35;
    bot.aiStrafeDir = Math.random() < 0.5 ? 1 : -1;

    let bestScore = -Infinity;
    for (const candidate of fighters) {
      if (!canBotSeeTarget(bot, candidate, map)) continue;
      const d = Math.hypot(candidate.x - bot.x, candidate.y - bot.y);
      const candHpRatio = candidate.hp / candidate.maxHp;

      let score = 900 - d;
      if (profile === 'HUNTER') score += (1 - candHpRatio) * 550;
      else if (profile === 'SURVIVOR') {
        score -= 220;
        if (d > 340) continue;
      } else if (profile === 'DEFENSIVE' && candHpRatio > 0.75 && candidate.maxHp > bot.maxHp) {
        score -= 180;
      } else if (profile === 'SNIPER') {
        score += d > 280 ? 180 : -120;
      }
      if (candidate.isMinion) score -= 180;
      if (score > bestScore) {
        bestScore = score;
        target = candidate;
      }
    }
    bot.aiTargetId = target?.id ?? null;
  }

  let dodgeX = 0;
  let dodgeY = 0;
  for (const p of projectiles) {
    if (p.ownerId === bot.id) continue;
    const pdx = bot.x - p.x;
    const pdy = bot.y - p.y;
    const pDist = Math.hypot(pdx, pdy);
    if (pDist > 260) continue;
    const speed = Math.hypot(p.vx, p.vy) || 1;
    const dot = (pdx * p.vx + pdy * p.vy) / speed;
    if (dot > 0) {
      const perpDist = Math.abs(pdx * (-p.vy / speed) + pdy * (p.vx / speed));
      if (perpDist < bot.radius + p.radius + 32) {
        const side = pdx * (-p.vy / speed) + pdy * (p.vx / speed) >= 0 ? 1 : -1;
        dodgeX += (-p.vy / speed) * side;
        dodgeY += (p.vx / speed) * side;
      }
    }
  }

  let switchWeaponIdx = bot.activeWeaponIdx;
  const currentSlot =
    bot.activeWeaponIdx === 3 && bot.chameleonWeaponTimer > 0 && bot.chameleonSlot
      ? bot.chameleonSlot
      : (bot.weaponSlots[bot.activeWeaponIdx] ?? bot.weaponSlots[0]);
  const activeStats = getCharacterWeaponStats(bot.charDef, currentSlot.weaponId, currentSlot.variant);
  const weaponRange = activeStats.range;

  let desiredMoveAngle = bot.angle;
  let moveSpeedFactor = 1;
  let wantsAttack = false;
  let wantsAbility = false;
  let aimX = bot.x + Math.cos(bot.angle) * 180;
  let aimY = bot.y + Math.sin(bot.angle) * 180;

  if (bot.fearTimer > 0) {
    desiredMoveAngle = Math.atan2(bot.y - bot.fearSourceY, bot.x - bot.fearSourceX);
    const steer = computeObstacleAvoidance(bot, desiredMoveAngle, map);
    return {
      moveX: steer.x,
      moveY: steer.y,
      aimX,
      aimY,
      wantsAttack: false,
      wantsAbility: false,
      wantsReload: false,
      switchWeaponIdx,
    };
  }

  const lowHpThreshold =
    profile === 'DEFENSIVE' || profile === 'SURVIVOR' ? 0.44 : profile === 'AGGRESSIVE' ? 0.22 : 0.33;
  const shouldRetreat = hpRatio < lowHpThreshold && target !== null;
  const neededPickup = !inStormDanger ? findDesiredPickup(bot, pickups, safeZone, map) : null;

  if (inStormDanger) {
    bot.aiState = 'storm';
    const bridge = findNearestBridgeWaypoint(bot.x, bot.y, safeZone.x, safeZone.y, map);
    const gx = bridge ? bridge.x : safeZone.x;
    const gy = bridge ? bridge.y : safeZone.y;
    desiredMoveAngle = Math.atan2(gy - bot.y, gx - bot.x);

    if (target) {
      const dist = Math.hypot(target.x - bot.x, target.y - bot.y);
      const los = hasLineOfSight(bot.x, bot.y, target.x, target.y, map);
      switchWeaponIdx = pickBestWeaponIdxForRange(bot, dist, los);
      if (dist <= weaponRange * 0.92 && (los || activeStats.def.pattern === 'bomb')) {
        aimX = target.x + target.vx * 0.14;
        aimY = target.y + target.vy * 0.14;
        wantsAttack = true;
      }
    }
  } else if (neededPickup && (hpRatio < 0.45 || !target || Math.hypot(neededPickup.x - bot.x, neededPickup.y - bot.y) < 220)) {
    bot.aiState = 'pickup';
    const bridge = findNearestBridgeWaypoint(bot.x, bot.y, neededPickup.x, neededPickup.y, map);
    const gx = bridge ? bridge.x : neededPickup.x;
    const gy = bridge ? bridge.y : neededPickup.y;
    desiredMoveAngle = Math.atan2(gy - bot.y, gx - bot.x);
    if (target) {
      const dist = Math.hypot(target.x - bot.x, target.y - bot.y);
      const los = hasLineOfSight(bot.x, bot.y, target.x, target.y, map);
      switchWeaponIdx = pickBestWeaponIdxForRange(bot, dist, los);
      if (dist <= weaponRange * 0.88 && (los || activeStats.def.pattern === 'bomb')) {
        aimX = target.x;
        aimY = target.y;
        wantsAttack = true;
      }
    } else {
      aimX = gx;
      aimY = gy;
    }
  } else if (shouldRetreat && target) {
    bot.aiState = 'retreat';
    const awayAngle = Math.atan2(bot.y - target.y, bot.x - target.x);
    const toZoneAngle = Math.atan2(safeZone.y - bot.y, safeZone.x - bot.x);
    desiredMoveAngle = Math.atan2(
      Math.sin(awayAngle) * 0.75 + Math.sin(toZoneAngle) * 0.45,
      Math.cos(awayAngle) * 0.75 + Math.cos(toZoneAngle) * 0.45
    );
    aimX = target.x;
    aimY = target.y;
    const dist = Math.hypot(target.x - bot.x, target.y - bot.y);
    const los = hasLineOfSight(bot.x, bot.y, target.x, target.y, map);
    switchWeaponIdx = pickBestWeaponIdxForRange(bot, dist, los);
    if (dist < weaponRange * 0.85 && (los || activeStats.def.pattern === 'bomb')) {
      wantsAttack = true;
    }

    if (bot.abilityTimer <= 0 || bot.abilityCharges > 0) {
      wantsAbility = true;
      aimX = bot.x + Math.cos(desiredMoveAngle) * 240;
      aimY = bot.y + Math.sin(desiredMoveAngle) * 240;
    }
  } else if (target) {
    bot.aiState = 'chase';
    const dist = Math.hypot(target.x - bot.x, target.y - bot.y);
    const los = hasLineOfSight(bot.x, bot.y, target.x, target.y, map);
    switchWeaponIdx = pickBestWeaponIdxForRange(bot, dist, los);
    const chosenSlot =
      switchWeaponIdx === 3 && bot.chameleonWeaponTimer > 0 && bot.chameleonSlot
        ? bot.chameleonSlot
        : (bot.weaponSlots[switchWeaponIdx] ?? bot.weaponSlots[0]);
    const chosenStats = getCharacterWeaponStats(bot.charDef, chosenSlot.weaponId, chosenSlot.variant);
    const chosenRange = chosenStats.range;

    const leadTime = Math.min(0.34, dist / (chosenStats.projectileSpeed || 800));
    aimX = target.x + target.vx * leadTime * 0.72;
    aimY = target.y + target.vy * leadTime * 0.72;

    const preferredMin = profile === 'SNIPER' ? chosenRange * 0.62 : chosenRange * 0.36;
    const preferredMax = chosenRange * 0.88;
    const toTargetAngle = Math.atan2(target.y - bot.y, target.x - bot.x);
    const bridge = findNearestBridgeWaypoint(bot.x, bot.y, target.x, target.y, map);

    if (bridge && dist > chosenRange) {
      desiredMoveAngle = Math.atan2(bridge.y - bot.y, bridge.x - bot.x);
    } else if (dist > preferredMax) {
      desiredMoveAngle = toTargetAngle;
    } else if (dist < preferredMin) {
      desiredMoveAngle = toTargetAngle + Math.PI;
    } else {
      desiredMoveAngle = toTargetAngle + (Math.PI / 2) * (bot.aiStrafeDir ?? 1);
      moveSpeedFactor = 0.8;
    }

    if (dist <= chosenRange * 0.96 && (los || chosenStats.def.pattern === 'bomb')) {
      wantsAttack = true;
    }

    if ((bot.abilityTimer <= 0 || bot.abilityCharges > 0) && dist <= Math.max(240, bot.charDef.abilityRange * 0.92)) {
      wantsAbility = true;
    }
  } else {
    if (
      bot.aiGoalX === undefined ||
      bot.aiGoalY === undefined ||
      Math.hypot(bot.x - bot.aiGoalX, bot.y - bot.aiGoalY) < 60
    ) {
      if ((profile === 'TACTICAL' || profile === 'SURVIVOR') && map.bushes.length > 0 && Math.random() < 0.55) {
        const validBushes = map.bushes.filter(
          (b) => Math.hypot(b.x - safeZone.x, b.y - safeZone.y) < Math.max(120, safeZone.radius - 110)
        );
        if (validBushes.length > 0) {
          const b = validBushes[Math.floor(Math.random() * validBushes.length)];
          bot.aiGoalX = b.x;
          bot.aiGoalY = b.y;
          bot.aiState = 'ambush';
        }
      }
      if (bot.aiGoalX === undefined || bot.aiState !== 'ambush') {
        const roamR = Math.max(120, safeZone.radius * 0.72) * Math.sqrt(Math.random());
        const roamA = Math.random() * Math.PI * 2;
        bot.aiGoalX = Math.max(140, Math.min(map.width - 140, safeZone.x + Math.cos(roamA) * roamR));
        bot.aiGoalY = Math.max(140, Math.min(map.height - 280, safeZone.y + Math.sin(roamA) * roamR));
        bot.aiState = 'roam';
      }
    }

    const gx = bot.aiGoalX ?? safeZone.x;
    const gy = bot.aiGoalY ?? safeZone.y;
    const goalDist = Math.hypot(gx - bot.x, gy - bot.y);

    if (bot.inBush && bot.aiState === 'ambush' && goalDist < 36) {
      moveSpeedFactor = 0;
    } else {
      const bridge = findNearestBridgeWaypoint(bot.x, bot.y, gx, gy, map);
      const navX = bridge ? bridge.x : gx;
      const navY = bridge ? bridge.y : gy;
      desiredMoveAngle = Math.atan2(navY - bot.y, navX - bot.x);
      moveSpeedFactor = 0.85;
    }
    aimX = bot.x + Math.cos(desiredMoveAngle) * 160;
    aimY = bot.y + Math.sin(desiredMoveAngle) * 160;
  }

  let moveX = 0;
  let moveY = 0;
  if (moveSpeedFactor > 0.05) {
    const steer = computeObstacleAvoidance(bot, desiredMoveAngle, map);
    const dodgeLen = Math.hypot(dodgeX, dodgeY);
    if (dodgeLen > 0.01) {
      moveX = (steer.x * 0.65 + (dodgeX / dodgeLen) * 0.55) * moveSpeedFactor;
      moveY = (steer.y * 0.65 + (dodgeY / dodgeLen) * 0.55) * moveSpeedFactor;
      const mag = Math.hypot(moveX, moveY) || 1;
      if (mag > 1) {
        moveX /= mag;
        moveY /= mag;
      }
    } else {
      moveX = steer.x * moveSpeedFactor;
      moveY = steer.y * moveSpeedFactor;
    }
  }

  const slot =
    switchWeaponIdx === 3 && bot.chameleonWeaponTimer > 0 && bot.chameleonSlot
      ? bot.chameleonSlot
      : (bot.weaponSlots[switchWeaponIdx] ?? bot.weaponSlots[0]);
  const wantsReload = !wantsAttack && slot.ammo < slot.maxAmmo * 0.5 && !slot.reloading;

  return {
    moveX,
    moveY,
    aimX,
    aimY,
    wantsAttack,
    wantsAbility,
    wantsReload,
    switchWeaponIdx,
  };
}

