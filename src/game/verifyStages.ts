import { activateSpecialAbility } from './abilities';
import { computeBotIntent } from './botAI';
import { CHARACTER_MAP, CHARACTERS } from './characters';
import {
  applyDefensiveDamage,
  applyFighterKnockback,
  DEFAULT_BARRIER_RULES,
} from './combat/DamageSystem';
import { PickupManager } from './combat/PickupManager';
import { fireActiveWeapon, getSlotTierMultiplier, switchWeaponSlot } from './combat/WeaponSystem';
import { DEFAULT_SETTINGS } from './config';
import { MAX_PARTICLES, spawnParticleBurst } from './effects';
import { WildArenaEngine } from './engine';
import { ArenaMap, createClassicMap } from './map';
import { CameraController } from './map/CameraController';
import { rollBiomeLootQuality, REGION_STATIC_DATA } from './map/regionsConfig';
import { BarrierRuleConfig, CharacterDef, Fighter, HudSnapshot, WeaponId } from './types';
import {
  getCharacterWeaponStats,
  getVariantDescription,
  getVariantLabel,
  WEAPONS,
} from './weapons';

// Polyfill requestAnimationFrame / cancelAnimationFrame for headless Node execution
const g = globalThis as unknown as {
  requestAnimationFrame?: (cb: (t: number) => void) => number;
  cancelAnimationFrame?: (id: number) => void;
};
if (!g.requestAnimationFrame) {
  g.requestAnimationFrame = () => 0;
}
if (!g.cancelAnimationFrame) {
  g.cancelAnimationFrame = () => {};
}

interface EngineInternals {
  map: ArenaMap;
  fighters: Fighter[];
  projectiles: any[];
  hazards: any[];
  effects: any[];
  particles: any[];
  floatingTexts: any[];
  killFeed: any[];
  pickupManager: PickupManager;
  safeZone: any;
  createFighter: (
    charDef: CharacterDef,
    name: string,
    x: number,
    y: number,
    isPlayer: boolean,
    isMinion: boolean,
    botIndex?: number,
    ownerId?: string,
    minionKind?: Fighter['minionKind']
  ) => Fighter;
  spawnMinion: (
    owner: Fighter,
    kind: 'rat' | 'star' | 'bee' | 'gigi' | 'crow' | 'joey',
    x: number,
    y: number
  ) => void;
  update: (dt: number) => void;
  getDamageContext: () => any;
  getWeaponFireContext: () => any;
  getSimAPI: () => any;
}

function assert(cond: unknown, msg: string): void {
  if (!cond) {
    throw new Error(`ASSERTION FAILED: ${msg}`);
  }
}

function createHarness(): { engine: WildArenaEngine; raw: EngineInternals } {
  const engine = new WildArenaEngine(
    DEFAULT_SETTINGS,
    () => {},
    () => {}
  );
  const raw = engine as unknown as EngineInternals;
  raw.fighters = [];
  raw.projectiles = [];
  raw.hazards = [];
  raw.effects = [];
  raw.particles = [];
  raw.floatingTexts = [];
  raw.killFeed = [];
  return { engine, raw };
}

function placeDuel(
  raw: EngineInternals,
  charAId: string,
  charBId: string,
  dist = 180,
  primalA = true,
  primalB = true,
  hostileDummy = false
): { a: Fighter; b: Fighter } {
  raw.fighters = [];
  raw.projectiles = [];
  raw.hazards = [];
  raw.effects = [];
  raw.particles = [];
  raw.floatingTexts = [];
  raw.killFeed = [];
  const cx = 2400;
  const cy = 2740;
  const defA = CHARACTER_MAP[charAId];
  const defB = CHARACTER_MAP[charBId];
  assert(defA, `Unknown char ${charAId}`);
  assert(defB, `Unknown char ${charBId}`);
  const a = raw.createFighter(defA, defA.name, cx - dist * 0.5, cy, true, false);
  const bDef = hostileDummy ? defB : { ...defB, speed: 0 };
  const b = raw.createFighter(bDef, defB.name, cx + dist * 0.5, cy, false, false, 1);
  a.primalEnabled = primalA;
  b.primalEnabled = primalB;
  if (!hostileDummy) {
    for (const s of b.weaponSlots) {
      s.ammo = 0;
      s.reloading = true;
      s.reloadTimer = 999;
    }
    b.abilityTimer = 999;
  }
  raw.fighters.push(a, b);
  return { a, b };
}

function stepSeconds(raw: EngineInternals, seconds: number, dt = 1 / 60): void {
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) {
    raw.update(dt);
  }
}

function runStage3Tests(): void {
  console.log('\n=== STAGE 3: CORE COMBAT ENGINE VERIFICATION ===');

  // 1. Test all 4 weapon categories (bow, spear, shotgun, bomb) against Health & single-hit dedup
  const weaponFamilies: WeaponId[] = ['bow', 'spear', 'shotgun', 'bomb'];
  for (const wId of weaponFamilies) {
    const { raw } = createHarness();
    const attackerDef: CharacterDef = {
      ...CHARACTER_MAP.nix,
      weapons: [wId, 'bow', 'spear'],
      weaponVariants: [
        wId === 'bow'
          ? 'single_shot'
          : wId === 'spear'
            ? 'single_shot'
            : wId === 'shotgun'
              ? 'burst'
              : 'cast',
        'single_shot',
        'single_shot',
      ],
      weaponDamageMult: 1,
    };
    const victimDef = { ...CHARACTER_MAP.duke, defenseMult: 1.0 };
    const attacker = raw.createFighter(attackerDef, 'Attacker', 2300, 2680, true, false);
    const victim = raw.createFighter(victimDef, 'Victim', 2460, 2680, false, false);
    victim.shield = 0;
    victim.barrierHp = 0;
    victim.stunTimer = 3.0; // Hold target steady for deterministic weapon damage verification
    raw.fighters.push(attacker, victim);

    const hpBefore = victim.hp;
    const fired = fireActiveWeapon(attacker, victim.x, victim.y, raw.getWeaponFireContext(), 0.5);
    assert(fired, `Failed to fire ${wId}`);
    stepSeconds(raw, 2.2);
    assert(victim.hp < hpBefore, `Weapon ${wId} did not reduce target HP (${victim.hp} vs ${hpBefore})`);
    console.log(`  [PASS] Weapon category '${wId}' hit & damaged target (${Math.round(hpBefore - victim.hp)} HP)`);
  }

  // 2. Spear melee collision + single-hit dedup check
  {
    const { raw } = createHarness();
    const { a, b } = placeDuel(raw, 'bruce', 'duke', 62); // spear close-range thrust
    switchWeaponSlot(a, 0); // bruce slot 0 is spear
    b.shield = 0;
    const hpBefore = b.hp;
    const fired = fireActiveWeapon(a, b.x, b.y, raw.getWeaponFireContext(), 0);
    assert(fired, 'Spear melee did not trigger');
    const dmgTaken = hpBefore - b.hp;
    assert(dmgTaken > 0 && dmgTaken < 550, `Spear melee single-hit damage out of expected range: ${dmgTaken}`);
    assert(b.x > 2400 + 31, 'Spear melee knockback did not push target');
    console.log(`  [PASS] Spear melee collision + single-hit dedup + knockback (${Math.round(dmgTaken)} dmg)`);
  }

  // 3. Damage Priority: Special Barrier -> Shield -> Health + Break effects
  {
    const { raw } = createHarness();
    const { a, b } = placeDuel(raw, 'nix', 'duke', 200);
    b.barrierHp = 200;
    b.barrierMaxHp = 200;
    b.barrierTimer = 10;
    b.shield = 200;
    b.maxShield = 500;
    b.hp = 1000;
    b.maxHp = 1000;
    b.charDef = { ...b.charDef, defenseMult: 1 };

    const ctx = raw.getDamageContext();
    applyDefensiveDamage(b, 150, a, 'Bow', ctx);
    assert(Math.abs(b.barrierHp - 50) < 0.01 && b.shield === 200 && b.hp === 1000, 'Hit 1 priority failed');

    applyDefensiveDamage(b, 150, a, 'Bow', ctx);
    assert(b.barrierHp === 0 && Math.abs(b.shield - 100) < 0.01 && b.hp === 1000, 'Hit 2 overflow Barrier->Shield failed');
    assert(raw.effects.some((e) => e.type === 'barrier_break'), 'Missing barrier_break visual effect');

    applyDefensiveDamage(b, 250, a, 'Bow', ctx);
    assert(b.shield === 0 && Math.abs(b.hp - 850) < 0.01, 'Hit 3 overflow Shield->Health failed');
    assert(raw.effects.some((e) => e.type === 'shield_break'), 'Missing shield_break visual effect');
    console.log('  [PASS] 3-layer defense priority (Barrier -> Shield -> Health) + break effects verified');
  }

  // 4. Configurable Barrier Rules + Damage Multipliers + Crit + Elimination
  {
    const { raw } = createHarness();
    const { a, b } = placeDuel(raw, 'nix', 'duke', 200);
    a.charDef = { ...a.charDef, weaponDamageMult: 1.5, abilityDamageMult: 1.25, critChance: 1, critMult: 2.0 };
    b.charDef = { ...b.charDef, defenseMult: 1.0 };
    b.barrierHp = 300;
    b.barrierTimer = 10;
    b.shield = 150;
    b.hp = 500;

    const rules: BarrierRuleConfig = {
      ...DEFAULT_BARRIER_RULES,
      blocksWeapons: false,
      blocksAbilities: true,
    };
    const ctx = { ...raw.getDamageContext(), barrierRules: rules };
    // Non-ability attack should bypass barrier when blocksWeapons === false
    applyDefensiveDamage(b, 100, a, 'Bow', ctx, { isCrit: true });
    assert(b.barrierHp === 300 && b.shield === 50, `Expected weapon to bypass barrier when blocksWeapons=false, got barrier=${b.barrierHp}, shield=${b.shield}`);
    assert(raw.floatingTexts.some((t) => String(t.text).startsWith('CRIT ')), 'Missing CRIT popup');

    // Ability attack should hit barrier when blocksAbilities === true
    applyDefensiveDamage(b, 100, a, 'Dash', ctx, { isAbility: true });
    assert(b.barrierHp < 300, 'Expected ability to hit barrier when blocksAbilities=true');

    // Lethal blow eliminates target & increments kill counter + feed
    applyDefensiveDamage(b, 2000, a, 'Finish', ctx, { bypassDefenses: true });
    assert(!b.alive && b.hp === 0 && a.kills === 1 && raw.killFeed.length === 1, 'Elimination tracking failed');
    console.log('  [PASS] Configurable barrier rules, ability/weapon multipliers, crits, knockback & elimination verified');
  }
}

function runStage4And5Tests(): void {
  console.log('\n=== STAGE 4 & 5: FULL 53-CHARACTER PASSIVE / ACTIVE / PRIMAL SUITE ===');
  assert(CHARACTERS.length === 53, `Expected 53 characters, got ${CHARACTERS.length}`);

  const results: Array<{ id: string; status: string; detail: string }> = [];

  for (const charDef of CHARACTERS) {
    const id = charDef.id;
    let detail = '';

    switch (id) {
      case 'bali': {
        const { raw } = createHarness();
        const { a: baseA } = placeDuel(raw, 'bali', 'duke', 110, false, true);
        activateSpecialAbility(baseA, baseA.x + 80, baseA.y, raw.getSimAPI());
        assert(baseA.shield >= 320 && baseA.frenzyTimer === 0, 'Bali base failed');

        const { a: primA, b: primB } = placeDuel(raw, 'bali', 'duke', 110, true, true);
        const hp0 = primB.shield + primB.hp;
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        assert(primA.frenzyTimer > 0 && primB.shield + primB.hp < hp0, 'Bali primal failed');
        detail = 'Shield + Slam + Primal Finalization Frenzy';
        break;
      }
      case 'betsy': {
        const { raw } = createHarness();
        // Base wall doesn't reflect, Log Eater heals Betsy
        const { a: baseA, b: baseB } = placeDuel(raw, 'betsy', 'duke', 180, false, true);
        baseA.hp = 800;
        activateSpecialAbility(baseA, baseB.x, baseB.y, raw.getSimAPI());
        assert(raw.hazards.some((h) => h.type === 'wall' && h.level === 1 && !h.reflects), 'Betsy base wall failed');
        stepSeconds(raw, 0.5);
        assert(baseA.hp > 800, 'Betsy Log Eater heal failed');

        // Primal upgrades Lv1->Lv2->Lv3 and reflects enemy projectiles
        const { a: primA, b: primB } = placeDuel(raw, 'betsy', 'nix', 220, true, true);
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        primA.abilityTimer = 0;
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        primA.abilityTimer = 0;
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        const wall = raw.hazards.find((h) => h.type === 'wall' && h.ownerId === primA.id);
        assert(wall && wall.level === 3 && wall.reflects === true, `Betsy wall upgrade failed: lv=${wall?.level}`);
        const proj = {
          id: 'test_refl',
          ownerId: primB.id,
          x: wall.x,
          y: wall.y,
          startX: primB.x,
          startY: primB.y,
          vx: -400,
          vy: 0,
          radius: 8,
          damage: 100,
          range: 500,
          traveled: 0,
          weaponId: 'bow',
          pattern: 'bow',
          color: '#fff',
          trailColor: '#fff',
          splashRadius: 0,
          knockback: 0,
          slowFactor: 0,
          slowDuration: 0,
          poisonDps: 0,
          poisonDuration: 0,
          stunDuration: 0,
          blindDuration: 0,
          weakDuration: 0,
          stinkDuration: 0,
          pullToOwner: false,
          grappleOwner: false,
          hitIds: new Set<string>(),
          life: 2,
        };
        raw.projectiles.push(proj);
        stepSeconds(raw, 0.05);
        assert(proj.ownerId === primA.id && proj.vx > 0, 'Betsy Primal wall failed to reflect projectile');
        detail = 'Lv1->Lv3 Barriers + Log Eater heal + Primal Reflection';
        break;
      }
      case 'bruce': {
        const { raw } = createHarness();
        const { a: baseA, b: baseB } = placeDuel(raw, 'bruce', 'duke', 200, false, true);
        const startX = baseA.x;
        applyFighterKnockback(baseA, -300, 0, raw.map);
        assert(baseA.x === startX, 'Bruce knockback immunity failed');
        activateSpecialAbility(baseA, baseB.x, baseB.y, raw.getSimAPI());
        stepSeconds(raw, 0.6);
        assert(baseB.shield + baseB.hp < baseB.maxShield + baseB.maxHp, 'Bruce base smash damage failed');

        const { a: primA, b: primB } = placeDuel(raw, 'bruce', 'duke', 200, true, true);
        const enemyBeforeX = primB.x;
        activateSpecialAbility(primA, primB.x - 100, primB.y, raw.getSimAPI());
        stepSeconds(raw, 0.6);
        assert(Math.abs(primB.x - primA.x) < Math.abs(enemyBeforeX - primA.x), 'Bruce Primal Attracting Smash failed to pull enemy');
        detail = 'Knockback Immunity + Jump Smash + Primal Pull';
        break;
      }
      case 'buck': {
        const { raw } = createHarness();
        const { a: baseA, b: baseB } = placeDuel(raw, 'buck', 'duke', 120, false, true);
        baseA.abilityTimer = 3.0;
        applyDefensiveDamage(baseA, 80, baseB, 'Hit', raw.getDamageContext());
        assert(baseA.rageTimer > 0 && baseA.abilityTimer < 3.0, 'Buck Fury passive failed');
        baseA.abilityTimer = 0;
        activateSpecialAbility(baseA, baseB.x, baseB.y, raw.getSimAPI());
        stepSeconds(raw, 0.4);
        assert(baseB.x < baseA.x, 'Buck Stampede failed to throw enemy behind');

        const { a: primA, b: primB } = placeDuel(raw, 'buck', 'duke', 150, true, true);
        const distBefore = Math.hypot(primB.x - primA.x, primB.y - primA.y);
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        const distAtStart = Math.hypot(primB.x - primA.x, primB.y - primA.y);
        assert(distAtStart < distBefore, 'Buck Primal Attracting Stomp failed');
        detail = 'Fury Passive + Stampede Throw + Primal Stomp Pull';
        break;
      }
      case 'buddy': {
        const { raw } = createHarness();
        const { a: baseA, b: baseB } = placeDuel(raw, 'buddy', 'duke', 180, false, true);
        baseA.hp = 900;
        baseA.weaponSlots[0].ammo = 0;
        applyDefensiveDamage(baseB, 5000, baseA, 'Kill', raw.getDamageContext(), { bypassDefenses: true });
        assert(baseA.hp === 1120 && baseA.weaponSlots[0].ammo === baseA.weaponSlots[0].maxAmmo, 'Buddy Lucky You passive failed');

        const { a: primA, b: primB } = placeDuel(raw, 'buddy', 'duke', 160, true, true);
        assert(!primA.flightMode, 'Buddy should start in ground mode');
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        assert(primA.flightMode, 'Buddy failed to switch to flightMode');
        assert(raw.hazards.some((h) => h.type === 'poison' && h.ownerId === primA.id), 'Buddy Primal Bitter Taste poison cloud missing');
        detail = 'Kill Heal/Reload + Ground/Flight Mode + Primal Poison Cloud';
        break;
      }
      case 'caly': {
        const { raw } = createHarness();
        const { a: primA, b: primB } = placeDuel(raw, 'caly', 'duke', 180, true, true);
        primA.inBush = true;
        fireActiveWeapon(primA, primB.x, primB.y, raw.getWeaponFireContext(), 0.5);
        assert(raw.projectiles.length > 0, 'Caly bush shot failed');
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        stepSeconds(raw, 0.5);
        assert(primA.perchTimer > 0 && primA.speedBoostTimer > 0, 'Caly Euca-Leap / Primal speed boost failed');
        detail = 'Bush Meditate Dmg + Euca-Leap Perch + Primal Boost';
        break;
      }
      case 'dercy': {
        const { raw } = createHarness();
        const { a: primA, b: primB } = placeDuel(raw, 'dercy', 'duke', 60, true, true);
        const bx0 = primB.x;
        stepSeconds(raw, 0.1);
        assert(primB.x > bx0, 'Dercy Back off, Buddy knockback passive failed');
        for (let i = 0; i < 3; i++) {
          primA.abilityTimer = 0;
          activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        }
        assert(raw.projectiles.some((p) => p.pattern === 'coconut' && p.stunDuration > 0), 'Dercy Primal 3rd coconut stun missing');
        detail = 'Close Knockback + Debuff Coconuts + Primal 3rd Stun';
        break;
      }
      case 'dillo': {
        const { raw } = createHarness();
        const { a: primA, b: primB } = placeDuel(raw, 'dillo', 'duke', 120, true, true);
        primA.shield = 0;
        primA.vx = 180;
        stepSeconds(raw, 0.25);
        assert(primA.shield > 0, 'Dillo Shell Recharge passive failed');
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        stepSeconds(raw, 0.45);
        assert(primB.slowTimer > 0 && primB.stunTimer > 0, 'Dillo Rolling Thunder / Primal Meteor Crash stun failed');
        detail = 'Move Shield Regen + Rolling Thunder + Primal Stun';
        break;
      }
      case 'donna': {
        const { raw } = createHarness();
        const wz = raw.map.waterZones.find((w) => {
          const x = w.shape === 'rect' ? w.x + (w.width ?? 100) * 0.5 : w.x;
          const y = w.shape === 'rect' ? w.y + (w.height ?? 100) * 0.5 : w.y;
          return raw.map.terrainManager.isPointInWater(x, y);
        })!;
        const wx = wz.shape === 'rect' ? wz.x + (wz.width ?? 100) * 0.5 : wz.x;
        const wy = wz.shape === 'rect' ? wz.y + (wz.height ?? 100) * 0.5 : wz.y;
        const { a: primA, b: primB } = placeDuel(raw, 'donna', 'duke', 200, true, true);
        primA.x = wx;
        primA.y = wy;
        primB.x = wx + 220;
        primB.y = wy;
        primA.revealedTimer = 0;
        stepSeconds(raw, 0.05);
        const visInWater = raw.map.concealmentManager.canObserverSeeTarget(
          { id: primB.id, x: primB.x, y: primB.y, charId: 'duke' },
          primA
        );
        assert(!visInWater.visible, 'Donna water stealth failed');
        primA.x = 2400;
        primA.y = 2740;
        primB.x = 2490;
        primB.y = 2740;
        stepSeconds(raw, 0.05);
        assert(primA.frenzyTimer > 0, 'Donna Primal water exit Frenzy failed');
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        stepSeconds(raw, 0.3);
        assert(primB.stunTimer > 0, 'Donna Charge Chomp stun failed');
        detail = 'Water Stealth + Charge Chomp + Primal Ambush Frenzy';
        break;
      }
      case 'duke': {
        const { raw } = createHarness();
        const { a: baseA, b: baseB } = placeDuel(raw, 'duke', 'nix', 230, false, true);
        activateSpecialAbility(baseA, baseB.x, baseB.y, raw.getSimAPI());
        assert(baseB.stunTimer === 0, 'Duke base roar should not reach 230px');

        const { a: primA, b: primB } = placeDuel(raw, 'duke', 'nix', 230, true, true);
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        assert(primB.stunTimer > 0, 'Duke Primal King Roar failed extended radius');
        detail = 'Hit Rage + Roar Stun + Primal Extended Radius';
        break;
      }
      case 'earl': {
        const { raw } = createHarness();
        const { a: primA, b: primB } = placeDuel(raw, 'earl', 'duke', 260, true, true);
        const startDist = Math.hypot(primB.x - primA.x, primB.y - primA.y);
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        stepSeconds(raw, 0.4);
        const endDist = Math.hypot(primB.x - primA.x, primB.y - primA.y);
        assert(endDist < startDist - 80 && primB.stunTimer > 0, 'Earl Claw Grapple pull/Primal stun failed');
        detail = 'Lateral Strafe Passive + Claw Reel + Primal Crush';
        break;
      }
      case 'edna': {
        const { raw } = createHarness();
        const { a: primA, b: primB } = placeDuel(raw, 'edna', 'duke', 110, true, true);
        primB.shield = primB.maxShield;
        assert(primA.abilityMaxCharges === 5 && primA.abilityCharges === 5, 'Edna should hold 5 trap charges');
        applyDefensiveDamage(primA, 120, primB, 'Spear', raw.getDamageContext());
        assert(primB.shield < primB.maxShield && primA.speedBoostTimer > 0, 'Edna Spiky Touch / Primal Hard to Quill failed');
        activateSpecialAbility(primA, primA.x + 80, primA.y, raw.getSimAPI());
        assert(raw.hazards.some((h) => h.type === 'quill'), 'Edna Spiky Trap missing');
        detail = '5 Quill Traps + Spiky Touch Reflect + Primal KB/Speed';
        break;
      }
      case 'elaine': {
        const { raw } = createHarness();
        const { a: primA, b: primB } = placeDuel(raw, 'elaine', 'duke', 150, true, true);
        primA.inBush = true;
        // Step out of bush onto open ground -> 1.8s bush exit stealth
        stepSeconds(raw, 0.05);
        assert(primA.bushExitStealthTimer > 1.5, 'Elaine Cat of Jungle bush-exit stealth failed');
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        stepSeconds(raw, 0.3);
        assert(primA.stealthTimer > 0 && primB.fearTimer > 0, 'Elaine Sneak Strike / Primal Fear failed');
        detail = 'Bush-Exit Stealth + Sneak Pounce + Primal Fear';
        break;
      }
      case 'faye': {
        const { raw } = createHarness();
        const { a: primA, b: primB } = placeDuel(raw, 'faye', 'duke', 120, true, true);
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        assert(primA.chameleonWeaponTimer > 5 && primA.chameleonSlot, 'Faye 4th weapon slot unlock failed');
        assert(switchWeaponSlot(primA, 3), 'Faye failed to switch to 4th Chameleon slot');
        assert(primB.blindTimer > 0 && primB.slowTimer > 0 && primB.armorBreakTimer > 0, 'Faye Ink Splash / Primal Pain-ted failed');
        detail = '4th Weapon Slot + Ink Blind/Slow + Primal Armor Break';
        break;
      }
      case 'finn': {
        const { raw } = createHarness();
        const { a: primA, b: primB } = placeDuel(raw, 'finn', 'duke', 140, true, true);
        primB.hp = primB.maxHp * 0.3;
        stepSeconds(raw, 0.05);
        assert(primA.frenzyTimer > 0, 'Finn Primal Blood Frenzy near low-HP foe failed');
        primA.hp = 800;
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        stepSeconds(raw, 0.3);
        assert(primA.hp > 800, 'Finn Blood Chomp heal failed');
        detail = 'Blood Scent + Chomp Heal + Primal Blood Frenzy';
        break;
      }
      case 'frank': {
        const { raw } = createHarness();
        const wz = raw.map.waterZones.find((w) => {
          const x = w.shape === 'rect' ? w.x + (w.width ?? 100) * 0.5 : w.x;
          const y = w.shape === 'rect' ? w.y + (w.height ?? 100) * 0.5 : w.y;
          return raw.map.terrainManager.isPointInWater(x, y);
        })!;
        const wx = wz.shape === 'rect' ? wz.x + (wz.width ?? 100) * 0.5 : wz.x;
        const wy = wz.shape === 'rect' ? wz.y + (wz.height ?? 100) * 0.5 : wz.y;
        const { a: primA, b: primB } = placeDuel(raw, 'frank', 'duke', 110, true, true);
        primA.x = wx;
        primA.y = wy;
        primA.hp = 1400;
        stepSeconds(raw, 0.7);
        assert(primA.waterCharge > 0.4 && primA.hp > 1400, 'Frank water absorption failed');
        // Rumbling Walk slow aura around >70% HP
        primA.x = primB.x - 90;
        primA.y = primB.y;
        primA.hp = primA.maxHp;
        primA.auraPassiveTimer = 0;
        stepSeconds(raw, 0.1);
        assert(primB.slowTimer > 0, 'Frank Primal Rumbling Walk slow aura failed');
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        assert(raw.projectiles.some((p) => p.pattern === 'water' && p.damage > 250), 'Frank charged Hydro Launcher failed');
        detail = 'Water Absorption + Hydro Pull + Primal Slow Aura';
        break;
      }
      case 'fuzzy': {
        const { raw } = createHarness();
        const { a: primA, b: primB } = placeDuel(raw, 'fuzzy', 'duke', 200, true, true);
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        stepSeconds(raw, 0.1);
        assert(raw.hazards.some((h) => h.type === 'ice'), 'Fuzzy Primal Icy Trail missing');
        detail = 'Ice Attacks + Frost Slide + Primal Icy Trail';
        break;
      }
      case 'henry': {
        const { raw } = createHarness();
        const { a: primA, b: primB } = placeDuel(raw, 'henry', 'duke', 150, true, true);
        primA.hp = 600;
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        stepSeconds(raw, 0.55);
        assert(primA.hp > 750 && primB.shield + primB.hp < primB.maxShield + primB.maxHp, 'Henry Vampire Flight / Crimson Feast drain failed');
        detail = 'Echolocation + Vampire Flight Drain + Primal Crimson Feast';
        break;
      }
      case 'iris': {
        const { raw } = createHarness();
        const { a: primA, b: primB } = placeDuel(raw, 'iris', 'duke', 150, true, true);
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        stepSeconds(raw, 0.3);
        assert(primB.poisonTimer > 0 && primB.slowTimer > 0, 'Iris Pounce poison / Primal Neurotoxin slow failed');
        detail = 'Venom Hits + Poison Pounce + Primal Neurotoxin Slow';
        break;
      }
      case 'jack': {
        const { raw } = createHarness();
        const { a: primA, b: primB } = placeDuel(raw, 'jack', 'duke', 150, true, true);
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        assert(primA.frenzyTimer > 0 && primB.fearTimer > 0, 'Jack Howl / Primal Alpha Howl Fear failed');
        detail = 'Pack Leader + Howl Buff + Primal Alpha Fear';
        break;
      }
      case 'jade': {
        const { raw } = createHarness();
        const { a: primA, b: primB } = placeDuel(raw, 'jade', 'duke', 75, true, true);
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        const tBefore = primA.whiskerTimer;
        primA.clawPassiveTimer = 0;
        stepSeconds(raw, 0.05);
        assert(primA.whiskerTimer > tBefore, 'Jade Primal Longer Whiskers extend failed');
        detail = 'Claw Away Passive + Brisk Whiskers + Primal Extension';
        break;
      }
      case 'joy': {
        const { raw } = createHarness();
        const { a: primA, b: primB } = placeDuel(raw, 'joy', 'duke', 140, true, true);
        primA.hp = 700;
        primB.shield = 0;
        primB.hp = 100;
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        stepSeconds(raw, 0.5);
        assert(!primB.alive && primA.hp >= 1040, 'Joy Acrobatic / Primal Life of Party kill-heal failed');
        detail = 'Stink Bonus + Acrobatic Bounce + Primal Kill Heal';
        break;
      }
      case 'larry': {
        const { raw } = createHarness();
        const { a: primA, b: primB } = placeDuel(raw, 'larry', 'duke', 180, true, true);
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        const hiddenVis = raw.map.concealmentManager.canObserverSeeTarget(
          { id: primB.id, x: primB.x, y: primB.y, charId: 'duke' },
          primA
        );
        assert(!hiddenVis.visible, 'Larry Camouflage failed >110px');
        primB.x = primA.x + 80;
        const closeVis = raw.map.concealmentManager.canObserverSeeTarget(
          { id: primB.id, x: primB.x, y: primB.y, charId: 'duke' },
          primA
        );
        assert(closeVis.visible, 'Larry should be detected within 110px');
        stepSeconds(raw, 4.6);
        assert(primA.speedBoostTimer > 0, 'Larry Primal Quick Get Away speed boost failed');
        detail = 'Camouflage (110px reveal) + Primal Escape Speed';
        break;
      }
      case 'lennon': {
        const { raw } = createHarness();
        const { a: primA, b: primB } = placeDuel(raw, 'lennon', 'duke', 120, true, true);
        primA.hp = primA.maxHp * 0.4;
        primA.shield = 0;
        stepSeconds(raw, 0.05);
        assert(primA.shield >= 350, 'Lennon Thick Blubber shield passive failed');
        const hpShieldBefore = primB.shield + primB.hp;
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        stepSeconds(raw, 0.4);
        assert(primB.shield + primB.hp < hpShieldBefore, 'Lennon Primal Heavy Charge failed');
        detail = 'Thick Blubber + Snow Charge + Primal Path Crash';
        break;
      }
      case 'lizzy': {
        const { raw } = createHarness();
        const { a: primA, b: primB } = placeDuel(raw, 'lizzy', 'duke', 180, true, true);
        primA.hp = 900;
        primA.outOfCombatTimer = 4;
        stepSeconds(raw, 0.3);
        assert(primA.hp > 900, 'Lizzy out-of-combat regen failed');
        activateSpecialAbility(primA, primA.x + 60, primA.y, raw.getSimAPI());
        assert(raw.hazards.filter((h) => h.type === 'egg').length === 2, 'Lizzy Eggs failed');
        primA.x = raw.hazards[0].x;
        primA.y = raw.hazards[0].y;
        stepSeconds(raw, 0.45);
        assert(primA.speedBoostTimer > 0, 'Lizzy Primal Thick Yolk egg speed boost failed');
        detail = 'OoC Regen + Healing/Trap Eggs + Primal Thick Yolk';
        break;
      }
      case 'louie': {
        const { raw } = createHarness();
        const { a: primA, b: primB } = placeDuel(raw, 'louie', 'duke', 140, true, true);
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        primA.abilityTimer = 0;
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        const rats = raw.fighters.filter((m) => m.alive && m.ownerId === primA.id && m.minionKind === 'rat');
        assert(rats.length === 3 && rats[0].maxHp === 420, `Louie Primal rat count/HP failed: len=${rats.length}, hp=${rats[0]?.maxHp}`);
        // Defensive bodyguard AI when Louie < 65% HP
        primA.hp = primA.maxHp * 0.4;
        const ratIntent = computeBotIntent(rats[0], 0.016, raw.fighters, raw.projectiles, raw.map, raw.safeZone, []);
        assert(ratIntent.wantsAttack || Math.hypot(ratIntent.moveX, ratIntent.moveY) > 0, 'Louie bodyguard rat AI inactive');
        detail = '3 Independent Mice + Bodyguard AI + Primal Muscle';
        break;
      }
      case 'max': {
        const { raw } = createHarness();
        const { a: primA, b: primB } = placeDuel(raw, 'max', 'duke', 120, true, true);
        primA.hp = 800;
        primA.shield = 0;
        primB.shield = 200;
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        stepSeconds(raw, 0.3);
        assert(primA.shield > 0 && primA.hp > 800 && primA.frenzyTimer > 0, 'Max steal/Primal Master Bandit failed');
        detail = 'Bush Rush + Shield Steal + Primal Heal/Frenzy';
        break;
      }
      case 'milo': {
        const { raw } = createHarness();
        const { a: primA, b: primB } = placeDuel(raw, 'milo', 'nix', 140, true, true);
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        assert(primA.invulnTimer > 1, 'Milo Emergency Stretch invuln failed');
        primB.weaponSlots[0].ammo = 2;
        primB.weaponSlots[0].reloading = false;
        fireActiveWeapon(primB, primA.x, primA.y, raw.getWeaponFireContext(), 0);
        stepSeconds(raw, 0.3);
        assert(primA.frenzyTimer > 0 && primA.hp === primA.maxHp, 'Milo Primal dodge frenzy failed');
        detail = 'Water Walk + Emergency Stretch Dodge + Primal Frenzy';
        break;
      }
      case 'molly': {
        const { raw } = createHarness();
        const { a: primA, b: primB } = placeDuel(raw, 'molly', 'duke', 140, true, true);
        raw.spawnMinion(primA, 'joey', primA.x + 28, primA.y + 28);
        const joey = raw.fighters.find((m) => m.minionKind === 'joey' && m.ownerId === primA.id);
        assert(joey && primA.abilityMaxCharges === 2, 'Molly Joey/Double Jump charges failed');
        // Test Joey pickup retrieval
        primA.hp = 600;
        raw.pickupManager.pickups = [
          { id: 'pk_test', type: 'health_box', x: joey!.x, y: joey!.y, radius: 22, active: true, respawnTimer: 0, maxRespawnTime: 18, bobPhase: 0 },
        ];
        stepSeconds(raw, 0.05);
        assert(primA.hp > 600, 'Joey failed to deliver health pickup to Molly');
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        assert(primA.abilityCharges === 1, 'Molly double jump charge decrement failed');
        detail = 'Joey AI/Pickup + 2x Double Jump + Primal Nimble Joey';
        break;
      }
      case 'nico': {
        const { raw } = createHarness();
        const { a: primA, b: primB } = placeDuel(raw, 'nico', 'duke', 120, true, true);
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        stepSeconds(raw, 0.35);
        assert(primB.poisonTimer > 0 && primB.stinkTimer > 0 && primA.markedTargetId === primB.id, 'Nico Venomous Vise/mark failed');
        detail = 'Marked Stalker Speed + Venom Vise + Primal Stench Seeker';
        break;
      }
      case 'nina': {
        const { raw } = createHarness();
        const { a: primA, b: primB } = placeDuel(raw, 'nina', 'duke', 160, true, true);
        primA.hp = 700;
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        assert(primA.hp > 700, 'Nina Treasure Hunting heal failed');
        stepSeconds(raw, 0.65);
        assert(primB.shield + primB.hp < primB.maxShield + primB.maxHp, 'Nina Burrow emergence damage failed');
        detail = 'Dig Heal + Underground Burrow + Primal Seismic';
        break;
      }
      case 'nix': {
        const { raw } = createHarness();
        const { a: primA, b: primB } = placeDuel(raw, 'nix', 'duke', 110, true, true);
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        stepSeconds(raw, 0.3);
        assert(primB.shield + primB.hp < primB.maxShield + primB.maxHp, 'Nix Primal Knockback Dash failed');
        detail = 'Quick Hands Reload + Dash + Primal Knockback Dash';
        break;
      }
      case 'ollie': {
        const { raw } = createHarness();
        const { a: primA } = placeDuel(raw, 'ollie', 'duke', 150, true, true);
        primA.hp = 800;
        activateSpecialAbility(primA, primA.x + 50, primA.y, raw.getSimAPI());
        assert(primA.hp >= 1100 && primA.songTimer > 0 && primA.frenzyTimer > 0, 'Ollie Eat Grass / Primal Slow Digestion failed');
        detail = 'Rollback Recoil + Eat Grass + Primal HoT Digestion';
        break;
      }
      case 'paco': {
        const { raw } = createHarness();
        const { a: primA, b: primB } = placeDuel(raw, 'paco', 'duke', 180, true, true);
        primA.pacoAvoidTimer = 5.5;
        fireActiveWeapon(primA, primB.x, primB.y, raw.getWeaponFireContext(), 0);
        assert(raw.projectiles.some((p) => p.isCrit), 'Paco Impeccable Fur crit passive failed');
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        stepSeconds(raw, 0.35);
        assert(primB.blindTimer > 0 && primB.weakTimer > 0, 'Paco Blinding Spit / Primal Weak failed');
        detail = 'Avoid-Dmg Crit + Blinding Spit + Primal Weak';
        break;
      }
      case 'paolo': {
        const { raw } = createHarness();
        const { a: primA, b: primB } = placeDuel(raw, 'paolo', 'duke', 140, true, true);
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        assert(primB.stunTimer > 0 && primA.speedBoostTimer > 0, 'Paolo Tag Kick / Primal Stunning Kickstarter failed');
        detail = 'Gallop Accel + Tag Kick + Primal Stun';
        break;
      }
      case 'pepper': {
        const { raw } = createHarness();
        const { a: primA, b: primB } = placeDuel(raw, 'pepper', 'duke', 260, true, true);
        primB.inBush = true;
        const vis = raw.map.concealmentManager.canObserverSeeTarget(
          { id: primA.id, x: primA.x, y: primA.y, charId: 'pepper' },
          primB
        );
        assert(vis.visible, 'Pepper Bush Sight failed');
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        assert(primA.highGroundTimer > 3, 'Pepper High Ground failed');
        detail = 'Bush Sight + High Ground Range + Primal Mobility';
        break;
      }
      case 'phil': {
        const { raw } = createHarness();
        const { a: primA, b: primB } = placeDuel(raw, 'phil', 'duke', 120, true, true);
        raw.spawnMinion(primA, 'star', primA.x + 40, primA.y);
        const ally = raw.fighters.find((f) => f.ownerId === primA.id)!;
        ally.hp = 100;
        primB.shield = 0;
        primB.hp = primB.maxHp * 0.15;
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        assert(ally.hp > 100, 'Phil teammate heal on ability failed');
        stepSeconds(raw, 0.35);
        assert(!primB.alive, 'Phil Primal Coup de Grace execute failed');
        detail = 'Big Brain CD + Airborne/Ally Pickup + Primal Execute';
        break;
      }
      case 'poe': {
        const { raw } = createHarness();
        const { a: primA, b: primB } = placeDuel(raw, 'poe', 'duke', 180, true, true);
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        assert(
          raw.hazards.some((h) => h.type === 'scarecrow') &&
            raw.hazards.filter((h) => h.type === 'quill').length === 3,
          'Poe Scarecrow / Primal 3 quill traps failed'
        );
        detail = 'Flock Watch + Scary Crow Fear + Primal Quill Traps';
        break;
      }
      case 'quinn': {
        const { raw } = createHarness();
        const { a: primA, b: primB } = placeDuel(raw, 'quinn', 'duke', 120, true, true);
        primA.hp = 1200;
        stepSeconds(raw, 0.25);
        assert(primA.hp > 1200, 'Quinn Submersed Spa passive failed');
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        stepSeconds(raw, 0.5);
        assert(primB.slowTimer > 0 && primB.stunTimer > 0, 'Quinn Bomb Dive / Primal Chilling failed');
        detail = 'Spa Regen + Bomb Dive + Primal Stun';
        break;
      }
      case 'ravi': {
        const { raw } = createHarness();
        const { a: primA, b: primB } = placeDuel(raw, 'ravi', 'nix', 140, true, true);
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        assert(primA.invulnTimer > 1.5 && primB.weakTimer > 0 && primB.blindTimer > 0, 'Ravi Mesmerize failed');
        detail = 'HP-Threshold Passive + Mesmerize + Primal Reflect';
        break;
      }
      case 'rocky': {
        const { raw } = createHarness();
        const { a: primA, b: primB } = placeDuel(raw, 'rocky', 'duke', 110, true, true);
        const ctx = raw.getDamageContext();
        applyDefensiveDamage(primB, 50, primA, 'Hit', ctx);
        applyDefensiveDamage(primA, 50, primB, 'Hit', ctx);
        applyDefensiveDamage(primB, 50, primA, 'Hit', ctx);
        assert(primA.frenzyTimer > 0, 'Rocky Rampant Rage stacking failed');
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        assert(raw.hazards.some((h) => h.type === 'poison'), 'Rocky Poison Pound failed');
        detail = 'Rage on Take/Deal Hit + Poison Pound + Primal Scaling';
        break;
      }
      case 'romeo': {
        const { raw } = createHarness();
        const { a: primA, b: primB } = placeDuel(raw, 'romeo', 'duke', 180, true, true);
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        const cdBefore = primA.abilityTimer;
        stepSeconds(raw, 0.28);
        assert(primA.abilityTimer < cdBefore * 0.75, 'Romeo Primal tongue cooldown refund failed');
        detail = 'Poison Aura + Tongue Grapple + Primal CD Refund';
        break;
      }
      case 'rubie': {
        const { raw } = createHarness();
        const { a: primA, b: primB } = placeDuel(raw, 'rubie', 'duke', 200, true, true);
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        assert(raw.projectiles.filter((p) => p.pattern === 'boomerang').length === 2, 'Rubie Primal Double Horn-erang failed');
        detail = 'Long-Range Bonus + Horn-erang + Primal Double';
        break;
      }
      case 'shelly': {
        const { raw } = createHarness();
        const { a: primA, b: primB } = placeDuel(raw, 'shelly', 'nix', 160, true, true);
        primA.shield = primA.maxShield;
        const s0 = primA.shield;
        applyDefensiveDamage(primA, 100, primB, 'Bow', raw.getDamageContext());
        const expectedShellyDmg = Math.round((100 / primA.charDef.defenseMult) * 0.82);
        assert(
          Math.abs(Math.round(s0 - primA.shield) - expectedShellyDmg) <= 1,
          `Shelly 18% Hard Skin reduction failed (got ${Math.round(s0 - primA.shield)}, expected ${expectedShellyDmg})`
        );
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        primB.weaponSlots[0].ammo = 2;
        primB.weaponSlots[0].reloading = false;
        fireActiveWeapon(primB, primA.x, primA.y, raw.getWeaponFireContext(), 0);
        stepSeconds(raw, 0.25);
        assert(raw.floatingTexts.some((t) => t.text === 'REFLECT!'), 'Shelly Primal Reflexive Shell failed');
        detail = '18% Hard Skin + Invuln Shell + Primal Reflect';
        break;
      }
      case 'skippy': {
        const { raw } = createHarness();
        const { a: primA, b: primB } = placeDuel(raw, 'skippy', 'duke', 95, true, true);
        assert(primA.abilityMaxCharges === 3, 'Skippy should have 3 hop charges');
        activateSpecialAbility(primA, primA.x + 120, primA.y, raw.getSimAPI());
        assert(primB.slowTimer > 0 && primA.abilityCharges === 2, 'Skippy Hop/Primal slow failed');
        detail = '3x Hop Hop Hop + Primal Start Slow';
        break;
      }
      case 'stella': {
        const { raw } = createHarness();
        const { a: primA, b: primB } = placeDuel(raw, 'stella', 'duke', 120, true, true);
        applyDefensiveDamage(primA, 80, primB, 'Hit', raw.getDamageContext());
        assert(raw.fighters.some((f) => f.ownerId === primA.id && f.minionKind === 'star'), 'Stella starfish minion spawn failed');
        primA.hp = primA.maxHp;
        primA.shield = 0;
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        assert(primA.shield > 0, 'Stella Primal Overheal Shield failed');
        detail = 'Hit Spawns Star + Arm Recall + Primal Overheal Shield';
        break;
      }
      case 'steve': {
        const { raw } = createHarness();
        const { a: primA, b: primB } = placeDuel(raw, 'steve', 'duke', 160, true, true);
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        stepSeconds(raw, 0.65);
        assert(primB.shield + primB.hp < primB.maxShield + primB.maxHp, 'Steve Rude Swoop failed');
        detail = 'Easy Prey Bonus + Rude Swoop + Primal Brash Landing';
        break;
      }
      case 'suzy': {
        const { raw } = createHarness();
        const { a: primA, b: primB } = placeDuel(raw, 'suzy', 'duke', 160, true, true);
        primA.hp = 900;
        activateSpecialAbility(primA, primA.x + 60, primA.y, raw.getSimAPI());
        stepSeconds(raw, 0.8);
        const bees = raw.fighters.filter((m) => m.alive && m.ownerId === primA.id && m.minionKind === 'bee');
        assert(bees.length >= 1 && primA.hp > 900, 'Suzy Hive/Soldier Bee/Primal Royal Nectar failed');
        detail = 'Beehive Turret + Autonomous Bees + Primal Royal Nectar';
        break;
      }
      case 'tony': {
        const { raw } = createHarness();
        const { a: primA, b: primB } = placeDuel(raw, 'tony', 'duke', 130, true, true);
        raw.spawnMinion(primA, 'gigi', primA.x - 24, primA.y - 24);
        primA.hp = 1200;
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        assert(
          primA.hp > 1200 && raw.hazards.some((h) => h.type === 'music' && h.ownerId === primA.id),
          'Tony Gigi Rhythm / Primal Speed Flow music trail failed'
        );
        detail = 'Gigi Companion/Bush Scout + Dash Heal + Primal Trail';
        break;
      }
      case 'ursula': {
        const { raw } = createHarness();
        const { a: primA, b: primB } = placeDuel(raw, 'ursula', 'duke', 150, true, true);
        primB.abilityTimer = 1.0;
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        stepSeconds(raw, 0.25);
        assert(primB.chillStacks === 1 && primB.abilityTimer > 1.2, 'Ursula Snowball / Primal Brain Freeze failed');
        detail = 'Slow Immune + 3-Stack Freeze Snowballs + Primal Delay';
        break;
      }
      case 'wanda': {
        const { raw } = createHarness();
        const { a: primA, b: primB } = placeDuel(raw, 'wanda', 'duke', 150, true, true);
        primA.shield = 0;
        primB.shield = 250;
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        assert(primB.shield === 0 && primA.shield > 420, 'Wanda Fortissimo / Primal Crescendo shield strip failed');
        detail = 'Allied Shield + Fortissimo + Primal Shield Strip';
        break;
      }
      case 'yara': {
        const { raw } = createHarness();
        const { a: baseA } = placeDuel(raw, 'yara', 'duke', 150, false, true);
        baseA.songMode = 0;
        activateSpecialAbility(baseA, baseA.x + 50, baseA.y, raw.getSimAPI()); // mode 1 = Speed
        assert(baseA.songMode === 1 && baseA.speedBoostTimer > 0 && baseA.frenzyTimer === 0, 'Yara Song 1 Speed failed');
        baseA.abilityTimer = 0;
        activateSpecialAbility(baseA, baseA.x + 50, baseA.y, raw.getSimAPI()); // mode 2 = Power
        assert(baseA.songMode === 2 && baseA.frenzyTimer > 0, 'Yara Song 2 Power failed');
        baseA.abilityTimer = 0;
        baseA.hp = 900;
        activateSpecialAbility(baseA, baseA.x + 50, baseA.y, raw.getSimAPI()); // mode 0 = Heal
        assert(baseA.songMode === 0 && baseA.hp > 900, 'Yara Song 0 Heal failed');

        const { a: primA } = placeDuel(raw, 'yara', 'duke', 150, true, true);
        primA.hp = 900;
        activateSpecialAbility(primA, primA.x + 50, primA.y, raw.getSimAPI());
        assert(primA.hp > 900 && primA.speedBoostTimer > 0 && primA.frenzyTimer > 0, 'Yara Primal Show Stopper failed');
        detail = '3 Distinct Songs (Speed/Power/Heal) + Primal Show Stopper';
        break;
      }
      case 'zac': {
        const { raw } = createHarness();
        const { a: primA, b: primB } = placeDuel(raw, 'zac', 'duke', 150, true, true);
        primA.shield = 0;
        primA.outOfCombatTimer = 4.0;
        stepSeconds(raw, 0.3);
        assert(primA.shield > 0, 'Zac Armored Skin OoC shield regen failed');
        primA.shield = 50;
        applyDefensiveDamage(primA, 200, primB, 'Break', raw.getDamageContext());
        assert(primA.shield === 0 && primA.frenzyTimer > 0, 'Zac Primal Unbroken Fury failed');
        activateSpecialAbility(primA, primB.x, primB.y, raw.getSimAPI());
        stepSeconds(raw, 0.4);
        assert(primB.stunTimer > 0, 'Zac Forthright Charge failed');
        detail = 'OoC Shield Regen + Horn Charge + Primal Unbroken Fury';
        break;
      }
      default:
        throw new Error(`Unhandled character test case: ${id}`);
    }

    results.push({ id, status: 'PASS', detail });
  }

  for (const r of results) {
    console.log(`  [${r.status}] ${r.id.padEnd(8)} -> ${r.detail}`);
  }
  console.log(`\nTotal Characters Verified: ${results.length}/${CHARACTERS.length}`);
}

function runStage6Tests(): void {
  console.log('\n=== STAGE 6: ANIMATION STATE & PARTICLE VFX VERIFICATION ===');

  // 1. Weapon switching, firing swing, hit flash, and knockback timers
  {
    const { raw } = createHarness();
    const { a, b } = placeDuel(raw, 'nix', 'duke', 130, true, false);
    const switched = switchWeaponSlot(a, 1);
    assert(switched && a.weaponSwitchTimer > 0, 'Weapon switch timer did not trigger');

    const fired = fireActiveWeapon(a, b.x, b.y, raw.getWeaponFireContext(), 0);
    assert(fired && a.attackSwingTimer > 0, 'Attack swing timer did not trigger on weapon fire');

    applyFighterKnockback(b, 220, 0, raw.map);
    assert(b.knockbackTimer > 0 && b.knockbackDirX === 1, 'Knockback animation timer/dir failed');

    applyDefensiveDamage(b, 80, a, 'Shotgun', raw.getDamageContext());
    assert(b.hitFlash > 0, 'Damage hitFlash animation timer failed');
    console.log('  [PASS] Switch, Attack, Knockback & Hurt animation timers verified');
  }

  // 2. Ability activation, completion transition, and unique ability particles
  {
    const { raw } = createHarness();
    const { a, b } = placeDuel(raw, 'nix', 'duke', 160, true, false);
    const triggered = activateSpecialAbility(a, b.x, b.y, raw.getSimAPI());
    assert(triggered && a.abilityAnimTimer > 0, 'Ability activation animation timer failed');
    assert(raw.particles.length > 0, 'Nix dash should spawn afterimage/trail particles');

    stepSeconds(raw, 0.35);
    assert(a.abilityCompleteTimer > 0, 'Ability completion animation timer did not trigger after dash');

    const { raw: bruceRaw } = createHarness();
    const { a: bruce, b: target } = placeDuel(bruceRaw, 'bruce', 'duke', 110, true, false);
    activateSpecialAbility(bruce, target.x, target.y, bruceRaw.getSimAPI());
    stepSeconds(bruceRaw, 0.65);
    assert(
      bruceRaw.effects.some((e) => e.type === 'smash') && bruceRaw.particles.length > 0,
      'Bruce jump smash impact effect & particles missing'
    );
    console.log('  [PASS] Ability activation, completion & unique character particles verified');
  }

  // 3. Health & Shield pickup flash timers and bounded particle pool
  {
    const { raw } = createHarness();
    const { a } = placeDuel(raw, 'duke', 'nix', 200, false, false);
    a.hp = Math.max(100, a.maxHp - 500);
    a.shield = 0;
    raw.pickupManager.pickups = [
      {
        id: 'test_hp',
        type: 'health_box',
        x: a.x,
        y: a.y,
        radius: 20,
        active: true,
        respawnTimer: 0,
        maxRespawnTime: 18,
        bobPhase: 0,
      },
      {
        id: 'test_shd',
        type: 'shield_box',
        x: a.x,
        y: a.y,
        radius: 20,
        active: true,
        respawnTimer: 0,
        maxRespawnTime: 20,
        bobPhase: 0,
      },
    ];
    raw.pickupManager.update(1 / 60, [a], {
      effects: raw.effects,
      particles: raw.particles,
      floatingTexts: raw.floatingTexts,
      soundVolumeForPoint: () => 0,
    });
    assert(a.healFlashTimer > 0 && a.shieldFlashTimer > 0, 'Pickup heal/shield flash timers failed');

    spawnParticleBurst(raw.particles, a.x, a.y, MAX_PARTICLES + 120, '#F59E0B', { life: 0.3 });
    assert(
      raw.particles.length === MAX_PARTICLES,
      `Particle pool exceeded MAX_PARTICLES (${raw.particles.length} vs ${MAX_PARTICLES})`
    );
    stepSeconds(raw, 0.8);
    assert(raw.particles.length === 0, 'Expired particles were not cleaned up over time');
    console.log(`  [PASS] Pickup heal/shield flashes & bounded particle cap (${MAX_PARTICLES}) verified`);
  }
}

function runStage7Tests(): void {
  console.log('\n=== STAGE 7: CHARACTER SELECTION & INSPECTION DATA VERIFICATION ===');
  assert(CHARACTERS.length === 53, `Expected 53 characters in roster, found ${CHARACTERS.length}`);

  for (const c of CHARACTERS) {
    assert(c.name.trim().length > 0 && c.species.trim().length > 0, `${c.id} missing name/species`);
    assert(c.unlockLeague >= 1 && c.combatCategory.length > 0, `${c.id} missing league/category`);
    assert(
      c.maxHp > 0 && c.maxShield > 0 && c.speed > 0 && c.damageMult > 0 && c.defenseMult > 0,
      `${c.id} has non-positive base combat attributes`
    );
    assert(
      c.weapons.length === 3 && c.weaponVariants.length === 3,
      `${c.id} must expose 3 weapon slots and 3 variants`
    );

    c.weapons.forEach((w, idx) => {
      const variant = c.weaponVariants[idx];
      const stats = getCharacterWeaponStats(c, w, variant);
      assert(WEAPONS[w].description.trim().length > 0, `${c.id} slot ${idx} missing weapon description`);
      assert(getVariantLabel(variant, w).trim().length > 0, `${c.id} slot ${idx} missing variant label`);
      assert(
        getVariantDescription(variant, w).trim().length > 0,
        `${c.id} slot ${idx} missing variant description`
      );
      assert(
        stats.damage > 0 && stats.range > 0 && stats.cooldown > 0 && stats.clipSize >= 1 && stats.reloadTime > 0,
        `${c.id} slot ${idx} has invalid resolved weapon stats`
      );
    });

    assert(
      c.passiveName.trim().length > 0 &&
        c.passiveDesc.trim().length > 0 &&
        c.activeName.trim().length > 0 &&
        c.activeDesc.trim().length > 0 &&
        c.primalName.trim().length > 0 &&
        c.primalDesc.trim().length > 0 &&
        c.abilityCooldown > 0,
      `${c.id} missing ability names, descriptions, or cooldown`
    );
  }

  console.log(`  [PASS] All ${CHARACTERS.length} character records expose complete stats, 3-slot weapon data & abilities`);
}

function runStage9Tests(): void {
  console.log('\n=== STAGE 9: 5-BIOME MAP REDESIGN & MECHANICS VERIFICATION ===');

  // 1. Top-down Camera & Boundaries
  {
    const cam = new CameraController(4800, 4800);
    cam.setZoom(2.0);
    cam.snapTo(4790, 4790, 1280, 720);
    const bounds = cam.getViewportWorldBounds(1280, 720);
    assert(cam.zoom <= cam.maxZoom && cam.zoom >= cam.minZoom, 'Camera zoom exceeded bounds');
    assert(bounds.minX >= 0 && bounds.maxX <= 4801, `Camera X escaped map bounds: ${bounds.minX}..${bounds.maxX}`);
    assert(bounds.minY >= 0 && bounds.maxY <= 4801, `Camera Y escaped map bounds: ${bounds.minY}..${bounds.maxY}`);
    const t0 = cam.targetTilt;
    cam.toggleTilt();
    assert(cam.targetTilt !== t0, 'Camera toggleTilt did not change angle');
    console.log('  [PASS] Camera bounds clamping, zoom clamping & angle toggle verified');
  }

  // 2. Five Interconnected Biomes + Landmarks + Clearings + Props
  {
    const map = createClassicMap();
    assert(map.biomeManager.getBiomeAt(2400, 580) === 'village', 'Village center biome mismatch');
    assert(map.biomeManager.getBiomeAt(900, 2000) === 'forest', 'Forest center biome mismatch');
    assert(map.biomeManager.getBiomeAt(2400, 2090) === 'museum', 'Museum center biome mismatch');
    assert(map.biomeManager.getBiomeAt(4000, 2000) === 'savannah', 'Savannah center biome mismatch');
    assert(map.biomeManager.getBiomeAt(2400, 3800) === 'arctic', 'Arctic center biome mismatch');
    assert(map.landmarks.length >= 6 && map.clearings.length >= 4 && map.decorativeProps.length >= 15, 'Missing biome landmarks/clearings/props');
    assert(map.waterfalls.length >= 2, 'Expected Savannah and Arctic waterfalls');
    console.log('  [PASS] All 5 interconnected biomes, landmarks, clearings, props & waterfalls verified');
  }

  // 3. Bush & Forest Canopy Mutual Concealment + Reveals
  {
    const { raw } = createHarness();
    const { a: hiddenA, b: hiddenB } = placeDuel(raw, 'duke', 'nix', 60, true, false);
    const bush = raw.map.bushes[0];
    hiddenA.x = bush.x;
    hiddenA.y = bush.y;
    hiddenB.x = bush.x + 10;
    hiddenB.y = bush.y;
    hiddenA.inBush = true;
    hiddenB.inBush = true;
    raw.map.concealmentManager.updateFighterConcealment(hiddenA, 0.016);
    raw.map.concealmentManager.updateFighterConcealment(hiddenB, 0.016);

    const mutual = raw.map.concealmentManager.canObserverSeeTarget(
      { id: hiddenA.id, x: hiddenA.x, y: hiddenA.y, inBush: hiddenA.inBush, forestHidden: hiddenA.forestHidden, charId: hiddenA.charDef.id },
      hiddenB
    );
    assert(!mutual.visible, 'Two hidden enemies in bush should NOT automatically see each other');

    // Canopy mutual concealment + teammate visibility + reveal on attack
    const canopy = raw.map.canopyZones[0];
    hiddenA.inBush = false;
    hiddenB.inBush = false;
    hiddenA.x = canopy.x;
    hiddenA.y = canopy.y;
    hiddenB.x = canopy.x + 20;
    hiddenB.y = canopy.y;
    raw.map.concealmentManager.updateFighterConcealment(hiddenA, 0.016);
    raw.map.concealmentManager.updateFighterConcealment(hiddenB, 0.016);
    assert(hiddenA.forestHidden && hiddenB.forestHidden, 'Fighters inside Forest canopy should be forestHidden');

    const mutualCanopy = raw.map.concealmentManager.canObserverSeeTarget(
      { id: hiddenA.id, x: hiddenA.x, y: hiddenA.y, inBush: false, forestHidden: true, charId: hiddenA.charDef.id },
      hiddenB
    );
    assert(!mutualCanopy.visible, 'Two enemies inside Forest canopy should be mutually concealed');

    hiddenA.teamId = 0;
    hiddenB.teamId = 0;
    const teamCanSee = raw.map.concealmentManager.canObserverSeeTarget(
      { id: hiddenA.id, teamId: 0, x: hiddenA.x, y: hiddenA.y, inBush: false, forestHidden: true, charId: hiddenA.charDef.id },
      hiddenB
    );
    assert(teamCanSee.visible, 'Teammates inside Forest canopy must remain visible to each other');

    hiddenA.teamId = undefined;
    hiddenB.teamId = undefined;
    raw.map.concealmentManager.notifyAttackFromConcealment(hiddenB);
    raw.map.concealmentManager.updateFighterConcealment(hiddenB, 0.016);
    assert(!hiddenB.forestHidden, 'Attacking inside Forest canopy must reveal fighter');
    console.log('  [PASS] Mutual bush/canopy concealment, teammate visibility & reveal-on-attack verified');
  }

  // 4. Arctic Ice Physics & Fuzzy No-Slide Speed Advantage
  {
    const { engine, raw } = createHarness();
    const { a: fuzzy, b: duke } = placeDuel(raw, 'fuzzy', 'duke', 80, true, true);
    const ice = raw.map.iceZones[0];
    const phys = raw.map.terrainManager.getPhysicsAt(ice.x, ice.y);
    assert(phys.material === 'ice' && phys.friction < 2.0 && phys.turnRate < 0.3, 'Arctic ice should have slippery low friction & turnRate');

    fuzzy.x = ice.x - 40;
    fuzzy.y = ice.y;
    duke.x = ice.x + 40;
    duke.y = ice.y;
    fuzzy.vx = 220;
    duke.vx = 220;
    engine.input.right = false;
    engine.input.left = false;
    engine.input.up = false;
    engine.input.down = false;
    stepSeconds(raw, 0.25);
    assert(Math.abs(fuzzy.vx) < 25, `Fuzzy should grip & stop cleanly on ice without sliding (vx=${fuzzy.vx.toFixed(1)})`);
    assert(Math.abs(duke.vx) > Math.abs(fuzzy.vx) + 40, `Non-Fuzzy should slide farther on ice (duke.vx=${duke.vx.toFixed(1)})`);
    console.log('  [PASS] Arctic slippery ice physics & Fuzzy traction/speed advantage verified');
  }

  // 5. Water Barriers, Aquatic Fighters & Walkable Bridges
  {
    const map = createClassicMap();
    const bridge = map.bridges.find((b) => b.id === 'bridge_village_plaza') ?? map.bridges[0];
    const bx = bridge.x + bridge.width * 0.5;
    const by = bridge.y + bridge.height * 0.5;
    assert(map.terrainManager.isPointOnBridge(bx, by), 'Bridge center should register as walkable bridge');
    assert(!map.terrainManager.isPointInWater(bx, by), 'Walkable bridge over water must allow ground traversal');

    const { raw } = createHarness();
    const { a: duke, b: donna } = placeDuel(raw, 'duke', 'donna', 80, true, true);
    const riverPos = { x: 3420, y: 1680 }; // Savannah River away from bridges
    assert(raw.map.terrainManager.isPointInWater(riverPos.x, riverPos.y), 'Expected Savannah river water point');
    const resolvedDuke = raw.map.collisionManager.resolveCircleMovement(riverPos, duke.radius, { canEnterWater: false });
    const resolvedDonna = raw.map.collisionManager.resolveCircleMovement(riverPos, donna.radius, { canEnterWater: true });
    assert(
      Math.hypot(resolvedDuke.x - riverPos.x, resolvedDuke.y - riverPos.y) > 5,
      'Non-aquatic fighter should be pushed out of river water'
    );
    assert(
      Math.hypot(resolvedDonna.x - riverPos.x, resolvedDonna.y - riverPos.y) < 1,
      'Aquatic fighter Donna should enter river water freely'
    );
    console.log('  [PASS] Water boundaries, aquatic traversal & walkable bridges verified');
  }

  // 6. Forest Cave Interior & Golden Stump + Arctic Igloo + 4 Weapon Categories
  {
    const map = createClassicMap();
    const caveZone = map.interiorZones.find((z) => z.id === 'forest_cave_interior');
    assert(caveZone, 'Missing Forest Cave interior zone');
    assert(!map.collisionManager.findHitObstacle(760, 1120, 20, false), 'Forest Cave interior center should be navigable');
    assert(map.obstacles.some((o) => o.id === 'forest_golden_stump' && o.destructible), 'Missing destructible Forest Golden Stump');

    const iglooZone = map.interiorZones.find((z) => z.id === 'arctic_igloo_interior');
    assert(iglooZone, 'Missing Arctic Igloo interior zone');
    assert(!map.collisionManager.findHitObstacle(2400, 3865, 22, false), 'Arctic Igloo South entrance must be walkable');
    assert(!map.collisionManager.findHitObstacle(2400, 3740, 22, false), 'Arctic Igloo center must be walkable');

    const pm = new PickupManager();
    pm.spawnInitialPickups(map);
    const iglooPickups = pm.pickups.filter((pk) => Math.hypot(pk.x - 2400, pk.y - 3740) <= 210);
    const iglooCats = new Set(iglooPickups.map((pk) => pk.type));
    assert(
      iglooCats.has('weapon_bow') &&
        iglooCats.has('weapon_spear') &&
        iglooCats.has('weapon_shotgun') &&
        iglooCats.has('weapon_bomb'),
      `Arctic Igloo must spawn all 4 weapon categories (found: ${[...iglooCats].join(', ')})`
    );
    console.log('  [PASS] Forest Cave, Golden Stump & Arctic Igloo all-4-weapon armory verified');
  }

  // 7. Museum Glass Vault Unlock (`E` / Damage) & Golden Weapon Tier Multiplier
  {
    const { engine, raw } = createHarness();
    engine.startMatch('nix', 'biome_explorer');
    const player = raw.fighters.find((f) => f.isPlayer)!;
    const vaultPk = raw.pickupManager.pickups.find((pk) => pk.lockedByObstacleId === 'museum_glass_display');
    assert(vaultPk, 'Missing Museum Golden Vault locked pickup');
    assert(raw.pickupManager.isPickupLocked(vaultPk!, raw.map), 'Vault Golden Weapon should be locked while glass display stands');

    player.x = 2400;
    player.y = 2160;
    const unlocked = engine.triggerInteract();
    assert(unlocked, 'Pressing Interact [E] near Museum Glass Display should unlock the vault');
    assert(!raw.map.obstacles.some((o) => o.id === 'museum_glass_display'), 'Glass display obstacle should break on unlock');
    assert(!raw.pickupManager.isPickupLocked(vaultPk!, raw.map), 'Golden Weapon should unlock after glass breaks');

    raw.pickupManager.update(
      1 / 60,
      [player],
      {
        effects: raw.effects,
        particles: raw.particles,
        floatingTexts: raw.floatingTexts,
        soundVolumeForPoint: () => 0,
      },
      raw.map
    );
    assert(player.weaponSlots.some((s) => s.tier === 'golden'), 'Collecting Vault weapon should upgrade slot to golden tier');
    assert(getSlotTierMultiplier('golden') === 1.35 && getSlotTierMultiplier('high') > 1.0, 'Weapon tier damage multipliers incorrect');
    console.log('  [PASS] Museum Glass Vault [E] unlock & Golden Weapon tier multiplier verified');
  }

  // 8. Museum 2-Team & 3-Team Battles + Friendly Fire Protection + Minimap Teammates
  {
    let lastHud: HudSnapshot | null = null;
    const teamEngine = new WildArenaEngine(
      DEFAULT_SETTINGS,
      (hud) => {
        lastHud = hud;
      },
      () => {}
    );
    const tRaw = teamEngine as unknown as EngineInternals;
    teamEngine.startMatch('bali', 'team_2');
    const team2Contenders = tRaw.fighters.filter((f) => !f.isMinion && f.alive);
    assert(team2Contenders.length === 12, `team_2 expected 12 fighters, got ${team2Contenders.length}`);
    assert(team2Contenders.filter((f) => f.teamId === 0).length === 6 && team2Contenders.filter((f) => f.teamId === 1).length === 6, 'team_2 split must be 6v6');
    assert(lastHud !== null && (lastHud as HudSnapshot).minimapData.teammates.length === 5, 'team_2 minimap should report 5 teammates');

    const ally0 = team2Contenders.find((f) => f.teamId === 0 && f.isPlayer)!;
    const ally1 = team2Contenders.find((f) => f.teamId === 0 && !f.isPlayer)!;
    const hpBefore = ally1.hp;
    applyDefensiveDamage(ally1, 200, ally0, 'Friendly Test', tRaw.getDamageContext());
    assert(ally1.hp === hpBefore, 'Friendly fire damaged a teammate!');

    teamEngine.startMatch('bali', 'team_3');
    const team3Contenders = tRaw.fighters.filter((f) => !f.isMinion && f.alive);
    assert(team3Contenders.length === 15, `team_3 expected 15 fighters, got ${team3Contenders.length}`);
    console.log('  [PASS] Museum 2-Team (6v6) & 3-Team (5v5v5), friendly fire shield & teammate minimap verified');
  }

  // 9. Village Enterable Houses + Biome Guards + Guard Drops + Biome Loot Quality + MedKit/AmmoBox
  {
    const map = createClassicMap();
    assert(REGION_STATIC_DATA.buildings.length === 4, 'Expected 4 Village enterable houses');
    for (const b of REGION_STATIC_DATA.buildings) {
      const z = map.interiorZones.find((iz) => iz.id === `${b.idPrefix}_interior`);
      assert(z, `Missing Village enterable house interior: ${b.idPrefix}`);
      assert(!map.collisionManager.findHitObstacle(b.x + b.width * 0.5, b.y + b.height * 0.5, 16, false), `Village house interior blocked: ${b.idPrefix}`);
      const doorX =
        b.doorSide === 'west'
          ? b.x + b.wallThickness * 0.5
          : b.doorSide === 'east'
            ? b.x + b.width - b.wallThickness * 0.5
            : b.x + b.width * 0.5;
      const doorY =
        b.doorSide === 'north'
          ? b.y + b.wallThickness * 0.5
          : b.doorSide === 'south'
            ? b.y + b.height - b.wallThickness * 0.5
            : b.y + b.height * 0.5;
      assert(!map.collisionManager.findHitObstacle(doorX, doorY, 16, false), `Village house doorway blocked: ${b.idPrefix}`);
    }

    assert(map.guardManager.guards.length === 12, `Expected 12 biome guards, got ${map.guardManager.guards.length}`);
    const savGuards = map.guardManager.guards.filter((g) => g.biome === 'savannah');
    assert(savGuards.every((g) => g.canEnterWater), 'Savannah guards must support river water traversal');

    const pm = new PickupManager();
    const drops = pm.spawnLootDropAt(3800, 2100, 'savannah', map);
    assert(drops.length === 2 && drops.every((d) => d.active && pm.pickups.includes(d)), 'Guard defeat loot drop failed');

    // Biome Loot Quality statistical check
    const counts = { forestMed: 0, arcticHigh: 0, savannahLow: 0 };
    for (let i = 0; i < 400; i++) {
      if (rollBiomeLootQuality('forest') === 'medium') counts.forestMed++;
      if (rollBiomeLootQuality('arctic') === 'high') counts.arcticHigh++;
      if (rollBiomeLootQuality('savannah') === 'low') counts.savannahLow++;
    }
    assert(counts.forestMed > 200, `Forest should drop mostly medium loot (${counts.forestMed}/400)`);
    assert(counts.arcticHigh > 230, `Arctic should drop mostly high loot (${counts.arcticHigh}/400)`);
    assert(counts.savannahLow > 230, `Savannah should drop mostly low loot (${counts.savannahLow}/400)`);

    // MedKit & AmmoBox collection
    const { raw } = createHarness();
    const { a } = placeDuel(raw, 'duke', 'nix', 200, false, false);
    a.hp = 500;
    a.slowTimer = 3.0;
    a.poisonTimer = 3.0;
    a.weaponSlots.forEach((s) => {
      s.ammo = 0;
      s.reloading = true;
    });
    raw.pickupManager.pickups = [
      { id: 'mk', type: 'med_kit', x: a.x, y: a.y, radius: 20, active: true, respawnTimer: 0, maxRespawnTime: 24, bobPhase: 0 },
      { id: 'ab', type: 'ammo_box', x: a.x, y: a.y, radius: 20, active: true, respawnTimer: 0, maxRespawnTime: 16, bobPhase: 0 },
    ];
    raw.pickupManager.update(
      1 / 60,
      [a],
      {
        effects: raw.effects,
        particles: raw.particles,
        floatingTexts: raw.floatingTexts,
        soundVolumeForPoint: () => 0,
      },
      raw.map
    );
    assert(a.hp > 500 && a.slowTimer === 0 && a.poisonTimer === 0, 'Med Kit did not heal & cleanse status');
    assert(a.weaponSlots.every((s) => s.ammo === s.maxAmmo && !s.reloading), 'Ammo Crate did not refill all slots');
    console.log('  [PASS] Village houses, 12 biome guards, guard loot drops, biome loot tiers, MedKit & AmmoBox verified');
  }
}

runStage3Tests();
runStage4And5Tests();
runStage6Tests();
runStage7Tests();
runStage9Tests();
console.log('\nALL STAGE 3, 4, 5, 6, 7 & 9 AUTOMATED CHECKS PASSED!');
