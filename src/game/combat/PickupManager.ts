import { audio } from '../audio';
import { isPointBlockedForBot, isPointInWater } from '../collision';
import { spawnEffect, spawnFloatingText, spawnParticleBurst } from '../effects';
import { ArenaMap } from '../map';
import { BiomeId } from '../map/BiomeManager';
import { BIOME_LOOT_TABLES, rollBiomeLootQuality } from '../map/regionsConfig';
import {
  Fighter,
  FloatingText,
  Particle,
  PickupDef,
  PickupEntity,
  PickupType,
  VisualEffect,
  WeaponId,
} from '../types';
import { getCharacterWeaponStats, getSlotWeaponVariant } from '../weapons';

export const PICKUP_DEFS: Record<PickupType, PickupDef> = {
  health_box: {
    type: 'health_box',
    label: 'Health Box',
    shortLabel: '+HP',
    healAmount: 420,
    respawnTime: 18,
    maxActive: 10,
    radius: 20,
    color: '#10B981',
    accentColor: '#A7F3D0',
  },
  shield_box: {
    type: 'shield_box',
    label: 'Shield Box',
    shortLabel: '+SHIELD',
    shieldAmount: 320,
    respawnTime: 20,
    maxActive: 8,
    radius: 20,
    color: '#0EA5E9',
    accentColor: '#BAE6FD',
  },
  barrier_box: {
    type: 'barrier_box',
    label: 'Barrier Core',
    shortLabel: 'BARRIER',
    barrierHp: 460,
    barrierDuration: 8.5,
    respawnTime: 26,
    maxActive: 5,
    radius: 22,
    color: '#A855F7',
    accentColor: '#E9D5FF',
  },
  med_kit: {
    type: 'med_kit',
    label: 'Med Kit',
    shortLabel: '+MEDKIT',
    healAmount: 650,
    respawnTime: 24,
    maxActive: 6,
    radius: 21,
    color: '#EF4444',
    accentColor: '#FECACA',
  },
  ammo_box: {
    type: 'ammo_box',
    label: 'Ammo Crate',
    shortLabel: '+AMMO',
    ammoRefillAll: true,
    respawnTime: 16,
    maxActive: 8,
    radius: 19,
    color: '#F59E0B',
    accentColor: '#FDE68A',
  },
  weapon_bow: {
    type: 'weapon_bow',
    label: 'Recurve Bow',
    shortLabel: 'BOW',
    weaponCategory: 'bow',
    respawnTime: 22,
    maxActive: 6,
    radius: 22,
    color: '#84CC16',
    accentColor: '#ECFCCB',
  },
  weapon_spear: {
    type: 'weapon_spear',
    label: 'Arena Spear',
    shortLabel: 'SPEAR',
    weaponCategory: 'spear',
    respawnTime: 22,
    maxActive: 6,
    radius: 22,
    color: '#38BDF8',
    accentColor: '#E0F2FE',
  },
  weapon_shotgun: {
    type: 'weapon_shotgun',
    label: 'Scatter Shotgun',
    shortLabel: 'SHOTGUN',
    weaponCategory: 'shotgun',
    respawnTime: 22,
    maxActive: 6,
    radius: 22,
    color: '#FB7185',
    accentColor: '#FFE4E6',
  },
  weapon_bomb: {
    type: 'weapon_bomb',
    label: 'Cluster Bomb',
    shortLabel: 'BOMB',
    weaponCategory: 'bomb',
    respawnTime: 22,
    maxActive: 6,
    radius: 22,
    color: '#F97316',
    accentColor: '#FFEDD5',
  },
};

const TIER_RANK: Record<'low' | 'medium' | 'high' | 'golden', number> = {
  low: 1,
  medium: 2,
  high: 3,
  golden: 4,
};

const WEAPON_PICKUP_BY_CATEGORY: Record<WeaponId, PickupType> = {
  bow: 'weapon_bow',
  spear: 'weapon_spear',
  shotgun: 'weapon_shotgun',
  bomb: 'weapon_bomb',
};

export interface PickupCollectContext {
  effects: VisualEffect[];
  particles?: Particle[];
  floatingTexts: FloatingText[];
  soundVolumeForPoint: (x: number, y: number) => number;
}

export class PickupManager {
  public pickups: PickupEntity[] = [];
  private seq = 1;

  public spawnInitialPickups(map: ArenaMap): void {
    this.pickups = [];
    this.seq = 1;

    // 1. Spawn designated Biome Weapon Spawns (including Museum Glass Vault & Arctic Igloo all-4-weapons)
    for (const wp of map.lootSpawnManager.weaponSpawns) {
      const isVault = wp.id === 'wp_museum_golden_display';
      const category: WeaponId =
        wp.weaponCategory === 'any' ? 'shotgun' : (wp.weaponCategory as WeaponId);
      const pkType = WEAPON_PICKUP_BY_CATEGORY[category];
      const def = PICKUP_DEFS[pkType];
      const quality = wp.quality ?? rollBiomeLootQuality(wp.biome);
      const respawnTime = BIOME_LOOT_TABLES[wp.biome].respawnTime;

      if (isVault) {
        this.pickups.push({
          id: `pk_vault_golden_${this.seq++}`,
          type: pkType,
          x: wp.x,
          y: wp.y,
          radius: def.radius + 4,
          active: true,
          respawnTimer: 0,
          maxRespawnTime: 9999,
          bobPhase: 0,
          quality: 'golden',
          lockedByObstacleId: 'museum_glass_display',
          oneTime: true,
        });
        continue;
      }

      if (Math.random() > wp.spawnProbability) continue;
      const valid = this.findValidPointNear(wp.x, wp.y, def.radius, map) ?? { x: wp.x, y: wp.y };
      this.pickups.push({
        id: `pk_${this.seq++}`,
        type: pkType,
        x: valid.x,
        y: valid.y,
        radius: def.radius,
        active: true,
        respawnTimer: 0,
        maxRespawnTime: respawnTime,
        bobPhase: Math.random() * Math.PI * 2,
        quality,
      });
    }

    // 2. Spawn Health, Shield, Barrier, Med Kit & Ammo Pickups across the 5 biomes
    const candidates: Array<{ x: number; y: number; weight: number }> = [];
    for (const lp of map.lootSpawnManager.lootSpawns) {
      candidates.push({ x: lp.x, y: lp.y, weight: lp.quality === 'high' ? 3 : 2 });
    }
    for (const wp of map.lootSpawnManager.weaponSpawns) {
      if (wp.id === 'wp_museum_golden_display') continue;
      candidates.push({ x: wp.x + 42, y: wp.y + 34, weight: wp.quality === 'golden' ? 3 : 2 });
    }
    for (const sp of map.spawnPoints) {
      candidates.push({ x: sp.x + 55, y: sp.y - 35, weight: 1 });
    }

    const shuffled = [...candidates].sort((a, b) => (b.weight - a.weight) * 0.25 + (Math.random() - 0.5));

    const quotas: Array<{ type: PickupType; count: number }> = [
      { type: 'health_box', count: PICKUP_DEFS.health_box.maxActive },
      { type: 'shield_box', count: PICKUP_DEFS.shield_box.maxActive },
      { type: 'barrier_box', count: PICKUP_DEFS.barrier_box.maxActive },
      { type: 'med_kit', count: PICKUP_DEFS.med_kit.maxActive },
      { type: 'ammo_box', count: PICKUP_DEFS.ammo_box.maxActive },
    ];

    for (const q of quotas) {
      let placed = 0;
      const def = PICKUP_DEFS[q.type];
      for (const cand of shuffled) {
        if (placed >= q.count) break;
        const valid = this.findValidPointNear(cand.x, cand.y, def.radius, map);
        if (!valid) continue;
        if (this.isTooCloseToExisting(valid.x, valid.y, 145)) continue;

        this.pickups.push({
          id: `pk_${this.seq++}`,
          type: q.type,
          x: valid.x,
          y: valid.y,
          radius: def.radius,
          active: true,
          respawnTimer: 0,
          maxRespawnTime: def.respawnTime,
          bobPhase: Math.random() * Math.PI * 2,
        });
        placed++;
      }

      let attempts = 0;
      while (placed < q.count && attempts < 140) {
        attempts++;
        const rx = 220 + Math.random() * (map.width - 440);
        const ry = 220 + Math.random() * (map.height - 440);
        if (!this.isValidSpawnPoint(rx, ry, def.radius, map)) continue;
        if (this.isTooCloseToExisting(rx, ry, 165)) continue;
        this.pickups.push({
          id: `pk_${this.seq++}`,
          type: q.type,
          x: rx,
          y: ry,
          radius: def.radius,
          active: true,
          respawnTimer: 0,
          maxRespawnTime: def.respawnTime,
          bobPhase: Math.random() * Math.PI * 2,
        });
        placed++;
      }
    }
  }

  public spawnLootDropAt(
    x: number,
    y: number,
    biome: BiomeId,
    map: ArenaMap,
    rng = Math.random
  ): PickupEntity[] {
    const dropped: PickupEntity[] = [];
    const quality = rollBiomeLootQuality(biome, rng);
    const categories: WeaponId[] = ['bow', 'spear', 'shotgun', 'bomb'];
    const weaponCat = categories[Math.floor(rng() * categories.length)];
    const weaponType = WEAPON_PICKUP_BY_CATEGORY[weaponCat];

    const pos1 = this.findValidPointNear(x - 16, y + 6, 20, map) ?? { x, y };
    const weaponDrop: PickupEntity = {
      id: `pk_drop_${this.seq++}`,
      type: weaponType,
      x: pos1.x,
      y: pos1.y,
      radius: PICKUP_DEFS[weaponType].radius,
      active: true,
      respawnTimer: 0,
      maxRespawnTime: 9999,
      bobPhase: rng() * Math.PI * 2,
      quality,
      oneTime: true,
    };
    this.pickups.push(weaponDrop);
    dropped.push(weaponDrop);

    const supplyTypes: PickupType[] = ['med_kit', 'shield_box', 'ammo_box'];
    const supplyType = supplyTypes[Math.floor(rng() * supplyTypes.length)];
    const pos2 = this.findValidPointNear(x + 24, y - 8, 20, map) ?? { x: x + 24, y: y - 8 };
    const supplyDrop: PickupEntity = {
      id: `pk_drop_${this.seq++}`,
      type: supplyType,
      x: pos2.x,
      y: pos2.y,
      radius: PICKUP_DEFS[supplyType].radius,
      active: true,
      respawnTimer: 0,
      maxRespawnTime: 9999,
      bobPhase: rng() * Math.PI * 2,
      oneTime: true,
    };
    this.pickups.push(supplyDrop);
    dropped.push(supplyDrop);

    return dropped;
  }

  private findValidPointNear(
    x: number,
    y: number,
    radius: number,
    map: ArenaMap
  ): { x: number; y: number } | null {
    if (this.isValidSpawnPoint(x, y, radius, map)) return { x, y };
    for (let r = 36; r <= 120; r += 28) {
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 4) {
        const px = x + Math.cos(a) * r;
        const py = y + Math.sin(a) * r;
        if (this.isValidSpawnPoint(px, py, radius, map)) {
          return { x: px, y: py };
        }
      }
    }
    return null;
  }

  private isValidSpawnPoint(x: number, y: number, radius: number, map: ArenaMap): boolean {
    if (x < 90 || x > map.width - 90 || y < 90 || y > map.height - 90) return false;
    if (isPointInWater(x, y, map)) return false;
    if (isPointBlockedForBot(x, y, radius + 10, map)) return false;
    return true;
  }

  private isTooCloseToExisting(x: number, y: number, minDist: number): boolean {
    return this.pickups.some((p) => Math.hypot(p.x - x, p.y - y) < minDist);
  }

  public isPickupLocked(pickup: PickupEntity, map?: ArenaMap): boolean {
    if (!pickup.lockedByObstacleId || !map) return false;
    return map.obstacles.some((o) => o.id === pickup.lockedByObstacleId);
  }

  public canFighterCollect(fighter: Fighter, pickup: PickupEntity, map?: ArenaMap): boolean {
    if (!fighter.alive || !pickup.active) return false;
    if (fighter.isMinion && fighter.minionKind !== 'joey') return false;
    if (this.isPickupLocked(pickup, map)) return false;

    if (pickup.type === 'health_box') {
      if (fighter.antiHealTimer > 0) return false;
      return fighter.hp < fighter.maxHp - 1;
    }
    if (pickup.type === 'med_kit') {
      if (fighter.antiHealTimer > 0) return false;
      return fighter.hp < fighter.maxHp - 1 || fighter.poisonTimer > 0 || fighter.slowTimer > 0;
    }
    if (pickup.type === 'shield_box') {
      return fighter.shield < fighter.maxShield - 1;
    }
    if (pickup.type === 'barrier_box') {
      return fighter.barrierHp < PICKUP_DEFS.barrier_box.barrierHp! * 0.7 || fighter.barrierTimer < 2.5;
    }
    if (pickup.type === 'ammo_box') {
      return fighter.weaponSlots.some((s) => s.ammo < s.maxAmmo || s.reloading);
    }

    const def = PICKUP_DEFS[pickup.type];
    if (def.weaponCategory) {
      const pkRank = TIER_RANK[pickup.quality ?? 'medium'];
      if (pickup.lockedByObstacleId === 'museum_glass_display') {
        const active = fighter.weaponSlots[fighter.activeWeaponIdx];
        if (!active) return true;
        return TIER_RANK[active.tier ?? 'low'] < pkRank || active.ammo < active.maxAmmo;
      }
      const matchingSlot = fighter.weaponSlots.find((s) => s.weaponId === def.weaponCategory);
      if (matchingSlot) {
        return TIER_RANK[matchingSlot.tier ?? 'low'] < pkRank || matchingSlot.ammo < matchingSlot.maxAmmo;
      }
      const active = fighter.weaponSlots[fighter.activeWeaponIdx] ?? fighter.weaponSlots[0];
      return Boolean(active) && TIER_RANK[active.tier ?? 'low'] <= pkRank;
    }

    return false;
  }

  public update(dt: number, fighters: Fighter[], ctx: PickupCollectContext, map?: ArenaMap): void {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.bobPhase += dt * 3.2;

      if (!pk.active) {
        if (pk.oneTime) {
          this.pickups.splice(i, 1);
          continue;
        }
        pk.respawnTimer -= dt;
        if (pk.respawnTimer <= 0) {
          pk.active = true;
          pk.respawnTimer = 0;
        }
        continue;
      }

      for (const f of fighters) {
        if (!f.alive) continue;
        if (f.isMinion && f.minionKind !== 'joey') continue;
        if (f.airborneTimer > 0 && f.charDef.id !== 'phil') continue;
        const reachBonus =
          f.charDef.id === 'phil' ? 42 : f.charDef.id === 'nix' ? 32 : f.charDef.id === 'larry' ? 24 : 0;
        if (Math.hypot(f.x - pk.x, f.y - pk.y) > f.radius + pk.radius + reachBonus) continue;

        const recipient =
          f.isMinion && f.minionKind === 'joey' && f.ownerId
            ? fighters.find((o) => o.id === f.ownerId && o.alive) ?? f
            : f;

        if (!this.canFighterCollect(recipient, pk, map)) continue;

        this.applyPickup(recipient, pk, ctx);
        if (recipient.charDef.id === 'phil') {
          for (const ally of fighters) {
            if (!ally.alive || ally.id === recipient.id || ally.ownerId !== recipient.id) continue;
            if (Math.hypot(ally.x - recipient.x, ally.y - recipient.y) <= 260) {
              ally.hp = Math.min(ally.maxHp, ally.hp + 120);
              ally.shield = Math.min(ally.maxShield, ally.shield + 100);
              spawnEffect(ctx.effects, 'heal', ally.x, ally.y, ally.radius + 16, 0.3, '#34D399');
            }
          }
        }
        break;
      }
    }
  }

  private applyPickup(fighter: Fighter, pickup: PickupEntity, ctx: PickupCollectContext): void {
    const def = PICKUP_DEFS[pickup.type];
    const vol = ctx.soundVolumeForPoint(fighter.x, fighter.y);
    pickup.active = false;
    pickup.respawnTimer = pickup.maxRespawnTime;

    if (pickup.type === 'health_box') {
      const missing = fighter.maxHp - fighter.hp;
      const healed = Math.min(missing, def.healAmount ?? 420);
      fighter.hp += healed;
      fighter.healFlashTimer = 0.48;
      fighter.lastPickupLabel = `+${Math.round(healed)} Health`;
      fighter.lastPickupColor = def.color;
      fighter.lastPickupTimer = 2.4;
      spawnEffect(ctx.effects, 'heal', fighter.x, fighter.y, fighter.radius + 26, 0.45, def.color);
      if (ctx.particles) {
        spawnParticleBurst(ctx.particles, fighter.x, fighter.y, 7, '#34D399', {
          minSpeed: 35,
          maxSpeed: 95,
          minSize: 4,
          maxSize: 6.5,
          life: 0.55,
          shape: 'plus',
        });
      }
      spawnFloatingText(ctx.floatingTexts, fighter.x, fighter.y, `+${Math.round(healed)} HP`, '#34D399', 1.15);
      audio.playPickup('health', vol);
    } else if (pickup.type === 'med_kit') {
      const missing = fighter.maxHp - fighter.hp;
      const healed = Math.min(missing, def.healAmount ?? 650);
      fighter.hp += healed;
      fighter.poisonTimer = 0;
      fighter.slowTimer = 0;
      fighter.slowAmount = 0;
      fighter.healFlashTimer = 0.58;
      fighter.lastPickupLabel = `Med Kit (+${Math.round(healed)} HP)`;
      fighter.lastPickupColor = def.color;
      fighter.lastPickupTimer = 2.6;
      spawnEffect(ctx.effects, 'heal', fighter.x, fighter.y, fighter.radius + 32, 0.5, '#F87171');
      if (ctx.particles) {
        spawnParticleBurst(ctx.particles, fighter.x, fighter.y, 10, '#FCA5A5', {
          minSpeed: 40,
          maxSpeed: 115,
          minSize: 4,
          maxSize: 7,
          life: 0.6,
          shape: 'plus',
        });
      }
      spawnFloatingText(ctx.floatingTexts, fighter.x, fighter.y, `MED KIT +${Math.round(healed)}`, '#FCA5A5', 1.2);
      audio.playPickup('medkit', vol);
    } else if (pickup.type === 'shield_box') {
      const missing = fighter.maxShield - fighter.shield;
      const gained = Math.min(missing, def.shieldAmount ?? 320);
      fighter.shield += gained;
      fighter.shieldFlashTimer = 0.48;
      fighter.lastPickupLabel = `+${Math.round(gained)} Shield`;
      fighter.lastPickupColor = def.color;
      fighter.lastPickupTimer = 2.4;
      spawnEffect(ctx.effects, 'shield_up', fighter.x, fighter.y, fighter.radius + 28, 0.45, def.color);
      if (ctx.particles) {
        spawnParticleBurst(ctx.particles, fighter.x, fighter.y, 7, '#38BDF8', {
          minSpeed: 45,
          maxSpeed: 115,
          minSize: 3,
          maxSize: 5.5,
          life: 0.48,
          shape: 'spark',
        });
      }
      spawnFloatingText(ctx.floatingTexts, fighter.x, fighter.y, `+${Math.round(gained)} SHIELD`, '#38BDF8', 1.15);
      audio.playPickup('shield', vol);
    } else if (pickup.type === 'barrier_box') {
      const bHp = def.barrierHp ?? 460;
      const bDur = def.barrierDuration ?? 8.5;
      fighter.barrierHp = bHp;
      fighter.barrierMaxHp = bHp;
      fighter.barrierTimer = bDur;
      fighter.barrierMaxDuration = bDur;
      fighter.shieldFlashTimer = 0.52;
      fighter.lastPickupLabel = `Energy Barrier (${bHp})`;
      fighter.lastPickupColor = def.color;
      fighter.lastPickupTimer = 2.6;
      spawnEffect(ctx.effects, 'barrier_up', fighter.x, fighter.y, fighter.radius + 34, 0.5, def.color);
      if (ctx.particles) {
        spawnParticleBurst(ctx.particles, fighter.x, fighter.y, 9, '#E879F9', {
          minSpeed: 55,
          maxSpeed: 135,
          minSize: 3.5,
          maxSize: 6,
          life: 0.52,
          shape: 'spark',
        });
      }
      spawnFloatingText(ctx.floatingTexts, fighter.x, fighter.y, 'BARRIER ACTIVE!', '#E879F9', 1.2);
      audio.playPickup('barrier', vol);
    } else if (pickup.type === 'ammo_box') {
      for (const s of fighter.weaponSlots) {
        s.ammo = s.maxAmmo;
        s.reloading = false;
        s.reloadTimer = 0;
        s.refillDelayTimer = 0;
        s.refillTimer = 0;
        s.cooldownTimer = Math.min(s.cooldownTimer, 0.1);
      }
      fighter.lastPickupLabel = 'All Weapons Refilled!';
      fighter.lastPickupColor = def.color;
      fighter.lastPickupTimer = 2.4;
      spawnEffect(ctx.effects, 'ring', fighter.x, fighter.y, fighter.radius + 26, 0.35, def.color);
      spawnFloatingText(ctx.floatingTexts, fighter.x, fighter.y, 'AMMO FULL!', '#FCD34D', 1.15);
      audio.playPickup('ammo', vol);
    } else if (def.weaponCategory) {
      const quality = pickup.quality ?? 'medium';
      const isGoldenVault = pickup.lockedByObstacleId === 'museum_glass_display' || quality === 'golden';
      const targetSlot = isGoldenVault
        ? fighter.weaponSlots[fighter.activeWeaponIdx] ?? fighter.weaponSlots[0]
        : fighter.weaponSlots.find((s) => s.weaponId === def.weaponCategory);

      if (targetSlot) {
        const curRank = TIER_RANK[targetSlot.tier ?? 'low'];
        if (TIER_RANK[quality] > curRank) {
          targetSlot.tier = quality;
        }
        targetSlot.ammo = targetSlot.maxAmmo;
        targetSlot.reloading = false;
        targetSlot.reloadTimer = 0;
      } else {
        const activeSlot = fighter.weaponSlots[fighter.activeWeaponIdx] ?? fighter.weaponSlots[0];
        if (activeSlot) {
          const variant = getSlotWeaponVariant(fighter.charDef, def.weaponCategory);
          const stats = getCharacterWeaponStats(fighter.charDef, def.weaponCategory, variant);
          activeSlot.weaponId = def.weaponCategory;
          activeSlot.variant = variant;
          activeSlot.tier = quality;
          activeSlot.maxAmmo = stats.clipSize;
          activeSlot.ammo = stats.clipSize;
          activeSlot.reloading = false;
          activeSlot.reloadTimer = 0;
          activeSlot.reloadDuration = stats.reloadTime;
          activeSlot.refillDuration = stats.refillTime;
          activeSlot.cooldownTimer = 0;
          activeSlot.maxCooldown = stats.cooldown;
        }
      }

      if (isGoldenVault) {
        for (const s of fighter.weaponSlots) {
          s.ammo = s.maxAmmo;
          s.reloading = false;
        }
        fighter.frenzyTimer = Math.max(fighter.frenzyTimer, 5.0);
        fighter.lastPickupLabel = 'GOLDEN WEAPON EQUIPPED!';
        fighter.lastPickupColor = '#FACC15';
        fighter.lastPickupTimer = 3.2;
        spawnEffect(ctx.effects, 'barrier_up', fighter.x, fighter.y, fighter.radius + 42, 0.55, '#FACC15');
        spawnFloatingText(ctx.floatingTexts, fighter.x, fighter.y, 'GOLDEN WEAPON!', '#FACC15', 1.35);
      } else {
        const tierPrefix = quality.toUpperCase();
        fighter.lastPickupLabel = `${tierPrefix} ${def.label}`;
        fighter.lastPickupColor = quality === 'high' ? '#A855F7' : def.color;
        fighter.lastPickupTimer = 2.4;
        spawnEffect(ctx.effects, 'ring', fighter.x, fighter.y, fighter.radius + 26, 0.35, def.color);
        spawnFloatingText(ctx.floatingTexts, fighter.x, fighter.y, `${tierPrefix} ${def.shortLabel}`, def.accentColor, 1.15);
      }
      audio.playPickup('weapon', vol);
    }
  }

  public findNearestRelevantPickup(
    fighter: Fighter,
    maxDist: number,
    map?: ArenaMap
  ): { pickup: PickupEntity; dist: number } | null {
    let best: PickupEntity | null = null;
    let bestDist = maxDist;
    for (const pk of this.pickups) {
      if (!pk.active) continue;
      if (!this.canFighterCollect(fighter, pk, map)) continue;
      const d = Math.hypot(pk.x - fighter.x, pk.y - fighter.y);
      if (d < bestDist) {
        bestDist = d;
        best = pk;
      }
    }
    return best ? { pickup: best, dist: bestDist } : null;
  }
}
