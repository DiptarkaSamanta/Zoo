export type ScreenState = 'MAIN_MENU' | 'CHARACTER_SELECT' | 'PLAYING' | 'PAUSED' | 'VICTORY' | 'DEFEAT';

export type GameMode = 'battle_royale' | 'team_2' | 'team_3' | 'biome_explorer';

export type WeaponId = 'bow' | 'spear' | 'shotgun' | 'bomb';

export type WeaponCategory = 'bow' | 'spear' | 'shotgun' | 'grenade';

export type CharacterId = string;

export type BotProfile = 'AGGRESSIVE' | 'DEFENSIVE' | 'TACTICAL' | 'SNIPER' | 'HUNTER' | 'SURVIVOR';

export type CombatCategory =
  | 'Fighter'
  | 'Tank'
  | 'Assassin'
  | 'Sniper'
  | 'Support'
  | 'Trapper'
  | 'Skirmisher';

export type CharacterDifficulty = 'Easy' | 'Medium' | 'Hard';

export type ShotgunVariant = 'burst' | 'long_barrel' | 'extra_ammo';
export type SpearVariant = 'single_shot' | 'swing_360' | 'double_swing' | 'focus_throw' | 'spartan_spear';
export type BowVariant = 'single_shot' | 'precision_shot' | 'snapshot' | 'rain_of_arrows' | 'multi_shot';
export type BombVariant = 'cast' | 'rolling' | 'extra_ammo';
export type WeaponVariantId = ShotgunVariant | SpearVariant | BowVariant | BombVariant;

export type GraphicsQuality = 'high' | 'medium' | 'low';

export interface KeyBindings {
  up: string;
  down: string;
  left: string;
  right: string;
  slot1: string;
  slot2: string;
  slot3: string;
  ability: string;
  reload: string;
  zoomIn: string;
  zoomOut: string;
  toggleTilt: string;
  interact: string;
}

export interface GameSettings {
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  graphicsQuality: GraphicsQuality;
  cameraSensitivity: number;
  fullscreen: boolean;
  tutorialSeen: boolean;
  keybinds: KeyBindings;
}

export interface WeaponDef {
  id: WeaponId;
  category: WeaponCategory;
  name: string;
  displayName: string;
  pattern: 'bow' | 'spear' | 'shotgun' | 'bomb';
  damage: number;
  pellets: number;
  spreadAngle: number;
  range: number;
  effectiveRange: number;
  cooldown: number;
  projectileSpeed: number;
  projectileSize: number;
  clipSize: number;
  reloadTime: number;
  splashRadius?: number;
  knockback?: number;
  // Category-specific parameters
  minFalloff?: number; // Shotgun distance falloff floor (0..1)
  thrustRange?: number; // Spear melee thrust reach
  thrustAngle?: number; // Spear melee cone half-angle (radians)
  thrustDamageMult?: number; // Spear close-range thrust damage multiplier
  returnSpeed?: number; // Spear return velocity
  recoveryBonus?: number; // Cooldown refund on spear catch
  maxChargeTime?: number; // Bow hold-to-charge duration (s)
  chargeDamageMult?: number; // Bow max charge damage multiplier
  chargeSpeedMult?: number; // Bow max charge speed multiplier
  fuseTime?: number; // Grenade ground fuse timer after landing (s)
  friendlyFire?: boolean; // Grenade self-damage toggle
  color: string;
  trailColor: string;
  description: string;
}

export interface WeaponStatModifier {
  damageMult?: number;
  cooldownMult?: number;
  rangeBonus?: number;
  reloadMult?: number;
  speedMult?: number;
  pelletsBonus?: number;
  splashBonus?: number;
  chargeSpeedBonus?: number;
}

export type CharacterWeaponModifiers = Partial<Record<WeaponId, WeaponStatModifier>>;

export type AbilityArchetype =
  | 'wrestle_slam'
  | 'log_barrier'
  | 'jump_smash'
  | 'stampede_charge'
  | 'flight_toggle'
  | 'euca_leap'
  | 'coconut_chaos'
  | 'rolling_thunder'
  | 'charge_chomp'
  | 'king_roar'
  | 'claw_grapple'
  | 'spiky_trap'
  | 'sneak_strike'
  | 'ink_splash'
  | 'blood_chomp'
  | 'hydro_pull'
  | 'frost_slide'
  | 'vampire_flight'
  | 'poison_pounce'
  | 'alpha_howl'
  | 'brisk_whiskers'
  | 'acrobatic_bounce'
  | 'camouflage'
  | 'snow_charge'
  | 'heal_eggs'
  | 'rat_swarm'
  | 'steal_strike'
  | 'sky_stretch'
  | 'double_jump'
  | 'venom_vise'
  | 'burrow_swim'
  | 'fox_dash'
  | 'eat_grass'
  | 'blinding_spit'
  | 'tag_kick'
  | 'high_ground'
  | 'canny_dash'
  | 'scary_crow'
  | 'bomb_dive'
  | 'mesmerize'
  | 'poison_pound'
  | 'tongue_kiss'
  | 'horn_erang'
  | 'iron_shell'
  | 'hyper_hop'
  | 'arm_recall'
  | 'rude_swoop'
  | 'honey_turret'
  | 'gigi_rhythm'
  | 'snowballs'
  | 'fortissimo'
  | 'performer_songs'
  | 'horn_charge';

export type EarStyle =
  | 'round'
  | 'mane'
  | 'pointed'
  | 'long'
  | 'none'
  | 'crest'
  | 'horn'
  | 'beak'
  | 'tusk'
  | 'fin'
  | 'frill'
  | 'antler';

export type TailStyle =
  | 'tuft'
  | 'stub'
  | 'stripe'
  | 'long'
  | 'bushy'
  | 'shell'
  | 'croc'
  | 'flat'
  | 'fan'
  | 'sting'
  | 'tentacle'
  | 'star'
  | 'none';

export interface CharacterDef {
  id: CharacterId;
  name: string;
  title: string;
  species: string;
  combatCategory: CombatCategory;
  combatStyle: string;
  difficulty: CharacterDifficulty;
  unlockLeague: number;
  weapons: [WeaponId, WeaponId, WeaponId];
  weaponVariants: [WeaponVariantId, WeaponVariantId, WeaponVariantId];
  abilityType: AbilityArchetype;
  maxHp: number;
  maxShield: number;
  shieldRegenRate?: number;
  speed: number;
  damageMult: number;
  weaponDamageMult?: number;
  abilityDamageMult?: number;
  critChance?: number;
  critMult?: number;
  defenseMult: number;
  rangeBonus: number;
  abilityCooldown: number;
  abilityRange: number;
  weaponModifiers?: CharacterWeaponModifiers;
  passiveName: string;
  passiveDesc: string;
  activeName: string;
  activeDesc: string;
  primalName: string;
  primalDesc: string;
  primalEnabled?: boolean;
  imageRef: string;
  animationSet: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  earStyle: EarStyle;
  tailStyle: TailStyle;
}

export interface Vec2 {
  x: number;
  y: number;
}

export interface WeaponSlotState {
  weaponId: WeaponId;
  variant: WeaponVariantId;
  tier?: 'low' | 'medium' | 'high' | 'golden';
  ammo: number;
  maxAmmo: number;
  reloading: boolean;
  reloadTimer: number;
  reloadDuration: number;
  refillDelayTimer: number;
  refillTimer: number;
  refillDuration: number;
  cooldownTimer: number;
  maxCooldown: number;
  burstRemaining?: number;
  burstTimer?: number;
  burstAimX?: number;
  burstAimY?: number;
  burstChargeRatio?: number;
}

export type CharacterPose =
  | 'idle'
  | 'walk'
  | 'run'
  | 'attack'
  | 'switch'
  | 'hurt'
  | 'knockback'
  | 'ability'
  | 'complete'
  | 'heal'
  | 'shield'
  | 'death'
  | 'victory';

export interface Fighter {
  id: string;
  name: string;
  isPlayer: boolean;
  isMinion: boolean;
  minionKind?: 'rat' | 'star' | 'bee' | 'gigi' | 'crow' | 'joey';
  ownerId?: string;
  teamId?: number;
  charDef: CharacterDef;
  primalEnabled?: boolean;
  weaponSlots: WeaponSlotState[];
  activeWeaponIdx: number;
  chameleonWeaponTimer: number;
  chameleonSlot?: WeaponSlotState;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  angle: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  // Special temporary energy barrier (absorbs damage before Shield & Health)
  barrierHp: number;
  barrierMaxHp: number;
  barrierTimer: number;
  barrierMaxDuration: number;
  alive: boolean;
  kills: number;
  damageDealt: number;
  abilityTimer: number;
  abilityMaxCooldown: number;
  abilityCharges: number;
  abilityMaxCharges: number;
  chargeRechargeTimer: number;
  walkPhase: number;
  idlePhase: number;
  recoil: number;
  hitFlash: number;
  // Stage 6 animation state timers
  weaponSwitchTimer: number;
  knockbackTimer: number;
  knockbackDirX: number;
  knockbackDirY: number;
  abilityAnimTimer: number;
  abilityCompleteTimer: number;
  healFlashTimer: number;
  shieldFlashTimer: number;
  attackSwingTimer: number;
  victoryTimer: number;
  // Active weapon animation/charge state
  isChargingBow: boolean;
  bowCharge: number; // 0..1
  botChargeGoal: number;
  thrustAnimTimer: number;
  thrustAngle: number;
  spearReturningCount: number;
  lastPickupLabel?: string;
  lastPickupColor?: string;
  lastPickupTimer: number;
  inBush: boolean;
  inWater: boolean;
  revealedTimer: number;
  forestHidden: boolean;
  forestRevealTimer: number;
  // Status effects & buffs
  slowTimer: number;
  slowAmount: number;
  poisonTimer: number;
  poisonDps: number;
  poisonAttackerId?: string;
  stunTimer: number;
  fearTimer: number;
  fearSourceX: number;
  fearSourceY: number;
  blindTimer: number;
  weakTimer: number;
  armorBreakTimer: number;
  antiHealTimer: number;
  stinkTimer: number;
  chillStacks: number;
  chillTimer: number;
  markedTargetId?: string;
  markedTimer: number;
  outOfCombatTimer: number;
  joeyRespawnTimer: number;
  gigiRespawnTimer: number;
  // Buffs & active states
  stealthTimer: number;
  bushExitStealthTimer: number;
  shellTimer: number;
  invulnTimer: number;
  frenzyTimer: number;
  rageTimer: number;
  speedBoostTimer: number;
  speedBoostAmount: number;
  highGroundTimer: number;
  perchTimer: number;
  whiskerTimer: number;
  whiskerStacks: number;
  angryMeter: number;
  songMode: number;
  songTimer: number;
  flightMode: boolean;
  coconutCount: number;
  pacoAvoidTimer: number;
  clawPassiveTimer: number;
  auraPassiveTimer: number;
  minionSpawnTimer: number;
  waterCharge: number;
  gallopTimer: number;
  airborneTimer: number;
  airborneDuration: number;
  airborneStartX: number;
  airborneStartY: number;
  airborneEndX: number;
  airborneEndY: number;
  airborneType: 'none' | 'smash' | 'leap' | 'burrow' | 'swoop' | 'hop' | 'bounce';
  dashTimer: number;
  dashVx: number;
  dashVy: number;
  dashType: 'none' | 'stampede' | 'roll' | 'bite' | 'snow' | 'dash' | 'horn' | 'canny' | 'tag';
  dashHitIds: Set<string>;
  minionLifeTimer: number;
  // AI fields
  aiProfile?: BotProfile;
  aiState?: 'roam' | 'chase' | 'retreat' | 'ambush' | 'storm' | 'pickup';
  aiTargetId?: string | null;
  aiGoalX?: number;
  aiGoalY?: number;
  aiDecisionTimer?: number;
  aiStuckTimer?: number;
  aiLastX?: number;
  aiLastY?: number;
  aiDetourAngle?: number;
  aiDetourTimer?: number;
  aiStrafeDir?: number;
}

export interface Projectile {
  id: string;
  ownerId: string;
  x: number;
  y: number;
  startX: number;
  startY: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  range: number;
  traveled: number;
  weaponId: WeaponId;
  variant?: WeaponVariantId;
  pattern: 'bow' | 'spear' | 'shotgun' | 'bomb' | 'boomerang' | 'hook' | 'snowball' | 'coconut' | 'spit' | 'water';
  rolling?: boolean;
  piercing?: boolean;
  rainTargetX?: number;
  rainTargetY?: number;
  color: string;
  trailColor: string;
  splashRadius: number;
  knockback: number;
  slowFactor: number;
  slowDuration: number;
  poisonDps: number;
  poisonDuration: number;
  stunDuration: number;
  blindDuration: number;
  weakDuration: number;
  stinkDuration: number;
  pullToOwner: boolean;
  grappleOwner: boolean;
  returning?: boolean;
  returnSlotIdx?: number;
  returnRecovery?: number;
  minFalloff?: number;
  bowChargeRatio?: number;
  landed?: boolean;
  fuseTimer?: number;
  maxFuseTime?: number;
  fuseBeepTimer?: number;
  friendlyFire?: boolean;
  hitIds: Set<string>;
  flightDuration?: number;
  flightElapsed?: number;
  isCrit?: boolean;
  life: number;
}

export type PickupType =
  | 'health_box'
  | 'shield_box'
  | 'barrier_box'
  | 'med_kit'
  | 'ammo_box'
  | 'weapon_bow'
  | 'weapon_spear'
  | 'weapon_shotgun'
  | 'weapon_bomb';

export interface PickupDef {
  type: PickupType;
  label: string;
  shortLabel: string;
  healAmount?: number;
  shieldAmount?: number;
  barrierHp?: number;
  barrierDuration?: number;
  ammoRefillAll?: boolean;
  weaponCategory?: WeaponId;
  respawnTime: number;
  maxActive: number;
  radius: number;
  color: string;
  accentColor: string;
}

export interface PickupEntity {
  id: string;
  type: PickupType;
  x: number;
  y: number;
  radius: number;
  active: boolean;
  respawnTimer: number;
  maxRespawnTime: number;
  bobPhase: number;
  quality?: 'low' | 'medium' | 'high' | 'golden';
  lockedByObstacleId?: string;
  oneTime?: boolean;
}

export interface GroundHazard {
  id: string;
  ownerId: string;
  type: 'ice' | 'poison' | 'quill' | 'egg' | 'ink' | 'scarecrow' | 'hive' | 'music' | 'wall';
  x: number;
  y: number;
  radius: number;
  width?: number;
  height?: number;
  damage: number;
  heal?: number;
  hp?: number;
  maxHp?: number;
  life: number;
  maxLife: number;
  tickTimer: number;
  armedTimer?: number;
  reflects?: boolean;
  level?: number;
  beeCooldown?: number;
  color: string;
}

export interface BarrierRuleConfig {
  blocksWeapons: boolean;
  blocksAbilities: boolean;
  blocksExplosives: boolean;
  blocksMelee: boolean;
}

export interface VisualEffect {
  id: string;
  type:
    | 'ring'
    | 'explosion'
    | 'hit'
    | 'muzzle'
    | 'slash'
    | 'thrust'
    | 'smoke'
    | 'death'
    | 'frost'
    | 'roar'
    | 'smash'
    | 'poison'
    | 'dust'
    | 'heal'
    | 'shield_up'
    | 'shield_break'
    | 'barrier_up'
    | 'barrier_break';
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
  angle?: number;
}

export interface Particle {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  endSize: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  shape: 'circle' | 'spark' | 'plus' | 'note' | 'chunk' | 'afterimage';
  rotation?: number;
  vRot?: number;
  label?: string;
}

export interface FloatingText {
  id: string;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface KillFeedItem {
  id: string;
  killerName: string;
  victimName: string;
  weaponName: string;
  isStorm: boolean;
  timestamp: number;
}

export type ObstacleType =
  | 'tree'
  | 'rock'
  | 'building'
  | 'crate'
  | 'barrel'
  | 'chest'
  | 'golden_stump'
  | 'mesa'
  | 'lion_statue'
  | 'ruin'
  | 'stump'
  | 'log'
  | 'pillar'
  | 'display_stand'
  | 'glass_display'
  | 'wall'
  | 'igloo_wall'
  | 'house_wall'
  | 'iceberg'
  | 'fountain'
  | 'cave';

export interface MapObstacle {
  id: string;
  type: ObstacleType;
  x: number;
  y: number;
  radius: number;
  width?: number;
  height?: number;
  shape: 'circle' | 'rect';
  destructible: boolean;
  hp: number;
  maxHp: number;
  hitFlash: number;
  variant: number;
  biome?: 'forest' | 'arctic' | 'savannah' | 'museum' | 'village';
  blocksSight?: boolean;
  blocksMovement?: boolean;
}

export interface BushZone {
  id: string;
  x: number;
  y: number;
  radius: number;
  biome?: 'forest' | 'arctic' | 'savannah' | 'museum' | 'village';
}

export interface WaterZone {
  id: string;
  shape: 'circle' | 'rect';
  x: number;
  y: number;
  radius?: number;
  width?: number;
  height?: number;
  biome?: 'forest' | 'arctic' | 'savannah' | 'museum' | 'village';
}

export interface BridgeZone {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  vertical: boolean;
}

export interface MapLandmark {
  name: string;
  x: number;
  y: number;
  biome: 'forest' | 'arctic' | 'savannah' | 'museum' | 'village';
}

export type GuardState =
  | 'IDLE'
  | 'PATROL'
  | 'DETECTION'
  | 'CHASE'
  | 'ATTACK'
  | 'RETURN_TO_PATROL'
  | 'DEFEAT';

export interface GuardEntity {
  id: string;
  name: string;
  biome: 'forest' | 'arctic' | 'savannah' | 'museum' | 'village';
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  angle: number;
  hp: number;
  maxHp: number;
  state: GuardState;
  patrolRoute: Vec2[];
  patrolIndex: number;
  patrolWaitTimer: number;
  detectionRange: number;
  attackRange: number;
  attackDamage: number;
  attackCooldown: number;
  attackTimer: number;
  speed: number;
  targetId: string | null;
  alertTimer: number;
  canEnterWater: boolean;
  waterEntryPoint?: Vec2;
  color: string;
  accentColor: string;
  hitFlash: number;
  respawnTimer: number;
}

export interface SafeZoneState {
  x: number;
  y: number;
  radius: number;
  targetX: number;
  targetY: number;
  targetRadius: number;
  phase: number;
  phaseTimer: number;
  shrinking: boolean;
  dps: number;
}

export interface MinimapPlayerMarker {
  id: string;
  name: string;
  species: string;
  x: number;
  y: number;
  hpPct: number;
  isTeammate: boolean;
  concealed: boolean;
  dist: number;
}

export interface MinimapGuardMarker {
  id: string;
  name: string;
  x: number;
  y: number;
  hpPct: number;
  dist: number;
}

export interface MinimapObjectMarker {
  id: string;
  kind: 'chest' | 'golden_stump' | 'glass_vault' | 'crate' | 'barrel';
  label: string;
  x: number;
  y: number;
  dist: number;
}

export interface MinimapPickupMarker {
  id: string;
  x: number;
  y: number;
  type: PickupType;
  label: string;
  quality?: string;
  dist: number;
}

export interface HudSnapshot {
  gameMode: GameMode;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  barrierHp: number;
  barrierMaxHp: number;
  barrierTimer: number;
  barrierMaxDuration: number;
  bowCharge: number;
  isChargingBow: boolean;
  recentPickup: { label: string; color: string } | null;
  nearbyPickupLabel: string | null;
  weaponSlots: WeaponSlotState[];
  activeWeaponIdx: number;
  chameleonTimer: number;
  chameleonSlot: WeaponSlotState | null;
  weaponStowed: boolean;
  abilityCooldown: number;
  abilityMaxCooldown: number;
  abilityCharges: number;
  abilityMaxCharges: number;
  abilityActive: boolean;
  kills: number;
  aliveCount: number;
  totalCount: number;
  matchTime: number;
  safeZonePhase: number;
  safeZoneTimer: number;
  safeZoneShrinking: boolean;
  outsideSafeZone: boolean;
  inBush: boolean;
  forestHidden: boolean;
  stealthActive: boolean;
  frenzyActive: boolean;
  currentBiome: string;
  currentBiomeId: 'forest' | 'arctic' | 'savannah' | 'museum' | 'village';
  terrainMaterial: string;
  zoom: number;
  cameraTilt: number;
  guardsAlive: number;
  glassCaseHp: number;
  glassCaseMaxHp: number;
  glassCaseBroken: boolean;
  nearestSpawnLabel: string | null;
  interactPrompt: string | null;
  playerTeamId?: number;
  keybinds: KeyBindings;
  killFeed: KillFeedItem[];
  minimapData: {
    playerX: number;
    playerY: number;
    playerAngle: number;
    zoneX: number;
    zoneY: number;
    zoneR: number;
    targetZoneX: number;
    targetZoneY: number;
    targetZoneR: number;
    visibleEnemies: Vec2[];
    teammates: Vec2[];
    bloodScentTargets: Vec2[];
    players: MinimapPlayerMarker[];
    guards: MinimapGuardMarker[];
    objects: MinimapObjectMarker[];
    pickups: MinimapPickupMarker[];
    landmarks: MapLandmark[];
  };
}

export interface MatchResult {
  victory: boolean;
  placement: number;
  kills: number;
  damageDealt: number;
  duration: number;
  characterId: CharacterId;
  eliminatedBy?: string;
}
