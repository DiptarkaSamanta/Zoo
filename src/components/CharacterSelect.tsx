import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Eye,
  Lock,
  Map as MapIcon,
  Play,
  Search,
  Shield,
  Sparkles,
  Swords,
  Unlock,
  X,
} from 'lucide-react';
import { CHARACTERS } from '../game/characters';
import {
  isCharacterUnlocked,
  loadProgression,
  ProgressionState,
  saveProgression,
  validateCharacterRegistry,
} from '../game/characters/characterRegistry';
import {
  CharacterDef,
  CharacterDifficulty,
  CharacterId,
  CharacterPose,
  CombatCategory,
  WeaponId,
} from '../game/types';
import {
  getCharacterWeaponStats,
  getVariantDescription,
  getVariantLabel,
  WEAPONS,
} from '../game/weapons';
import { CharacterPortrait } from './CharacterPortrait';

interface CharacterSelectProps {
  selectedId: CharacterId;
  onSelect: (id: CharacterId) => void;
  onPlay: () => void;
  onBack: () => void;
  onInspectMap?: () => void;
}

const CATEGORIES: Array<CombatCategory | 'All'> = [
  'All',
  'Fighter',
  'Tank',
  'Assassin',
  'Sniper',
  'Support',
  'Trapper',
  'Skirmisher',
];

const POSE_OPTIONS: Array<{ id: CharacterPose; label: string }> = [
  { id: 'idle', label: 'Idle' },
  { id: 'walk', label: 'Walk' },
  { id: 'run', label: 'Run' },
  { id: 'attack', label: 'Attack' },
  { id: 'switch', label: 'Switch' },
  { id: 'ability', label: 'Ability' },
  { id: 'heal', label: 'Heal' },
  { id: 'shield', label: 'Shield' },
  { id: 'hurt', label: 'Hurt' },
  { id: 'death', label: 'Death' },
  { id: 'victory', label: 'Victory' },
];

const DIFFICULTY_TEXT: Record<CharacterDifficulty, string> = {
  Easy: 'text-emerald-300',
  Medium: 'text-amber-300',
  Hard: 'text-rose-300',
};

const CATEGORY_COLORS: Record<CombatCategory, string> = {
  Fighter: 'text-amber-300',
  Tank: 'text-sky-300',
  Assassin: 'text-rose-300',
  Sniper: 'text-purple-300',
  Support: 'text-emerald-300',
  Trapper: 'text-orange-300',
  Skirmisher: 'text-cyan-300',
};

function WeaponMiniIcon({ weaponId, className = 'h-3.5 w-3.5' }: { weaponId: WeaponId; className?: string }) {
  switch (weaponId) {
    case 'shotgun':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className}>
          <path d="M3 14h10l3-3h5v3h-4l-2 2H9l-3 3H3v-5z" strokeLinejoin="round" />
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
          <path d="M5 12h15" strokeLinecap="round" />
        </svg>
      );
    case 'bomb':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className}>
          <circle cx="11" cy="14" r="6" />
          <path d="M14 9l2-3M16 4l2 1" strokeLinecap="round" />
        </svg>
      );
  }
}

export const CharacterSelect: React.FC<CharacterSelectProps> = ({
  selectedId,
  onSelect,
  onPlay,
  onBack,
  onInspectMap,
}) => {
  const [query, setQuery] = useState('');
  const [weaponFilter, setWeaponFilter] = useState<'all' | WeaponId>('all');
  const [categoryFilter, setCategoryFilter] = useState<CombatCategory | 'All'>('All');
  const [progression, setProgression] = useState<ProgressionState>(() => loadProgression());
  const [showInspectorModal, setShowInspectorModal] = useState(false);
  const [inspectPose, setInspectPose] = useState<CharacterPose>('idle');
  const [inspectSpriteMode, setInspectSpriteMode] = useState(false);
  const [selectionNotice, setSelectionNotice] = useState<string | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const registryIssues = useMemo(() => validateCharacterRegistry(CHARACTERS), []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && showInspectorModal) {
        setShowInspectorModal(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, [showInspectorModal]);

  const updateProgression = (next: ProgressionState) => {
    setProgression(next);
    saveProgression(next);
  };

  const toggleArcadeUnlockAll = () => {
    updateProgression({
      ...progression,
      arcadeUnlockAll: !progression.arcadeUnlockAll,
    });
  };

  const unlockCharacterTrial = (char: CharacterDef) => {
    if (progression.unlockedIds.includes(char.id)) return;
    updateProgression({
      ...progression,
      unlockedIds: [...progression.unlockedIds, char.id],
    });
    triggerSelectionNotice(`${char.name} unlocked and ready`);
  };

  const triggerSelectionNotice = (msg: string) => {
    setSelectionNotice(msg);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setSelectionNotice(null);
      noticeTimerRef.current = null;
    }, 1800);
  };

  const handleSelectCharacter = (char: CharacterDef) => {
    onSelect(char.id);
    setInspectPose('idle');
    setInspectSpriteMode(false);
    triggerSelectionNotice(`Selected ${char.name} (${char.species})`);
  };

  const openInspector = () => {
    setInspectPose('idle');
    setInspectSpriteMode(false);
    setShowInspectorModal(true);
  };

  const filteredCharacters = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CHARACTERS.filter((c) => {
      if (categoryFilter !== 'All' && c.combatCategory !== categoryFilter) return false;
      if (weaponFilter !== 'all' && !c.weapons.includes(weaponFilter)) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.species.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q) ||
        c.combatStyle.toLowerCase().includes(q) ||
        c.activeName.toLowerCase().includes(q) ||
        c.passiveName.toLowerCase().includes(q)
      );
    });
  }, [query, weaponFilter, categoryFilter]);

  const selected: CharacterDef =
    CHARACTERS.find((c) => c.id === selectedId) ?? CHARACTERS[0];
  const selectedUnlocked = isCharacterUnlocked(selected, progression);

  const hpPct = Math.min(100, Math.round((selected.maxHp / 2250) * 100));
  const shieldPct = Math.min(100, Math.round((selected.maxShield / 820) * 100));
  const spdPct = Math.min(100, Math.round((selected.speed / 265) * 100));
  const atkPct = Math.min(100, Math.round((selected.damageMult / 1.18) * 90));
  const defPct = Math.min(100, Math.round((selected.defenseMult / 1.25) * 90));

  return (
    <div className="flex h-full w-full flex-col bg-[#081510] text-slate-100">
      <header className="flex flex-col gap-3 border-b border-white/10 px-5 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-slate-900 px-3.5 py-2 text-sm font-semibold text-slate-200 hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </button>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display text-xl font-extrabold text-white">Character Roster</h1>
                {registryIssues.length > 0 && (
                  <span className="rounded bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-300">
                    {registryIssues.length} schema warnings
                  </span>
                )}
              </div>
              <div className="text-xs text-slate-400">
                {CHARACTERS.length} Fighters · 3 Weapon Slots · 14 Weapon Variants · Primal Instincts
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={toggleArcadeUnlockAll}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                progression.arcadeUnlockAll
                  ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                  : 'border-amber-400/40 bg-slate-900 text-amber-300'
              }`}
              title="Toggle between Arcade Mode (All Unlocked) and League Progression"
            >
              {progression.arcadeUnlockAll ? (
                <>
                  <Unlock className="h-3.5 w-3.5" />
                  Arcade: All Unlocked
                </>
              ) : (
                <>
                  <Lock className="h-3.5 w-3.5" />
                  League {progression.currentLeague} Mode
                </>
              )}
            </button>

            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search character, species, style..."
                className="w-56 rounded-lg border border-white/10 bg-slate-900 py-1.5 pr-3 pl-9 text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-slate-900 p-1">
              {(['all', 'bow', 'spear', 'shotgun', 'bomb'] as const).map((wf) => (
                <button
                  key={wf}
                  type="button"
                  onClick={() => setWeaponFilter(wf)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold capitalize cursor-pointer whitespace-nowrap shrink-0 ${
                    weaponFilter === wf
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {wf === 'bomb' ? 'Grenade' : wf}
                </button>
              ))}
            </div>

            {onInspectMap && (
              <button
                type="button"
                onClick={onInspectMap}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25 cursor-pointer whitespace-nowrap shrink-0"
              >
                <MapIcon className="h-3.5 w-3.5" />
                Inspect Map
              </button>
            )}

            <button
              type="button"
              onClick={selectedUnlocked ? onPlay : () => unlockCharacterTrial(selected)}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 font-display text-sm font-extrabold text-slate-950 hover:bg-amber-400 cursor-pointer whitespace-nowrap shrink-0"
            >
              {selectedUnlocked ? (
                <>
                  <Play className="h-4 w-4 fill-current" />
                  PLAY AS {selected.name}
                </>
              ) : (
                <>
                  <Unlock className="h-4 w-4" />
                  UNLOCK {selected.name}
                </>
              )}
            </button>
          </div>
        </div>

        {/* Combat Category Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  categoryFilter === cat
                    ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                    : 'border-white/10 bg-slate-900/70 text-slate-400 hover:border-white/25 hover:text-white'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          <div className="font-mono-num text-[11px] font-semibold text-slate-400 whitespace-nowrap">
            Showing {filteredCharacters.length} / {CHARACTERS.length}
          </div>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
        {/* Full Roster Grid */}
        <div className="arena-scroll overflow-y-auto p-5 lg:col-span-7 xl:col-span-8">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
            {filteredCharacters.map((char) => {
              const isSelected = char.id === selectedId;
              const unlocked = isCharacterUnlocked(char, progression);
              return (
                <button
                  key={char.id}
                  type="button"
                  onClick={() => handleSelectCharacter(char)}
                  className={`group relative flex flex-col items-center rounded-xl border p-3 text-center transition-all duration-150 cursor-pointer ${
                    isSelected
                      ? 'border-amber-400 bg-slate-800/95 shadow-lg shadow-amber-500/15 ring-1 ring-amber-400/40'
                      : unlocked
                        ? 'border-white/10 bg-slate-900/70 hover:border-white/25 hover:bg-slate-800/70'
                        : 'border-white/5 bg-slate-950/75 opacity-80 hover:border-white/20'
                  }`}
                >
                  <div className="mb-1 flex w-full items-center justify-between text-[10px] font-bold">
                    <span className={CATEGORY_COLORS[char.combatCategory]}>
                      {char.combatCategory}
                    </span>
                    <span className="font-mono-num inline-flex items-center gap-1 text-slate-400">
                      {!unlocked && <Lock className="h-2.5 w-2.5 text-amber-400" />}
                      L{char.unlockLeague}
                    </span>
                  </div>
                  <div className="mb-2 flex items-center justify-center rounded-lg bg-[#0B1F17] p-1.5">
                    <CharacterPortrait character={char} size={60} />
                  </div>
                  <div className="font-display text-sm font-extrabold text-white">
                    {char.name}
                  </div>
                  <div className="w-full truncate text-[11px] font-medium text-slate-400">
                    {char.species}
                  </div>
                  <div className="mt-1.5 flex items-center justify-center gap-1.5 text-amber-400/90">
                    {char.weapons.map((w, idx) => (
                      <span
                        key={`${char.id}_w_${idx}`}
                        title={`${WEAPONS[w].displayName} (${getVariantLabel(char.weaponVariants[idx], w)})`}
                        className="rounded border border-white/10 bg-slate-950/80 p-1"
                      >
                        <WeaponMiniIcon weaponId={w} className="h-3 w-3" />
                      </span>
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
          {filteredCharacters.length === 0 && (
            <div className="py-16 text-center text-sm text-slate-400">
              No fighters matched your filter.
            </div>
          )}
        </div>

        {/* Detailed Side Preview */}
        <aside className="arena-scroll flex flex-col justify-between overflow-y-auto border-t border-white/10 bg-slate-900/90 p-5 lg:col-span-5 lg:border-t-0 lg:border-l xl:col-span-4">
          <div className="space-y-4">
            {/* Selection Confirmation Toast */}
            {selectionNotice && (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-400/35 bg-emerald-950/50 px-3 py-1.5 text-xs font-semibold text-emerald-200 transition-opacity duration-200">
                <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <span className="truncate">{selectionNotice}</span>
              </div>
            )}

            <div className="flex items-start gap-4">
              <button
                type="button"
                onClick={openInspector}
                title="Open full character & animation inspector"
                className="group relative shrink-0 rounded-xl border border-white/10 bg-[#0B1F17] p-2 transition-colors hover:border-amber-400/50 cursor-pointer"
              >
                <CharacterPortrait character={selected} size={88} animate />
                <span className="mt-1 flex items-center justify-center gap-1 text-[10px] font-bold text-amber-300/80 group-hover:text-amber-300">
                  <Eye className="h-3 w-3" />
                  Inspect
                </span>
              </button>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] font-bold">
                  <span className={CATEGORY_COLORS[selected.combatCategory]}>
                    {selected.combatCategory}
                  </span>
                  <span className="text-slate-600">·</span>
                  <span className={DIFFICULTY_TEXT[selected.difficulty]}>
                    {selected.difficulty}
                  </span>
                  <span className="text-slate-600">·</span>
                  <span className="font-mono-num text-amber-300">
                    League {selected.unlockLeague}
                  </span>
                  <span className="text-slate-600">·</span>
                  <span className={selectedUnlocked ? 'text-emerald-400' : 'text-slate-400'}>
                    {selectedUnlocked ? 'Unlocked' : 'Locked'}
                  </span>
                </div>
                <h2 className="mt-1 truncate font-display text-2xl font-extrabold text-white">
                  {selected.name}
                </h2>
                <div className="text-xs font-semibold text-emerald-400">
                  {selected.species} · {selected.combatStyle}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400">{selected.title}</div>
              </div>
            </div>

            {/* 5 Core Combat Stat Bars */}
            <div className="space-y-2 border-t border-white/10 pt-3.5">
              <div>
                <div className="mb-0.5 flex justify-between text-xs">
                  <span className="text-slate-400">Health</span>
                  <span className="font-mono-num font-bold text-white">{selected.maxHp} HP</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div className="h-full bg-emerald-500 transition-all duration-200" style={{ width: `${hpPct}%` }} />
                </div>
              </div>

              <div>
                <div className="mb-0.5 flex justify-between text-xs">
                  <span className="text-slate-400">Shield Capacity</span>
                  <span className="font-mono-num font-bold text-sky-300">{selected.maxShield} SHD</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div className="h-full bg-sky-500 transition-all duration-200" style={{ width: `${shieldPct}%` }} />
                </div>
              </div>

              <div>
                <div className="mb-0.5 flex justify-between text-xs">
                  <span className="text-slate-400">Movement Speed</span>
                  <span className="font-mono-num font-bold text-white">{selected.speed}</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div className="h-full bg-cyan-400 transition-all duration-200" style={{ width: `${spdPct}%` }} />
                </div>
              </div>

              <div>
                <div className="mb-0.5 flex justify-between text-xs">
                  <span className="text-slate-400">Attack Power</span>
                  <span className="font-mono-num font-bold text-amber-300">
                    {Math.round(selected.damageMult * 100)}%
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div className="h-full bg-amber-500 transition-all duration-200" style={{ width: `${atkPct}%` }} />
                </div>
              </div>

              <div>
                <div className="mb-0.5 flex justify-between text-xs">
                  <span className="text-slate-400">Defense Rating</span>
                  <span className="font-mono-num font-bold text-indigo-300">
                    {Math.round(selected.defenseMult * 100)}%
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div className="h-full bg-indigo-400 transition-all duration-200" style={{ width: `${defPct}%` }} />
                </div>
              </div>
            </div>

            {/* 3-Slot Weapons with Damage, Range, Cooldown & Description */}
            <div className="space-y-2.5 border-t border-white/10 pt-3.5 text-sm">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400">
                  <Swords className="h-3.5 w-3.5 text-amber-400" />
                  3-Slot Weapons & Variants
                </span>
                <button
                  type="button"
                  onClick={openInspector}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-400 hover:text-amber-300 cursor-pointer whitespace-nowrap"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Full Inspection
                </button>
              </div>

              <div className="space-y-2 text-xs">
                {selected.weapons.map((w, idx) => {
                  const variant = selected.weaponVariants[idx];
                  const resolved = getCharacterWeaponStats(selected, w, variant);
                  return (
                    <button
                      key={`${w}_${idx}`}
                      type="button"
                      onClick={openInspector}
                      className="flex w-full flex-col gap-1 rounded-lg border border-white/10 bg-slate-950/75 px-3 py-2 text-left transition-colors hover:border-amber-400/50 cursor-pointer"
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <WeaponMiniIcon weaponId={w} className="h-4 w-4 shrink-0 text-amber-400" />
                          <span className="truncate font-bold text-white">
                            Slot {idx + 1}: {WEAPONS[w].displayName}
                          </span>
                          <span className="truncate text-[11px] font-semibold text-amber-300">
                            ({getVariantLabel(variant, w)})
                          </span>
                        </div>
                      </div>
                      <p className="line-clamp-2 text-[11px] leading-snug text-slate-300">
                        {getVariantDescription(variant, w)}
                      </p>
                      <div className="font-mono-num flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-semibold text-slate-400">
                        <span className="text-amber-300">{Math.round(resolved.damage)} DMG</span>
                        <span>{Math.round(resolved.range)}m Range</span>
                        <span>{resolved.cooldown.toFixed(2)}s CD</span>
                        <span>{resolved.clipSize} Ammo</span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {selected.id === 'faye' && (
                <div className="rounded-lg border border-cyan-400/35 bg-cyan-950/40 px-3 py-1.5 text-[11px] text-cyan-200">
                  <strong>Special 4-Weapon Access:</strong> Ink Splash unlocks temporary Slot 4 Shotgun (Burst) for 8.5s.
                </div>
              )}

              <div className="border-t border-white/10 pt-2.5">
                <div className="text-xs font-semibold text-slate-400">Passive</div>
                <div className="font-bold text-emerald-400">{selected.passiveName}</div>
                <div className="mt-0.5 text-xs text-slate-300">{selected.passiveDesc}</div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-400">Active Ability (Q)</span>
                  <span className="font-mono-num text-xs text-amber-400">
                    {selected.abilityCooldown.toFixed(1)}s CD
                  </span>
                </div>
                <div className="font-bold text-amber-400">{selected.activeName}</div>
                <div className="mt-0.5 text-xs text-slate-300">{selected.activeDesc}</div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-400">Primal Instinct</span>
                  <span className="text-[11px] font-bold text-purple-300">
                    {selected.primalEnabled ? 'Active in Arena' : 'Inactive'}
                  </span>
                </div>
                <div className="font-bold text-purple-300">{selected.primalName}</div>
                <div className="mt-0.5 text-xs text-slate-300">{selected.primalDesc}</div>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={selectedUnlocked ? onPlay : () => unlockCharacterTrial(selected)}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 py-3.5 font-display text-base font-extrabold text-slate-950 transition-colors hover:bg-amber-400 cursor-pointer"
          >
            {selectedUnlocked ? (
              <>
                <Play className="h-4 w-4 fill-current" />
                ENTER ARENA WITH {selected.name}
              </>
            ) : (
              <>
                <Unlock className="h-4 w-4" />
                UNLOCK {selected.name} (LEAGUE {selected.unlockLeague})
              </>
            )}
          </button>
        </aside>
      </div>

      {/* Dedicated Character Inspection Screen (smooth opacity + transform transition) */}
      <div
        aria-hidden={!showInspectorModal}
        className={`fixed inset-0 z-50 flex items-center justify-center p-4 transition-all duration-200 ${
          showInspectorModal
            ? 'pointer-events-auto bg-black/75 opacity-100 backdrop-blur-sm'
            : 'pointer-events-none bg-black/0 opacity-0'
        }`}
        onClick={() => setShowInspectorModal(false)}
      >
        <div
          className={`w-full max-w-3xl rounded-2xl border border-white/15 bg-slate-900 p-6 shadow-2xl transition-all duration-200 ${
            showInspectorModal ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-3 scale-95 opacity-0'
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
            <div>
              <div className="flex flex-wrap items-center gap-x-2 text-xs font-bold">
                <span className={CATEGORY_COLORS[selected.combatCategory]}>
                  {selected.combatCategory}
                </span>
                <span className="text-slate-600">·</span>
                <span className={DIFFICULTY_TEXT[selected.difficulty]}>
                  {selected.difficulty}
                </span>
                <span className="text-slate-600">·</span>
                <span className="font-mono-num text-amber-300">League {selected.unlockLeague}</span>
                <span className="text-slate-600">·</span>
                <span className={selectedUnlocked ? 'text-emerald-400' : 'text-slate-400'}>
                  {selectedUnlocked ? 'Unlocked' : 'Locked'}
                </span>
              </div>
              <h3 className="mt-1 font-display text-2xl font-extrabold text-white">
                {selected.name} — {selected.title}
              </h3>
              <div className="text-xs font-semibold text-emerald-400">
                {selected.species} · {selected.combatStyle}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowInspectorModal(false)}
              className="rounded-lg border border-white/10 bg-slate-800 p-1.5 text-slate-300 hover:text-white cursor-pointer"
              aria-label="Close character inspector"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="arena-scroll mt-4 max-h-[70vh] space-y-5 overflow-y-auto pr-1">
            {/* Live Animation Showcase + Core Stats */}
            <div className="grid gap-4 md:grid-cols-12">
              <div className="flex flex-col items-center justify-between rounded-xl border border-white/10 bg-[#0B1F17] p-4 md:col-span-5">
                <div className="mb-2 flex items-center gap-1 rounded-lg border border-white/10 bg-slate-900 p-0.5 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setInspectSpriteMode(false)}
                    className={`rounded-md px-2.5 py-1 transition-colors cursor-pointer whitespace-nowrap ${
                      !inspectSpriteMode
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Portrait Art
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspectSpriteMode(true)}
                    className={`rounded-md px-2.5 py-1 transition-colors cursor-pointer whitespace-nowrap ${
                      inspectSpriteMode
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Arena Sprite
                  </button>
                </div>

                <CharacterPortrait
                  character={selected}
                  size={132}
                  animate={showInspectorModal}
                  pose={inspectPose}
                  forceCanvasSprite={inspectSpriteMode}
                />

                <div className="mt-3 w-full">
                  <div className="mb-1.5 text-center text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Arena Pose Preview: <span className="text-amber-300">{inspectPose}</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {POSE_OPTIONS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setInspectPose(p.id);
                          setInspectSpriteMode(true);
                        }}
                        className={`rounded-md border px-1.5 py-1 text-[10px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                          inspectSpriteMode && inspectPose === p.id
                            ? 'border-amber-400 bg-amber-500 text-slate-950'
                            : 'border-white/10 bg-slate-900/80 text-slate-300 hover:border-white/25 hover:text-white'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-xl border border-white/10 bg-slate-950/75 p-4 md:col-span-7">
                <div className="text-xs font-bold uppercase tracking-wider text-amber-400">
                  Combat Attributes
                </div>
                <div className="mt-3 space-y-2.5">
                  <div>
                    <div className="mb-0.5 flex justify-between text-xs">
                      <span className="text-slate-400">Health</span>
                      <span className="font-mono-num font-bold text-white">{selected.maxHp} HP</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                      <div className="h-full bg-emerald-500" style={{ width: `${hpPct}%` }} />
                    </div>
                  </div>
                  <div>
                    <div className="mb-0.5 flex justify-between text-xs">
                      <span className="text-slate-400">Shield Capacity</span>
                      <span className="font-mono-num font-bold text-sky-300">{selected.maxShield} SHD</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                      <div className="h-full bg-sky-500" style={{ width: `${shieldPct}%` }} />
                    </div>
                  </div>
                  <div>
                    <div className="mb-0.5 flex justify-between text-xs">
                      <span className="text-slate-400">Movement Speed</span>
                      <span className="font-mono-num font-bold text-white">{selected.speed}</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                      <div className="h-full bg-cyan-400" style={{ width: `${spdPct}%` }} />
                    </div>
                  </div>
                  <div>
                    <div className="mb-0.5 flex justify-between text-xs">
                      <span className="text-slate-400">Attack Power</span>
                      <span className="font-mono-num font-bold text-amber-300">
                        {Math.round(selected.damageMult * 100)}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                      <div className="h-full bg-amber-500" style={{ width: `${atkPct}%` }} />
                    </div>
                  </div>
                  <div>
                    <div className="mb-0.5 flex justify-between text-xs">
                      <span className="text-slate-400">Defense Rating</span>
                      <span className="font-mono-num font-bold text-indigo-300">
                        {Math.round(selected.defenseMult * 100)}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                      <div className="h-full bg-indigo-400" style={{ width: `${defPct}%` }} />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Weapon Slots */}
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wide text-amber-400">
                Equipped 3-Slot Weapons
              </div>
              {selected.weapons.map((w, idx) => {
                const variant = selected.weaponVariants[idx];
                const stats = getCharacterWeaponStats(selected, w, variant);
                return (
                  <div
                    key={`modal_${w}_${idx}`}
                    className="rounded-xl border border-white/10 bg-slate-950/80 p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-sm font-bold text-white">
                        <WeaponMiniIcon weaponId={w} className="h-4 w-4 text-amber-400" />
                        <span>
                          Slot {idx + 1}: {WEAPONS[w].displayName} —{' '}
                          <span className="text-amber-300">{getVariantLabel(variant, w)}</span>
                        </span>
                      </div>
                      <div className="font-mono-num flex flex-wrap items-center gap-x-3 text-xs font-semibold text-slate-300">
                        <span className="text-amber-300">{Math.round(stats.damage)} DMG</span>
                        <span>{Math.round(stats.range)}m Range</span>
                        <span>{stats.cooldown.toFixed(2)}s CD</span>
                        <span>{stats.clipSize} Clip</span>
                        <span>{stats.reloadTime.toFixed(1)}s Reload</span>
                      </div>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-400">{WEAPONS[w].description}</p>
                    <p className="mt-1 text-xs font-medium text-slate-200">
                      {getVariantDescription(variant, w)}
                    </p>
                  </div>
                );
              })}
              {selected.id === 'faye' && (
                <div className="rounded-xl border border-cyan-400/35 bg-cyan-950/40 px-3.5 py-2 text-xs text-cyan-200">
                  <strong>Special 4th Slot:</strong> Activating Ink Splash unlocks a temporary Shotgun (Burst) in Slot 4 for 8.5s.
                </div>
              )}
            </div>

            {/* Abilities */}
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/30 p-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                  <Shield className="h-3.5 w-3.5" />
                  Passive
                </div>
                <div className="mt-1 text-sm font-bold text-white">{selected.passiveName}</div>
                <p className="mt-1 text-xs text-slate-300">{selected.passiveDesc}</p>
              </div>

              <div className="rounded-xl border border-amber-500/30 bg-amber-950/30 p-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                  <Swords className="h-3.5 w-3.5" />
                  Active ({selected.abilityCooldown.toFixed(1)}s)
                </div>
                <div className="mt-1 text-sm font-bold text-white">{selected.activeName}</div>
                <p className="mt-1 text-xs text-slate-300">{selected.activeDesc}</p>
              </div>

              <div className="rounded-xl border border-purple-500/30 bg-purple-950/30 p-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-purple-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  Primal Instinct
                </div>
                <div className="mt-1 text-sm font-bold text-white">{selected.primalName}</div>
                <p className="mt-1 text-xs text-slate-300">{selected.primalDesc}</p>
              </div>
            </div>
          </div>

          <div className="mt-5 flex items-center justify-end gap-3 border-t border-white/10 pt-4">
            <button
              type="button"
              onClick={() => setShowInspectorModal(false)}
              className="rounded-xl border border-white/15 bg-slate-800 px-4 py-2.5 text-xs font-bold text-slate-200 hover:bg-slate-700 cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => {
                setShowInspectorModal(false);
                if (selectedUnlocked) {
                  onPlay();
                } else {
                  unlockCharacterTrial(selected);
                }
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 font-display text-xs font-extrabold text-slate-950 hover:bg-amber-400 cursor-pointer"
            >
              {selectedUnlocked ? (
                <>
                  <Play className="h-3.5 w-3.5 fill-current" />
                  PLAY AS {selected.name}
                </>
              ) : (
                <>
                  <Unlock className="h-3.5 w-3.5" />
                  UNLOCK {selected.name}
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
