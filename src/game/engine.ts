import { AbilitySimAPI, activateSpecialAbility, updateFighterAbilityStates } from './abilities';
import { audio } from './audio';
import { assignBotProfile, computeBotIntent } from './botAI';
import { CHARACTER_MAP, CHARACTERS } from './characters';
import {
  findHitObstacle,
  isPointInBush,
  isPointInWater,
  resolveCircleMovement,
} from './collision';
import {
  applyDefensiveDamage,
  applyFighterKnockback,
  areTeammates,
  calculateProjectileDamage,
  DamageContext,
} from './combat/DamageSystem';
import { PICKUP_DEFS, PickupManager } from './combat/PickupManager';
import {
  beginSpearReturn,
  checkGrenadeLandingObstacle,
  detonateGrenadeOrSplash,
  fireActiveWeapon,
  getActiveFighterSlot,
  handleSpearCatch,
  switchWeaponSlot,
  triggerManualReload,
  updateWeaponSlotsAndCharge,
  WeaponFireContext,
} from './combat/WeaponSystem';
import { BOT_NAMES, GAME_CONFIG } from './config';
import { spawnEffect, spawnFloatingText, spawnParticle, spawnParticleBurst, updateEffects } from './effects';
import { ArenaMap, createClassicMap } from './map';
import { CameraController } from './map/CameraController';
import { ArenaRenderer } from './renderer';
import {
  CharacterDef,
  CharacterId,
  Fighter,
  FloatingText,
  GameMode,
  GameSettings,
  GroundHazard,
  HudSnapshot,
  KillFeedItem,
  MatchResult,
  MinimapGuardMarker,
  MinimapObjectMarker,
  MinimapPickupMarker,
  MinimapPlayerMarker,
  Particle,
  Projectile,
  SafeZoneState,
  VisualEffect,
  WeaponSlotState,
} from './types';
import { getCharacterWeaponStats, getSlotWeaponVariant, WEAPONS } from './weapons';

let entitySeq = 1;

export interface InputState {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  mouseScreenX: number;
  mouseScreenY: number;
  firing: boolean;
  touchMoveX: number;
  touchMoveY: number;
  touchAimActive: boolean;
  touchAimX: number;
  touchAimY: number;
}

export class WildArenaEngine {
  private map: ArenaMap;
  private camera: CameraController;
  private renderer = new ArenaRenderer();
  private pickupManager = new PickupManager();
  private gameMode: GameMode = 'battle_royale';
  private fighters: Fighter[] = [];
  private projectiles: Projectile[] = [];
  private hazards: GroundHazard[] = [];
  private effects: VisualEffect[] = [];
  private particles: Particle[] = [];
  private floatingTexts: FloatingText[] = [];
  private killFeed: KillFeedItem[] = [];
  private safeZone: SafeZoneState;
  private stormStartX = 2400;
  private stormStartY = 2400;
  private stormStartR = 2950;

  private viewW = 1280;
  private viewH = 720;

  private matchTime = 0;
  private paused = false;
  private matchEnded = false;
  private rafId: number | null = null;
  private lastFrameTime = 0;
  private hudEmitAccum = 0;
  private settings: GameSettings;

  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;

  public input: InputState = {
    up: false,
    down: false,
    left: false,
    right: false,
    mouseScreenX: 640,
    mouseScreenY: 360,
    firing: false,
    touchMoveX: 0,
    touchMoveY: 0,
    touchAimActive: false,
    touchAimX: 1,
    touchAimY: 0,
  };

  private onHudUpdate: (hud: HudSnapshot) => void;
  private onMatchEnd: (result: MatchResult) => void;

  constructor(
    settings: GameSettings,
    onHudUpdate: (hud: HudSnapshot) => void,
    onMatchEnd: (result: MatchResult) => void
  ) {
    this.settings = settings;
    this.onHudUpdate = onHudUpdate;
    this.onMatchEnd = onMatchEnd;
    this.map = createClassicMap();
    this.camera = new CameraController(this.map.width, this.map.height);
    this.safeZone = this.createInitialSafeZone();
  }

  private nextEntityId(prefix: string): string {
    return `${prefix}_${entitySeq++}`;
  }

  private createInitialSafeZone(): SafeZoneState {
    const firstPhase = GAME_CONFIG.STORM_PHASES[0];
    return {
      x: 2400,
      y: 2400,
      radius: 2950,
      targetX: 2400 + (Math.random() - 0.5) * 420,
      targetY: 2400 + (Math.random() - 0.5) * 420,
      targetRadius: firstPhase.targetRadius,
      phase: 0,
      phaseTimer: firstPhase.waitTime,
      shrinking: false,
      dps: firstPhase.dps,
    };
  }

  public attachCanvas(canvas: HTMLCanvasElement): void {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.resize(window.innerWidth, window.innerHeight);
  }

  public resize(width: number, height: number): void {
    this.viewW = Math.max(320, width);
    this.viewH = Math.max(240, height);
    if (this.canvas) {
      const dpr = Math.min(window.devicePixelRatio || 1, this.settings.graphicsQuality === 'low' ? 1 : 2);
      this.canvas.width = Math.floor(this.viewW * dpr);
      this.canvas.height = Math.floor(this.viewH * dpr);
      if (this.ctx) this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  public updateSettings(settings: GameSettings): void {
    this.settings = settings;
    this.resize(window.innerWidth, window.innerHeight);
  }

  public adjustCameraZoom(delta: number): void {
    this.camera.adjustZoom(delta);
    this.emitHud();
  }

  public toggleCameraTilt(): void {
    this.camera.toggleTilt();
    this.emitHud();
  }

  public startMatch(playerCharId: CharacterId, mode: GameMode = 'battle_royale'): void {
    this.stop();
    this.gameMode = mode;
    this.map = createClassicMap();
    this.camera = new CameraController(this.map.width, this.map.height);
    this.fighters = [];
    this.projectiles = [];
    this.hazards = [];
    this.effects = [];
    this.particles = [];
    this.floatingTexts = [];
    this.killFeed = [];
    this.matchTime = 0;
    this.paused = false;
    this.matchEnded = false;
    this.safeZone = this.createInitialSafeZone();
    this.stormStartX = this.safeZone.x;
    this.stormStartY = this.safeZone.y;
    this.stormStartR = this.safeZone.radius;

    // Spawn validated Health, Shield, and Special Barrier pickups across the map
    this.pickupManager.spawnInitialPickups(this.map);

    const spawns = [...this.map.spawnPoints].sort(() => Math.random() - 0.5);
    const shuffledNames = [...BOT_NAMES].sort(() => Math.random() - 0.5);
    const playerDef = CHARACTER_MAP[playerCharId] ?? CHARACTERS[0];

    if (mode === 'team_2' || mode === 'team_3') {
      const teamCount = mode === 'team_2' ? 2 : 3;
      const perTeam = mode === 'team_2' ? 6 : 5;
      this.safeZone = {
        x: 2400,
        y: 2090,
        radius: 1750,
        targetX: 2400,
        targetY: 2090,
        targetRadius: 720,
        phase: 0,
        phaseTimer: GAME_CONFIG.STORM_PHASES[0].waitTime,
        shrinking: false,
        dps: GAME_CONFIG.STORM_PHASES[0].dps,
      };
      this.stormStartX = this.safeZone.x;
      this.stormStartY = this.safeZone.y;
      this.stormStartR = this.safeZone.radius;

      const teamSpawns = this.map.museumTeamSpawns;
      const pSpawn = teamSpawns[0][0] ?? { x: 2330, y: 1560 };
      const player = this.createFighter(playerDef, 'YOU', pSpawn.x, pSpawn.y, true, false, 0, undefined, undefined, 0);
      this.fighters.push(player);

      const pool = CHARACTERS.filter((c) => c.id !== playerDef.id).sort(() => Math.random() - 0.5);
      let charCursor = 0;
      for (let t = 0; t < teamCount; t++) {
        const cluster = teamSpawns[t % teamSpawns.length];
        for (let slotIdx = t === 0 ? 1 : 0; slotIdx < perTeam; slotIdx++) {
          const charDef = pool[charCursor % pool.length];
          const sp = cluster[slotIdx % cluster.length];
          const botName = `[T${t + 1}] ${shuffledNames[charCursor % shuffledNames.length]}`;
          const bot = this.createFighter(
            charDef,
            botName,
            sp.x + (Math.random() - 0.5) * 18,
            sp.y + (Math.random() - 0.5) * 18,
            false,
            false,
            charCursor + 1,
            undefined,
            undefined,
            t
          );
          this.fighters.push(bot);
          charCursor++;
        }
      }

      for (const f of [...this.fighters]) {
        if (f.charDef.id === 'molly') {
          this.spawnMinion(f, 'joey', f.x + 32, f.y + 32);
        } else if (f.charDef.id === 'tony') {
          this.spawnMinion(f, 'gigi', f.x - 28, f.y - 28);
        }
      }
      this.camera.snapTo(player.x, player.y, this.viewW, this.viewH);
      this.emitHud();
      this.lastFrameTime = performance.now();
      this.loop(this.lastFrameTime);
      return;
    }

    const startX = mode === 'biome_explorer' ? 2400 : spawns[0].x;
    const startY = mode === 'biome_explorer' ? 2680 : spawns[0].y;
    const player = this.createFighter(playerDef, 'YOU', startX, startY, true, false);
    this.fighters.push(player);

    if (mode === 'battle_royale') {
      const otherChars = CHARACTERS.filter((c) => c.id !== playerDef.id).sort(() => Math.random() - 0.5);
      for (let i = 1; i < GAME_CONFIG.TOTAL_FIGHTERS; i++) {
        const charDef = otherChars[(i - 1) % otherChars.length];
        const spawn = spawns[i % spawns.length];
        const botName = `${shuffledNames[i % shuffledNames.length]} (${charDef.name})`;
        const bot = this.createFighter(charDef, botName, spawn.x, spawn.y, false, false, i);
        this.fighters.push(bot);
      }

      for (const f of [...this.fighters]) {
        if (f.charDef.id === 'molly') {
          this.spawnMinion(f, 'joey', f.x + 32, f.y + 32);
        } else if (f.charDef.id === 'tony') {
          this.spawnMinion(f, 'gigi', f.x - 28, f.y - 28);
        }
      }
    } else {
      if (player.charDef.id === 'molly') {
        this.spawnMinion(player, 'joey', player.x + 32, player.y + 32);
      } else if (player.charDef.id === 'tony') {
        this.spawnMinion(player, 'gigi', player.x - 28, player.y - 28);
      }
    }

    this.camera.snapTo(player.x, player.y, this.viewW, this.viewH);

    this.emitHud();
    this.lastFrameTime = performance.now();
    this.loop(this.lastFrameTime);
  }

  private createFighter(
    charDef: CharacterDef,
    name: string,
    x: number,
    y: number,
    isPlayer: boolean,
    isMinion: boolean,
    botIndex = 0,
    ownerId?: string,
    minionKind?: Fighter['minionKind'],
    teamId?: number
  ): Fighter {
    const weaponSlots: WeaponSlotState[] = charDef.weapons.slice(0, 3).map((wId, idx) => {
      const variant = charDef.weaponVariants?.[idx] ?? getSlotWeaponVariant(charDef, wId);
      const stats = getCharacterWeaponStats(charDef, wId, variant);
      return {
        weaponId: wId,
        variant,
        ammo: stats.clipSize,
        maxAmmo: stats.clipSize,
        reloading: false,
        reloadTimer: 0,
        reloadDuration: stats.reloadTime,
        refillDelayTimer: 0,
        refillTimer: 0,
        refillDuration: stats.refillTime,
        cooldownTimer: 0,
        maxCooldown: stats.cooldown,
      };
    });

    const maxCharges =
      charDef.abilityType === 'spiky_trap'
        ? 5
        : charDef.abilityType === 'hyper_hop'
          ? 3
          : charDef.abilityType === 'double_jump'
            ? 2
            : 1;

    return {
      id: `fighter_${entitySeq++}`,
      name,
      isPlayer,
      isMinion,
      minionKind,
      ownerId,
      teamId,
      charDef,
      primalEnabled: charDef.primalEnabled ?? true,
      weaponSlots,
      activeWeaponIdx: 0,
      chameleonWeaponTimer: 0,
      x,
      y,
      vx: 0,
      vy: 0,
      radius: isMinion ? 14 : GAME_CONFIG.FIGHTER_RADIUS,
      angle: Math.random() * Math.PI * 2,
      hp: isMinion ? 280 : charDef.maxHp,
      maxHp: isMinion ? 280 : charDef.maxHp,
      shield: 0,
      maxShield: isMinion ? 0 : charDef.maxShield,
      barrierHp: 0,
      barrierMaxHp: 0,
      barrierTimer: 0,
      barrierMaxDuration: 0,
      alive: true,
      kills: 0,
      damageDealt: 0,
      abilityTimer: 0,
      abilityMaxCooldown: charDef.abilityCooldown,
      abilityCharges: maxCharges,
      abilityMaxCharges: maxCharges,
      chargeRechargeTimer: 0,
      walkPhase: 0,
      idlePhase: Math.random() * Math.PI * 2,
      recoil: 0,
      hitFlash: 0,
      weaponSwitchTimer: 0,
      knockbackTimer: 0,
      knockbackDirX: 0,
      knockbackDirY: 0,
      abilityAnimTimer: 0,
      abilityCompleteTimer: 0,
      healFlashTimer: 0,
      shieldFlashTimer: 0,
      attackSwingTimer: 0,
      victoryTimer: 0,
      isChargingBow: false,
      bowCharge: 0,
      botChargeGoal: 0.3 + Math.random() * 0.58,
      thrustAnimTimer: 0,
      thrustAngle: 0,
      spearReturningCount: 0,
      lastPickupTimer: 0,
      inBush: false,
      inWater: false,
      revealedTimer: 0,
      forestHidden: false,
      forestRevealTimer: 0,
      slowTimer: 0,
      slowAmount: 0,
      poisonTimer: 0,
      poisonDps: 0,
      stunTimer: 0,
      fearTimer: 0,
      fearSourceX: 0,
      fearSourceY: 0,
      blindTimer: 0,
      weakTimer: 0,
      armorBreakTimer: 0,
      antiHealTimer: 0,
      stinkTimer: 0,
      chillStacks: 0,
      chillTimer: 0,
      markedTimer: 0,
      outOfCombatTimer: 5,
      joeyRespawnTimer: 0,
      gigiRespawnTimer: 0,
      stealthTimer: 0,
      bushExitStealthTimer: 0,
      shellTimer: 0,
      invulnTimer: 0,
      frenzyTimer: 0,
      rageTimer: 0,
      speedBoostTimer: 0,
      speedBoostAmount: 0,
      highGroundTimer: 0,
      perchTimer: 0,
      whiskerTimer: 0,
      whiskerStacks: 0,
      angryMeter: 0,
      songMode: 0,
      songTimer: 0,
      flightMode: false,
      coconutCount: 0,
      pacoAvoidTimer: 5,
      clawPassiveTimer: 0,
      auraPassiveTimer: 0,
      minionSpawnTimer: charDef.id === 'stella' ? 0 : 3,
      waterCharge: 0,
      gallopTimer: 0,
      airborneTimer: 0,
      airborneDuration: 0,
      airborneStartX: x,
      airborneStartY: y,
      airborneEndX: x,
      airborneEndY: y,
      airborneType: 'none',
      dashTimer: 0,
      dashVx: 0,
      dashVy: 0,
      dashType: 'none',
      dashHitIds: new Set(),
      minionLifeTimer: isMinion ? 14 : 0,
      aiProfile: isPlayer ? undefined : assignBotProfile(botIndex),
      aiLastX: x,
      aiLastY: y,
      aiDecisionTimer: Math.random() * 0.4,
    };
  }

  private spawnMinion(
    owner: Fighter,
    kind: 'rat' | 'star' | 'bee' | 'gigi' | 'crow' | 'joey',
    x: number,
    y: number
  ): void {
    const label =
      kind === 'joey'
        ? 'Joey'
        : kind === 'gigi'
          ? 'Gigi'
          : kind === 'bee'
            ? 'Soldier Bee'
            : `${owner.charDef.name} Minion`;
    const m = this.createFighter(
      owner.charDef,
      label,
      x,
      y,
      false,
      true,
      0,
      owner.id,
      kind,
      owner.teamId
    );
    const ownerPrimal = owner.primalEnabled ?? owner.charDef.primalEnabled ?? true;
    m.primalEnabled = ownerPrimal;
    m.hp =
      kind === 'rat'
        ? ownerPrimal
          ? 420
          : 260
        : kind === 'bee'
          ? 180
          : kind === 'joey' || kind === 'gigi'
            ? 420
            : 250;
    m.maxHp = m.hp;
    if (kind === 'bee') m.radius = 11;
    m.minionLifeTimer = kind === 'joey' || kind === 'gigi' ? 9999 : kind === 'bee' ? 11 : 14;
    this.fighters.push(m);
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      audio.stopWaterfallAmbience();
    } else {
      this.lastFrameTime = performance.now();
    }
  }

  public selectPlayerWeapon(idx: number): void {
    const player = this.getPlayer();
    if (!player || !player.alive) return;
    if (switchWeaponSlot(player, idx)) {
      this.emitHud();
    }
  }

  public cyclePlayerWeapon(delta: number): void {
    const player = this.getPlayer();
    if (!player || !player.alive) return;
    const len = player.chameleonWeaponTimer > 0 && player.chameleonSlot ? 4 : player.weaponSlots.length;
    const nextIdx = (player.activeWeaponIdx + delta + len) % len;
    if (switchWeaponSlot(player, nextIdx)) {
      this.emitHud();
    }
  }

  public triggerPlayerAbility(): void {
    if (this.paused || this.matchEnded) return;
    const player = this.getPlayer();
    if (!player || !player.alive) return;
    const aim = this.getPlayerAimWorld();
    activateSpecialAbility(player, aim.x, aim.y, this.getSimAPI());
    this.emitHud();
  }

  public triggerPlayerReload(): void {
    if (this.paused || this.matchEnded) return;
    const player = this.getPlayer();
    if (!player || !player.alive) return;
    if (triggerManualReload(player)) {
      this.emitHud();
    }
  }

  public triggerInteract(): boolean {
    if (this.paused || this.matchEnded) return false;
    const player = this.getPlayer();
    if (!player || !player.alive) return false;
    const glassObs = this.map.obstacles.find((o) => o.id === 'museum_glass_display');
    if (glassObs) {
      const cx = glassObs.x + (glassObs.width ?? 80) * 0.5;
      const cy = glassObs.y + (glassObs.height ?? 80) * 0.5;
      if (Math.hypot(player.x - cx, player.y - cy) <= 118) {
        this.destroyObstacle(glassObs, player);
        audio.playPickup('unlock', 1);
        this.emitHud();
        return true;
      }
    }
    return false;
  }

  public stop(): void {
    audio.stopWaterfallAmbience();
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private getPlayer(): Fighter | null {
    return this.fighters.find((f) => f.isPlayer) ?? null;
  }

  private getPlayerAimWorld(): { x: number; y: number } {
    const player = this.getPlayer();
    if (this.input.touchAimActive && player) {
      return {
        x: player.x + this.input.touchAimX * 220,
        y: player.y + this.input.touchAimY * 220,
      };
    }
    return this.camera.screenToWorld(this.input.mouseScreenX, this.input.mouseScreenY);
  }

  private loop = (now: number): void => {
    this.rafId = requestAnimationFrame(this.loop);
    const rawDt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    if (!this.paused && !this.matchEnded) {
      this.update(dt);
    }
    this.render(now / 1000);
  };

  private getDamageContext(): DamageContext {
    return {
      fighters: this.fighters,
      effects: this.effects,
      particles: this.particles,
      floatingTexts: this.floatingTexts,
      killFeed: this.killFeed,
      map: this.map,
      matchTime: this.matchTime,
      getPlayer: this.getPlayer.bind(this),
      soundVolumeForPoint: this.soundVolumeForPoint.bind(this),
      spawnMinion: this.spawnMinion.bind(this),
      nextEntityId: this.nextEntityId.bind(this),
    };
  }

  private getWeaponFireContext(): WeaponFireContext {
    return {
      ...this.getDamageContext(),
      projectiles: this.projectiles,
      destroyObstacle: this.destroyObstacle.bind(this),
      onGuardDefeated: this.handleGuardDefeated.bind(this),
    };
  }

  private handleGuardDefeated(guard: ArenaMap['guardManager']['guards'][number]): void {
    spawnEffect(this.effects, 'death', guard.x, guard.y, 38, 0.4, guard.color);
    spawnFloatingText(this.floatingTexts, guard.x, guard.y - 16, 'GUARD DEFEATED', '#38BDF8', 1.05);
    this.pickupManager.spawnLootDropAt(guard.x, guard.y, guard.biome, this.map);
  }

  private getSimAPI(): AbilitySimAPI {
    return {
      fighters: this.fighters,
      projectiles: this.projectiles,
      hazards: this.hazards,
      effects: this.effects,
      particles: this.particles,
      floatingTexts: this.floatingTexts,
      map: this.map,
      safeZone: this.safeZone,
      applyDamage: this.applyDamage.bind(this),
      applyKnockback: this.applyKnockback.bind(this),
      healFighter: this.healFighter.bind(this),
      grantShield: this.grantShield.bind(this),
      spawnMinion: this.spawnMinion.bind(this),
      soundVolumeForPoint: this.soundVolumeForPoint.bind(this),
    };
  }

  private soundVolumeForPoint(x: number, y: number): number {
    const player = this.getPlayer();
    if (!player) return 0.5;
    const d = Math.hypot(x - player.x, y - player.y);
    if (d > 950) return 0;
    return Math.max(0.08, 1 - d / 950);
  }

  private healFighter(target: Fighter, amount: number, overhealShield = false): void {
    if (!target.alive || target.antiHealTimer > 0) return;
    const missing = target.maxHp - target.hp;
    const applied = Math.min(missing, amount);
    if (applied > 0.5) {
      target.hp += applied;
      target.healFlashTimer = Math.max(target.healFlashTimer, amount >= 25 ? 0.42 : 0.2);
      if (amount >= 40) {
        spawnParticleBurst(this.particles, target.x, target.y, 4, '#34D399', {
          minSpeed: 28,
          maxSpeed: 80,
          minSize: 3.5,
          maxSize: 5.5,
          life: 0.45,
          shape: 'plus',
        });
      }
    }
    const excess = amount - applied;
    if (overhealShield && excess > 0) {
      this.grantShield(target, excess);
    }
  }

  private grantShield(target: Fighter, amount: number): void {
    if (!target.alive) return;
    const prev = target.shield;
    target.shield = Math.min(target.maxShield, target.shield + amount);
    if (target.shield > prev + 0.5) {
      target.shieldFlashTimer = Math.max(target.shieldFlashTimer, amount >= 25 ? 0.42 : 0.2);
      if (amount >= 45) {
        spawnParticleBurst(this.particles, target.x, target.y, 4, '#38BDF8', {
          minSpeed: 35,
          maxSpeed: 95,
          minSize: 2.8,
          maxSize: 5,
          life: 0.4,
          shape: 'spark',
        });
      }
    }
  }

  private update(dt: number): void {
    this.matchTime += dt;
    const sim = this.getSimAPI();
    const weaponCtx = this.getWeaponFireContext();

    if (this.gameMode === 'battle_royale' || this.gameMode === 'team_2' || this.gameMode === 'team_3') {
      this.updateSafeZone(dt);
    }

    for (const obs of this.map.obstacles) {
      if (obs.hitFlash > 0) obs.hitFlash = Math.max(0, obs.hitFlash - dt);
    }

    for (let i = this.fighters.length - 1; i >= 0; i--) {
      const f = this.fighters[i];
      if (!f.alive) continue;

      if (f.isMinion) {
        f.minionLifeTimer -= dt;
        if (f.minionLifeTimer <= 0) {
          this.fighters.splice(i, 1);
          continue;
        }
      }

      // Tick special ability cooldown
      if (f.abilityMaxCharges > 1) {
        if (f.abilityCharges < f.abilityMaxCharges) {
          f.abilityTimer -= dt;
          if (f.abilityTimer <= 0) {
            f.abilityCharges += 1;
            f.abilityTimer = f.abilityCharges < f.abilityMaxCharges ? f.abilityMaxCooldown : 0;
          }
        }
      } else if (f.abilityTimer > 0) {
        f.abilityTimer = Math.max(0, f.abilityTimer - dt);
      }

      // Tick Special Barrier timer & clean expiration
      if (f.barrierTimer > 0) {
        f.barrierTimer = Math.max(0, f.barrierTimer - dt);
        if (f.barrierTimer <= 0 && f.barrierHp > 0) {
          f.barrierHp = 0;
          spawnEffect(this.effects, 'barrier_break', f.x, f.y, f.radius + 26, 0.35, '#A855F7');
          audio.playBarrierBreak(this.soundVolumeForPoint(f.x, f.y) * 0.7);
        }
      }

      f.idlePhase += dt;
      if (f.recoil > 0) f.recoil = Math.max(0, f.recoil - dt * 28);
      if (f.hitFlash > 0) f.hitFlash = Math.max(0, f.hitFlash - dt);
      if (f.weaponSwitchTimer > 0) f.weaponSwitchTimer = Math.max(0, f.weaponSwitchTimer - dt);
      if (f.knockbackTimer > 0) f.knockbackTimer = Math.max(0, f.knockbackTimer - dt);
      if (f.abilityAnimTimer > 0) f.abilityAnimTimer = Math.max(0, f.abilityAnimTimer - dt);
      if (f.abilityCompleteTimer > 0) f.abilityCompleteTimer = Math.max(0, f.abilityCompleteTimer - dt);
      if (f.healFlashTimer > 0) f.healFlashTimer = Math.max(0, f.healFlashTimer - dt);
      if (f.shieldFlashTimer > 0) f.shieldFlashTimer = Math.max(0, f.shieldFlashTimer - dt);
      if (f.attackSwingTimer > 0) f.attackSwingTimer = Math.max(0, f.attackSwingTimer - dt);
      if (f.victoryTimer > 0) f.victoryTimer = Math.max(0, f.victoryTimer - dt);
      if (f.revealedTimer > 0) f.revealedTimer = Math.max(0, f.revealedTimer - dt);
      if (f.stealthTimer > 0) {
        const wasStealthed = f.stealthTimer > 0;
        f.stealthTimer = Math.max(0, f.stealthTimer - dt);
        if (wasStealthed && f.stealthTimer === 0 && f.charDef.id === 'larry' && (f.primalEnabled ?? true)) {
          f.speedBoostTimer = Math.max(f.speedBoostTimer, 2.5);
          f.speedBoostAmount = Math.max(f.speedBoostAmount, 0.3);
        }
      }
      if (f.bushExitStealthTimer > 0) f.bushExitStealthTimer = Math.max(0, f.bushExitStealthTimer - dt);
      if (f.shellTimer > 0) f.shellTimer = Math.max(0, f.shellTimer - dt);
      if (f.invulnTimer > 0) f.invulnTimer = Math.max(0, f.invulnTimer - dt);
      if (f.frenzyTimer > 0) f.frenzyTimer = Math.max(0, f.frenzyTimer - dt);
      if (f.rageTimer > 0) f.rageTimer = Math.max(0, f.rageTimer - dt);
      if (f.speedBoostTimer > 0) f.speedBoostTimer = Math.max(0, f.speedBoostTimer - dt);
      if (f.highGroundTimer > 0) f.highGroundTimer = Math.max(0, f.highGroundTimer - dt);
      if (f.perchTimer > 0) f.perchTimer = Math.max(0, f.perchTimer - dt);
      if (f.whiskerTimer > 0) {
        f.whiskerTimer = Math.max(0, f.whiskerTimer - dt);
        if (f.whiskerTimer === 0) f.whiskerStacks = 0;
      }
      if (f.songTimer > 0) {
        f.songTimer = Math.max(0, f.songTimer - dt);
        const yaraPrimal = f.charDef.id === 'yara' && (f.primalEnabled ?? true);
        if (f.songMode === 0 || f.charDef.id === 'ollie' || yaraPrimal) {
          this.healFighter(f, 55 * dt);
          if (f.charDef.id === 'yara') {
            for (const ally of this.fighters) {
              if (ally.alive && ally.ownerId === f.id && Math.hypot(ally.x - f.x, ally.y - f.y) <= 240) {
                this.healFighter(ally, 55 * dt);
              }
            }
          }
        }
      }
      if (f.stunTimer > 0) f.stunTimer = Math.max(0, f.stunTimer - dt);
      if (f.fearTimer > 0) f.fearTimer = Math.max(0, f.fearTimer - dt);
      if (f.blindTimer > 0) f.blindTimer = Math.max(0, f.blindTimer - dt);
      if (f.weakTimer > 0) f.weakTimer = Math.max(0, f.weakTimer - dt);
      if (f.armorBreakTimer > 0) f.armorBreakTimer = Math.max(0, f.armorBreakTimer - dt);
      if (f.antiHealTimer > 0) f.antiHealTimer = Math.max(0, f.antiHealTimer - dt);
      if (f.chameleonWeaponTimer > 0) {
        f.chameleonWeaponTimer = Math.max(0, f.chameleonWeaponTimer - dt);
        if (f.chameleonWeaponTimer === 0 && f.activeWeaponIdx === 3) {
          f.activeWeaponIdx = 0;
        }
      }
      if (!f.isMinion && f.charDef.id === 'molly') {
        const hasJoey = this.fighters.some((m) => m.alive && m.ownerId === f.id && m.minionKind === 'joey');
        if (!hasJoey) {
          f.joeyRespawnTimer += dt;
          if (f.joeyRespawnTimer >= 8.0) {
            f.joeyRespawnTimer = 0;
            this.spawnMinion(f, 'joey', f.x + 28, f.y + 28);
            spawnFloatingText(this.floatingTexts, f.x, f.y, 'JOEY RETURNED!', '#FCD34D', 0.95);
          }
        } else {
          f.joeyRespawnTimer = 0;
        }
      }
      if (!f.isMinion && f.charDef.id === 'tony') {
        const hasGigi = this.fighters.some((m) => m.alive && m.ownerId === f.id && m.minionKind === 'gigi');
        if (!hasGigi) {
          f.gigiRespawnTimer += dt;
          if (f.gigiRespawnTimer >= 8.0) {
            f.gigiRespawnTimer = 0;
            this.spawnMinion(f, 'gigi', f.x - 24, f.y - 24);
          }
        } else {
          f.gigiRespawnTimer = 0;
        }
      }
      if (f.stinkTimer > 0) f.stinkTimer = Math.max(0, f.stinkTimer - dt);
      if (f.markedTimer > 0) f.markedTimer = Math.max(0, f.markedTimer - dt);
      if (f.chillTimer > 0) {
        f.chillTimer = Math.max(0, f.chillTimer - dt);
        if (f.chillTimer === 0) f.chillStacks = 0;
      }
      if (f.slowTimer > 0) {
        f.slowTimer = Math.max(0, f.slowTimer - dt);
        if (f.slowTimer === 0) f.slowAmount = 0;
      }

      // Poison damage over time (bypasses Barrier & Shield)
      if (f.poisonTimer > 0) {
        f.poisonTimer = Math.max(0, f.poisonTimer - dt);
        const attacker = f.poisonAttackerId
          ? this.fighters.find((a) => a.id === f.poisonAttackerId) ?? null
          : null;
        applyDefensiveDamage(f, f.poisonDps * dt, attacker, 'Poison', this.getDamageContext(), {
          silent: true,
          bypassDefenses: true,
        });
        if (!f.alive) continue;
      }

      updateFighterAbilityStates(f, dt, sim);

      const prevBush = f.inBush;
      const prevWater = f.inWater;
      f.inBush = isPointInBush(f.x, f.y, this.map);
      f.inWater = isPointInWater(f.x, f.y, this.map);
      this.map.concealmentManager.updateFighterConcealment(f, dt);

      if (f.charDef.id === 'elaine' && prevBush && !f.inBush) {
        f.bushExitStealthTimer = 1.8;
      }
      if (f.charDef.id === 'donna' && prevWater && !f.inWater && (f.primalEnabled ?? true)) {
        f.frenzyTimer = Math.max(f.frenzyTimer, 3.0);
      }

      if (f.charDef.id === 'finn' && (f.primalEnabled ?? true)) {
        const woundedNear = this.fighters.some(
          (o) => o.alive && o.id !== f.id && o.hp / o.maxHp < 0.5 && Math.hypot(o.x - f.x, o.y - f.y) < 350
        );
        if (woundedNear) f.frenzyTimer = Math.max(f.frenzyTimer, 0.5);
      }

      // Storm damage (bypasses Barrier & Shield)
      if (this.gameMode === 'battle_royale' || this.gameMode === 'team_2' || this.gameMode === 'team_3') {
        const distFromZone = Math.hypot(f.x - this.safeZone.x, f.y - this.safeZone.y);
        if (distFromZone > this.safeZone.radius && !f.isMinion) {
          applyDefensiveDamage(f, this.safeZone.dps * dt, null, 'Storm Zone', this.getDamageContext(), {
            silent: true,
            bypassDefenses: true,
          });
          if (!f.alive) continue;
        }
      }

      let aimX = f.x + Math.cos(f.angle) * 150;
      let aimY = f.y + Math.sin(f.angle) * 150;
      let wantsAttack = false;

      if (f.dashTimer <= 0 && f.airborneTimer <= 0 && f.stunTimer <= 0) {
        let moveX = 0;
        let moveY = 0;
        let wantsAbility = false;

        if (f.isPlayer) {
          if (f.fearTimer > 0) {
            const fa = Math.atan2(f.y - f.fearSourceY, f.x - f.fearSourceX);
            moveX = Math.cos(fa);
            moveY = Math.sin(fa);
          } else {
            if (this.input.up) moveY -= 1;
            if (this.input.down) moveY += 1;
            if (this.input.left) moveX -= 1;
            if (this.input.right) moveX += 1;
            if (Math.abs(this.input.touchMoveX) > 0.05 || Math.abs(this.input.touchMoveY) > 0.05) {
              moveX = this.input.touchMoveX;
              moveY = this.input.touchMoveY;
            }
          }
          const mag = Math.hypot(moveX, moveY);
          if (mag > 1) {
            moveX /= mag;
            moveY /= mag;
          }
          const aim = this.getPlayerAimWorld();
          aimX = aim.x;
          aimY = aim.y;
          wantsAttack = this.input.firing && f.fearTimer <= 0;
        } else {
          const intent = computeBotIntent(
            f,
            dt,
            this.fighters,
            this.projectiles,
            this.map,
            this.safeZone,
            this.pickupManager.pickups
          );
          moveX = intent.moveX;
          moveY = intent.moveY;
          aimX = intent.aimX;
          aimY = intent.aimY;
          wantsAttack = intent.wantsAttack;
          wantsAbility = intent.wantsAbility;
          if (intent.switchWeaponIdx !== f.activeWeaponIdx) {
            switchWeaponSlot(f, intent.switchWeaponIdx);
          }
          if (intent.wantsReload) {
            triggerManualReload(f);
          }
        }

        f.angle = Math.atan2(aimY - f.y, aimX - f.x);

        let speed = f.charDef.speed;
        if (f.isMinion) {
          if (f.minionKind === 'bee') speed = 290;
          else if (f.minionKind === 'joey' && (f.primalEnabled ?? true)) speed *= 1.22;
        }
        if (f.charDef.id === 'ursula') {
          // Stay Frosty: slow immune
        } else if (f.slowTimer > 0) {
          speed *= 1 - f.slowAmount;
        }
        if (f.stealthTimer > 0 || f.bushExitStealthTimer > 0) speed *= 1.18;
        if (f.frenzyTimer > 0 || f.rageTimer > 0) speed *= 1.24;
        if (f.speedBoostTimer > 0) speed *= 1 + f.speedBoostAmount;
        if (f.charDef.id === 'max' && f.inBush) speed *= 1.28;
        if (f.charDef.id === 'buddy' && f.flightMode) speed *= 1.22;
        if (f.charDef.id === 'frank' && f.inWater) speed *= 0.86;
        if (f.charDef.id === 'ravi' && f.hp / f.maxHp < 0.6) speed *= 1.22;
        if (f.charDef.id === 'nico' && f.markedTimer > 0) speed *= 1.25;
        if (f.whiskerTimer > 0) speed *= 1 + f.whiskerStacks * 0.06;
        if (f.highGroundTimer > 0) {
          speed *= (f.primalEnabled ?? true) ? 0.92 : 0.58;
        }
        if (f.perchTimer > 0) speed *= 0.25;
        if (f.shellTimer > 0) speed *= 0.65;
        if (f.isChargingBow) speed *= 0.78; // Slight draw focus pace

        // Earl: Exquisite Locomotion (+20% lateral strafing speed)
        if (f.charDef.id === 'earl' && (moveX !== 0 || moveY !== 0)) {
          const moveAng = Math.atan2(moveY, moveX);
          const lateralDot = Math.abs(Math.sin(moveAng - f.angle));
          if (lateralDot > 0.55) speed *= 1.2;
        }

        // Paolo: Gallop unobstructed acceleration
        if (f.charDef.id === 'paolo') {
          if (Math.hypot(moveX, moveY) > 0.3) {
            f.gallopTimer = Math.min(1, f.gallopTimer + dt * 0.6);
            speed *= 1 + f.gallopTimer * 0.22;
          } else {
            f.gallopTimer = Math.max(0, f.gallopTimer - dt * 1.8);
          }
        }

        const surfacePhysics = this.map.terrainManager.getPhysicsAt(f.x, f.y);
        const isFuzzyOnIce = f.charDef.id === 'fuzzy' && surfacePhysics.material === 'ice';
        if (isFuzzyOnIce) {
          speed *= 1.24;
        } else if (f.charDef.id === 'ursula' && surfacePhysics.material === 'ice') {
          speed *= 1.18;
        } else {
          speed *= surfacePhysics.speedMult;
        }

        const targetVx = moveX * speed;
        const targetVy = moveY * speed;
        if (surfacePhysics.material === 'ice' && !isFuzzyOnIce) {
          const iceBlend = 1 - Math.exp(-surfacePhysics.friction * dt);
          const turnFactor = moveX !== 0 || moveY !== 0 ? surfacePhysics.turnRate * 4.2 : 1.0;
          const stepAlpha = Math.min(1, iceBlend * turnFactor);
          f.vx += (targetVx - f.vx) * stepAlpha;
          f.vy += (targetVy - f.vy) * stepAlpha;
        } else {
          const friction = isFuzzyOnIce ? 12.5 : surfacePhysics.friction;
          const groundBlend = 1 - Math.exp(-friction * dt);
          f.vx += (targetVx - f.vx) * groundBlend;
          f.vy += (targetVy - f.vy) * groundBlend;
        }

        const curSpd = Math.hypot(f.vx, f.vy);
        if (curSpd > 10) {
          f.walkPhase += dt * (curSpd > f.charDef.speed * 0.92 ? 16.5 : 12.5);
          if (curSpd > f.charDef.speed * 0.92 && Math.random() < dt * 7 && !f.inBush && !f.stealthTimer) {
            spawnParticle(this.particles, {
              x: f.x + (Math.random() - 0.5) * 10,
              y: f.y + f.radius * 0.55,
              vx: -f.vx * 0.12,
              vy: -f.vy * 0.12,
              size: 3.8,
              endSize: 1.2,
              color: f.inWater ? '#BAE6FD' : 'rgba(226, 232, 240, 0.7)',
              alpha: 0.55,
              life: 0.26,
              maxLife: 0.26,
              shape: 'circle',
            });
          }
        }

        const canWadeWater =
          f.charDef.id === 'donna' ||
          f.charDef.id === 'milo' ||
          f.charDef.id === 'quinn' ||
          f.charDef.id === 'frank' ||
          (f.charDef.id === 'buddy' && f.flightMode) ||
          f.minionKind === 'bee';
        const resolved = resolveCircleMovement(
          { x: f.x + f.vx * dt, y: f.y + f.vy * dt },
          f.radius,
          this.map,
          false
        );
        if (f.charDef.id === 'paolo' && Math.hypot(resolved.x - (f.x + f.vx * dt), resolved.y - (f.y + f.vy * dt)) > 3) {
          f.gallopTimer = 0;
        }
        if (canWadeWater && isPointInWater(f.x + f.vx * dt, f.y + f.vy * dt, this.map)) {
          f.x = Math.max(f.radius + 16, Math.min(this.map.width - f.radius - 16, f.x + f.vx * dt));
          f.y = Math.max(f.radius + 16, Math.min(this.map.height - f.radius - 16, f.y + f.vy * dt));
        } else {
          f.x = resolved.x;
          f.y = resolved.y;
        }

        if (wantsAbility) {
          this.map.concealmentManager.notifyAttackFromConcealment(f);
          activateSpecialAbility(f, aimX, aimY, sim);
        }
      }

      // Always update independent 3-slot cooldowns, reloads & Bow hold-to-charge
      const allowWeapons = !(f.isPlayer && this.gameMode === 'biome_explorer') && !f.isMinion;
      updateWeaponSlotsAndCharge(
        f,
        dt,
        allowWeapons && wantsAttack,
        aimX,
        aimY,
        weaponCtx
      );

      // Instant-trigger weapons (Shotgun, Spear, Grenade, Explorer tap, Minion bite)
      if (wantsAttack && f.dashTimer <= 0 && f.airborneTimer <= 0 && f.stunTimer <= 0) {
        const activeSlot = getActiveFighterSlot(f);
        if (f.isPlayer && this.gameMode === 'biome_explorer') {
          this.tryFireWeapon(f, aimX, aimY);
        } else if (f.isMinion) {
          this.tryFireWeapon(f, aimX, aimY);
        } else if (activeSlot && activeSlot.weaponId !== 'bow') {
          fireActiveWeapon(f, aimX, aimY, weaponCtx, 0);
        }
      }
    }

    // Update Health, Shield, Barrier, Med Kit, Ammo & Biome Weapon Pickups
    this.pickupManager.update(
      dt,
      this.fighters,
      {
        effects: this.effects,
        particles: this.particles,
        floatingTexts: this.floatingTexts,
        soundVolumeForPoint: this.soundVolumeForPoint.bind(this),
      },
      this.map
    );

    // Update Biome Guards & Environmental Effects
    this.map.guardManager.update(
      dt,
      this.fighters,
      this.map.collisionManager,
      this.map.terrainManager,
      this.map.concealmentManager,
      (evt) => {
        spawnEffect(this.effects, 'slash', evt.target.x, evt.target.y, 26, 0.2, evt.guard.color);
        audio.playHit(this.soundVolumeForPoint(evt.guard.x, evt.guard.y) * 0.6);
        this.applyDamage(evt.target, evt.damage, null, evt.guard.name, false, false);
        const d = Math.hypot(evt.target.x - evt.guard.x, evt.target.y - evt.guard.y) || 1;
        this.applyKnockback(
          evt.target,
          ((evt.target.x - evt.guard.x) / d) * 140,
          ((evt.target.y - evt.guard.y) / d) * 140
        );
      }
    );

    this.updateProjectiles(dt);
    this.updateHazards(dt);
    updateEffects(this.effects, this.floatingTexts, dt, this.particles);

    const player = this.getPlayer();
    if (player) {
      const aim = this.getPlayerAimWorld();
      this.camera.update(
        player.x,
        player.y,
        aim.x,
        aim.y,
        this.viewW,
        this.viewH,
        this.settings.cameraSensitivity,
        player.highGroundTimer > 0,
        dt
      );
      let minWfDist = Infinity;
      for (const wf of this.map.waterfalls) {
        const d = Math.hypot(player.x - (wf.x + wf.width * 0.5), player.y - (wf.y + wf.height * 0.5));
        if (d < minWfDist) minWfDist = d;
      }
      const wfVol = minWfDist < 920 ? Math.max(0, 1 - minWfDist / 920) : 0;
      audio.updateWaterfallAmbience(wfVol);
    } else {
      audio.stopWaterfallAmbience();
    }

    const camBounds = this.camera.getViewportWorldBounds(this.viewW, this.viewH);
    this.map.effectsManager.update(
      dt,
      camBounds.minX,
      camBounds.minY,
      camBounds.effW,
      camBounds.effH,
      this.settings.graphicsQuality
    );

    this.checkMatchEnd();

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.065) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private updateSafeZone(dt: number): void {
    const phases = GAME_CONFIG.STORM_PHASES;
    if (this.safeZone.phase >= phases.length) return;

    const currentPhase = phases[this.safeZone.phase];
    this.safeZone.phaseTimer -= dt;

    if (!this.safeZone.shrinking) {
      if (this.safeZone.phaseTimer <= 0) {
        this.safeZone.shrinking = true;
        this.safeZone.phaseTimer = currentPhase.shrinkTime;
        this.stormStartX = this.safeZone.x;
        this.stormStartY = this.safeZone.y;
        this.stormStartR = this.safeZone.radius;
      }
    } else {
      const t = Math.min(1, 1 - this.safeZone.phaseTimer / currentPhase.shrinkTime);
      this.safeZone.x = this.stormStartX + (this.safeZone.targetX - this.stormStartX) * t;
      this.safeZone.y = this.stormStartY + (this.safeZone.targetY - this.stormStartY) * t;
      this.safeZone.radius = this.stormStartR + (this.safeZone.targetRadius - this.stormStartR) * t;

      if (this.safeZone.phaseTimer <= 0) {
        this.safeZone.shrinking = false;
        this.safeZone.phase += 1;
        if (this.safeZone.phase < phases.length) {
          const next = phases[this.safeZone.phase];
          this.safeZone.phaseTimer = next.waitTime;
          this.safeZone.dps = next.dps;
          const shift = Math.max(0, this.safeZone.radius - next.targetRadius) * 0.4;
          const angle = Math.random() * Math.PI * 2;
          this.safeZone.targetX = Math.max(400, Math.min(this.map.width - 400, this.safeZone.x + Math.cos(angle) * shift));
          this.safeZone.targetY = Math.max(400, Math.min(this.map.height - 500, this.safeZone.y + Math.sin(angle) * shift));
          this.safeZone.targetRadius = next.targetRadius;
        }
      }
    }
  }

  private tryFireWeapon(f: Fighter, aimX: number, aimY: number): void {
    if (this.gameMode === 'biome_explorer' && f.isPlayer) {
      const slot = f.weaponSlots[f.activeWeaponIdx];
      if (slot && slot.cooldownTimer > 0) return;
      if (slot) slot.cooldownTimer = 0.45;
      const angle = Math.atan2(aimY - f.y, aimX - f.x);
      const hitX = f.x + Math.cos(angle) * 44;
      const hitY = f.y + Math.sin(angle) * 44;
      spawnEffect(this.effects, 'slash', hitX, hitY, 24, 0.18, '#FACC15', { angle });
      const hitObs = findHitObstacle(hitX, hitY, 22, this.map, false);
      if (hitObs && hitObs.destructible) {
        hitObs.hp -= 120;
        hitObs.hitFlash = 0.14;
        if (hitObs.hp <= 0) this.destroyObstacle(hitObs, f);
      }
      for (const g of this.map.guardManager.guards) {
        if (g.state === 'DEFEAT') continue;
        if (Math.hypot(g.x - hitX, g.y - hitY) <= g.radius + 32) {
          const defeated = this.map.guardManager.damageGuard(g, 180);
          spawnFloatingText(this.floatingTexts, g.x, g.y, '180', '#FDE047', 1.0);
          if (defeated) this.handleGuardDefeated(g);
        }
      }
      return;
    }

    if (f.isMinion) {
      const slot = f.weaponSlots[0];
      if (slot.cooldownTimer > 0) return;
      const owner = this.fighters.find((o) => o.id === f.ownerId) ?? f;
      const ownerPrimal = owner.primalEnabled ?? owner.charDef.primalEnabled ?? true;
      slot.cooldownTimer =
        f.minionKind === 'joey' && ownerPrimal
          ? 0.58
          : f.minionKind === 'bee'
            ? 0.72
            : f.minionKind === 'rat'
              ? 0.78
              : 0.85;
      const minionDmg =
        f.minionKind === 'rat'
          ? ownerPrimal
            ? 115
            : 80
          : f.minionKind === 'joey'
            ? ownerPrimal
              ? 105
              : 85
            : f.minionKind === 'bee'
              ? 70
              : 88;
      for (const other of this.fighters) {
        if (!other.alive || other.id === f.id || other.id === f.ownerId || other.ownerId === f.ownerId) continue;
        if (Math.hypot(other.x - f.x, other.y - f.y) <= 72) {
          this.applyDamage(other, minionDmg, owner, f.name);
          if (f.minionKind === 'bee') {
            other.slowAmount = Math.max(other.slowAmount, 0.25);
            other.slowTimer = Math.max(other.slowTimer, 1.2);
          } else if (f.minionKind === 'gigi' && owner.alive) {
            this.healFighter(owner, 40);
          }
          break;
        }
      }
    }
  }

  private updateProjectiles(dt: number): void {
    const weaponCtx = this.getWeaponFireContext();

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      if (p.life <= 0) {
        if (p.pattern === 'bomb') detonateGrenadeOrSplash(p, this.fighters.find((f) => f.id === p.ownerId) ?? null, weaponCtx);
        this.projectiles.splice(i, 1);
        continue;
      }

      const owner = this.fighters.find((f) => f.id === p.ownerId) ?? null;

      // Returning projectile logic (Boomerang OR Spear recovery return)
      if ((p.pattern === 'boomerang' || p.pattern === 'spear') && p.returning) {
        if (owner && owner.alive) {
          const dx = owner.x - p.x;
          const dy = owner.y - p.y;
          const dist = Math.hypot(dx, dy);
          if (dist < owner.radius + 20) {
            if (p.pattern === 'spear') {
              handleSpearCatch(p, owner, this.effects);
            }
            this.projectiles.splice(i, 1);
            continue;
          }
          const spd = p.pattern === 'spear' ? 1080 : Math.hypot(p.vx, p.vy) || 680;
          p.vx = (dx / dist) * spd;
          p.vy = (dy / dist) * spd;
        } else if (p.pattern === 'spear') {
          this.projectiles.splice(i, 1);
          continue;
        }
      } else if (p.pattern === 'boomerang' && !p.returning && p.traveled >= p.range * 0.56) {
        p.returning = true;
        p.hitIds.clear();
      }

      // Grenade landed & fuse countdown state
      if (p.pattern === 'bomb' && p.landed) {
        p.fuseTimer = (p.fuseTimer ?? 0) - dt;
        p.fuseBeepTimer = (p.fuseBeepTimer ?? 0) - dt;
        if (p.fuseBeepTimer <= 0) {
          p.fuseBeepTimer = 0.24;
          audio.playFuseTick(this.soundVolumeForPoint(p.x, p.y));
          spawnEffect(this.effects, 'muzzle', p.x, p.y - 6, 8, 0.12, '#FDE047');
          spawnParticleBurst(this.particles, p.x, p.y - 6, 3, '#FACC15', {
            minSpeed: 30,
            maxSpeed: 85,
            minSize: 2,
            maxSize: 3.5,
            life: 0.2,
            shape: 'spark',
          });
        }
        if ((p.fuseTimer ?? 0) <= 0) {
          detonateGrenadeOrSplash(p, owner, weaponCtx);
          this.projectiles.splice(i, 1);
        }
        continue;
      }

      const stepX = p.vx * dt;
      const stepY = p.vy * dt;
      p.x += stepX;
      p.y += stepY;
      p.traveled += Math.hypot(stepX, stepY);

      if (p.rainTargetX !== undefined && p.rainTargetY !== undefined) {
        if (Math.hypot(p.rainTargetX - p.x, p.rainTargetY - p.y) <= 22 || p.traveled >= p.range) {
          detonateGrenadeOrSplash(p, owner, weaponCtx);
          this.projectiles.splice(i, 1);
          continue;
        }
      }

      if (p.pattern === 'bomb' && !p.rolling && p.flightDuration !== undefined) {
        p.flightElapsed = (p.flightElapsed ?? 0) + dt;
        if (p.flightElapsed >= p.flightDuration) {
          p.landed = true;
          p.vx = 0;
          p.vy = 0;
          p.fuseBeepTimer = 0;
          continue;
        }
      }

      if (p.x < 0 || p.x > this.map.width || p.y < 0 || p.y > this.map.height) {
        this.projectiles.splice(i, 1);
        continue;
      }

      // Betsy Reflective Log Barrier check
      let reflectedByWall = false;
      for (const h of this.hazards) {
        if (h.type === 'wall' && h.ownerId !== p.ownerId && Math.hypot(p.x - h.x, p.y - h.y) <= h.radius + p.radius) {
          if (h.reflects && p.pattern !== 'bomb') {
            p.vx = -p.vx;
            p.vy = -p.vy;
            p.ownerId = h.ownerId;
            p.hitIds.clear();
            reflectedByWall = true;
          } else {
            h.hp = (h.hp ?? 300) - p.damage;
            this.projectiles.splice(i, 1);
            reflectedByWall = true;
          }
          break;
        }
      }
      if (reflectedByWall) {
        continue;
      }

      if (p.pattern === 'bomb') {
        if (checkGrenadeLandingObstacle(p, weaponCtx)) {
          continue;
        }
      } else if (!p.returning) {
        const hitObs = findHitObstacle(p.x, p.y, p.radius * 0.7, this.map, false);
        if (hitObs) {
          if (p.splashRadius > 0) detonateGrenadeOrSplash(p, owner, weaponCtx);
          else spawnEffect(this.effects, 'hit', p.x, p.y, 12, 0.16, p.color);
          if (hitObs.destructible) {
            hitObs.hp -= p.damage;
            hitObs.hitFlash = 0.12;
            if (hitObs.hp <= 0) this.destroyObstacle(hitObs, owner);
          }
          if (p.pattern === 'spear' && beginSpearReturn(p, owner)) {
            continue;
          }
          this.projectiles.splice(i, 1);
          continue;
        }
      }

      // Check projectiles hitting biome Guards
      let hitGuard = false;
      for (const guard of this.map.guardManager.guards) {
        if (guard.state === 'DEFEAT') continue;
        if (Math.hypot(p.x - guard.x, p.y - guard.y) <= p.radius + guard.radius) {
          if (p.pattern === 'bomb') {
            p.landed = true;
            p.vx = 0;
            p.vy = 0;
            p.fuseTimer = Math.min(p.fuseTimer ?? 0.35, 0.35);
            hitGuard = true;
            break;
          }
          const defeated = this.map.guardManager.damageGuard(guard, p.damage);
          spawnEffect(this.effects, 'hit', p.x, p.y, 14, 0.16, p.color);
          spawnFloatingText(this.floatingTexts, guard.x, guard.y, `${Math.round(p.damage)}`, '#FDE047', 0.95);
          if (defeated) {
            this.handleGuardDefeated(guard);
          }
          hitGuard = true;
          break;
        }
      }
      if (hitGuard) {
        if (p.pattern === 'bomb') continue;
        if (p.pattern === 'spear' && beginSpearReturn(p, owner)) continue;
        this.projectiles.splice(i, 1);
        continue;
      }

      let consumed = false;
      for (const target of this.fighters) {
        if (!target.alive || target.id === p.ownerId) continue;
        if (owner && areTeammates(owner, target)) continue;
        if (p.hitIds.has(target.id)) continue;
        if (target.airborneTimer > 0) continue;

        const d = Math.hypot(p.x - target.x, p.y - target.y);
        if (d <= p.radius + target.radius) {
          if (
            ((target.shellTimer > 0 && (target.primalEnabled ?? true)) ||
              (target.charDef.id === 'ravi' && target.invulnTimer > 0 && (target.primalEnabled ?? true))) &&
            p.pattern !== 'bomb'
          ) {
            p.vx = -p.vx;
            p.vy = -p.vy;
            p.ownerId = target.id;
            p.hitIds.clear();
            spawnFloatingText(this.floatingTexts, target.x, target.y, 'REFLECT!', '#38BDF8', 0.95);
            break;
          }

          if (target.invulnTimer > 0) {
            p.hitIds.add(target.id);
            if (target.charDef.id === 'milo' && (target.primalEnabled ?? true)) {
              target.frenzyTimer = Math.max(target.frenzyTimer, 2.5);
            }
            spawnFloatingText(this.floatingTexts, target.x, target.y, 'DODGED!', '#FDA4AF', 0.95);
            continue;
          }

          p.hitIds.add(target.id);
          if (p.pattern === 'bomb') {
            if (p.rolling) {
              detonateGrenadeOrSplash(p, owner, weaponCtx);
              consumed = true;
              break;
            }
            p.landed = true;
            p.vx = 0;
            p.vy = 0;
            p.fuseTimer = Math.min(p.fuseTimer ?? 0.3, 0.3);
            break;
          }
          if (p.splashRadius > 0) {
            detonateGrenadeOrSplash(p, owner, weaponCtx);
            consumed = true;
            break;
          }

          const finalDmg = calculateProjectileDamage(p, target, owner);
          this.applyDamage(
            target,
            finalDmg,
            owner,
            owner ? WEAPONS[p.weaponId].name : 'Ability',
            false,
            false,
            p.isCrit
          );

          if (p.knockback > 0) {
            const spd = Math.hypot(p.vx, p.vy) || 1;
            const kbScale = p.pattern === 'shotgun' ? Math.max(0.45, 1 - p.traveled / p.range) : 1;
            this.applyKnockback(target, (p.vx / spd) * p.knockback * kbScale, (p.vy / spd) * p.knockback * kbScale);
          }

          if (p.pullToOwner && owner && owner.alive) {
            const dx = owner.x - target.x;
            const dy = owner.y - target.y;
            const dist = Math.hypot(dx, dy) || 1;
            const pulled = resolveCircleMovement(
              { x: target.x + (dx / dist) * Math.max(0, dist - 55), y: target.y + (dy / dist) * Math.max(0, dist - 55) },
              target.radius,
              this.map
            );
            target.x = pulled.x;
            target.y = pulled.y;
          }

          if (p.grappleOwner && owner && owner.alive) {
            const dx = target.x - owner.x;
            const dy = target.y - owner.y;
            const dist = Math.hypot(dx, dy) || 1;
            const dest = resolveCircleMovement(
              { x: owner.x + (dx / dist) * Math.max(0, dist - 52), y: owner.y + (dy / dist) * Math.max(0, dist - 52) },
              owner.radius,
              this.map
            );
            owner.x = dest.x;
            owner.y = dest.y;
            if (owner.charDef.id === 'romeo' && (owner.primalEnabled ?? true)) owner.abilityTimer *= 0.6;
          }

          if (p.pattern === 'snowball') {
            target.chillStacks += 1;
            target.chillTimer = 3.5;
            if (owner && (owner.primalEnabled ?? true)) {
              target.abilityTimer += 0.8;
            }
            if (target.chillStacks >= 3) {
              target.chillStacks = 0;
              target.stunTimer = Math.max(target.stunTimer, 1.3);
              spawnFloatingText(this.floatingTexts, target.x, target.y, 'FROZEN!', '#38BDF8', 1.1);
            }
          }

          if (p.slowFactor > 0) {
            target.slowAmount = Math.max(target.slowAmount, p.slowFactor);
            target.slowTimer = Math.max(target.slowTimer, p.slowDuration);
          }
          if (p.poisonDps > 0) {
            target.poisonDps = Math.max(target.poisonDps, p.poisonDps);
            target.poisonTimer = Math.max(target.poisonTimer, p.poisonDuration);
            target.poisonAttackerId = p.ownerId;
            if (owner?.charDef.id === 'iris' && (owner.primalEnabled ?? true)) {
              target.slowAmount = Math.max(target.slowAmount, 0.3);
              target.slowTimer = Math.max(target.slowTimer, 1.8);
            }
          }
          if (p.stunDuration > 0) target.stunTimer = Math.max(target.stunTimer, p.stunDuration);
          if (p.blindDuration > 0) target.blindTimer = Math.max(target.blindTimer, p.blindDuration);
          if (p.weakDuration > 0) target.weakTimer = Math.max(target.weakTimer, p.weakDuration);

          spawnEffect(this.effects, 'hit', p.x, p.y, 14, 0.16, p.color);
          audio.playHit(this.soundVolumeForPoint(p.x, p.y) * 0.65);

          if (p.pattern === 'spear' && !p.returning && !p.piercing) {
            if (!beginSpearReturn(p, owner)) consumed = true;
            break;
          }
          if (p.pattern !== 'boomerang' && p.pattern !== 'spear' && !p.piercing) {
            consumed = true;
            break;
          }
        }
      }

      if (consumed) {
        this.projectiles.splice(i, 1);
        continue;
      }

      if (p.pattern === 'spear' && !p.returning && p.traveled >= p.range) {
        if (!beginSpearReturn(p, owner)) {
          this.projectiles.splice(i, 1);
        }
        continue;
      }

      if (p.pattern !== 'boomerang' && p.pattern !== 'spear' && p.pattern !== 'bomb' && p.traveled >= p.range) {
        if (p.splashRadius > 0) detonateGrenadeOrSplash(p, owner, weaponCtx);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private destroyObstacle(obs: ArenaMap['obstacles'][number], owner: Fighter | null): void {
    this.map.collisionManager.removeObstacle(obs);
    if (obs.type === 'barrel') {
      spawnEffect(this.effects, 'explosion', obs.x, obs.y, 130, 0.4, '#EF4444');
      audio.playExplosion(this.soundVolumeForPoint(obs.x, obs.y));
      for (const f of this.fighters) {
        if (!f.alive) continue;
        const d = Math.hypot(f.x - obs.x, f.y - obs.y);
        if (d <= 135) {
          this.applyDamage(f, 240 * (1 - d / 160), owner, 'Explosive Barrel', true);
          this.applyKnockback(f, ((f.x - obs.x) / (d || 1)) * 280, ((f.y - obs.y) / (d || 1)) * 280);
        }
      }
    } else if (obs.type === 'glass_display') {
      const cx = obs.x + (obs.width ?? 72) * 0.5;
      const cy = obs.y + (obs.height ?? 72) * 0.5;
      spawnEffect(this.effects, 'frost', cx, cy, 78, 0.42, '#7DD3FC');
      spawnFloatingText(this.floatingTexts, cx, cy - 12, 'GOLDEN RELIC UNLOCKED!', '#FACC15', 1.2);
      audio.playHit(this.soundVolumeForPoint(cx, cy));
      if (owner && owner.alive) {
        this.grantShield(owner, 220);
        owner.frenzyTimer = Math.max(owner.frenzyTimer, 4.0);
        owner.lastPickupLabel = 'Golden Relic Boost';
        owner.lastPickupColor = '#FACC15';
        owner.lastPickupTimer = 2.6;
      }
    } else if (obs.type === 'chest') {
      spawnEffect(this.effects, 'heal', obs.x, obs.y, 48, 0.38, '#FACC15');
      spawnFloatingText(this.floatingTexts, obs.x, obs.y - 10, 'CHEST LOOT!', '#FACC15', 1.15);
      audio.playPickup('shield', this.soundVolumeForPoint(obs.x, obs.y));
      if (owner && owner.alive) {
        this.healFighter(owner, 260);
        this.grantShield(owner, 200);
        owner.speedBoostTimer = Math.max(owner.speedBoostTimer, 2.8);
        owner.speedBoostAmount = Math.max(owner.speedBoostAmount, 0.2);
      }
    } else if (obs.type === 'golden_stump') {
      spawnEffect(this.effects, 'barrier_up', obs.x, obs.y, 68, 0.48, '#FACC15');
      spawnFloatingText(this.floatingTexts, obs.x, obs.y - 14, 'GOLDEN STUMP BONUS!', '#FDE047', 1.25);
      audio.playPickup('barrier', this.soundVolumeForPoint(obs.x, obs.y));
      if (owner && owner.alive) {
        this.healFighter(owner, 350);
        this.grantShield(owner, 300);
        owner.barrierHp = Math.max(owner.barrierHp, 360);
        owner.barrierMaxHp = Math.max(owner.barrierMaxHp, 360);
        owner.barrierTimer = Math.max(owner.barrierTimer, 7.0);
        owner.barrierMaxDuration = Math.max(owner.barrierMaxDuration, 7.0);
        owner.frenzyTimer = Math.max(owner.frenzyTimer, 4.0);
        owner.lastPickupLabel = 'Golden Stump Blessing';
        owner.lastPickupColor = '#FACC15';
        owner.lastPickupTimer = 2.8;
      }
    } else {
      spawnEffect(this.effects, 'dust', obs.x, obs.y, 38, 0.32, '#B45309');
    }
  }

  private updateHazards(dt: number): void {
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      h.life -= dt;
      if (h.armedTimer && h.armedTimer > 0) h.armedTimer -= dt;
      if (h.life <= 0 || (h.hp !== undefined && h.hp <= 0)) {
        this.hazards.splice(i, 1);
        continue;
      }
      const owner = this.fighters.find((f) => f.id === h.ownerId) ?? null;

      if (h.type === 'wall' && owner && owner.charDef.id === 'betsy') {
        if (Math.hypot(owner.x - h.x, owner.y - h.y) <= h.radius + 45) {
          this.healFighter(owner, 45 * dt);
        }
      } else if (h.type === 'music' && owner && Math.hypot(owner.x - h.x, owner.y - h.y) <= h.radius + 20) {
        owner.speedBoostTimer = Math.max(owner.speedBoostTimer, 0.4);
        owner.speedBoostAmount = Math.max(owner.speedBoostAmount, 0.25);
      } else if (h.type === 'ice' || h.type === 'poison' || h.type === 'ink') {
        h.tickTimer -= dt;
        if (h.tickTimer <= 0) {
          h.tickTimer = 0.35;
          for (const f of this.fighters) {
            if (!f.alive || areTeammates(owner, f) || f.id === h.ownerId) continue;
            if (f.charDef.id === 'buddy' && f.flightMode && h.type !== 'ink') continue;
            if (Math.hypot(f.x - h.x, f.y - h.y) <= h.radius + f.radius * 0.6) {
              if (h.type === 'ice') {
                f.slowAmount = Math.max(f.slowAmount, 0.42);
                f.slowTimer = Math.max(f.slowTimer, 1.1);
              } else {
                this.applyDamage(f, h.damage, owner, h.type, false, true);
              }
            }
          }
        }
      } else if (h.type === 'quill' && (h.armedTimer ?? 0) <= 0) {
        for (const f of this.fighters) {
          if (!f.alive || areTeammates(owner, f) || f.id === h.ownerId) continue;
          if (f.charDef.id === 'buddy' && f.flightMode) continue;
          if (Math.hypot(f.x - h.x, f.y - h.y) <= h.radius + f.radius * 0.5) {
            this.applyDamage(f, h.damage, owner, 'Spiky Trap');
            f.slowAmount = Math.max(f.slowAmount, 0.35);
            f.slowTimer = Math.max(f.slowTimer, 1.5);
            this.hazards.splice(i, 1);
            break;
          }
        }
      } else if (h.type === 'egg' && (h.armedTimer ?? 0) <= 0) {
        const ownerPrimal = owner ? (owner.primalEnabled ?? true) : true;
        if (owner && owner.alive && Math.hypot(owner.x - h.x, owner.y - h.y) <= h.radius + owner.radius) {
          this.healFighter(owner, h.heal ?? 220);
          if (ownerPrimal) {
            owner.speedBoostTimer = Math.max(owner.speedBoostTimer, 2.0);
            owner.speedBoostAmount = Math.max(owner.speedBoostAmount, 0.24);
          }
          this.hazards.splice(i, 1);
          continue;
        }
        for (const f of this.fighters) {
          if (!f.alive || areTeammates(owner, f) || f.id === h.ownerId) continue;
          if (Math.hypot(f.x - h.x, f.y - h.y) <= h.radius + f.radius * 0.6) {
            this.applyDamage(f, h.damage, owner, 'Egg Trap');
            if (ownerPrimal) {
              f.slowAmount = Math.max(f.slowAmount, 0.35);
              f.slowTimer = Math.max(f.slowTimer, 1.5);
            }
            this.hazards.splice(i, 1);
            break;
          }
        }
      } else if (h.type === 'scarecrow' || h.type === 'hive') {
        h.tickTimer -= dt;
        const ownerPrimal = owner ? (owner.primalEnabled ?? true) : true;
        if (h.type === 'hive' && owner && owner.alive) {
          if (ownerPrimal && Math.hypot(owner.x - h.x, owner.y - h.y) <= h.radius) {
            this.healFighter(owner, 48 * dt);
          }
          h.beeCooldown = (h.beeCooldown ?? 2.4) - dt;
          if (h.beeCooldown <= 0) {
            h.beeCooldown = 3.2;
            const activeBees = this.fighters.filter(
              (m) => m.alive && m.ownerId === owner.id && m.minionKind === 'bee'
            ).length;
            if (activeBees < 3) {
              const ang = Math.random() * Math.PI * 2;
              this.spawnMinion(owner, 'bee', h.x + Math.cos(ang) * 28, h.y + Math.sin(ang) * 28);
            }
          }
        }
        if (h.tickTimer <= 0) {
          h.tickTimer = 1.1;
          for (const f of this.fighters) {
            if (!f.alive || areTeammates(owner, f) || f.id === h.ownerId) continue;
            if (Math.hypot(f.x - h.x, f.y - h.y) <= h.radius) {
              this.applyDamage(f, h.damage, owner, h.type === 'hive' ? 'Bee Hive' : 'Scarecrow');
              if (h.type === 'scarecrow') {
                f.fearTimer = Math.max(f.fearTimer, 0.9);
                f.fearSourceX = h.x;
                f.fearSourceY = h.y;
              } else {
                f.slowAmount = Math.max(f.slowAmount, 0.35);
                f.slowTimer = Math.max(f.slowTimer, 1.4);
              }
              break;
            }
          }
        }
      }
    }
  }

  private applyKnockback(target: Fighter, fx: number, fy: number): void {
    applyFighterKnockback(target, fx, fy, this.map);
  }

  private applyDamage(
    target: Fighter,
    rawDamage: number,
    attacker: Fighter | null,
    weaponName: string,
    isExplosive = false,
    silent = false,
    isCrit = false,
    isAbility = false
  ): void {
    applyDefensiveDamage(target, rawDamage, attacker, weaponName, this.getDamageContext(), {
      isExplosive,
      silent,
      isCrit,
      isAbility,
    });
  }

  private checkMatchEnd(): void {
    if (this.gameMode === 'biome_explorer') return;

    const aliveContenders = this.fighters.filter((f) => f.alive && !f.isMinion);
    const player = this.getPlayer();
    const isTeamMode = this.gameMode === 'team_2' || this.gameMode === 'team_3';

    if (player && !player.alive) {
      this.matchEnded = true;
      audio.stopWaterfallAmbience();
      const aliveTeams = isTeamMode
        ? new Set(aliveContenders.map((f) => f.teamId).filter((t) => t !== undefined))
        : null;
      const placement = isTeamMode && aliveTeams ? aliveTeams.size + 1 : aliveContenders.length + 1;
      const lastKill = this.killFeed.find((k) => k.victimName === player.name);
      audio.playDefeat();
      this.emitHud();
      this.onMatchEnd({
        victory: false,
        placement,
        kills: player.kills,
        damageDealt: Math.round(player.damageDealt),
        duration: this.matchTime,
        characterId: player.charDef.id,
        eliminatedBy: lastKill?.killerName,
      });
      return;
    }

    const victory =
      player &&
      player.alive &&
      (isTeamMode
        ? (() => {
            const aliveTeams = new Set(
              aliveContenders.map((f) => f.teamId).filter((t): t is number => t !== undefined)
            );
            return aliveTeams.size <= 1 && player.teamId !== undefined && aliveTeams.has(player.teamId);
          })()
        : aliveContenders.length <= 1);

    if (victory && player) {
      this.matchEnded = true;
      audio.stopWaterfallAmbience();
      player.victoryTimer = 2.0;
      spawnParticleBurst(this.particles, player.x, player.y, 18, '#FACC15', {
        minSpeed: 80,
        maxSpeed: 220,
        minSize: 4,
        maxSize: 7,
        life: 0.85,
        shape: 'spark',
      });
      audio.playVictory();
      this.emitHud();
      this.onMatchEnd({
        victory: true,
        placement: 1,
        kills: player.kills,
        damageDealt: Math.round(player.damageDealt),
        duration: this.matchTime,
        characterId: player.charDef.id,
      });
    }
  }

  private emitHud(): void {
    const player = this.getPlayer();
    const aliveContenders = this.fighters.filter((f) => f.alive && !f.isMinion);
    if (!player) return;

    const observer = {
      id: player.id,
      ownerId: player.ownerId,
      teamId: player.teamId,
      x: player.x,
      y: player.y,
      inBush: player.inBush,
      forestHidden: player.forestHidden,
      charId: player.charDef.id,
    };

    const visibleEnemies = aliveContenders
      .filter((f) => {
        if (f.id === player.id || areTeammates(player, f)) return false;
        const vis = this.map.concealmentManager.canObserverSeeTarget(observer, f);
        if (!vis.visible) return false;
        return Math.hypot(f.x - player.x, f.y - player.y) < 1050;
      })
      .map((f) => ({ x: f.x, y: f.y }));

    const teammates = aliveContenders
      .filter((f) => f.id !== player.id && player.teamId !== undefined && f.teamId === player.teamId)
      .map((f) => ({ x: f.x, y: f.y }));

    const bloodScentTargets =
      player.charDef.id === 'finn'
        ? aliveContenders
            .filter((f) => f.id !== player.id && !areTeammates(player, f) && !f.forestHidden && f.hp / f.maxHp < 0.5)
            .map((f) => ({ x: f.x, y: f.y }))
        : [];

    const outsideSafeZone =
      (this.gameMode === 'battle_royale' || this.gameMode === 'team_2' || this.gameMode === 'team_3') &&
      Math.hypot(player.x - this.safeZone.x, player.y - this.safeZone.y) > this.safeZone.radius;

    const currentBiomeId = this.map.biomeManager.getBiomeAt(player.x, player.y);
    const biomeInfo = this.map.biomeManager.getBiomeInfo(currentBiomeId);
    const terrainMaterial = this.map.terrainManager.getMaterialAt(player.x, player.y);
    const glassCase = this.map.obstacles.find((o) => o.id === 'museum_glass_display');
    const nearestSpawn = this.map.lootSpawnManager.findNearestSpawn(player, 115);
    const nearbyPickup = this.pickupManager.findNearestRelevantPickup(player, 130, this.map);
    let interactPrompt: string | null = null;
    if (glassCase) {
      const gcx = glassCase.x + (glassCase.width ?? 80) * 0.5;
      const gcy = glassCase.y + (glassCase.height ?? 80) * 0.5;
      if (Math.hypot(player.x - gcx, player.y - gcy) <= 118) {
        interactPrompt = 'Unlock Golden Vault';
      }
    }

    const totalCount =
      this.gameMode === 'biome_explorer'
        ? 1
        : this.gameMode === 'team_2'
          ? 12
          : this.gameMode === 'team_3'
            ? 15
            : GAME_CONFIG.TOTAL_FIGHTERS;

    this.onHudUpdate({
      gameMode: this.gameMode,
      hp: Math.max(0, Math.round(player.hp)),
      maxHp: player.maxHp,
      shield: Math.round(player.shield),
      maxShield: player.maxShield,
      barrierHp: Math.round(player.barrierHp),
      barrierMaxHp: player.barrierMaxHp,
      barrierTimer: player.barrierTimer,
      barrierMaxDuration: player.barrierMaxDuration,
      bowCharge: player.bowCharge,
      isChargingBow: player.isChargingBow,
      recentPickup:
        player.lastPickupTimer > 0 && player.lastPickupLabel
          ? { label: player.lastPickupLabel, color: player.lastPickupColor ?? '#10B981' }
          : null,
      nearbyPickupLabel: nearbyPickup ? PICKUP_DEFS[nearbyPickup.pickup.type].label : null,
      weaponSlots: player.weaponSlots.map((s) => ({ ...s })),
      activeWeaponIdx: player.activeWeaponIdx,
      chameleonTimer: player.chameleonWeaponTimer,
      chameleonSlot:
        player.chameleonWeaponTimer > 0 && player.chameleonSlot
          ? { ...player.chameleonSlot }
          : null,
      weaponStowed: this.gameMode === 'biome_explorer',
      abilityCooldown: player.abilityTimer,
      abilityMaxCooldown: player.abilityMaxCooldown,
      abilityCharges: player.abilityCharges,
      abilityMaxCharges: player.abilityMaxCharges,
      abilityActive:
        player.shellTimer > 0 ||
        player.frenzyTimer > 0 ||
        player.stealthTimer > 0 ||
        player.highGroundTimer > 0 ||
        player.invulnTimer > 0,
      kills: player.kills,
      aliveCount: aliveContenders.length,
      totalCount,
      matchTime: this.matchTime,
      safeZonePhase: this.safeZone.phase + 1,
      safeZoneTimer: Math.max(0, this.safeZone.phaseTimer),
      safeZoneShrinking: this.safeZone.shrinking,
      outsideSafeZone,
      inBush: player.inBush,
      forestHidden: player.forestHidden,
      stealthActive: player.stealthTimer > 0 || player.bushExitStealthTimer > 0,
      frenzyActive: player.frenzyTimer > 0,
      currentBiome: biomeInfo.name,
      currentBiomeId,
      terrainMaterial,
      zoom: this.camera.zoom,
      cameraTilt: this.camera.tilt,
      guardsAlive: this.map.guardManager.getAliveGuards().length,
      glassCaseHp: glassCase ? Math.max(0, Math.round(glassCase.hp)) : 0,
      glassCaseMaxHp: glassCase ? glassCase.maxHp : 360,
      glassCaseBroken: !glassCase,
      nearestSpawnLabel: nearestSpawn ? `${nearestSpawn.label} (${nearestSpawn.quality})` : null,
      interactPrompt,
      playerTeamId: player.teamId,
      keybinds: { ...this.settings.keybinds },
      killFeed: [...this.killFeed],
      minimapData: {
        playerX: player.x,
        playerY: player.y,
        playerAngle: player.angle,
        zoneX: this.safeZone.x,
        zoneY: this.safeZone.y,
        zoneR: this.safeZone.radius,
        targetZoneX: this.safeZone.targetX,
        targetZoneY: this.safeZone.targetY,
        targetZoneR: this.safeZone.targetRadius,
        visibleEnemies,
        teammates,
        bloodScentTargets,
        players: aliveContenders
          .filter((f) => f.id !== player.id)
          .map((f): MinimapPlayerMarker => {
            const vis = this.map.concealmentManager.canObserverSeeTarget(observer, f);
            return {
              id: f.id,
              name: f.name,
              species: f.charDef.species,
              x: f.x,
              y: f.y,
              hpPct: Math.max(0, Math.round((f.hp / Math.max(1, f.maxHp)) * 100)),
              isTeammate: areTeammates(player, f),
              concealed: !vis.visible,
              dist: Math.round(Math.hypot(f.x - player.x, f.y - player.y)),
            };
          }),
        guards: this.map.guardManager.getAliveGuards().map(
          (g): MinimapGuardMarker => ({
            id: g.id,
            name: g.name,
            x: g.x,
            y: g.y,
            hpPct: Math.max(0, Math.round((g.hp / Math.max(1, g.maxHp)) * 100)),
            dist: Math.round(Math.hypot(g.x - player.x, g.y - player.y)),
          })
        ),
        objects: this.map.obstacles
          .filter(
            (o) =>
              o.type === 'chest' ||
              o.type === 'golden_stump' ||
              o.type === 'glass_display' ||
              o.type === 'crate' ||
              o.type === 'barrel'
          )
          .map((o): MinimapObjectMarker => {
            const ox = o.shape === 'rect' ? o.x + (o.width ?? 0) * 0.5 : o.x;
            const oy = o.shape === 'rect' ? o.y + (o.height ?? 0) * 0.5 : o.y;
            const kind =
              o.type === 'glass_display'
                ? 'glass_vault'
                : (o.type as 'chest' | 'golden_stump' | 'crate' | 'barrel');
            const label =
              o.type === 'glass_display'
                ? 'Golden Glass Vault'
                : o.type === 'golden_stump'
                  ? 'Golden Stump'
                  : o.type === 'chest'
                    ? 'Supply Chest'
                    : o.type === 'barrel'
                      ? 'Explosive Barrel'
                      : 'Wooden Crate';
            return {
              id: o.id,
              kind,
              label,
              x: ox,
              y: oy,
              dist: Math.round(Math.hypot(ox - player.x, oy - player.y)),
            };
          }),
        pickups: this.pickupManager.pickups
          .filter((pk) => pk.active)
          .map(
            (pk): MinimapPickupMarker => ({
              id: pk.id,
              x: pk.x,
              y: pk.y,
              type: pk.type,
              label: PICKUP_DEFS[pk.type].label,
              quality: pk.quality,
              dist: Math.round(Math.hypot(pk.x - player.x, pk.y - player.y)),
            })
          ),
        landmarks: this.map.landmarks,
      },
    });
  }

  private render(time: number): void {
    if (!this.ctx) return;
    const player = this.getPlayer();
    const aim = this.getPlayerAimWorld();
    this.renderer.render(
      this.ctx,
      this.viewW,
      this.viewH,
      this.camera,
      this.map,
      this.fighters,
      this.projectiles,
      this.hazards,
      this.effects,
      this.particles,
      this.floatingTexts,
      this.pickupManager.pickups,
      this.safeZone,
      player,
      aim.x,
      aim.y,
      time,
      this.settings.graphicsQuality,
      this.gameMode
    );
  }
}
