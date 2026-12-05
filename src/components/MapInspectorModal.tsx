import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  Crosshair,
  Layers,
  MapPin,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Swords,
  Users,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { GAME_CONFIG } from '../game/config';
import { BIOME_REGIONS, BiomeId } from '../game/map/BiomeManager';
import { MapManager } from '../game/map/MapManager';
import { BIOME_LOOT_TABLES, REGION_STATIC_DATA } from '../game/map/regionsConfig';

interface MapInspectorModalProps {
  onClose: () => void;
  onStartMatch?: () => void;
}

interface LayerVisibility {
  weapons: boolean;
  loot: boolean;
  guards: boolean;
  spawns: boolean;
  landmarks: boolean;
}

interface InspectedPointInfo {
  x: number;
  y: number;
  biomeId: BiomeId;
  material: string;
  nearestLandmark: { name: string; dist: number; biome: BiomeId } | null;
  nearestWeapon: { label: string; quality: string; category: string; dist: number } | null;
  nearestGuard: { name: string; maxHp: number; dist: number } | null;
}

const QUALITY_COLORS: Record<string, string> = {
  golden: '#FACC15',
  high: '#C084FC',
  medium: '#38BDF8',
  low: '#94A3B8',
};

const WEAPON_TAG: Record<string, string> = {
  bow: 'BOW',
  spear: 'SPEAR',
  shotgun: 'SHOT',
  bomb: 'BOMB',
  any: 'GOLD',
};

export const MapInspectorModal: React.FC<MapInspectorModalProps> = ({
  onClose,
  onStartMatch,
}) => {
  const map = useMemo(() => new MapManager(), []);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [zoom, setZoom] = useState(0.145);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 2400, y: 2400 });
  const [activeBiome, setActiveBiome] = useState<BiomeId | 'all'>('all');
  const [layers, setLayers] = useState<LayerVisibility>({
    weapons: true,
    loot: true,
    guards: true,
    spawns: false,
    landmarks: true,
  });
  const [hoverInfo, setHoverInfo] = useState<InspectedPointInfo | null>(null);
  const [pinnedInfo, setPinnedInfo] = useState<InspectedPointInfo | null>(null);

  const draggingRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    startPanX: number;
    startPanY: number;
  }>({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    startPanX: 2400,
    startPanY: 2400,
  });

  const inspectWorldPoint = useCallback(
    (wx: number, wy: number): InspectedPointInfo => {
      const clampedX = Math.max(0, Math.min(GAME_CONFIG.WORLD_WIDTH, Math.round(wx)));
      const clampedY = Math.max(0, Math.min(GAME_CONFIG.WORLD_HEIGHT, Math.round(wy)));
      const biomeId = map.biomeManager.getBiomeAt(clampedX, clampedY);
      const material = map.terrainManager.getMaterialAt(clampedX, clampedY);

      let nearestLandmark: InspectedPointInfo['nearestLandmark'] = null;
      let bestLmDist = Infinity;
      for (const lm of REGION_STATIC_DATA.landmarks) {
        const d = Math.round(Math.hypot(lm.x - clampedX, lm.y - clampedY));
        if (d < bestLmDist) {
          bestLmDist = d;
          nearestLandmark = { name: lm.name, dist: d, biome: lm.biome };
        }
      }

      let nearestWeapon: InspectedPointInfo['nearestWeapon'] = null;
      let bestWpDist = Infinity;
      for (const wp of REGION_STATIC_DATA.weaponSpawns) {
        const d = Math.round(Math.hypot(wp.x - clampedX, wp.y - clampedY));
        if (d < bestWpDist) {
          bestWpDist = d;
          nearestWeapon = {
            label: wp.label,
            quality: wp.quality,
            category: wp.weaponCategory,
            dist: d,
          };
        }
      }

      let nearestGuard: InspectedPointInfo['nearestGuard'] = null;
      let bestGdDist = Infinity;
      for (const gd of REGION_STATIC_DATA.guardConfigs) {
        const pt = gd.patrolRoute[0];
        if (!pt) continue;
        const d = Math.round(Math.hypot(pt.x - clampedX, pt.y - clampedY));
        if (d < bestGdDist) {
          bestGdDist = d;
          nearestGuard = { name: gd.name, maxHp: gd.maxHp, dist: d };
        }
      }

      return {
        x: clampedX,
        y: clampedY,
        biomeId,
        material,
        nearestLandmark,
        nearestWeapon,
        nearestGuard,
      };
    },
    [map]
  );

  const fitFullArena = useCallback(() => {
    const el = containerRef.current;
    if (!el) {
      setZoom(0.14);
      setPan({ x: 2400, y: 2400 });
      setActiveBiome('all');
      return;
    }
    const rect = el.getBoundingClientRect();
    const fitScale = Math.min(
      (rect.width - 28) / GAME_CONFIG.WORLD_WIDTH,
      (rect.height - 28) / GAME_CONFIG.WORLD_HEIGHT
    );
    setZoom(Math.max(0.08, Math.min(0.3, fitScale)));
    setPan({ x: 2400, y: 2400 });
    setActiveBiome('all');
  }, []);

  useEffect(() => {
    fitFullArena();
    window.addEventListener('resize', fitFullArena);
    return () => window.removeEventListener('resize', fitFullArena);
  }, [fitFullArena]);

  const focusBiome = (biomeId: BiomeId) => {
    const region = BIOME_REGIONS.find((r) => r.id === biomeId);
    if (!region) return;
    setActiveBiome(biomeId);
    setPan({ x: region.centerX, y: region.centerY });
    setZoom(biomeId === 'museum' ? 0.42 : 0.28);
    setPinnedInfo(inspectWorldPoint(region.centerX, region.centerY));
  };

  const focusPoint = (x: number, y: number, targetZoom = 0.46) => {
    setPan({ x, y });
    setZoom(targetZoom);
    const info = inspectWorldPoint(x, y);
    setActiveBiome(info.biomeId);
    setPinnedInfo(info);
  };

  const screenToWorld = (clientX: number, clientY: number): { wx: number; wy: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const wx = pan.x + (sx - rect.width * 0.5) / zoom;
    const wy = pan.y + (sy - rect.height * 0.5) / zoom;
    return { wx, wy };
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = container.getBoundingClientRect();
    const cssW = Math.max(300, Math.floor(rect.width));
    const cssH = Math.max(300, Math.floor(rect.height));
    if (canvas.width !== cssW * dpr || canvas.height !== cssH * dpr) {
      canvas.width = cssW * dpr;
      canvas.height = cssH * dpr;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);

    // Backdrop outside world bounds
    ctx.fillStyle = '#040B08';
    ctx.fillRect(0, 0, cssW, cssH);

    // Transform into 4800x4800 world space
    ctx.translate(cssW * 0.5, cssH * 0.5);
    ctx.scale(zoom, zoom);
    ctx.translate(-pan.x, -pan.y);

    // 1. Base Forest Ground
    ctx.fillStyle = '#1B4332';
    ctx.fillRect(0, 0, map.width, map.height);

    // 2. Biome Ground Layers
    // Village (North)
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(2400, 740, 1520, 780, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#4D7C0F';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(2400, 575, 460, 290, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#E7C08A';
    ctx.fill();
    ctx.restore();

    // Savannah (East)
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(3940, 2080, 1180, 1220, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#C26D2D';
    ctx.fill();
    ctx.restore();

    // Arctic (South)
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(2400, 3820, 1920, 980, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#E2E8F0';
    ctx.fill();
    ctx.restore();

    // Museum Grounds
    ctx.fillStyle = '#64748B';
    ctx.fillRect(1700, 1520, 1400, 1180);

    // Clearings
    for (const clr of map.clearings) {
      ctx.beginPath();
      ctx.arc(clr.x, clr.y, clr.radius, 0, Math.PI * 2);
      ctx.fillStyle = '#65A30D';
      ctx.globalAlpha = 0.35;
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Interiors
    for (const iz of map.interiorZones) {
      ctx.fillStyle = iz.floorColor;
      ctx.fillRect(iz.x, iz.y, iz.width, iz.height);
    }

    // Decorative carpets / rugs / props
    for (const prop of map.decorativeProps) {
      ctx.fillStyle = prop.color;
      ctx.fillRect(prop.x, prop.y, prop.width, prop.height);
    }

    // Museum Blue Dome skylight
    ctx.beginPath();
    ctx.arc(2400, 1790, 145, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.55)';
    ctx.fill();
    ctx.strokeStyle = '#0284C7';
    ctx.lineWidth = 8;
    ctx.stroke();

    // Water Zones
    for (const wz of map.waterZones) {
      ctx.fillStyle = '#0284C7';
      if (wz.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(wz.x, wz.y, wz.radius ?? 90, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 8;
        ctx.stroke();
      } else {
        ctx.fillRect(wz.x, wz.y, wz.width ?? 100, wz.height ?? 100);
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 6;
        ctx.strokeRect(wz.x, wz.y, wz.width ?? 100, wz.height ?? 100);
      }
    }

    // Village Twin Islands over Lake
    ctx.fillStyle = '#65A30D';
    ctx.fillRect(1760, 1000, 490, 290);
    ctx.fillRect(2550, 1000, 490, 290);

    // Arctic Frozen Ice Zones
    for (const iz of map.iceZones) {
      ctx.beginPath();
      ctx.arc(iz.x, iz.y, iz.radius, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.72)';
      ctx.fill();
      ctx.strokeStyle = '#BAE6FD';
      ctx.lineWidth = 10;
      ctx.stroke();
    }

    // Igloo Floor & Roof Ring
    ctx.beginPath();
    ctx.arc(2400, 3740, 152, 0, Math.PI * 2);
    ctx.fillStyle = '#E0F2FE';
    ctx.fill();
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 12;
    ctx.stroke();

    // Waterfalls
    for (const wf of map.waterfalls) {
      ctx.fillStyle = '#7DD3FC';
      ctx.fillRect(wf.x, wf.y, wf.width, wf.height);
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 5;
      ctx.strokeRect(wf.x, wf.y, wf.width, wf.height);
    }

    // Bridges
    for (const br of map.bridges) {
      ctx.fillStyle = '#92400E';
      ctx.fillRect(br.x, br.y, br.width, br.height);
      ctx.strokeStyle = '#451A03';
      ctx.lineWidth = 6;
      ctx.strokeRect(br.x, br.y, br.width, br.height);
    }

    // Forest Canopy Zones (translucent green shade)
    for (const cz of map.canopyZones) {
      ctx.beginPath();
      ctx.arc(cz.x, cz.y, cz.radius, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(20, 83, 45, 0.45)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(74, 222, 128, 0.28)';
      ctx.lineWidth = 6;
      ctx.stroke();
    }

    // Bushes
    for (const b of map.bushes) {
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(21, 128, 61, 0.85)';
      ctx.fill();
      ctx.strokeStyle = '#4ADE80';
      ctx.lineWidth = 4;
      ctx.stroke();
    }

    // Obstacles
    for (const obs of map.obstacles) {
      if (obs.shape === 'rect') {
        const w = obs.width ?? 40;
        const h = obs.height ?? 40;
        if (obs.type === 'glass_display') {
          ctx.fillStyle = 'rgba(56, 189, 248, 0.45)';
          ctx.fillRect(obs.x, obs.y, w, h);
          ctx.strokeStyle = '#FACC15';
          ctx.lineWidth = 8;
          ctx.strokeRect(obs.x, obs.y, w, h);
        } else {
          ctx.fillStyle =
            obs.type === 'mesa'
              ? '#9A3412'
              : obs.type === 'wall' || obs.type === 'house_wall'
                ? '#334155'
                : obs.type === 'log'
                  ? '#78350F'
                  : '#475569';
          ctx.fillRect(obs.x, obs.y, w, h);
        }
      } else {
        ctx.beginPath();
        ctx.arc(obs.x, obs.y, obs.radius, 0, Math.PI * 2);
        if (obs.type === 'tree') {
          ctx.fillStyle =
            obs.biome === 'arctic'
              ? '#0F766E'
              : obs.biome === 'savannah'
                ? '#CA8A04'
                : obs.biome === 'village'
                  ? '#65A30D'
                  : '#14532D';
        } else if (obs.type === 'iceberg') {
          ctx.fillStyle = '#E0F2FE';
        } else if (obs.type === 'golden_stump') {
          ctx.fillStyle = '#FACC15';
        } else if (obs.type === 'chest') {
          ctx.fillStyle = '#F59E0B';
        } else if (obs.type === 'fountain') {
          ctx.fillStyle = '#38BDF8';
        } else if (obs.type === 'lion_statue') {
          ctx.fillStyle = '#FBBF24';
        } else if (obs.type === 'barrel') {
          ctx.fillStyle = '#EF4444';
        } else if (obs.type === 'crate') {
          ctx.fillStyle = '#B45309';
        } else if (obs.type === 'igloo_wall') {
          ctx.fillStyle = '#BAE6FD';
        } else {
          ctx.fillStyle = '#475569';
        }
        ctx.fill();
        if (obs.type === 'golden_stump' || obs.type === 'chest') {
          ctx.strokeStyle = '#0F172A';
          ctx.lineWidth = 6;
          ctx.stroke();
        }
      }
    }

    // House Roof Outlines (semi-transparent so interiors stay visible)
    for (const roof of map.houseRoofs) {
      ctx.fillStyle = `${roof.roofColor}55`;
      ctx.fillRect(roof.x, roof.y, roof.width, roof.height);
      ctx.strokeStyle = roof.roofColor;
      ctx.lineWidth = 8;
      ctx.strokeRect(roof.x, roof.y, roof.width, roof.height);
    }

    // World Border & Grid
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 12;
    ctx.strokeRect(0, 0, map.width, map.height);

    // === TACTICAL OVERLAY LAYERS ===
    const markerScale = Math.max(0.75, 0.22 / zoom);

    // 1. Guards & Patrol Routes
    if (layers.guards) {
      for (const gd of REGION_STATIC_DATA.guardConfigs) {
        if (gd.patrolRoute.length > 1) {
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(gd.patrolRoute[0].x, gd.patrolRoute[0].y);
          for (let i = 1; i < gd.patrolRoute.length; i++) {
            ctx.lineTo(gd.patrolRoute[i].x, gd.patrolRoute[i].y);
          }
          ctx.closePath();
          ctx.strokeStyle = 'rgba(245, 158, 11, 0.65)';
          ctx.lineWidth = 6 * markerScale;
          ctx.setLineDash([22 * markerScale, 14 * markerScale]);
          ctx.stroke();
          ctx.restore();
        }
        const start = gd.patrolRoute[0];
        if (start) {
          const r = 26 * markerScale;
          ctx.beginPath();
          ctx.moveTo(start.x, start.y - r);
          ctx.lineTo(start.x + r, start.y + r);
          ctx.lineTo(start.x - r, start.y + r);
          ctx.closePath();
          ctx.fillStyle = gd.color;
          ctx.fill();
          ctx.strokeStyle = '#0F172A';
          ctx.lineWidth = 5 * markerScale;
          ctx.stroke();
        }
      }
    }

    // 2. Player Spawn Points
    if (layers.spawns) {
      for (const sp of REGION_STATIC_DATA.spawnPoints) {
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 24 * markerScale, 0, Math.PI * 2);
        ctx.fillStyle = '#38BDF8';
        ctx.fill();
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 5 * markerScale;
        ctx.stroke();
      }
      const teamColors = ['#60A5FA', '#FB7185', '#FBBF24'];
      REGION_STATIC_DATA.museumTeamSpawns.forEach((group, teamIdx) => {
        for (const sp of group) {
          ctx.beginPath();
          ctx.rect(
            sp.x - 16 * markerScale,
            sp.y - 16 * markerScale,
            32 * markerScale,
            32 * markerScale
          );
          ctx.fillStyle = teamColors[teamIdx] ?? '#FFFFFF';
          ctx.fill();
          ctx.strokeStyle = '#0F172A';
          ctx.lineWidth = 4 * markerScale;
          ctx.stroke();
        }
      });
    }

    // 3. Loot Spawns & Major Chests/Relics
    if (layers.loot) {
      for (const ls of REGION_STATIC_DATA.lootSpawns) {
        const r = 24 * markerScale;
        ctx.beginPath();
        ctx.arc(ls.x, ls.y, r, 0, Math.PI * 2);
        ctx.fillStyle = ls.quality === 'golden' ? '#FACC15' : '#10B981';
        ctx.fill();
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 5 * markerScale;
        ctx.stroke();
      }
    }

    // 4. Weapon Spawns
    if (layers.weapons) {
      for (const wp of REGION_STATIC_DATA.weaponSpawns) {
        const col = QUALITY_COLORS[wp.quality] ?? '#FB923C';
        const r = (wp.quality === 'golden' ? 34 : 25) * markerScale;
        ctx.beginPath();
        ctx.arc(wp.x, wp.y, r, 0, Math.PI * 2);
        ctx.fillStyle = col;
        ctx.fill();
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 5 * markerScale;
        ctx.stroke();

        if (zoom >= 0.22) {
          ctx.font = `800 ${Math.round(24 * markerScale)}px "Plus Jakarta Sans", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#FFFFFF';
          ctx.strokeStyle = '#020617';
          ctx.lineWidth = 7 * markerScale;
          const tag = WEAPON_TAG[wp.weaponCategory] ?? 'WPN';
          ctx.strokeText(tag, wp.x, wp.y - r - 18 * markerScale);
          ctx.fillText(tag, wp.x, wp.y - r - 18 * markerScale);
        }
      }
    }

    // 5. Landmarks
    if (layers.landmarks) {
      for (const lm of REGION_STATIC_DATA.landmarks) {
        const s = 28 * markerScale;
        ctx.save();
        ctx.translate(lm.x, lm.y);
        ctx.rotate(Math.PI * 0.25);
        ctx.fillStyle = '#FACC15';
        ctx.fillRect(-s * 0.5, -s * 0.5, s, s);
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 5 * markerScale;
        ctx.strokeRect(-s * 0.5, -s * 0.5, s, s);
        ctx.restore();

        ctx.font = `800 ${Math.round(32 * markerScale)}px "Outfit", sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillStyle = '#FEF08A';
        ctx.strokeStyle = '#020617';
        ctx.lineWidth = 9 * markerScale;
        ctx.strokeText(lm.name, lm.x, lm.y - 36 * markerScale);
        ctx.fillText(lm.name, lm.x, lm.y - 36 * markerScale);
      }
    }

    // 6. Pinned Inspection Pin
    if (pinnedInfo) {
      const r = 44 * markerScale;
      ctx.beginPath();
      ctx.arc(pinnedInfo.x, pinnedInfo.y, r, 0, Math.PI * 2);
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 8 * markerScale;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(pinnedInfo.x, pinnedInfo.y, r * 0.3, 0, Math.PI * 2);
      ctx.fillStyle = '#38BDF8';
      ctx.fill();
    }

    ctx.restore();
  }, [layers, map, pan.x, pan.y, pinnedInfo, zoom]);

  const activeInfo = hoverInfo ?? pinnedInfo ?? inspectWorldPoint(pan.x, pan.y);
  const activeBiomeObj = map.biomeManager.getBiomeInfo(activeInfo.biomeId);
  const lootTable = BIOME_LOOT_TABLES[activeInfo.biomeId];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 sm:p-5 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#081510] text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-400/35 bg-amber-500/15 text-amber-300">
              <Compass className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-extrabold text-white">
                Pre-Game Arena Map Inspector
              </h2>
              <p className="text-xs text-slate-400">
                4800 × 4800 Seamless 5-Biome Arena · Drag to pan, scroll to zoom, hover or click any zone to inspect loot &amp; patrols
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onStartMatch && (
              <button
                type="button"
                onClick={onStartMatch}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-400 cursor-pointer"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                Play Match
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-slate-800 px-3.5 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700 cursor-pointer"
            >
              <span>Close</span>
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Biome Quick-Jump Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-slate-950/60 px-5 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={fitFullArena}
              className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition-colors cursor-pointer ${
                activeBiome === 'all'
                  ? 'border-amber-400 bg-amber-500 text-slate-950'
                  : 'border-white/10 bg-slate-900 text-slate-300 hover:text-white'
              }`}
            >
              Full Map
            </button>
            {BIOME_REGIONS.map((region) => (
              <button
                key={region.id}
                type="button"
                onClick={() => focusBiome(region.id)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition-colors cursor-pointer ${
                  activeBiome === region.id
                    ? 'border-amber-400 bg-amber-500 text-slate-950'
                    : 'border-white/10 bg-slate-900 text-slate-300 hover:border-white/25 hover:text-white'
                }`}
              >
                {region.name}
              </button>
            ))}
          </div>

          {/* Zoom Controls */}
          <div className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-slate-900 px-2 py-1 text-xs">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.08, +(z * 0.82).toFixed(3)))}
              className="rounded p-1 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
              title="Zoom Out"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <span className="font-mono-num min-w-[46px] text-center font-bold text-slate-200">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.1, +(z * 1.22).toFixed(3)))}
              className="rounded p-1 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
              title="Zoom In"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={fitFullArena}
              className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold text-amber-300 hover:bg-slate-800 cursor-pointer"
              title="Reset View"
            >
              <RotateCcw className="h-3 w-3" />
              Fit
            </button>
          </div>
        </div>

        {/* Main Split Content */}
        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
          {/* Interactive Map Canvas */}
          <div
            ref={containerRef}
            className="relative min-h-[340px] overflow-hidden bg-[#040B08] lg:col-span-8"
          >
            <canvas
              ref={canvasRef}
              className="block h-full w-full cursor-grab active:cursor-grabbing"
              onMouseDown={(e) => {
                draggingRef.current = {
                  active: true,
                  moved: false,
                  startX: e.clientX,
                  startY: e.clientY,
                  startPanX: pan.x,
                  startPanY: pan.y,
                };
              }}
              onMouseMove={(e) => {
                if (draggingRef.current.active) {
                  const dx = e.clientX - draggingRef.current.startX;
                  const dy = e.clientY - draggingRef.current.startY;
                  if (Math.hypot(dx, dy) > 4) draggingRef.current.moved = true;
                  setPan({
                    x: Math.max(0, Math.min(GAME_CONFIG.WORLD_WIDTH, draggingRef.current.startPanX - dx / zoom)),
                    y: Math.max(0, Math.min(GAME_CONFIG.WORLD_HEIGHT, draggingRef.current.startPanY - dy / zoom)),
                  });
                }
                const w = screenToWorld(e.clientX, e.clientY);
                if (w && w.wx >= 0 && w.wx <= GAME_CONFIG.WORLD_WIDTH && w.wy >= 0 && w.wy <= GAME_CONFIG.WORLD_HEIGHT) {
                  setHoverInfo(inspectWorldPoint(w.wx, w.wy));
                } else {
                  setHoverInfo(null);
                }
              }}
              onMouseUp={(e) => {
                const wasMoved = draggingRef.current.moved;
                draggingRef.current.active = false;
                if (!wasMoved) {
                  const w = screenToWorld(e.clientX, e.clientY);
                  if (w) {
                    const info = inspectWorldPoint(w.wx, w.wy);
                    setPinnedInfo(info);
                    setActiveBiome(info.biomeId);
                  }
                }
              }}
              onMouseLeave={() => {
                draggingRef.current.active = false;
                setHoverInfo(null);
              }}
              onWheel={(e) => {
                e.preventDefault();
                const factor = e.deltaY < 0 ? 1.15 : 0.87;
                setZoom((z) => Math.max(0.08, Math.min(1.1, +(z * factor).toFixed(3))));
              }}
            />

            {/* Bottom-Left Cursor Coordinate & Material Strip */}
            <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap items-center gap-3 rounded-lg border border-white/15 bg-slate-950/88 px-3 py-1.5 text-[11px] text-slate-200 backdrop-blur-sm">
              <span className="font-bold text-amber-300">{activeBiomeObj.name}</span>
              <span className="text-slate-600">·</span>
              <span className="font-mono-num">
                ({activeInfo.x}, {activeInfo.y})
              </span>
              <span className="text-slate-600">·</span>
              <span className="capitalize text-sky-300">{activeInfo.material}</span>
            </div>
          </div>

          {/* Right Inspector Sidebar */}
          <div className="flex min-h-0 flex-col gap-4 overflow-y-auto border-t border-white/10 bg-[#0A1813] p-4 lg:col-span-4 lg:border-t-0 lg:border-l">
            {/* Layer Toggles */}
            <div className="rounded-xl border border-white/10 bg-slate-900/75 p-3.5">
              <div className="mb-2.5 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-slate-300">
                <Layers className="h-3.5 w-3.5 text-amber-400" />
                Tactical Map Layers
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {(
                  [
                    ['weapons', `Weapons (${REGION_STATIC_DATA.weaponSpawns.length})`, 'text-orange-300'],
                    ['loot', `Loot Nodes (${REGION_STATIC_DATA.lootSpawns.length})`, 'text-emerald-300'],
                    ['guards', `Guards (${REGION_STATIC_DATA.guardConfigs.length})`, 'text-amber-300'],
                    ['spawns', `Spawns (${REGION_STATIC_DATA.spawnPoints.length})`, 'text-sky-300'],
                    ['landmarks', `Landmarks (${REGION_STATIC_DATA.landmarks.length})`, 'text-yellow-300'],
                  ] as const
                ).map(([key, label, colorCls]) => (
                  <label
                    key={key}
                    className="flex items-center gap-2 rounded-lg border border-white/10 bg-slate-950/70 px-2.5 py-1.5 cursor-pointer hover:border-white/25"
                  >
                    <input
                      type="checkbox"
                      checked={layers[key]}
                      onChange={(e) =>
                        setLayers((prev) => ({ ...prev, [key]: e.target.checked }))
                      }
                      className="accent-amber-500"
                    />
                    <span className={`font-semibold ${colorCls}`}>{label}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Active Biome & Loot Odds */}
            <div className="rounded-xl border border-white/10 bg-slate-900/75 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-semibold text-emerald-400">
                    Inspected Region
                  </div>
                  <h3 className="font-display text-base font-extrabold text-white">
                    {activeBiomeObj.name}
                  </h3>
                </div>
                <span
                  className="h-4 w-4 rounded border border-white/20"
                  style={{ backgroundColor: activeBiomeObj.baseColor }}
                />
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                {activeBiomeObj.description}
              </p>

              <div className="mt-3 grid grid-cols-3 gap-2 border-t border-white/10 pt-3 text-center">
                <div className="rounded-lg bg-slate-950/70 p-2">
                  <div className="font-mono-num text-sm font-extrabold text-purple-300">
                    {Math.round(lootTable.weights.high * 100)}%
                  </div>
                  <div className="text-[10px] text-slate-400">High Tier</div>
                </div>
                <div className="rounded-lg bg-slate-950/70 p-2">
                  <div className="font-mono-num text-sm font-extrabold text-sky-300">
                    {Math.round(lootTable.weights.medium * 100)}%
                  </div>
                  <div className="text-[10px] text-slate-400">Medium Tier</div>
                </div>
                <div className="rounded-lg bg-slate-950/70 p-2">
                  <div className="font-mono-num text-sm font-extrabold text-slate-300">
                    {Math.round(lootTable.weights.low * 100)}%
                  </div>
                  <div className="text-[10px] text-slate-400">Low Tier</div>
                </div>
              </div>

              {lootTable.maxGoldenCount > 0 && (
                <div className="mt-2.5 flex items-center gap-1.5 rounded-lg border border-yellow-400/35 bg-yellow-500/10 px-2.5 py-1.5 text-[11px] font-bold text-yellow-200">
                  <Sparkles className="h-3.5 w-3.5 text-yellow-300" />
                  Contains Glass-Protected Golden Weapon Vault
                </div>
              )}
            </div>

            {/* Nearest Features at Cursor / Pin */}
            <div className="rounded-xl border border-white/10 bg-slate-900/75 p-3.5 space-y-2 text-xs">
              <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-slate-300">
                <Crosshair className="h-3.5 w-3.5 text-sky-400" />
                Nearest Features
              </div>
              {activeInfo.nearestLandmark && (
                <div className="flex items-center justify-between gap-2 text-slate-300">
                  <span className="truncate">Landmark: <strong className="text-white">{activeInfo.nearestLandmark.name}</strong></span>
                  <span className="font-mono-num text-amber-300 shrink-0">{activeInfo.nearestLandmark.dist}m</span>
                </div>
              )}
              {activeInfo.nearestWeapon && (
                <div className="flex items-center justify-between gap-2 text-slate-300">
                  <span className="inline-flex items-center gap-1 truncate">
                    <Swords className="h-3 w-3 text-orange-400 shrink-0" />
                    <strong className="text-white truncate">{activeInfo.nearestWeapon.label}</strong>
                    <span className="text-[10px] uppercase text-slate-400">({activeInfo.nearestWeapon.quality})</span>
                  </span>
                  <span className="font-mono-num text-orange-300 shrink-0">{activeInfo.nearestWeapon.dist}m</span>
                </div>
              )}
              {activeInfo.nearestGuard && (
                <div className="flex items-center justify-between gap-2 text-slate-300">
                  <span className="inline-flex items-center gap-1 truncate">
                    <Shield className="h-3 w-3 text-amber-400 shrink-0" />
                    <strong className="text-white truncate">{activeInfo.nearestGuard.name}</strong>
                  </span>
                  <span className="font-mono-num text-amber-300 shrink-0">{activeInfo.nearestGuard.dist}m</span>
                </div>
              )}
            </div>

            {/* Landmarks Quick Jump */}
            <div className="rounded-xl border border-white/10 bg-slate-900/75 p-3.5">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-slate-300">
                <MapPin className="h-3.5 w-3.5 text-yellow-400" />
                Key Arena Landmarks
              </div>
              <div className="space-y-1.5">
                {REGION_STATIC_DATA.landmarks.map((lm, idx) => (
                  <button
                    key={`jump_${idx}`}
                    type="button"
                    onClick={() => focusPoint(lm.x, lm.y, 0.45)}
                    className="flex w-full items-center justify-between gap-2 rounded-lg border border-white/10 bg-slate-950/65 px-2.5 py-1.5 text-left text-xs hover:border-amber-400/50 hover:bg-slate-800/80 cursor-pointer"
                  >
                    <span className="font-semibold text-white truncate">{lm.name}</span>
                    <span className="font-mono-num text-[10px] uppercase text-amber-300 shrink-0">
                      {lm.biome}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Legend Summary */}
            <div className="rounded-xl border border-white/10 bg-slate-900/60 p-3 text-[11px] text-slate-400">
              <div className="flex flex-wrap gap-x-3 gap-y-1.5">
                <span className="inline-flex items-center gap-1 text-slate-200">
                  <span className="h-2.5 w-2.5 rounded-full bg-yellow-400" /> Golden Vault
                </span>
                <span className="inline-flex items-center gap-1 text-slate-200">
                  <span className="h-2.5 w-2.5 rounded-full bg-purple-400" /> High Weapon
                </span>
                <span className="inline-flex items-center gap-1 text-slate-200">
                  <span className="h-2.5 w-2.5 rounded-full bg-sky-400" /> Med Weapon / Spawn
                </span>
                <span className="inline-flex items-center gap-1 text-slate-200">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" /> Loot Drop
                </span>
                <span className="inline-flex items-center gap-1 text-slate-200">
                  <Users className="h-3 w-3 text-amber-400" /> Guard Patrol
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
