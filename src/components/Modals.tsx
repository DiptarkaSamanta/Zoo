import React, { useEffect, useState } from 'react';
import { Keyboard, Maximize2, Minimize2, RotateCcw, Trophy, Volume2, X } from 'lucide-react';
import { CHARACTER_MAP } from '../game/characters';
import { DEFAULT_KEYBINDS, formatKeyLabel } from '../game/config';
import { GameSettings, GraphicsQuality, KeyBindings, MatchResult } from '../game/types';
import { CharacterPortrait } from './CharacterPortrait';

/* ---------------- PAUSE MODAL ---------------- */
interface PauseModalProps {
  onResume: () => void;
  onRestart: () => void;
  onMainMenu: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  onResume,
  onRestart,
  onMainMenu,
}) => (
  <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
    <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-slate-900 p-6 shadow-2xl">
      <h2 className="font-display text-2xl font-extrabold text-white">Game Paused</h2>
      <p className="mt-1 text-xs text-slate-400">Match simulation is frozen while paused.</p>

      <div className="mt-6 flex flex-col gap-3">
        <button
          type="button"
          onClick={onResume}
          className="w-full rounded-xl bg-amber-500 py-3 font-display text-sm font-extrabold text-slate-950 hover:bg-amber-400 cursor-pointer"
        >
          Resume Match
        </button>
        <button
          type="button"
          onClick={onRestart}
          className="w-full rounded-xl border border-white/15 bg-slate-800 py-3 text-sm font-bold text-white hover:bg-slate-700 cursor-pointer"
        >
          Restart Match
        </button>
        <button
          type="button"
          onClick={onMainMenu}
          className="w-full rounded-xl border border-white/10 bg-slate-950 py-3 text-sm font-semibold text-slate-300 hover:bg-slate-800 cursor-pointer"
        >
          Main Menu
        </button>
      </div>
    </div>
  </div>
);

/* ---------------- END MATCH MODAL (VICTORY / DEFEAT) ---------------- */
interface EndScreenModalProps {
  result: MatchResult;
  onRestart: () => void;
  onMainMenu: () => void;
}

export const EndScreenModal: React.FC<EndScreenModalProps> = ({
  result,
  onRestart,
  onMainMenu,
}) => {
  const char = CHARACTER_MAP[result.characterId];
  const mins = Math.floor(result.duration / 60);
  const secs = Math.floor(result.duration % 60);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-white/15 bg-slate-900 p-7 text-center shadow-2xl">
        <div
          className={`mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl ${
            result.victory ? 'bg-amber-500/20 text-amber-400' : 'bg-rose-500/20 text-rose-400'
          }`}
        >
          <Trophy className="h-7 w-7" />
        </div>

        <h2 className="font-display text-3xl font-extrabold text-white">
          {result.victory ? 'VICTORY ROYALE!' : 'ELIMINATED'}
        </h2>
        <p className="mt-1 text-sm text-slate-300">
          {result.victory
            ? `${char.name} (${char.species}) is the last fighter standing!`
            : result.eliminatedBy
              ? `Finished #${result.placement} · Eliminated by ${result.eliminatedBy}`
              : `Finished #${result.placement}`}
        </p>

        <div className="my-5 flex justify-center">
          <div className="rounded-xl border border-white/10 bg-[#0B1F17] p-3">
            <CharacterPortrait
              character={char}
              size={96}
              animate
              pose={result.victory ? 'victory' : 'death'}
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 rounded-xl border border-white/10 bg-slate-950/70 p-4 text-center">
          <div>
            <div className="font-mono-num text-xl font-extrabold text-white">
              #{result.placement}
            </div>
            <div className="text-[11px] text-slate-400">Placement</div>
          </div>
          <div>
            <div className="font-mono-num text-xl font-extrabold text-amber-400">
              {result.kills}
            </div>
            <div className="text-[11px] text-slate-400">Eliminations</div>
          </div>
          <div>
            <div className="font-mono-num text-xl font-extrabold text-emerald-400">
              {mins}:{secs.toString().padStart(2, '0')}
            </div>
            <div className="text-[11px] text-slate-400">Duration</div>
          </div>
        </div>

        <div className="mt-6 flex gap-3">
          <button
            type="button"
            onClick={onRestart}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-amber-500 py-3 font-display text-sm font-extrabold text-slate-950 hover:bg-amber-400 cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            {result.victory ? 'Play Again' : 'Restart'}
          </button>
          <button
            type="button"
            onClick={onMainMenu}
            className="flex-1 rounded-xl border border-white/15 bg-slate-800 py-3 text-sm font-bold text-white hover:bg-slate-700 cursor-pointer"
          >
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
};

/* ---------------- SETTINGS MODAL ---------------- */
interface SettingsModalProps {
  settings: GameSettings;
  onUpdate: (next: GameSettings) => void;
  onClose: () => void;
}

const KEYBIND_LABELS: Array<{ key: keyof KeyBindings; label: string }> = [
  { key: 'up', label: 'Move Up' },
  { key: 'down', label: 'Move Down' },
  { key: 'left', label: 'Move Left' },
  { key: 'right', label: 'Move Right' },
  { key: 'slot1', label: 'Weapon Slot 1' },
  { key: 'slot2', label: 'Weapon Slot 2' },
  { key: 'slot3', label: 'Weapon Slot 3' },
  { key: 'ability', label: 'Special Ability' },
  { key: 'reload', label: 'Reload Weapon' },
  { key: 'interact', label: 'Interact / Vault' },
  { key: 'zoomIn', label: 'Zoom In' },
  { key: 'zoomOut', label: 'Zoom Out' },
  { key: 'toggleTilt', label: 'Camera Angle' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onUpdate,
  onClose,
}) => {
  const [listeningKey, setListeningKey] = useState<keyof KeyBindings | null>(null);

  useEffect(() => {
    if (!listeningKey) return;
    const handleKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const raw = e.key.toLowerCase();
      if (raw === 'escape') {
        setListeningKey(null);
        return;
      }
      onUpdate({
        ...settings,
        keybinds: {
          ...settings.keybinds,
          [listeningKey]: raw,
        },
      });
      setListeningKey(null);
    };
    window.addEventListener('keydown', handleKey, { capture: true });
    return () => window.removeEventListener('keydown', handleKey, { capture: true });
  }, [listeningKey, onUpdate, settings]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
      onUpdate({ ...settings, fullscreen: true });
    } else {
      document.exitFullscreen?.().catch(() => {});
      onUpdate({ ...settings, fullscreen: false });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="arena-scroll max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-white/15 bg-slate-900 p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="flex items-center gap-2">
            <Volume2 className="h-5 w-5 text-amber-400" />
            <h2 className="font-display text-xl font-extrabold text-white">Settings & Controls</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
            aria-label="Close settings"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-5 text-sm">
          <div>
            <div className="mb-1.5 flex justify-between">
              <span className="text-slate-300">Master Volume</span>
              <span className="font-mono-num text-amber-400">
                {Math.round(settings.masterVolume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.masterVolume}
              onChange={(e) =>
                onUpdate({ ...settings, masterVolume: parseFloat(e.target.value) })
              }
              className="w-full accent-amber-500 cursor-pointer"
            />
          </div>

          <div>
            <div className="mb-1.5 flex justify-between">
              <span className="text-slate-300">Music Volume</span>
              <span className="font-mono-num text-amber-400">
                {Math.round(settings.musicVolume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.musicVolume}
              onChange={(e) =>
                onUpdate({ ...settings, musicVolume: parseFloat(e.target.value) })
              }
              className="w-full accent-amber-500 cursor-pointer"
            />
          </div>

          <div>
            <div className="mb-1.5 flex justify-between">
              <span className="text-slate-300">Sound Effects Volume</span>
              <span className="font-mono-num text-amber-400">
                {Math.round(settings.sfxVolume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.sfxVolume}
              onChange={(e) =>
                onUpdate({ ...settings, sfxVolume: parseFloat(e.target.value) })
              }
              className="w-full accent-amber-500 cursor-pointer"
            />
          </div>

          <div>
            <div className="mb-1.5 flex justify-between">
              <span className="text-slate-300">Camera Sensitivity</span>
              <span className="font-mono-num text-amber-400">
                {settings.cameraSensitivity.toFixed(1)}x
              </span>
            </div>
            <input
              type="range"
              min={0.4}
              max={1.8}
              step={0.1}
              value={settings.cameraSensitivity}
              onChange={(e) =>
                onUpdate({ ...settings, cameraSensitivity: parseFloat(e.target.value) })
              }
              className="w-full accent-amber-500 cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between">
            <span className="text-slate-300">Graphics Quality</span>
            <div className="flex gap-1 rounded-lg bg-slate-950 p-1">
              {(['low', 'medium', 'high'] as GraphicsQuality[]).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => onUpdate({ ...settings, graphicsQuality: q })}
                  className={`rounded-md px-3 py-1 text-xs font-bold capitalize cursor-pointer ${
                    settings.graphicsQuality === q
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          {/* Configurable Keybindings */}
          <div className="border-t border-white/10 pt-4">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Keyboard className="h-4 w-4 text-amber-400" />
                <span className="font-bold text-white">Control Mapping</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setListeningKey(null);
                  onUpdate({ ...settings, keybinds: { ...DEFAULT_KEYBINDS } });
                }}
                className="text-xs font-semibold text-slate-400 hover:text-amber-300 cursor-pointer"
              >
                Reset Defaults
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {KEYBIND_LABELS.map((item) => {
                const active = listeningKey === item.key;
                return (
                  <div
                    key={item.key}
                    className="flex items-center justify-between rounded-lg border border-white/10 bg-slate-950/70 px-3 py-2"
                  >
                    <span className="text-xs text-slate-300">{item.label}</span>
                    <button
                      type="button"
                      onClick={() => setListeningKey(active ? null : item.key)}
                      className={`min-w-[68px] rounded-md px-2.5 py-1 font-mono-num text-xs font-bold cursor-pointer ${
                        active
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-slate-800 text-amber-300 hover:bg-slate-700'
                      }`}
                    >
                      {active ? 'Press Key' : formatKeyLabel(settings.keybinds[item.key])}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-white/10 pt-4">
            <span className="text-slate-300">Display Mode</span>
            <button
              type="button"
              onClick={toggleFullscreen}
              className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-slate-800 px-4 py-2 text-xs font-bold text-white hover:bg-slate-700 cursor-pointer"
            >
              {document.fullscreenElement ? (
                <>
                  <Minimize2 className="h-3.5 w-3.5" /> Exit Fullscreen
                </>
              ) : (
                <>
                  <Maximize2 className="h-3.5 w-3.5" /> Enter Fullscreen
                </>
              )}
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-6 w-full rounded-xl bg-amber-500 py-3 font-display text-sm font-extrabold text-slate-950 hover:bg-amber-400 cursor-pointer"
        >
          Save & Close
        </button>
      </div>
    </div>
  );
};

/* ---------------- HOW TO PLAY / CONTROL TUTORIAL MODAL ---------------- */
interface HowToPlayModalProps {
  onClose: () => void;
  startPrompt?: boolean;
  onConfirmStart?: () => void;
  keybinds?: KeyBindings;
}

export const HowToPlayModal: React.FC<HowToPlayModalProps> = ({
  onClose,
  startPrompt = false,
  onConfirmStart,
  keybinds = DEFAULT_KEYBINDS,
}) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
    <div className="w-full max-w-xl rounded-2xl border border-white/15 bg-slate-900 p-6 shadow-2xl">
      <div className="flex items-center justify-between border-b border-white/10 pb-4">
        <h2 className="font-display text-xl font-extrabold text-white">
          {startPrompt ? 'Controls & Combat Briefing' : 'How to Play'}
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
          aria-label="Close instructions"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 text-sm">
        <div className="space-y-2.5">
          <h3 className="font-bold text-amber-400">Combat & Controls</h3>
          <div className="flex justify-between border-b border-white/5 pb-1.5">
            <span className="text-slate-400">Move</span>
            <span className="font-mono-num font-bold text-white">
              {formatKeyLabel(keybinds.up)} {formatKeyLabel(keybinds.left)}{' '}
              {formatKeyLabel(keybinds.down)} {formatKeyLabel(keybinds.right)}
            </span>
          </div>
          <div className="flex justify-between border-b border-white/5 pb-1.5">
            <span className="text-slate-400">Attack / Hold Bow</span>
            <span className="font-bold text-white">Left Click (Hold/Release)</span>
          </div>
          <div className="flex justify-between border-b border-white/5 pb-1.5">
            <span className="text-slate-400">Switch Weapon Slots</span>
            <span className="font-mono-num font-bold text-white">
              {formatKeyLabel(keybinds.slot1)}/{formatKeyLabel(keybinds.slot2)}/{formatKeyLabel(keybinds.slot3)} · Wheel
            </span>
          </div>
          <div className="flex justify-between border-b border-white/5 pb-1.5">
            <span className="text-slate-400">Special Ability</span>
            <span className="font-mono-num font-bold text-amber-400">
              {formatKeyLabel(keybinds.ability)} Key
            </span>
          </div>
          <div className="flex justify-between border-b border-white/5 pb-1.5">
            <span className="text-slate-400">Reload / Interact Vault</span>
            <span className="font-mono-num font-bold text-white">
              {formatKeyLabel(keybinds.reload)} / {formatKeyLabel(keybinds.interact)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Pause</span>
            <span className="font-mono-num font-bold text-white">ESC</span>
          </div>
        </div>

        <div className="space-y-2 text-xs leading-relaxed text-slate-300">
          <h3 className="text-sm font-bold text-emerald-400">Biomes, Loot &amp; Combat</h3>
          <p>
            <strong className="text-white">5 Connected Biomes:</strong> Forest (canopy stealth, cave &amp; golden stump), Arctic (slippery ice &amp; Igloo armory), Savannah (river guards &amp; waterfall), Museum (team plaza &amp; Golden Vault), Village (4 enterable houses &amp; twin islands).
          </p>
          <p>
            <strong className="text-white">Pickups &amp; Defense:</strong> Health Boxes, Med Kits, Ammo Crates, Shield Boxes, Barrier Cores, and biome Weapon Drops. Damage hits Barrier &rarr; Shield &rarr; Health.
          </p>
          <p>
            <strong className="text-white">Stealth &amp; Museum Vault:</strong> Bushes &amp; Forest canopies mutually conceal hidden fighters. Press <strong className="text-amber-300">{formatKeyLabel(keybinds.interact)}</strong> or smash the Museum Glass Display to unlock the Golden Weapon.
          </p>
        </div>
      </div>

      <div className="mt-6 flex justify-end gap-3">
        {startPrompt && onConfirmStart ? (
          <button
            type="button"
            onClick={onConfirmStart}
            className="w-full rounded-xl bg-amber-500 py-3 font-display text-sm font-extrabold text-slate-950 hover:bg-amber-400 cursor-pointer"
          >
            Got It — Start Match!
          </button>
        ) : (
          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-xl bg-amber-500 py-3 font-display text-sm font-extrabold text-slate-950 hover:bg-amber-400 cursor-pointer"
          >
            Close
          </button>
        )}
      </div>
    </div>
  </div>
);
