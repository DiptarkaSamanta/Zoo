import React, { useRef } from 'react';
import {
  Compass,
  Crosshair,
  Eye,
  EyeOff,
  Flame,
  Heart,
  Pause,
  RotateCw,
  Shield,
  ShieldAlert,
  Skull,
  Sparkles,
  Users,
  Wind,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { formatKeyLabel, GAME_CONFIG } from '../game/config';
import { AbilityArchetype, CharacterDef, HudSnapshot, WeaponId } from '../game/types';
import { getVariantLabel, WEAPONS } from '../game/weapons';
import { CharacterPortrait } from './CharacterPortrait';

interface GameHUDProps {
  hud: HudSnapshot;
  character: CharacterDef;
  onPause: () => void;
  onAbility: () => void;
  onReload: () => void;
  onInteract: () => void;
  onSelectWeapon: (idx: number) => void;
  onTouchMove: (dx: number, dy: number) => void;
  onTouchFire: (firing: boolean) => void;
  onZoomDelta: (delta: number) => void;
  onToggleTilt: () => void;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function WeaponCategoryIcon({ weaponId, className = 'h-4 w-4' }: { weaponId: WeaponId; className?: string }) {
  switch (weaponId) {
    case 'shotgun':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className}>
          <path d="M3 14h10l3-3h5v3h-4l-2 2H9l-3 3H3v-5z" strokeLinejoin="round" />
          <path d="M19 8l2-1M20 12l2 0M19 16l2 1" strokeLinecap="round" />
        </svg>
      );
    case 'spear':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className}>
          <path d="M4 20L17 7" strokeLinecap="round" />
          <path d="M14 5l6-1-1 6-5-5z" fill="currentColor" strokeLinejoin="round" />
        </svg>
      );
    case 'bow':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className}>
          <path d="M7 4c6 2 9 14 0 16" strokeLinecap="round" />
          <path d="M7 4v16" strokeWidth="1.3" />
          <path d="M5 12h15M17 9l3 3-3 3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'bomb':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className}>
          <circle cx="11" cy="14" r="6" />
          <path d="M14 9l2-3M16 4l2 1M18 7l2-1" strokeLinecap="round" />
        </svg>
      );
  }
}

function AbilityIcon({ archetype, className = 'h-4 w-4' }: { archetype: AbilityArchetype; className?: string }) {
  if (
    archetype === 'iron_shell' ||
    archetype === 'fortissimo' ||
    archetype === 'log_barrier' ||
    archetype === 'wrestle_slam'
  ) {
    return <Shield className={className} />;
  }
  if (
    archetype === 'camouflage' ||
    archetype === 'sneak_strike' ||
    archetype === 'fox_dash' ||
    archetype === 'hyper_hop' ||
    archetype === 'double_jump' ||
    archetype === 'frost_slide'
  ) {
    return <Wind className={className} />;
  }
  if (archetype === 'eat_grass' || archetype === 'heal_eggs' || archetype === 'arm_recall') {
    return <Heart className={className} />;
  }
  if (archetype === 'king_roar' || archetype === 'jump_smash' || archetype === 'bomb_dive') {
    return <Flame className={className} />;
  }
  if (archetype === 'mesmerize' || archetype === 'performer_songs' || archetype === 'gigi_rhythm') {
    return <Sparkles className={className} />;
  }
  return <Zap className={className} />;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  character,
  onPause,
  onAbility,
  onReload,
  onInteract,
  onSelectWeapon,
  onTouchMove,
  onTouchFire,
  onZoomDelta,
  onToggleTilt,
}) => {
  const isCombatMode = hud.gameMode !== 'biome_explorer';
  const teamAccent =
    hud.playerTeamId === 0
      ? 'text-sky-300'
      : hud.playerTeamId === 1
        ? 'text-rose-300'
        : 'text-amber-300';
  const activeSlot =
    hud.activeWeaponIdx === 3 && hud.chameleonSlot
      ? hud.chameleonSlot
      : (hud.weaponSlots[hud.activeWeaponIdx] ?? hud.weaponSlots[0]);
  const activeWeaponDef = WEAPONS[activeSlot.weaponId];
  const activeVariantLabel = getVariantLabel(activeSlot.variant, activeSlot.weaponId);
  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const shieldPct =
    hud.maxShield > 0 ? Math.max(0, Math.min(100, (hud.shield / hud.maxShield) * 100)) : 0;
  const barrierPct =
    hud.barrierMaxHp > 0 ? Math.max(0, Math.min(100, (hud.barrierHp / hud.barrierMaxHp) * 100)) : 0;

  const abilityReady =
    hud.abilityMaxCharges > 1 ? hud.abilityCharges > 0 : hud.abilityCooldown <= 0.05;
  const abilityCdPct =
    hud.abilityMaxCooldown > 0
      ? Math.max(0, Math.min(100, (hud.abilityCooldown / hud.abilityMaxCooldown) * 100))
      : 0;
  const joyOriginRef = useRef<{ x: number; y: number } | null>(null);

  const mapSize = 152;
  const scale = mapSize / GAME_CONFIG.WORLD_WIDTH;
  const kb = hud.keybinds;

  const slotKeyLabels = [
    formatKeyLabel(kb.slot1),
    formatKeyLabel(kb.slot2),
    formatKeyLabel(kb.slot3),
  ];

  const handleJoystickStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const touch = e.touches[0];
    if (!touch) return;
    const rect = e.currentTarget.getBoundingClientRect();
    joyOriginRef.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  };

  const handleJoystickMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const touch = e.touches[0];
    const origin = joyOriginRef.current;
    if (!touch || !origin) return;
    const maxR = 44;
    const dx = touch.clientX - origin.x;
    const dy = touch.clientY - origin.y;
    const dist = Math.hypot(dx, dy) || 1;
    const clamped = Math.min(maxR, dist);
    onTouchMove((dx / dist) * (clamped / maxR), (dy / dist) * (clamped / maxR));
  };

  const handleJoystickEnd = () => {
    joyOriginRef.current = null;
    onTouchMove(0, 0);
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-5">
      {hud.outsideSafeZone && (
        <div className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 rounded-lg border border-rose-500/60 bg-rose-950/90 px-4 py-1.5 text-xs font-bold text-rose-200 shadow-lg flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-rose-400" />
          OUTSIDE SAFE ZONE · TAKING STORM DAMAGE
        </div>
      )}

      {/* Top Row */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left: Health, Shield, Special Barrier, Biome & Terrain State */}
        <div className="pointer-events-auto flex flex-col gap-2">
          <div className="flex items-center gap-3 rounded-xl border border-white/15 bg-slate-950/88 p-3 backdrop-blur-sm">
            <div className="rounded-lg bg-[#0D231A] p-1 border border-white/10">
              <CharacterPortrait character={character} size={48} />
            </div>
            <div className="min-w-[215px]">
              <div className="flex items-center justify-between gap-3">
                <span className="font-display text-sm font-extrabold text-white">
                  {character.name}
                </span>
                <span className="font-mono-num text-xs font-bold text-emerald-400">
                  {hud.hp} / {hud.maxHp}
                </span>
              </div>

              {/* Health Bar */}
              <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full transition-all duration-150 ${
                    hpPct > 45 ? 'bg-emerald-500' : hpPct > 22 ? 'bg-amber-500' : 'bg-rose-500'
                  }`}
                  style={{ width: `${hpPct}%` }}
                />
              </div>

              {/* Shield Bar */}
              <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1 font-semibold text-sky-300">
                  <Shield className="h-3 w-3" />
                  Shield
                </span>
                <span className="font-mono-num font-bold text-sky-300">
                  {hud.shield} / {hud.maxShield}
                </span>
              </div>
              <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full bg-sky-400 transition-all duration-150"
                  style={{ width: `${shieldPct}%` }}
                />
              </div>

              {/* Active Special Barrier Bar */}
              {hud.barrierHp > 0 && hud.barrierTimer > 0 && (
                <div className="mt-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-fuchsia-300">Special Barrier</span>
                    <span className="font-mono-num font-bold text-fuchsia-300">
                      {hud.barrierHp} HP · {hud.barrierTimer.toFixed(1)}s
                    </span>
                  </div>
                  <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full bg-fuchsia-400 transition-all duration-100"
                      style={{ width: `${barrierPct}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-300">
                <span className="truncate max-w-[140px]">
                  {hud.weaponStowed
                    ? 'Unarmed Explorer'
                    : `${activeWeaponDef.displayName} · ${activeVariantLabel}`}
                </span>
                {!hud.weaponStowed && (
                  <button
                    type="button"
                    onClick={onReload}
                    className="inline-flex items-center gap-1 font-mono-num font-bold text-amber-400 hover:text-amber-300 cursor-pointer"
                  >
                    <RotateCw className="h-3 w-3" />
                    {activeSlot.reloading
                      ? `RELOAD ${Math.round((1 - activeSlot.reloadTimer / activeSlot.reloadDuration) * 100)}%`
                      : activeSlot.ammo < activeSlot.maxAmmo && activeSlot.refillDelayTimer <= 0
                        ? `${activeSlot.ammo}/${activeSlot.maxAmmo} · +1`
                        : `${activeSlot.ammo}/${activeSlot.maxAmmo}`}
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 rounded-lg border border-white/10 bg-slate-950/80 px-3.5 py-1.5 text-xs font-semibold text-slate-200 backdrop-blur-sm self-start">
            <span className="inline-flex items-center gap-1.5 text-sky-300">
              <Compass className="h-3.5 w-3.5" />
              {hud.currentBiome}
            </span>
            <span className="text-slate-600">·</span>
            <span className={hud.terrainMaterial === 'ice' ? 'text-cyan-300 font-bold' : 'text-slate-300'}>
              {hud.terrainMaterial === 'ice'
                ? 'Ice (Slippery)'
                : hud.terrainMaterial.charAt(0).toUpperCase() + hud.terrainMaterial.slice(1)}
            </span>
            {isCombatMode && (
              <>
                <span className="text-slate-600">·</span>
                <span className="inline-flex items-center gap-1">
                  <Skull className="h-3.5 w-3.5 text-amber-400" />
                  <strong className="font-mono-num text-white">{hud.kills}</strong>
                </span>
              </>
            )}
            {hud.playerTeamId !== undefined && (
              <>
                <span className="text-slate-600">·</span>
                <span className={`font-bold ${teamAccent}`}>Team {hud.playerTeamId + 1}</span>
              </>
            )}
            {hud.forestHidden && (
              <>
                <span className="text-slate-600">·</span>
                <span className="inline-flex items-center gap-1 text-emerald-400 font-bold">
                  <EyeOff className="h-3.5 w-3.5" />
                  Forest Hidden
                </span>
              </>
            )}
            {!hud.forestHidden && (hud.inBush || hud.stealthActive) && (
              <>
                <span className="text-slate-600">·</span>
                <span className="text-emerald-400 font-bold">
                  {hud.stealthActive ? 'Stealth Active' : 'Bush Concealed'}
                </span>
              </>
            )}
            {hud.frenzyActive && <span className="text-rose-400 font-bold">Frenzy!</span>}
          </div>

          {hud.recentPickup && (
            <div
              className="rounded-lg border bg-slate-950/90 px-3 py-1 text-xs font-bold self-start shadow-md"
              style={{ borderColor: hud.recentPickup.color, color: hud.recentPickup.color }}
            >
              Picked Up: {hud.recentPickup.label}
            </div>
          )}

          {!hud.recentPickup && hud.nearbyPickupLabel && (
            <div className="rounded-lg border border-emerald-400/35 bg-slate-950/85 px-3 py-1 text-[11px] font-semibold text-emerald-200 self-start">
              Nearby Pickup: {hud.nearbyPickupLabel}
            </div>
          )}

          {hud.interactPrompt && (
            <button
              type="button"
              onClick={onInteract}
              className="rounded-lg border border-amber-400/60 bg-amber-500/95 px-3.5 py-1.5 text-xs font-extrabold text-slate-950 shadow-lg hover:bg-amber-400 cursor-pointer self-start"
            >
              [{formatKeyLabel(kb.interact)}] {hud.interactPrompt}
            </button>
          )}

          {hud.nearestSpawnLabel && (
            <div className="rounded-lg border border-sky-400/30 bg-slate-950/85 px-3 py-1 text-[11px] font-semibold text-sky-200 self-start">
              Node: {hud.nearestSpawnLabel}
            </div>
          )}
        </div>

        {/* Top-Right: Alive/Guards, Timer, Camera Zoom/Tilt, 5-Biome Minimap */}
        <div className="flex flex-col items-end gap-2">
          <div className="pointer-events-auto flex items-center gap-2.5 rounded-xl border border-white/15 bg-slate-950/85 px-3.5 py-2 text-xs font-semibold text-slate-200 backdrop-blur-sm">
            {isCombatMode ? (
              <>
                <span className="inline-flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-emerald-400" />
                  Alive:{' '}
                  <strong className="font-mono-num text-sm text-white">
                    {hud.aliveCount}/{hud.totalCount}
                  </strong>
                </span>
                <span className="text-slate-600">·</span>
                <span className="font-mono-num text-slate-200">{formatTime(hud.matchTime)}</span>
                <span className="text-slate-600">·</span>
                <span className={hud.safeZoneShrinking ? 'text-rose-400 font-bold' : 'text-amber-300'}>
                  {hud.safeZoneShrinking ? 'Storm Shrinking' : `Zone ${hud.safeZonePhase}`}{' '}
                  <span className="font-mono-num">{Math.ceil(hud.safeZoneTimer)}s</span>
                </span>
              </>
            ) : (
              <>
                <span className="text-emerald-400 font-bold">Explorer Mode</span>
                <span className="text-slate-600">·</span>
                <span>Guards: <strong className="font-mono-num text-amber-300">{hud.guardsAlive}</strong></span>
                <span className="text-slate-600">·</span>
                <span>
                  Glass Case:{' '}
                  <strong className="font-mono-num text-sky-300">
                    {hud.glassCaseBroken ? 'Broken' : `${hud.glassCaseHp} HP`}
                  </strong>
                </span>
              </>
            )}
            <button
              type="button"
              onClick={onPause}
              className="ml-1 rounded-lg border border-white/15 bg-slate-800 p-1.5 text-slate-200 hover:bg-slate-700 cursor-pointer"
              aria-label="Pause Game"
            >
              <Pause className="h-4 w-4" />
            </button>
          </div>

          {/* 5-Biome Minimap with Pickups */}
          <div
            className="relative overflow-hidden rounded-xl border border-white/20 bg-[#1B4332]/95 shadow-lg"
            style={{ width: mapSize, height: mapSize }}
          >
            <svg width={mapSize} height={mapSize} className="absolute inset-0">
              {/* North Village Plaza, Lake & Twin Islands */}
              <ellipse cx={2400 * scale} cy={620 * scale} rx={1250 * scale} ry={580 * scale} fill="#84CC16" opacity="0.55" />
              <ellipse cx={2400 * scale} cy={575 * scale} rx={440 * scale} ry={280 * scale} fill="#FDBA74" opacity="0.72" />
              <rect x={1540 * scale} y={860 * scale} width={1720 * scale} height={580 * scale} fill="#0284C7" opacity="0.72" />
              <rect x={1760 * scale} y={1000 * scale} width={490 * scale} height={290 * scale} rx={6} fill="#65A30D" opacity="0.95" />
              <rect x={2550 * scale} y={1000 * scale} width={490 * scale} height={290 * scale} rx={6} fill="#65A30D" opacity="0.95" />
              <rect x={2330 * scale} y={830 * scale} width={140 * scale} height={640 * scale} fill="#92400E" opacity="0.9" />

              {/* East Savannah Canyon & Winding River */}
              <ellipse cx={3940 * scale} cy={2080 * scale} rx={1050 * scale} ry={1080 * scale} fill="#EA580C" opacity="0.55" />
              <circle cx={3660 * scale} cy={1170 * scale} r={175 * scale} fill="#0284C7" opacity="0.82" />
              <rect x={3340 * scale} y={1290 * scale} width={165 * scale} height={820 * scale} fill="#0284C7" opacity="0.82" />
              <rect x={3495 * scale} y={2050 * scale} width={165 * scale} height={1020 * scale} fill="#0284C7" opacity="0.82" />

              {/* Center Grand Museum & Blue Dome */}
              <rect x={1880 * scale} y={1660 * scale} width={1040 * scale} height={860 * scale} fill="#D6D3D1" opacity="0.85" />
              <circle cx={2400 * scale} cy={1790 * scale} r={145 * scale} fill="#38BDF8" opacity="0.85" />

              {/* South Arctic Snow & Frozen Lake + Crystal Igloo */}
              <ellipse cx={2400 * scale} cy={3860 * scale} rx={1850 * scale} ry={880 * scale} fill="#DBEAFE" opacity="0.6" />
              <circle cx={1760 * scale} cy={3740 * scale} r={460 * scale} fill="#38BDF8" opacity="0.72" />
              <circle cx={3040 * scale} cy={3740 * scale} r={460 * scale} fill="#38BDF8" opacity="0.72" />
              <circle cx={2400 * scale} cy={3740 * scale} r={580 * scale} fill="#38BDF8" opacity="0.78" />
              <circle cx={2400 * scale} cy={3740 * scale} r={155 * scale} fill="#F8FAFC" opacity="0.95" />

              {/* Region Boundary Guides */}
              <line x1={0} y1={1380 * scale} x2={4800 * scale} y2={1380 * scale} stroke="rgba(255,255,255,0.16)" strokeWidth="0.7" strokeDasharray="3 3" />
              <line x1={0} y1={2960 * scale} x2={4800 * scale} y2={2960 * scale} stroke="rgba(255,255,255,0.18)" strokeWidth="0.7" strokeDasharray="3 3" />
              <line x1={1640 * scale} y1={1380 * scale} x2={1640 * scale} y2={2960 * scale} stroke="rgba(255,255,255,0.16)" strokeWidth="0.7" strokeDasharray="3 3" />
              <line x1={3160 * scale} y1={1380 * scale} x2={3160 * scale} y2={2960 * scale} stroke="rgba(255,255,255,0.16)" strokeWidth="0.7" strokeDasharray="3 3" />

              {/* Biome Landmarks */}
              {hud.minimapData.landmarks.map((lm, idx) => {
                const lx = lm.x * scale;
                const ly = lm.y * scale;
                const fill =
                  lm.biome === 'museum'
                    ? '#FACC15'
                    : lm.biome === 'arctic'
                      ? '#E0F2FE'
                      : lm.biome === 'savannah'
                        ? '#38BDF8'
                        : lm.biome === 'village'
                          ? '#FDBA74'
                          : '#4ADE80';
                return (
                  <rect
                    key={`lm_${idx}`}
                    x={lx - 2}
                    y={ly - 2}
                    width="4"
                    height="4"
                    transform={`rotate(45 ${lx} ${ly})`}
                    fill={fill}
                    stroke="#0F172A"
                    strokeWidth="0.6"
                  />
                );
              })}

              {hud.minimapData.pickups.map((pk, idx) => {
                const isWeapon = pk.type.startsWith('weapon_');
                const fill =
                  pk.quality === 'golden'
                    ? '#FACC15'
                    : isWeapon
                      ? '#FB923C'
                      : pk.type === 'med_kit'
                        ? '#EF4444'
                        : pk.type === 'ammo_box'
                          ? '#FBBF24'
                          : pk.type === 'health_box'
                            ? '#34D399'
                            : pk.type === 'shield_box'
                              ? '#38BDF8'
                              : '#E879F9';
                return (
                  <circle
                    key={`pk_${idx}`}
                    cx={pk.x * scale}
                    cy={pk.y * scale}
                    r={pk.quality === 'golden' ? 2.6 : 1.8}
                    fill={fill}
                  />
                );
              })}

              {isCombatMode && hud.minimapData.targetZoneR > 0 && (
                <circle
                  cx={hud.minimapData.targetZoneX * scale}
                  cy={hud.minimapData.targetZoneY * scale}
                  r={hud.minimapData.targetZoneR * scale}
                  fill="none"
                  stroke="rgba(255,255,255,0.5)"
                  strokeWidth="1"
                  strokeDasharray="3 2"
                />
              )}
              {isCombatMode && (
                <circle
                  cx={hud.minimapData.zoneX * scale}
                  cy={hud.minimapData.zoneY * scale}
                  r={Math.max(1, hud.minimapData.zoneR * scale)}
                  fill="none"
                  stroke="#FB7185"
                  strokeWidth="1.5"
                />
              )}
              {hud.minimapData.guards.map((pos, i) => (
                <circle key={`g_${i}`} cx={pos.x * scale} cy={pos.y * scale} r="2" fill="#F59E0B" />
              ))}
              {hud.minimapData.teammates.map((pos, i) => (
                <circle
                  key={`tm_${i}`}
                  cx={pos.x * scale}
                  cy={pos.y * scale}
                  r="2.9"
                  fill="#38BDF8"
                  stroke="#0F172A"
                  strokeWidth="0.7"
                />
              ))}
              {hud.minimapData.bloodScentTargets.map((pos, i) => (
                <circle key={`bs_${i}`} cx={pos.x * scale} cy={pos.y * scale} r="3.2" fill="#F43F5E" />
              ))}
              {hud.minimapData.visibleEnemies.map((pos, i) => (
                <circle key={i} cx={pos.x * scale} cy={pos.y * scale} r="2.4" fill="#EF4444" />
              ))}
              <circle
                cx={hud.minimapData.playerX * scale}
                cy={hud.minimapData.playerY * scale}
                r="3.8"
                fill="#FACC15"
                stroke="#0F172A"
                strokeWidth="1"
              />
            </svg>
          </div>

          {/* Camera Zoom & Angle Controls */}
          <div className="pointer-events-auto flex items-center gap-1 rounded-lg border border-white/10 bg-slate-950/85 px-2 py-1 text-[11px] font-semibold text-slate-200 backdrop-blur-sm">
            <button
              type="button"
              onClick={() => onZoomDelta(-0.15)}
              className="rounded p-1 hover:bg-slate-800 cursor-pointer"
              title={`Zoom Out (${formatKeyLabel(kb.zoomOut)})`}
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <span className="font-mono-num px-1">{hud.zoom.toFixed(2)}x</span>
            <button
              type="button"
              onClick={() => onZoomDelta(0.15)}
              className="rounded p-1 hover:bg-slate-800 cursor-pointer"
              title={`Zoom In (${formatKeyLabel(kb.zoomIn)})`}
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <span className="text-slate-600">|</span>
            <button
              type="button"
              onClick={onToggleTilt}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-slate-800 cursor-pointer"
              title={`Toggle Viewing Angle (${formatKeyLabel(kb.toggleTilt)})`}
            >
              <Eye className="h-3 w-3 text-amber-300" />
              {hud.cameraTilt > 0.97 ? '90°' : hud.cameraTilt < 0.9 ? 'Angled' : 'Top-Down'}
            </button>
          </div>

          {hud.killFeed.length > 0 && (
            <div className="flex flex-col items-end gap-1">
              {hud.killFeed.slice(0, 4).map((kf) => (
                <div
                  key={kf.id}
                  className="rounded-md bg-slate-950/75 px-2.5 py-1 text-[11px] text-slate-200 border border-white/10"
                >
                  <span className="font-bold text-amber-300">{kf.killerName}</span>{' '}
                  <span className="text-slate-400">eliminated</span>{' '}
                  <span className="font-bold text-rose-300">{kf.victimName}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Row */}
      <div className="flex items-end justify-between gap-4">
        <div className="flex flex-col gap-3">
          <div
            onTouchStart={handleJoystickStart}
            onTouchMove={handleJoystickMove}
            onTouchEnd={handleJoystickEnd}
            onTouchCancel={handleJoystickEnd}
            className="pointer-events-auto flex h-28 w-28 items-center justify-center rounded-full border-2 border-white/20 bg-slate-900/50 backdrop-blur-sm md:hidden"
          >
            <div className="h-11 w-11 rounded-full bg-white/30 border border-white/50" />
          </div>

          <div className="hidden sm:block rounded-xl border border-white/10 bg-slate-950/80 px-3.5 py-2 text-xs text-slate-300 backdrop-blur-sm">
            <span className="font-bold text-white">
              {formatKeyLabel(kb.up)}
              {formatKeyLabel(kb.left)}
              {formatKeyLabel(kb.down)}
              {formatKeyLabel(kb.right)}
            </span>{' '}
            Move ·{' '}
            {!hud.weaponStowed && (
              <>
                <span className="font-bold text-white">
                  {hud.chameleonSlot && hud.chameleonTimer > 0
                    ? [...slotKeyLabels, '4'].join('/')
                    : slotKeyLabels.join('/')}
                </span>{' '}
                Slots ·{' '}
              </>
            )}
            <span className="font-bold text-white">Click/Hold</span>{' '}
            {hud.weaponStowed ? 'Unarmed Tap' : activeSlot.weaponId === 'bow' ? 'Draw & Release' : 'Attack'} ·{' '}
            <span className="font-bold text-amber-400">{formatKeyLabel(kb.ability)}</span> Ability ·{' '}
            <span className="font-bold text-white">{formatKeyLabel(kb.reload)}</span> Reload ·{' '}
            <span className="font-bold text-white">{formatKeyLabel(kb.interact)}</span> Vault ·{' '}
            <span className="font-bold text-white">ESC</span> Pause
          </div>
        </div>

        {/* 3 Weapon Slots + Bow Charge Bar + Special Ability + Attack */}
        <div className="pointer-events-auto flex flex-col items-end gap-2.5">
          {hud.isChargingBow && (
            <div className="w-56 rounded-lg border border-amber-400/50 bg-slate-950/90 px-3 py-1.5">
              <div className="flex justify-between text-[11px] font-bold text-amber-300">
                <span>Bow Draw</span>
                <span className="font-mono-num">{Math.round(hud.bowCharge * 100)}%</span>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full bg-gradient-to-r from-amber-500 to-yellow-300 transition-all duration-75"
                  style={{ width: `${Math.round(hud.bowCharge * 100)}%` }}
                />
              </div>
            </div>
          )}

          {hud.weaponStowed ? (
            <div className="rounded-xl border border-emerald-400/30 bg-slate-950/85 px-3.5 py-1.5 text-xs font-semibold text-emerald-300">
              Weapons Stowed · Explorer Mode Active
            </div>
          ) : (
            <div className="flex items-center gap-2">
              {hud.weaponSlots.map((slot, idx) => {
                const def = WEAPONS[slot.weaponId];
                const variantLabel = getVariantLabel(slot.variant, slot.weaponId);
                const active = idx === hud.activeWeaponIdx;
                const reloadPct = slot.reloading
                  ? Math.max(0, Math.min(100, (1 - slot.reloadTimer / Math.max(0.1, slot.reloadDuration)) * 100))
                  : 0;
                const isAutoRefilling = !slot.reloading && slot.ammo < slot.maxAmmo;
                const refillPct =
                  isAutoRefilling && slot.refillDelayTimer <= 0
                    ? Math.max(0, Math.min(100, (slot.refillTimer / Math.max(0.1, slot.refillDuration)) * 100))
                    : 0;
                const cdPct =
                  !slot.reloading && slot.cooldownTimer > 0 && slot.maxCooldown > 0
                    ? Math.max(0, Math.min(100, (slot.cooldownTimer / slot.maxCooldown) * 100))
                    : 0;

                return (
                  <button
                    key={`${slot.weaponId}_${idx}`}
                    type="button"
                    onClick={() => onSelectWeapon(idx)}
                    className={`relative flex min-w-[116px] flex-col overflow-hidden rounded-xl border px-3 py-2 text-left transition-all cursor-pointer ${
                      slot.tier === 'golden'
                        ? active
                          ? 'border-yellow-300 bg-amber-950/85 text-white shadow-md shadow-amber-400/20'
                          : 'border-yellow-400/60 bg-slate-950/90 text-amber-100 hover:border-yellow-300'
                        : active
                          ? 'border-amber-400 bg-slate-800 text-white shadow-md'
                          : 'border-white/15 bg-slate-950/85 text-slate-300 hover:border-white/35 hover:text-white'
                    }`}
                  >
                    {/* Cooldown overlay */}
                    {cdPct > 0 && (
                      <div
                        className="pointer-events-none absolute inset-x-0 bottom-0 bg-slate-950/60"
                        style={{ height: `${cdPct}%` }}
                      />
                    )}
                    <div className="relative flex items-center justify-between gap-2 text-xs font-bold">
                      <span className="inline-flex items-center gap-1.5">
                        <WeaponCategoryIcon
                          weaponId={slot.weaponId}
                          className={`h-3.5 w-3.5 ${slot.tier === 'golden' ? 'text-yellow-300' : 'text-amber-400'}`}
                        />
                        <span>{def.name}</span>
                      </span>
                      <span className="font-mono-num text-[10px] text-slate-400">
                        {slotKeyLabels[idx] ?? idx + 1}
                      </span>
                    </div>
                    <div
                      className={`relative text-[10px] font-medium truncate max-w-[110px] ${
                        slot.tier === 'golden'
                          ? 'text-yellow-300 font-bold'
                          : slot.tier === 'high'
                            ? 'text-purple-300'
                            : 'text-slate-400'
                      }`}
                    >
                      {slot.tier === 'golden'
                        ? `Golden · ${variantLabel}`
                        : slot.tier === 'high'
                          ? `High · ${variantLabel}`
                          : variantLabel}
                    </div>
                    <div className="relative mt-0.5 flex items-center justify-between text-[11px]">
                      <span className="font-mono-num font-bold text-amber-400">
                        {slot.reloading ? 'Reload...' : `${slot.ammo}/${slot.maxAmmo}`}
                      </span>
                      {slot.cooldownTimer > 0.05 && !slot.reloading ? (
                        <span className="font-mono-num text-[10px] text-slate-400">
                          {slot.cooldownTimer.toFixed(1)}s
                        </span>
                      ) : isAutoRefilling ? (
                        <span className="font-mono-num text-[10px] text-emerald-400">
                          {slot.refillDelayTimer <= 0 ? '+1...' : 'Wait'}
                        </span>
                      ) : null}
                    </div>
                    {(slot.reloading || isAutoRefilling) && (
                      <div className="relative mt-1 h-1 w-full overflow-hidden rounded-full bg-slate-700">
                        <div
                          className={`h-full ${slot.reloading ? 'bg-amber-400' : 'bg-emerald-400'}`}
                          style={{ width: `${slot.reloading ? reloadPct : refillPct}%` }}
                        />
                      </div>
                    )}
                  </button>
                );
              })}

              {hud.chameleonSlot && hud.chameleonTimer > 0 && (() => {
                const slot = hud.chameleonSlot;
                const def = WEAPONS[slot.weaponId];
                const active = hud.activeWeaponIdx === 3;
                const reloadPct = slot.reloading
                  ? Math.max(0, Math.min(100, (1 - slot.reloadTimer / Math.max(0.1, slot.reloadDuration)) * 100))
                  : 0;
                const isAutoRefilling = !slot.reloading && slot.ammo < slot.maxAmmo;
                const refillPct =
                  isAutoRefilling && slot.refillDelayTimer <= 0
                    ? Math.max(0, Math.min(100, (slot.refillTimer / Math.max(0.1, slot.refillDuration)) * 100))
                    : 0;

                return (
                  <button
                    key="chameleon_slot_4"
                    type="button"
                    onClick={() => onSelectWeapon(3)}
                    className={`relative flex min-w-[122px] flex-col overflow-hidden rounded-xl border px-3 py-2 text-left transition-all cursor-pointer ${
                      active
                        ? 'border-cyan-300 bg-cyan-950/90 text-white shadow-md shadow-cyan-500/20'
                        : 'border-cyan-400/50 bg-slate-950/90 text-cyan-100 hover:border-cyan-300'
                    }`}
                  >
                    <div className="relative flex items-center justify-between gap-2 text-xs font-bold">
                      <span className="inline-flex items-center gap-1.5">
                        <WeaponCategoryIcon weaponId={slot.weaponId} className="h-3.5 w-3.5 text-cyan-300" />
                        <span>{def.name}</span>
                      </span>
                      <span className="font-mono-num text-[10px] text-cyan-300">4</span>
                    </div>
                    <div className="relative text-[10px] font-medium text-cyan-300/90 truncate">
                      Chameleon · {hud.chameleonTimer.toFixed(1)}s
                    </div>
                    <div className="relative mt-0.5 flex items-center justify-between text-[11px]">
                      <span className="font-mono-num font-bold text-cyan-300">
                        {slot.reloading ? 'Reload...' : `${slot.ammo}/${slot.maxAmmo}`}
                      </span>
                      {isAutoRefilling && (
                        <span className="font-mono-num text-[10px] text-emerald-400">
                          {slot.refillDelayTimer <= 0 ? '+1...' : 'Wait'}
                        </span>
                      )}
                    </div>
                    {(slot.reloading || isAutoRefilling) && (
                      <div className="relative mt-1 h-1 w-full overflow-hidden rounded-full bg-slate-700">
                        <div
                          className={`h-full ${slot.reloading ? 'bg-cyan-300' : 'bg-emerald-400'}`}
                          style={{ width: `${slot.reloading ? reloadPct : refillPct}%` }}
                        />
                      </div>
                    )}
                  </button>
                );
              })()}
            </div>
          )}

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onAbility}
              disabled={!abilityReady}
              className={`relative flex h-20 w-44 flex-col items-center justify-center overflow-hidden rounded-2xl border px-3 text-center transition-all ${
                abilityReady
                  ? 'border-amber-400 bg-amber-500/95 text-slate-950 shadow-lg shadow-amber-500/20 hover:bg-amber-400 cursor-pointer'
                  : 'border-white/15 bg-slate-900/90 text-slate-400 cursor-not-allowed'
              }`}
            >
              {!abilityReady && abilityCdPct > 0 && (
                <div
                  className="pointer-events-none absolute inset-x-0 bottom-0 bg-amber-500/15"
                  style={{ height: `${100 - abilityCdPct}%` }}
                />
              )}
              <div className="relative flex items-center gap-1.5 text-xs font-extrabold uppercase">
                <AbilityIcon archetype={character.abilityType} className="h-4 w-4" />
                <span>
                  {formatKeyLabel(kb.ability)} ·{' '}
                  {hud.abilityMaxCharges > 1
                    ? `${hud.abilityCharges}/${hud.abilityMaxCharges}`
                    : 'Ability'}
                </span>
              </div>
              <div className="relative mt-0.5 text-[11px] font-bold truncate max-w-full">
                {character.activeName}
              </div>
              {hud.abilityCooldown > 0.05 && (
                <div className="relative font-mono-num text-xs font-extrabold text-amber-400">
                  {hud.abilityCooldown.toFixed(1)}s
                </div>
              )}
            </button>

            <button
              type="button"
              onMouseDown={() => onTouchFire(true)}
              onMouseUp={() => onTouchFire(false)}
              onMouseLeave={() => onTouchFire(false)}
              onTouchStart={() => onTouchFire(true)}
              onTouchEnd={() => onTouchFire(false)}
              className="flex h-20 w-24 flex-col items-center justify-center rounded-2xl border border-rose-400/60 bg-rose-600/90 text-white shadow-lg transition-colors hover:bg-rose-500 active:scale-95 cursor-pointer"
            >
              <Crosshair className="h-6 w-6" />
              <span className="mt-1 text-xs font-extrabold">
                {hud.weaponStowed ? 'TAP' : activeSlot.weaponId === 'bow' ? 'HOLD/FIRE' : 'ATTACK'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
