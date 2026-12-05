import React, { useMemo, useState } from 'react';
import {
  Crosshair,
  EyeOff,
  Heart,
  Map as MapIcon,
  Maximize2,
  Navigation,
  Package,
  Search,
  Shield,
  Sparkles,
  Swords,
  Target,
  Users,
  X,
} from 'lucide-react';
import { GAME_CONFIG } from '../game/config';
import { REGION_STATIC_DATA } from '../game/map/regionsConfig';
import {
  HudSnapshot,
  MinimapGuardMarker,
  MinimapObjectMarker,
  MinimapPickupMarker,
  MinimapPlayerMarker,
} from '../game/types';

export type LocatorCategory =
  | 'all'
  | 'player'
  | 'weapon'
  | 'supply'
  | 'object'
  | 'guard'
  | 'landmark';

export interface TrackedTargetRef {
  id: string;
  category: Exclude<LocatorCategory, 'all'>;
}

interface ResolvedLocatorItem {
  id: string;
  category: Exclude<LocatorCategory, 'all'>;
  label: string;
  sublabel: string;
  x: number;
  y: number;
  dist: number;
  bearing: string;
  color: string;
  hpPct?: number;
  concealed?: boolean;
  isTeammate?: boolean;
  quality?: string;
}

interface MinimapHUDProps {
  hud: HudSnapshot;
  isCombatMode: boolean;
  tacticalMapOpen: boolean;
  onToggleTacticalMap: (open?: boolean) => void;
}

const COMPASS_LABELS = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'];

function getBearing(fromX: number, fromY: number, toX: number, toY: number): string {
  const angle = Math.atan2(toY - fromY, toX - fromX);
  const idx = Math.round(angle / (Math.PI / 4));
  return COMPASS_LABELS[((idx % 8) + 8) % 8];
}

function getPickupColor(pk: MinimapPickupMarker): string {
  if (pk.quality === 'golden') return '#FACC15';
  if (pk.type.startsWith('weapon_')) return '#FB923C';
  if (pk.type === 'med_kit') return '#EF4444';
  if (pk.type === 'health_box') return '#34D399';
  if (pk.type === 'shield_box') return '#38BDF8';
  if (pk.type === 'barrier_box') return '#E879F9';
  return '#FBBF24';
}

function getObjectColor(obj: MinimapObjectMarker): string {
  switch (obj.kind) {
    case 'glass_vault':
      return '#FACC15';
    case 'golden_stump':
      return '#FDE047';
    case 'chest':
      return '#F59E0B';
    case 'barrel':
      return '#FB7185';
    case 'crate':
      return '#D6D3D1';
  }
}

function buildLocatorItems(hud: HudSnapshot): ResolvedLocatorItem[] {
  const { playerX, playerY, players, guards, objects, pickups, landmarks } = hud.minimapData;
  const items: ResolvedLocatorItem[] = [];

  for (const p of players) {
    items.push({
      id: p.id,
      category: 'player',
      label: p.name,
      sublabel: p.isTeammate
        ? `Teammate · ${p.species}`
        : p.concealed
          ? `${p.species} · Concealed`
          : p.species,
      x: p.x,
      y: p.y,
      dist: p.dist,
      bearing: getBearing(playerX, playerY, p.x, p.y),
      color: p.isTeammate ? '#38BDF8' : p.concealed ? '#FB7185' : '#EF4444',
      hpPct: p.hpPct,
      concealed: p.concealed,
      isTeammate: p.isTeammate,
    });
  }

  for (const pk of pickups) {
    const isWeapon = pk.type.startsWith('weapon_');
    const qualityPrefix =
      pk.quality === 'golden'
        ? 'Golden '
        : pk.quality === 'high'
          ? 'High '
          : pk.quality === 'medium'
            ? 'Med '
            : '';
    items.push({
      id: pk.id,
      category: isWeapon ? 'weapon' : 'supply',
      label: `${qualityPrefix}${pk.label}`,
      sublabel: isWeapon ? 'Weapon Drop' : 'Arena Supply',
      x: pk.x,
      y: pk.y,
      dist: pk.dist,
      bearing: getBearing(playerX, playerY, pk.x, pk.y),
      color: getPickupColor(pk),
      quality: pk.quality,
    });
  }

  for (const obj of objects) {
    items.push({
      id: obj.id,
      category: 'object',
      label: obj.label,
      sublabel:
        obj.kind === 'glass_vault'
          ? 'Museum Golden Vault'
          : obj.kind === 'golden_stump'
            ? 'Forest Relic'
            : obj.kind === 'chest'
              ? 'Breakable Loot Chest'
              : obj.kind === 'barrel'
                ? 'Explosive Hazard'
                : 'Cover Crate',
      x: obj.x,
      y: obj.y,
      dist: obj.dist,
      bearing: getBearing(playerX, playerY, obj.x, obj.y),
      color: getObjectColor(obj),
    });
  }

  for (const g of guards) {
    items.push({
      id: g.id,
      category: 'guard',
      label: g.name,
      sublabel: 'Biome Patrol Guard',
      x: g.x,
      y: g.y,
      dist: g.dist,
      bearing: getBearing(playerX, playerY, g.x, g.y),
      color: '#F59E0B',
      hpPct: g.hpPct,
    });
  }

  landmarks.forEach((lm, idx) => {
    const dist = Math.round(Math.hypot(lm.x - playerX, lm.y - playerY));
    items.push({
      id: `landmark_${idx}`,
      category: 'landmark',
      label: lm.name,
      sublabel: `${lm.biome.charAt(0).toUpperCase() + lm.biome.slice(1)} Landmark`,
      x: lm.x,
      y: lm.y,
      dist,
      bearing: getBearing(playerX, playerY, lm.x, lm.y),
      color:
        lm.biome === 'museum'
          ? '#FACC15'
          : lm.biome === 'arctic'
            ? '#BAE6FD'
            : lm.biome === 'savannah'
              ? '#FDBA74'
              : lm.biome === 'village'
                ? '#BEF264'
                : '#4ADE80',
    });
  });

  items.sort((a, b) => a.dist - b.dist);
  return items;
}

interface ArenaMinimapSvgProps {
  hud: HudSnapshot;
  size: number;
  isCombatMode: boolean;
  filterCategory: LocatorCategory;
  trackedTarget: ResolvedLocatorItem | null;
  interactive?: boolean;
  onSelectTarget?: (ref: TrackedTargetRef) => void;
}

export const ArenaMinimapSvg: React.FC<ArenaMinimapSvgProps> = ({
  hud,
  size,
  isCombatMode,
  filterCategory,
  trackedTarget,
  interactive = false,
  onSelectTarget,
}) => {
  const scale = size / GAME_CONFIG.WORLD_WIDTH;
  const { minimapData } = hud;
  const px = minimapData.playerX * scale;
  const py = minimapData.playerY * scale;
  const angleDeg = (minimapData.playerAngle * 180) / Math.PI;
  const showAll = filterCategory === 'all';
  const showPlayers = showAll || filterCategory === 'player';
  const showWeapons = showAll || filterCategory === 'weapon';
  const showSupplies = showAll || filterCategory === 'supply';
  const showObjects = showAll || filterCategory === 'object';
  const showGuards = showAll || filterCategory === 'guard';
  const showLandmarks = showAll || filterCategory === 'landmark';

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="block select-none"
    >
      <defs>
        <radialGradient id={`fov_${size}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="rgba(250, 204, 21, 0.35)" />
          <stop offset="100%" stopColor="rgba(250, 204, 21, 0)" />
        </radialGradient>
      </defs>

      {/* Base Forest Floor */}
      <rect x={0} y={0} width={size} height={size} fill="#1B4332" />

      {/* Village Biome (North) */}
      <ellipse cx={2400 * scale} cy={680 * scale} rx={1520 * scale} ry={780 * scale} fill="#4D7C0F" opacity="0.65" />
      <ellipse cx={2400 * scale} cy={575 * scale} rx={460 * scale} ry={280 * scale} fill="#E7C08A" opacity="0.82" />

      {/* Savannah Biome (East) */}
      <ellipse cx={3940 * scale} cy={2080 * scale} rx={1180 * scale} ry={1220 * scale} fill="#C26D2D" opacity="0.72" />

      {/* Arctic Biome (South) */}
      <ellipse cx={2400 * scale} cy={3820 * scale} rx={1920 * scale} ry={980 * scale} fill="#E2E8F0" opacity="0.82" />

      {/* Forest Clearings & Canopy Zones */}
      {REGION_STATIC_DATA.clearings.map((clr) => (
        <circle
          key={clr.id}
          cx={clr.x * scale}
          cy={clr.y * scale}
          r={clr.radius * scale}
          fill="#65A30D"
          opacity="0.35"
        />
      ))}
      {REGION_STATIC_DATA.canopyZones.map((cz) => (
        <circle
          key={cz.id}
          cx={cz.x * scale}
          cy={cz.y * scale}
          r={cz.radius * scale}
          fill="#14532D"
          opacity="0.58"
        />
      ))}

      {/* Museum Grounds & Interior */}
      <rect
        x={1700 * scale}
        y={1520 * scale}
        width={1400 * scale}
        height={1180 * scale}
        rx={4}
        fill="#64748B"
        opacity="0.45"
      />
      <rect
        x={REGION_STATIC_DATA.museumMainInterior.x * scale}
        y={REGION_STATIC_DATA.museumMainInterior.y * scale}
        width={REGION_STATIC_DATA.museumMainInterior.width * scale}
        height={REGION_STATIC_DATA.museumMainInterior.height * scale}
        fill="#CBD5E1"
        opacity="0.9"
      />
      <circle cx={2400 * scale} cy={1790 * scale} r={140 * scale} fill="#38BDF8" opacity="0.72" />

      {/* Water Zones */}
      {REGION_STATIC_DATA.waterZones.map((wz) =>
        wz.shape === 'circle' ? (
          <circle
            key={wz.id}
            cx={wz.x * scale}
            cy={wz.y * scale}
            r={(wz.radius ?? 80) * scale}
            fill="#0284C7"
            opacity="0.9"
          />
        ) : (
          <rect
            key={wz.id}
            x={wz.x * scale}
            y={wz.y * scale}
            width={(wz.width ?? 100) * scale}
            height={(wz.height ?? 100) * scale}
            fill="#0284C7"
            opacity="0.9"
          />
        )
      )}

      {/* Village Twin Islands over Lake */}
      <rect x={1760 * scale} y={1000 * scale} width={490 * scale} height={290 * scale} rx={2} fill="#65A30D" />
      <rect x={2550 * scale} y={1000 * scale} width={490 * scale} height={290 * scale} rx={2} fill="#65A30D" />

      {/* Arctic Frozen Ice Zones & Central Igloo */}
      {REGION_STATIC_DATA.iceZones.map((iz) => (
        <circle
          key={iz.id}
          cx={iz.x * scale}
          cy={iz.y * scale}
          r={iz.radius * scale}
          fill="#38BDF8"
          opacity="0.72"
          stroke="#BAE6FD"
          strokeWidth={Math.max(0.6, size * 0.002)}
        />
      ))}
      <circle cx={2400 * scale} cy={3740 * scale} r={155 * scale} fill="#F8FAFC" stroke="#7DD3FC" strokeWidth={1} />

      {/* Bridges */}
      {REGION_STATIC_DATA.bridges.map((br) => (
        <rect
          key={br.id}
          x={br.x * scale}
          y={br.y * scale}
          width={br.width * scale}
          height={br.height * scale}
          fill="#92400E"
          stroke="#451A03"
          strokeWidth={0.5}
        />
      ))}

      {/* Village Enterable Buildings */}
      {REGION_STATIC_DATA.buildings.map((b) => (
        <rect
          key={b.idPrefix}
          x={b.x * scale}
          y={b.y * scale}
          width={b.width * scale}
          height={b.height * scale}
          rx={1.5}
          fill={b.roofColor}
          stroke={b.trimColor}
          strokeWidth={0.8}
        />
      ))}

      {/* Forest Cave */}
      <rect
        x={REGION_STATIC_DATA.caveInterior.x * scale}
        y={REGION_STATIC_DATA.caveInterior.y * scale}
        width={REGION_STATIC_DATA.caveInterior.width * scale}
        height={REGION_STATIC_DATA.caveInterior.height * scale}
        rx={2}
        fill="#1E293B"
        stroke="#64748B"
        strokeWidth={0.8}
      />

      {/* Static Walls, Mesas, Icebergs & Fountain */}
      {REGION_STATIC_DATA.rectObstacles.map((ro) => {
        if (ro.type === 'glass_display') return null;
        const fill =
          ro.type === 'mesa'
            ? '#9A3412'
            : ro.type === 'wall'
              ? '#475569'
              : ro.type === 'log'
                ? '#78350F'
                : '#64748B';
        return (
          <rect
            key={ro.id}
            x={ro.x * scale}
            y={ro.y * scale}
            width={ro.width * scale}
            height={ro.height * scale}
            fill={fill}
          />
        );
      })}
      {REGION_STATIC_DATA.circleObstacles.map((co, idx) => {
        if (co.type === 'chest' || co.type === 'golden_stump' || co.type === 'tree') return null;
        const fill =
          co.type === 'iceberg'
            ? '#E0F2FE'
            : co.type === 'fountain'
              ? '#38BDF8'
              : co.type === 'lion_statue'
                ? '#FACC15'
                : '#475569';
        return (
          <circle
            key={co.id ?? `co_${idx}`}
            cx={co.x * scale}
            cy={co.y * scale}
            r={Math.max(1.2, co.radius * scale)}
            fill={fill}
          />
        );
      })}

      {/* Bushes */}
      {REGION_STATIC_DATA.bushes.map((b) => (
        <circle
          key={b.id}
          cx={b.x * scale}
          cy={b.y * scale}
          r={Math.max(1.6, b.radius * scale)}
          fill="#15803D"
          opacity="0.82"
        />
      ))}

      {/* Region Boundary Guides */}
      <line x1={0} y1={1380 * scale} x2={size} y2={1380 * scale} stroke="rgba(255,255,255,0.14)" strokeWidth="0.6" strokeDasharray="3 3" />
      <line x1={0} y1={2960 * scale} x2={size} y2={2960 * scale} stroke="rgba(255,255,255,0.14)" strokeWidth="0.6" strokeDasharray="3 3" />
      <line x1={1640 * scale} y1={1380 * scale} x2={1640 * scale} y2={2960 * scale} stroke="rgba(255,255,255,0.14)" strokeWidth="0.6" strokeDasharray="3 3" />
      <line x1={3160 * scale} y1={1380 * scale} x2={3160 * scale} y2={2960 * scale} stroke="rgba(255,255,255,0.14)" strokeWidth="0.6" strokeDasharray="3 3" />

      {/* Tactical Grid Lines on Expanded Radar */}
      {size >= 300 && (
        <>
          <line x1={size * 0.25} y1={0} x2={size * 0.25} y2={size} stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
          <line x1={size * 0.5} y1={0} x2={size * 0.5} y2={size} stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
          <line x1={size * 0.75} y1={0} x2={size * 0.75} y2={size} stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
          <line x1={0} y1={size * 0.25} x2={size} y2={size * 0.25} stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
          <line x1={0} y1={size * 0.5} x2={size} y2={size * 0.5} stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
          <line x1={0} y1={size * 0.75} x2={size} y2={size * 0.75} stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
        </>
      )}

      {/* Safe Zone & Next Zone */}
      {isCombatMode && minimapData.targetZoneR > 0 && (
        <circle
          cx={minimapData.targetZoneX * scale}
          cy={minimapData.targetZoneY * scale}
          r={minimapData.targetZoneR * scale}
          fill="none"
          stroke="rgba(255,255,255,0.55)"
          strokeWidth={size >= 300 ? 1.5 : 1}
          strokeDasharray="4 3"
        />
      )}
      {isCombatMode && (
        <circle
          cx={minimapData.zoneX * scale}
          cy={minimapData.zoneY * scale}
          r={Math.max(1, minimapData.zoneR * scale)}
          fill="none"
          stroke="#FB7185"
          strokeWidth={size >= 300 ? 2 : 1.5}
        />
      )}

      {/* Landmarks */}
      {showLandmarks &&
        minimapData.landmarks.map((lm, idx) => {
          const lx = lm.x * scale;
          const ly = lm.y * scale;
          const half = size >= 300 ? 4.5 : 2.3;
          const fill =
            lm.biome === 'museum'
              ? '#FACC15'
              : lm.biome === 'arctic'
                ? '#E0F2FE'
                : lm.biome === 'savannah'
                  ? '#FDBA74'
                  : lm.biome === 'village'
                    ? '#BEF264'
                    : '#4ADE80';
          return (
            <g
              key={`lm_${idx}`}
              className={interactive ? 'cursor-pointer' : undefined}
              onClick={
                interactive && onSelectTarget
                  ? (e) => {
                      e.stopPropagation();
                      onSelectTarget({ id: `landmark_${idx}`, category: 'landmark' });
                    }
                  : undefined
              }
            >
              <rect
                x={lx - half}
                y={ly - half}
                width={half * 2}
                height={half * 2}
                transform={`rotate(45 ${lx} ${ly})`}
                fill={fill}
                stroke="#0F172A"
                strokeWidth="0.8"
              />
              {size >= 300 && (
                <text
                  x={lx}
                  y={ly - 8}
                  textAnchor="middle"
                  fill="#F8FAFC"
                  fontSize="9"
                  fontWeight="700"
                  stroke="#020617"
                  strokeWidth="2.5"
                  paintOrder="stroke"
                >
                  {lm.name.split('&')[0].trim()}
                </text>
              )}
            </g>
          );
        })}

      {/* Destructible Arena Objects (Chests, Golden Stump, Glass Vault, Crates, Barrels) */}
      {showObjects &&
        minimapData.objects.map((obj) => {
          const ox = obj.x * scale;
          const oy = obj.y * scale;
          const isMajor = obj.kind === 'chest' || obj.kind === 'golden_stump' || obj.kind === 'glass_vault';
          if (size < 300 && !isMajor) return null;
          const half = obj.kind === 'glass_vault' || obj.kind === 'golden_stump'
            ? size >= 300 ? 5 : 2.8
            : size >= 300 ? 3.8 : 2.1;
          const fill = getObjectColor(obj);
          return (
            <rect
              key={obj.id}
              x={ox - half}
              y={oy - half}
              width={half * 2}
              height={half * 2}
              rx={1}
              fill={fill}
              stroke="#0F172A"
              strokeWidth={size >= 300 ? 1 : 0.6}
              className={interactive ? 'cursor-pointer' : undefined}
              onClick={
                interactive && onSelectTarget
                  ? (e) => {
                      e.stopPropagation();
                      onSelectTarget({ id: obj.id, category: 'object' });
                    }
                  : undefined
              }
            />
          );
        })}

      {/* Active Pickups (Weapons & Supplies) */}
      {minimapData.pickups.map((pk) => {
        const isWeapon = pk.type.startsWith('weapon_');
        if (isWeapon && !showWeapons) return null;
        if (!isWeapon && !showSupplies) return null;
        const pxPos = pk.x * scale;
        const pyPos = pk.y * scale;
        const r = pk.quality === 'golden' ? (size >= 300 ? 5 : 2.8) : size >= 300 ? 3.8 : 2;
        const fill = getPickupColor(pk);
        return (
          <circle
            key={pk.id}
            cx={pxPos}
            cy={pyPos}
            r={r}
            fill={fill}
            stroke={size >= 300 ? '#0F172A' : undefined}
            strokeWidth={size >= 300 ? 0.9 : 0}
            className={interactive ? 'cursor-pointer' : undefined}
            onClick={
              interactive && onSelectTarget
                ? (e) => {
                    e.stopPropagation();
                    onSelectTarget({ id: pk.id, category: isWeapon ? 'weapon' : 'supply' });
                  }
                : undefined
            }
          />
        );
      })}

      {/* Guards */}
      {showGuards &&
        minimapData.guards.map((g: MinimapGuardMarker) => {
          const gx = g.x * scale;
          const gy = g.y * scale;
          const r = size >= 300 ? 4.4 : 2.3;
          return (
            <polygon
              key={g.id}
              points={`${gx},${gy - r} ${gx + r},${gy + r} ${gx - r},${gy + r}`}
              fill="#F59E0B"
              stroke="#0F172A"
              strokeWidth={size >= 300 ? 1 : 0.6}
              className={interactive ? 'cursor-pointer' : undefined}
              onClick={
                interactive && onSelectTarget
                  ? (e) => {
                      e.stopPropagation();
                      onSelectTarget({ id: g.id, category: 'guard' });
                    }
                  : undefined
              }
            />
          );
        })}

      {/* Other Players (Teammates + Opponents + Concealed Radar Pings) */}
      {showPlayers &&
        minimapData.players.map((p: MinimapPlayerMarker) => {
          const mx = p.x * scale;
          const my = p.y * scale;
          const isTracked = trackedTarget?.id === p.id;
          const r = p.isTeammate ? (size >= 300 ? 5.2 : 3) : size >= 300 ? 4.8 : 2.6;
          return (
            <g
              key={p.id}
              className={interactive ? 'cursor-pointer' : undefined}
              onClick={
                interactive && onSelectTarget
                  ? (e) => {
                      e.stopPropagation();
                      onSelectTarget({ id: p.id, category: 'player' });
                    }
                  : undefined
              }
            >
              {p.concealed && (
                <circle
                  cx={mx}
                  cy={my}
                  r={r + (size >= 300 ? 2.5 : 1.3)}
                  fill="none"
                  stroke="#FB7185"
                  strokeWidth={size >= 300 ? 1 : 0.6}
                  strokeDasharray="2 1.5"
                  opacity="0.85"
                />
              )}
              <circle
                cx={mx}
                cy={my}
                r={r}
                fill={p.isTeammate ? '#38BDF8' : p.concealed ? '#FB7185' : '#EF4444'}
                stroke={isTracked ? '#FFFFFF' : '#0F172A'}
                strokeWidth={size >= 300 ? 1.2 : 0.7}
              />
              {size >= 300 && (
                <text
                  x={mx}
                  y={my + r + 9}
                  textAnchor="middle"
                  fill={p.isTeammate ? '#BAE6FD' : '#FECACA'}
                  fontSize="8.5"
                  fontWeight="700"
                  stroke="#020617"
                  strokeWidth="2.2"
                  paintOrder="stroke"
                >
                  {p.name}
                </text>
              )}
            </g>
          );
        })}

      {/* Finn Blood Scent Rings */}
      {minimapData.bloodScentTargets.map((pos, i) => (
        <circle
          key={`bs_${i}`}
          cx={pos.x * scale}
          cy={pos.y * scale}
          r={size >= 300 ? 8 : 4.2}
          fill="none"
          stroke="#F43F5E"
          strokeWidth={1.3}
        />
      ))}

      {/* Tracked Target Line & Reticle */}
      {trackedTarget && (
        <g pointerEvents="none">
          <line
            x1={px}
            y1={py}
            x2={trackedTarget.x * scale}
            y2={trackedTarget.y * scale}
            stroke="#38BDF8"
            strokeWidth={size >= 300 ? 1.8 : 1.2}
            strokeDasharray="4 3"
          />
          <circle
            cx={trackedTarget.x * scale}
            cy={trackedTarget.y * scale}
            r={size >= 300 ? 10 : 6}
            fill="none"
            stroke="#38BDF8"
            strokeWidth={size >= 300 ? 2 : 1.4}
          />
          <circle
            cx={trackedTarget.x * scale}
            cy={trackedTarget.y * scale}
            r={size >= 300 ? 15 : 9}
            fill="none"
            stroke="#FACC15"
            strokeWidth={1}
            strokeDasharray="3 3"
          />
        </g>
      )}

      {/* Player FOV Cone & Directional Arrow */}
      <g transform={`translate(${px} ${py}) rotate(${angleDeg})`}>
        <path
          d={`M 0 0 L ${size * 0.14} ${-size * 0.065} A ${size * 0.14} ${size * 0.14} 0 0 1 ${size * 0.14} ${size * 0.065} Z`}
          fill={`url(#fov_${size})`}
        />
        <polygon
          points={size >= 300 ? '8,0 -5,-5.5 -2.5,0 -5,5.5' : '5.5,0 -3.5,-3.8 -1.8,0 -3.5,3.8'}
          fill="#FACC15"
          stroke="#0F172A"
          strokeWidth={size >= 300 ? 1.4 : 0.9}
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
};

export const MinimapHUD: React.FC<MinimapHUDProps> = ({
  hud,
  isCombatMode,
  tacticalMapOpen,
  onToggleTacticalMap,
}) => {
  const [trackedRef, setTrackedRef] = useState<TrackedTargetRef | null>(null);
  const [modalFilter, setModalFilter] = useState<LocatorCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const allItems = useMemo(() => buildLocatorItems(hud), [hud]);

  const trackedTarget = useMemo(() => {
    if (!trackedRef) return null;
    return (
      allItems.find((item) => item.id === trackedRef.id && item.category === trackedRef.category) ??
      null
    );
  }, [allItems, trackedRef]);

  const quickPinNearest = (category: Exclude<LocatorCategory, 'all'>) => {
    const candidates = allItems.filter((item) => {
      if (item.category !== category) return false;
      if (category === 'player' && item.isTeammate) return false;
      if (category === 'object' && (item.id.includes('crate') || item.id.includes('barrel'))) {
        // Prefer high-value chests / golden stump / glass vault if available
        return true;
      }
      return true;
    });

    const prioritized =
      category === 'object'
        ? [
            ...candidates.filter(
              (c) =>
                c.label.includes('Vault') ||
                c.label.includes('Stump') ||
                c.label.includes('Chest')
            ),
            ...candidates.filter(
              (c) =>
                !c.label.includes('Vault') &&
                !c.label.includes('Stump') &&
                !c.label.includes('Chest')
            ),
          ]
        : candidates;

    if (prioritized.length === 0) return;

    // Cycle through closest items in this category if already tracking one of them
    if (trackedRef && trackedRef.category === category) {
      const idx = prioritized.findIndex((c) => c.id === trackedRef.id);
      if (idx >= 0 && idx + 1 < prioritized.length) {
        setTrackedRef({ id: prioritized[idx + 1].id, category });
        return;
      }
      if (idx === prioritized.length - 1) {
        setTrackedRef(null);
        return;
      }
    }
    setTrackedRef({ id: prioritized[0].id, category });
  };

  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allItems.filter((item) => {
      if (modalFilter !== 'all' && item.category !== modalFilter) return false;
      if (!q) return true;
      return (
        item.label.toLowerCase().includes(q) ||
        item.sublabel.toLowerCase().includes(q)
      );
    });
  }, [allItems, modalFilter, searchQuery]);

  const counts = useMemo(() => {
    const c = {
      all: allItems.length,
      player: 0,
      weapon: 0,
      supply: 0,
      object: 0,
      guard: 0,
      landmark: 0,
    };
    for (const item of allItems) {
      c[item.category]++;
    }
    return c;
  }, [allItems]);

  const mapSize = 176;

  return (
    <>
      {/* Compact Corner Minimap + Quick Locator */}
      <div
        className="pointer-events-auto flex flex-col items-end gap-1.5"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div
          className="group relative overflow-hidden rounded-xl border border-white/25 bg-[#0D231A]/95 shadow-xl cursor-pointer"
          style={{ width: mapSize, height: mapSize }}
          onClick={() => onToggleTacticalMap(true)}
          title="Click or press [M] to open Tactical Radar & Player/Object Locator"
        >
          <ArenaMinimapSvg
            hud={hud}
            size={mapSize}
            isCombatMode={isCombatMode}
            filterCategory="all"
            trackedTarget={trackedTarget}
          />

          <div className="pointer-events-none absolute top-1.5 left-1.5 rounded bg-slate-950/80 px-1.5 py-0.5 text-[9px] font-extrabold text-slate-300 border border-white/10">
            N
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleTacticalMap(true);
            }}
            className="absolute top-1.5 right-1.5 inline-flex items-center gap-1 rounded bg-slate-950/85 px-1.5 py-0.5 text-[9px] font-bold text-amber-300 border border-white/15 hover:bg-slate-800 cursor-pointer"
            title="Expand Tactical Map & Locator (M)"
          >
            <Maximize2 className="h-2.5 w-2.5" />
            <span>M</span>
          </button>

          <div className="pointer-events-none absolute bottom-1 inset-x-1.5 flex items-center justify-between text-[9px] font-semibold text-slate-200 drop-shadow">
            <span className="font-mono-num">
              {hud.minimapData.players.filter((p) => !p.isTeammate).length} Rivals
            </span>
            <span className="font-mono-num text-amber-300">
              {hud.minimapData.pickups.length} Loot
            </span>
          </div>
        </div>

        {/* Active Target Compass Readout */}
        {trackedTarget && (
          <div
            className="flex w-[176px] items-center justify-between gap-1.5 rounded-lg border border-sky-400/50 bg-slate-950/92 px-2 py-1 text-[10px] shadow-md"
          >
            <div className="flex min-w-0 items-center gap-1.5">
              <Navigation className="h-3 w-3 shrink-0 text-sky-400" />
              <div className="min-w-0 truncate">
                <span className="font-bold text-white">{trackedTarget.label}</span>{' '}
                <span className="font-mono-num font-bold text-sky-300">
                  {trackedTarget.dist}m {trackedTarget.bearing}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setTrackedRef(null)}
              className="rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
              aria-label="Clear tracked target"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        )}

        {/* Quick-Locate Buttons */}
        <div className="grid w-[176px] grid-cols-4 gap-1">
          <button
            type="button"
            onClick={() => quickPinNearest('player')}
            className={`flex flex-col items-center justify-center rounded-lg border py-1 text-[9px] font-bold transition-colors cursor-pointer ${
              trackedRef?.category === 'player'
                ? 'border-rose-400 bg-rose-950/85 text-rose-200'
                : 'border-white/15 bg-slate-950/85 text-slate-300 hover:border-rose-400/50 hover:text-white'
            }`}
            title="Locate nearest rival player (click again to cycle)"
          >
            <Users className="h-3 w-3 text-rose-400" />
            <span>Player</span>
          </button>
          <button
            type="button"
            onClick={() => quickPinNearest('weapon')}
            className={`flex flex-col items-center justify-center rounded-lg border py-1 text-[9px] font-bold transition-colors cursor-pointer ${
              trackedRef?.category === 'weapon'
                ? 'border-orange-400 bg-orange-950/85 text-orange-200'
                : 'border-white/15 bg-slate-950/85 text-slate-300 hover:border-orange-400/50 hover:text-white'
            }`}
            title="Locate nearest weapon drop (click again to cycle)"
          >
            <Swords className="h-3 w-3 text-orange-400" />
            <span>Weapon</span>
          </button>
          <button
            type="button"
            onClick={() => quickPinNearest('supply')}
            className={`flex flex-col items-center justify-center rounded-lg border py-1 text-[9px] font-bold transition-colors cursor-pointer ${
              trackedRef?.category === 'supply'
                ? 'border-emerald-400 bg-emerald-950/85 text-emerald-200'
                : 'border-white/15 bg-slate-950/85 text-slate-300 hover:border-emerald-400/50 hover:text-white'
            }`}
            title="Locate nearest heal, shield, or ammo box"
          >
            <Heart className="h-3 w-3 text-emerald-400" />
            <span>Supply</span>
          </button>
          <button
            type="button"
            onClick={() => quickPinNearest('object')}
            className={`flex flex-col items-center justify-center rounded-lg border py-1 text-[9px] font-bold transition-colors cursor-pointer ${
              trackedRef?.category === 'object'
                ? 'border-amber-400 bg-amber-950/85 text-amber-200'
                : 'border-white/15 bg-slate-950/85 text-slate-300 hover:border-amber-400/50 hover:text-white'
            }`}
            title="Locate nearest Chest, Golden Stump, or Glass Vault"
          >
            <Package className="h-3 w-3 text-amber-400" />
            <span>Chest</span>
          </button>
        </div>
      </div>

      {/* Expanded Tactical Radar & Locator Modal */}
      {tacticalMapOpen && (
        <div
          className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-slate-950/82 p-4 backdrop-blur-sm"
          onMouseDown={(e) => e.stopPropagation()}
          onClick={() => onToggleTacticalMap(false)}
        >
          <div
            className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0A1813] text-slate-100 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-3.5">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 border border-amber-400/35 text-amber-300">
                  <MapIcon className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-extrabold text-white">
                    Tactical Radar &amp; Object Locator
                  </h2>
                  <p className="text-xs text-slate-400">
                    Click any marker on the map or select a row to pin live tracking on your HUD minimap
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {trackedTarget && (
                  <button
                    type="button"
                    onClick={() => setTrackedRef(null)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-500/15 px-3 py-1.5 text-xs font-bold text-sky-200 hover:bg-sky-500/25 cursor-pointer"
                  >
                    <Target className="h-3.5 w-3.5" />
                    <span>Clear Pin ({trackedTarget.label})</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onToggleTacticalMap(false)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-200 hover:bg-slate-700 cursor-pointer"
                >
                  <span>Close (M)</span>
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
              {/* Left: Interactive Radar Map */}
              <div className="flex flex-col items-center justify-between gap-3 border-b border-white/10 bg-[#07120E] p-4 lg:col-span-7 lg:border-r lg:border-b-0">
                <div className="relative overflow-hidden rounded-xl border border-white/20 shadow-2xl">
                  <ArenaMinimapSvg
                    hud={hud}
                    size={468}
                    isCombatMode={isCombatMode}
                    filterCategory={modalFilter}
                    trackedTarget={trackedTarget}
                    interactive
                    onSelectTarget={(ref) => setTrackedRef(ref)}
                  />
                </div>

                {/* Compact Legend */}
                <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[11px] text-slate-300">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-yellow-400" /> You
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-red-500" /> Rival
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full border border-dashed border-rose-400 bg-rose-400/50" /> Concealed Rival
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-sky-400" /> Teammate
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-orange-400" /> Weapon
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" /> Supply
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" /> Chest / Vault
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rotate-45 bg-amber-400" /> Guard
                  </span>
                </div>
              </div>

              {/* Right: Filterable Locator Directory */}
              <div className="flex min-h-0 flex-col p-4 lg:col-span-5">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Find player, weapon, chest, vault, guard..."
                    className="w-full rounded-lg border border-white/15 bg-slate-900 py-2 pr-3 pl-9 text-xs text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                </div>

                {/* Category Filter Tabs */}
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {(
                    [
                      ['all', 'All', counts.all],
                      ['player', 'Players', counts.player],
                      ['weapon', 'Weapons', counts.weapon],
                      ['supply', 'Supplies', counts.supply],
                      ['object', 'Objects', counts.object],
                      ['guard', 'Guards', counts.guard],
                      ['landmark', 'Landmarks', counts.landmark],
                    ] as const
                  ).map(([key, label, count]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setModalFilter(key)}
                      className={`rounded-lg border px-2 py-1 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                        modalFilter === key
                          ? 'border-amber-400 bg-amber-500 text-slate-950'
                          : 'border-white/10 bg-slate-900 text-slate-300 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      {label} <span className="font-mono-num opacity-75">{count}</span>
                    </button>
                  ))}
                </div>

                {/* Scrollable Entity List */}
                <div className="mt-3 min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1">
                  {filteredList.length === 0 ? (
                    <div className="rounded-xl border border-white/10 bg-slate-900/60 p-6 text-center text-xs text-slate-400">
                      No matching players or objects found.
                    </div>
                  ) : (
                    filteredList.map((item) => {
                      const isPinned =
                        trackedTarget?.id === item.id && trackedTarget?.category === item.category;
                      return (
                        <button
                          key={`${item.category}_${item.id}`}
                          type="button"
                          onClick={() =>
                            setTrackedRef(isPinned ? null : { id: item.id, category: item.category })
                          }
                          className={`flex w-full items-center justify-between gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer ${
                            isPinned
                              ? 'border-sky-400 bg-sky-950/60'
                              : 'border-white/10 bg-slate-900/75 hover:border-white/25 hover:bg-slate-800/80'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className="h-3 w-3 shrink-0 rounded-full border border-slate-950"
                              style={{ backgroundColor: item.color }}
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 truncate text-xs font-bold text-white">
                                <span className="truncate">{item.label}</span>
                                {item.concealed && (
                                  <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-rose-300">
                                    <EyeOff className="h-3 w-3" /> Hidden
                                  </span>
                                )}
                                {item.quality === 'golden' && (
                                  <Sparkles className="h-3 w-3 shrink-0 text-yellow-300" />
                                )}
                              </div>
                              <div className="flex items-center gap-2 text-[11px] text-slate-400">
                                <span className="truncate">{item.sublabel}</span>
                                {item.hpPct !== undefined && (
                                  <span className="font-mono-num text-emerald-400">
                                    {item.hpPct}% HP
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            <div className="text-right">
                              <div className="font-mono-num text-xs font-bold text-slate-200">
                                {item.dist}m
                              </div>
                              <div className="font-mono-num text-[10px] font-semibold text-amber-300">
                                {item.bearing}
                              </div>
                            </div>
                            <span
                              className={`rounded-md px-2 py-1 text-[10px] font-bold ${
                                isPinned
                                  ? 'bg-sky-400 text-slate-950'
                                  : 'bg-slate-800 text-slate-300'
                              }`}
                            >
                              {isPinned ? 'Pinned' : 'Track'}
                            </span>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>

                {/* Footer summary */}
                <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-2.5 text-[11px] text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <Crosshair className="h-3.5 w-3.5 text-amber-400" />
                    Your Position:{' '}
                    <strong className="font-mono-num text-slate-200">
                      ({Math.round(hud.minimapData.playerX)}, {Math.round(hud.minimapData.playerY)})
                    </strong>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Shield className="h-3.5 w-3.5 text-sky-400" />
                    {hud.currentBiome}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
