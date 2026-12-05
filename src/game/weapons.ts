import { CharacterDef, WeaponDef, WeaponId, WeaponVariantId } from './types';

export interface WeaponVariantDef {
  id: WeaponVariantId;
  weaponId: WeaponId;
  label: string;
  description: string;
  damageMult?: number;
  cooldownMult?: number;
  reloadMult?: number;
  rangeBonus?: number;
  speedMult?: number;
  spreadMult?: number;
  clipBonus?: number;
  chargeTimeMult?: number;
  knockbackMult?: number;
  minFalloffOverride?: number;
  burstCount?: number;
  pelletCountOverride?: number;
  instantFire?: boolean;
  rainArrows?: number;
  rollingBomb?: boolean;
  fullCircleSwing?: boolean;
  piercing?: boolean;
}

export const WEAPON_VARIANTS: Record<WeaponVariantId, WeaponVariantDef> = {
  // SHOTGUN VARIANTS
  burst: {
    id: 'burst',
    weaponId: 'shotgun',
    label: 'Burst',
    description: 'Fires two rapid-fire scatter blasts per trigger pull for heavy close-range burst.',
    damageMult: 0.64,
    burstCount: 2,
    cooldownMult: 1.05,
  },
  long_barrel: {
    id: 'long_barrel',
    weaponId: 'shotgun',
    label: 'Long Barrel',
    description: 'Tightens pellet spread, boosts velocity, increases range by +38%, and reduces falloff.',
    spreadMult: 0.54,
    rangeBonus: 120,
    speedMult: 1.24,
    minFalloffOverride: 0.68,
    damageMult: 1.05,
  },
  extra_ammo: {
    id: 'extra_ammo',
    weaponId: 'shotgun',
    label: 'Extra Ammo',
    description: 'Increases ammo capacity (+1) and speeds up reloading and auto-refill.',
    clipBonus: 1,
    reloadMult: 0.84,
  },

  // SPEAR VARIANTS
  single_shot: {
    id: 'single_shot',
    weaponId: 'spear',
    label: 'Single Shot',
    description: 'Balanced combat spear: fast melee thrust up close or quick returning lance at range.',
  },
  swing_360: {
    id: 'swing_360',
    weaponId: 'spear',
    label: '360-Degree Swing',
    description: 'Sweeps close-range thrust in a full 360° ring, striking all surrounding foes.',
    fullCircleSwing: true,
    damageMult: 1.06,
    knockbackMult: 1.2,
  },
  double_swing: {
    id: 'double_swing',
    weaponId: 'spear',
    label: 'Double Swing',
    description: 'Performs two rapid consecutive spear strikes or throws per trigger.',
    damageMult: 0.65,
    burstCount: 2,
    cooldownMult: 1.08,
  },
  focus_throw: {
    id: 'focus_throw',
    weaponId: 'spear',
    label: 'Focus Throw',
    description: 'Piercing long-range lance with +125 range, +25% velocity, and bonus impact damage.',
    rangeBonus: 125,
    speedMult: 1.25,
    damageMult: 1.1,
    piercing: true,
  },
  spartan_spear: {
    id: 'spartan_spear',
    weaponId: 'spear',
    label: 'Spartan Spear',
    description: 'Heavy frontline spear with +18% damage, +45% knockback, and forward battle momentum.',
    damageMult: 1.18,
    knockbackMult: 1.45,
    cooldownMult: 1.04,
  },

  // BOW VARIANTS
  precision_shot: {
    id: 'precision_shot',
    weaponId: 'bow',
    label: 'Precision Shooting',
    description: 'Fast draw (-25% charge time), +145 range, +30% arrow velocity, and piercing crits.',
    chargeTimeMult: 0.75,
    rangeBonus: 145,
    speedMult: 1.3,
    damageMult: 1.08,
    piercing: true,
  },
  snapshot: {
    id: 'snapshot',
    weaponId: 'bow',
    label: 'Snapshot',
    description: 'Instant quick-draw arrow firing at 125% power immediately with faster cooldown.',
    instantFire: true,
    damageMult: 1.22,
    speedMult: 1.18,
    cooldownMult: 0.85,
  },
  rain_of_arrows: {
    id: 'rain_of_arrows',
    weaponId: 'bow',
    label: 'Rain of Arrows',
    description: 'Launches an arcing volley that showers 4 arrows down across the target zone.',
    rainArrows: 4,
    damageMult: 0.44,
    instantFire: true,
    cooldownMult: 1.08,
  },
  multi_shot: {
    id: 'multi_shot',
    weaponId: 'bow',
    label: 'Multi Shot',
    description: 'Fires 3 arrows in a wide fan spread per release for broad area coverage.',
    pelletCountOverride: 3,
    spreadMult: 24,
    damageMult: 0.56,
  },

  // BOMB / GRENADE VARIANTS
  cast: {
    id: 'cast',
    weaponId: 'bomb',
    label: 'Cast',
    description: 'High-arc lobbed grenade that clears walls and bushes before AoE detonation.',
  },
  rolling: {
    id: 'rolling',
    weaponId: 'bomb',
    label: 'Rolling Bomb',
    description: 'Ground-rolling bomb that rebounds off walls and detonates on enemy contact.',
    rollingBomb: true,
    speedMult: 1.16,
    rangeBonus: 70,
  },
};

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  bow: {
    id: 'bow',
    category: 'bow',
    name: 'Bow',
    displayName: 'Bow & Arrow',
    pattern: 'bow',
    damage: 215,
    pellets: 1,
    spreadAngle: 0.012,
    range: 620,
    effectiveRange: 540,
    cooldown: 0.56,
    projectileSpeed: 900,
    projectileSize: 6.5,
    clipSize: 2,
    reloadTime: 1.15,
    knockback: 72,
    maxChargeTime: 0.85,
    chargeDamageMult: 1.65,
    chargeSpeedMult: 1.48,
    color: '#F97316',
    trailColor: '#FED7AA',
    description: 'Long-range precision bow. Hold to draw for higher arrow velocity and up to 165% damage.',
  },
  spear: {
    id: 'spear',
    category: 'spear',
    name: 'Spear',
    displayName: 'Combat Spear',
    pattern: 'spear',
    damage: 255,
    pellets: 1,
    spreadAngle: 0.018,
    range: 455,
    effectiveRange: 340,
    cooldown: 0.74,
    projectileSpeed: 840,
    projectileSize: 9,
    clipSize: 3,
    reloadTime: 1.32,
    knockback: 115,
    thrustRange: 98,
    thrustAngle: 0.62,
    thrustDamageMult: 1.18,
    returnSpeed: 1080,
    recoveryBonus: 0.24,
    color: '#38BDF8',
    trailColor: '#BAE6FD',
    description: 'Close-range thrust lunge when foes are near, or thrown mid-range lance that returns to recover cooldown.',
  },
  shotgun: {
    id: 'shotgun',
    category: 'shotgun',
    name: 'Shotgun',
    displayName: 'Scattergun',
    pattern: 'shotgun',
    damage: 74,
    pellets: 6,
    spreadAngle: 0.54,
    range: 310,
    effectiveRange: 175,
    cooldown: 0.86,
    projectileSpeed: 770,
    projectileSize: 5.5,
    clipSize: 2,
    reloadTime: 1.38,
    knockback: 185,
    minFalloff: 0.4,
    color: '#FBBF24',
    trailColor: '#FDE68A',
    description: 'Close-quarters 6-pellet spread blast with per-pellet distance falloff and knockback.',
  },
  bomb: {
    id: 'bomb',
    category: 'grenade',
    name: 'Grenade',
    displayName: 'Frag Grenade',
    pattern: 'bomb',
    damage: 310,
    pellets: 1,
    spreadAngle: 0.025,
    range: 470,
    effectiveRange: 360,
    cooldown: 0.98,
    projectileSpeed: 560,
    projectileSize: 11,
    clipSize: 2,
    reloadTime: 1.56,
    splashRadius: 122,
    knockback: 225,
    fuseTime: 0.72,
    friendlyFire: false,
    color: '#EF4444',
    trailColor: '#FDBA74',
    description: 'Lobbed arcing grenade that clears low cover and ticks on a fuse before AoE detonation.',
  },
};

export interface ResolvedWeaponStats {
  def: WeaponDef;
  variantDef: WeaponVariantDef;
  damage: number;
  pellets: number;
  spreadAngle: number;
  clipSize: number;
  range: number;
  effectiveRange: number;
  cooldown: number;
  reloadTime: number;
  refillTime: number;
  projectileSpeed: number;
  splashRadius: number;
  knockback: number;
  maxChargeTime: number;
  chargeDamageMult: number;
  chargeSpeedMult: number;
  thrustRange: number;
  thrustAngle: number;
  thrustDamage: number;
  fuseTime: number;
  minFalloff: number;
  burstCount: number;
  instantFire: boolean;
  rainArrows: number;
  rollingBomb: boolean;
  piercing: boolean;
}

export function getSlotWeaponVariant(charDef: CharacterDef, weaponId: WeaponId): WeaponVariantId {
  const idx = charDef.weapons.indexOf(weaponId);
  if (idx >= 0 && charDef.weaponVariants?.[idx]) {
    const v = charDef.weaponVariants[idx];
    // extra_ammo variant applies to both shotgun and bomb
    if (v === 'extra_ammo' || v === 'single_shot' || WEAPON_VARIANTS[v]?.weaponId === weaponId) {
      return v;
    }
  }
  return weaponId === 'shotgun' ? 'burst' : weaponId === 'bomb' ? 'cast' : 'single_shot';
}

export function getVariantLabel(variantId: WeaponVariantId, weaponId: WeaponId): string {
  if (variantId === 'extra_ammo') return 'Extra Ammo';
  if (variantId === 'single_shot') return 'Single Shot';
  return WEAPON_VARIANTS[variantId]?.label ?? WEAPONS[weaponId].name;
}

export function getVariantDescription(variantId: WeaponVariantId, weaponId: WeaponId): string {
  if (variantId === 'extra_ammo') {
    return weaponId === 'bomb'
      ? 'Carries +1 extra grenade charge and reloads faster.'
      : 'Carries +1 extra shell and reloads faster.';
  }
  if (variantId === 'single_shot') {
    return weaponId === 'bow'
      ? 'Balanced precision draw bow with strong charge scaling.'
      : 'Balanced combat spear: fast melee thrust up close or returning thrown lance.';
  }
  return WEAPON_VARIANTS[variantId]?.description ?? WEAPONS[weaponId].description;
}

export function getCharacterWeaponStats(
  charDef: CharacterDef,
  weaponId: WeaponId,
  explicitVariant?: WeaponVariantId
): ResolvedWeaponStats {
  const base = WEAPONS[weaponId];
  const mod = charDef.weaponModifiers?.[weaponId];
  const variantId = explicitVariant ?? getSlotWeaponVariant(charDef, weaponId);
  const v = WEAPON_VARIANTS[variantId] ?? WEAPON_VARIANTS.single_shot;
  const globalReloadMult = charDef.id === 'nix' ? 0.75 : charDef.id === 'faye' ? 0.8 : 1.0;

  // Apply extra_ammo consistently to both Shotgun and Bomb
  const isExtraAmmo = variantId === 'extra_ammo';
  const vClipBonus = isExtraAmmo ? 1 : (v.clipBonus ?? 0);
  const vReloadMult = isExtraAmmo ? 0.84 : (v.reloadMult ?? 1.0);
  const vDamageMult = v.damageMult ?? 1.0;
  const vCooldownMult = v.cooldownMult ?? 1.0;
  const vRangeBonus = v.rangeBonus ?? 0;
  const vSpeedMult = v.speedMult ?? 1.0;
  const vSpreadMult = v.spreadMult ?? 1.0;

  const damage = base.damage * charDef.damageMult * (mod?.damageMult ?? 1.0) * vDamageMult;
  const pellets = v.pelletCountOverride ?? Math.max(1, base.pellets + (mod?.pelletsBonus ?? 0));
  const spreadAngle = base.spreadAngle * vSpreadMult;
  const clipSize = base.clipSize + vClipBonus;
  const range = Math.max(180, base.range + charDef.rangeBonus + (mod?.rangeBonus ?? 0) + vRangeBonus);
  const effectiveRange = Math.min(
    range,
    base.effectiveRange + charDef.rangeBonus * 0.7 + (mod?.rangeBonus ?? 0) * 0.65 + vRangeBonus * 0.8
  );
  const cooldown = Math.max(0.24, base.cooldown * (mod?.cooldownMult ?? 1.0) * vCooldownMult);
  const reloadTime = Math.max(0.55, base.reloadTime * globalReloadMult * (mod?.reloadMult ?? 1.0) * vReloadMult);
  const refillTime = Math.max(0.68, reloadTime * 1.15);
  const projectileSpeed = base.projectileSpeed * (mod?.speedMult ?? 1.0) * vSpeedMult;
  const splashRadius = (base.splashRadius ?? 0) + (mod?.splashBonus ?? 0);
  const maxChargeTime = Math.max(
    0.35,
    ((base.maxChargeTime ?? 0.85) / (1 + (mod?.chargeSpeedBonus ?? 0))) * (v.chargeTimeMult ?? 1.0)
  );

  return {
    def: base,
    variantDef: v,
    damage,
    pellets,
    spreadAngle,
    clipSize,
    range,
    effectiveRange,
    cooldown,
    reloadTime,
    refillTime,
    projectileSpeed,
    splashRadius,
    knockback: (base.knockback ?? 0) * (v.knockbackMult ?? 1.0),
    maxChargeTime,
    chargeDamageMult: base.chargeDamageMult ?? 1.65,
    chargeSpeedMult: base.chargeSpeedMult ?? 1.48,
    thrustRange: base.thrustRange ?? 98,
    thrustAngle: v.fullCircleSwing ? Math.PI : (base.thrustAngle ?? 0.62),
    thrustDamage: damage * (base.thrustDamageMult ?? 1.18),
    fuseTime: base.fuseTime ?? 0.72,
    minFalloff: v.minFalloffOverride ?? base.minFalloff ?? 0.4,
    burstCount: v.burstCount ?? 1,
    instantFire: v.instantFire ?? false,
    rainArrows: v.rainArrows ?? 0,
    rollingBomb: v.rollingBomb ?? false,
    piercing: v.piercing ?? false,
  };
}
