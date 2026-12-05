import React from 'react';
import { HelpCircle, Map as MapIcon, Play, Settings, Users } from 'lucide-react';
import { CHARACTERS } from '../game/characters';
import { GameMode, CharacterDef } from '../game/types';
import { WEAPONS } from '../game/weapons';
import { CharacterPortrait } from './CharacterPortrait';

interface MainMenuProps {
  selectedCharacter: CharacterDef;
  gameMode: GameMode;
  onChangeGameMode: (mode: GameMode) => void;
  onPlay: () => void;
  onOpenCharacters: () => void;
  onOpenMapInspector: () => void;
  onOpenSettings: () => void;
  onOpenHowToPlay: () => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  selectedCharacter,
  gameMode,
  onChangeGameMode,
  onPlay,
  onOpenCharacters,
  onOpenMapInspector,
  onOpenSettings,
  onOpenHowToPlay,
}) => {
  const weaponNames = selectedCharacter.weapons.map((w) => WEAPONS[w].name).join(' · ');

  return (
    <div className="relative flex h-full w-full flex-col justify-between overflow-y-auto bg-[#081510] text-slate-100">
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 68% 42%, rgba(22, 101, 52, 0.34), transparent 55%), radial-gradient(circle at 18% 82%, rgba(217, 119, 6, 0.16), transparent 48%)',
        }}
      />

      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between gap-8 border-b border-white/10 px-6 py-5">
        <div className="font-display text-xl font-extrabold tracking-tight text-white whitespace-nowrap shrink-0">
          WILD ARENA
        </div>
        <nav className="flex items-center gap-6 text-sm font-medium text-slate-300">
          <button
            type="button"
            onClick={onOpenCharacters}
            className="hover:text-amber-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Fighters ({CHARACTERS.length})
          </button>
          <button
            type="button"
            onClick={onOpenMapInspector}
            className="hover:text-emerald-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Inspect Map
          </button>
          <button
            type="button"
            onClick={onOpenHowToPlay}
            className="hover:text-amber-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            How to Play
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="hover:text-amber-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Settings
          </button>
        </nav>
        <button
          type="button"
          onClick={onPlay}
          className="rounded-lg bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400 cursor-pointer whitespace-nowrap shrink-0"
        >
          Play Match
        </button>
      </header>

      <main className="relative z-10 mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 items-center gap-12 px-6 py-10 lg:grid-cols-12">
        <div className="flex flex-col items-start gap-6 lg:col-span-7">
          <div className="text-sm font-semibold text-emerald-400">
            5-Biome Interconnected Arena · {CHARACTERS.length} Max-Level Fighters
          </div>

          <h1
            className="font-display text-5xl font-extrabold tracking-tight text-white sm:text-6xl"
            style={{ textWrap: 'balance' }}
          >
            WILD ARENA
          </h1>

          <p className="max-w-xl text-base leading-relaxed text-slate-300">
            Battle or explore across one seamless world spanning Emerald Forest canopy concealment,
            Arctic frozen lakes with slippery ice & central Igloo, Sunlit Savannah waterfall, Grand
            Museum exhibition halls, and the Twin-Island Village.
          </p>

          <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/15 bg-slate-900/90 p-1 sm:inline-flex">
            <button
              type="button"
              onClick={() => onChangeGameMode('battle_royale')}
              className={`rounded-lg px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                gameMode === 'battle_royale'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Solo Royale (20)
            </button>
            <button
              type="button"
              onClick={() => onChangeGameMode('team_2')}
              className={`rounded-lg px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                gameMode === 'team_2'
                  ? 'bg-sky-400 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              2 Teams (6v6)
            </button>
            <button
              type="button"
              onClick={() => onChangeGameMode('team_3')}
              className={`rounded-lg px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                gameMode === 'team_3'
                  ? 'bg-rose-400 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              3 Teams (5v5v5)
            </button>
            <button
              type="button"
              onClick={() => onChangeGameMode('biome_explorer')}
              className={`rounded-lg px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                gameMode === 'biome_explorer'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              5-Biome Explorer
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={onPlay}
              className="inline-flex items-center gap-2.5 rounded-xl bg-amber-500 px-8 py-4 font-display text-lg font-extrabold text-slate-950 shadow-lg shadow-amber-500/20 transition-transform hover:scale-[1.02] hover:bg-amber-400 active:scale-[0.98] cursor-pointer whitespace-nowrap shrink-0"
            >
              <Play className="h-5 w-5 fill-current" />
              {gameMode === 'biome_explorer'
                ? 'EXPLORE ARENA'
                : gameMode === 'team_2' || gameMode === 'team_3'
                  ? 'PLAY TEAMS'
                  : 'PLAY'}
            </button>

            <button
              type="button"
              onClick={onOpenCharacters}
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-slate-900/80 px-6 py-4 text-sm font-bold text-white transition-colors hover:border-amber-400/50 hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Users className="h-4 w-4 text-amber-400" />
              CHARACTER SELECT
            </button>

            <button
              type="button"
              onClick={onOpenMapInspector}
              className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/35 bg-emerald-950/60 px-6 py-4 text-sm font-bold text-emerald-200 transition-colors hover:border-emerald-400/70 hover:bg-emerald-900/70 cursor-pointer whitespace-nowrap shrink-0"
            >
              <MapIcon className="h-4 w-4 text-emerald-400" />
              INSPECT MAP
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-slate-900/60 px-5 py-4 text-sm font-semibold text-slate-200 transition-colors hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Settings className="h-4 w-4 text-slate-400" />
              SETTINGS
            </button>

            <button
              type="button"
              onClick={onOpenHowToPlay}
              className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-slate-900/60 px-5 py-4 text-sm font-semibold text-slate-200 transition-colors hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
            >
              <HelpCircle className="h-4 w-4 text-slate-400" />
              HOW TO PLAY
            </button>
          </div>

          <div className="mt-4 grid w-full max-w-xl grid-cols-3 gap-6 border-t border-white/10 pt-6">
            <div>
              <div className="font-mono-num text-2xl font-bold text-white">5 Biomes</div>
              <div className="text-xs text-slate-400">Seamless 4800px Arena</div>
            </div>
            <div>
              <div className="font-mono-num text-2xl font-bold text-white">{CHARACTERS.length}</div>
              <div className="text-xs text-slate-400">Playable Fighters</div>
            </div>
            <div>
              <div className="font-mono-num text-2xl font-bold text-emerald-400">12 Guards</div>
              <div className="text-xs text-slate-400">Biome Patrols &amp; Drops</div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="rounded-2xl border border-white/10 bg-slate-900/85 p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div>
                <div className="text-xs font-medium text-slate-400">
                  {selectedCharacter.species} · {selectedCharacter.title}
                </div>
                <h2 className="font-display text-2xl font-extrabold text-white">
                  {selectedCharacter.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={onOpenCharacters}
                className="text-xs font-semibold text-amber-400 hover:text-amber-300 cursor-pointer whitespace-nowrap shrink-0"
              >
                Change Fighter
              </button>
            </div>

            <div className="my-5 flex items-center justify-center rounded-xl bg-[#0B1F17] py-5 border border-white/5">
              <CharacterPortrait character={selectedCharacter} size={140} animate />
            </div>

            <div className="space-y-3 border-t border-white/10 pt-4 text-sm">
              <div className="flex items-baseline justify-between gap-4">
                <span className="text-slate-400">Weapons</span>
                <span className="font-semibold text-white text-right">{weaponNames}</span>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <span className="text-slate-400">Passive</span>
                <span className="font-semibold text-emerald-400 text-right">
                  {selectedCharacter.passiveName}
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <span className="text-slate-400">Active (Q)</span>
                <span className="font-semibold text-amber-400 text-right">
                  {selectedCharacter.activeName}
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <span className="text-slate-400">Primal Instinct</span>
                <span className="font-semibold text-purple-300 text-right">
                  {selectedCharacter.primalName}
                </span>
              </div>
            </div>
          </div>
        </div>
      </main>

      <footer className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between border-t border-white/10 px-6 py-4 text-xs text-slate-500">
        <span>Offline-ready HTML5 Canvas Arena · All {CHARACTERS.length} Fighters Unlocked</span>
        <span>WASD Move · 1-4 Weapons · Click Attack · Q Ability · R Reload · E Interact</span>
      </footer>
    </div>
  );
};
