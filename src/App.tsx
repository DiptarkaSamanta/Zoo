import { useCallback, useEffect, useRef, useState } from 'react';
import { CharacterSelect } from './components/CharacterSelect';
import { GameHUD } from './components/GameHUD';
import { MainMenu } from './components/MainMenu';
import { MapInspectorModal } from './components/MapInspectorModal';
import {
  EndScreenModal,
  HowToPlayModal,
  PauseModal,
  SettingsModal,
} from './components/Modals';
import { audio } from './game/audio';
import { CHARACTER_MAP, CHARACTERS } from './game/characters';
import { loadSettings, saveSettings } from './game/config';
import { WildArenaEngine } from './game/engine';
import {
  CharacterId,
  GameMode,
  GameSettings,
  HudSnapshot,
  MatchResult,
  ScreenState,
} from './game/types';

export default function App() {
  const [screen, setScreen] = useState<ScreenState>('MAIN_MENU');
  const [selectedCharId, setSelectedCharId] = useState<CharacterId>('bali');
  const [gameMode, setGameMode] = useState<GameMode>('battle_royale');
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [showSettings, setShowSettings] = useState(false);
  const [showHowToPlay, setShowHowToPlay] = useState(false);
  const [showFirstTutorial, setShowFirstTutorial] = useState(false);
  const [showMapInspector, setShowMapInspector] = useState(false);
  const [tacticalMapOpen, setTacticalMapOpen] = useState(false);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [matchResult, setMatchResult] = useState<MatchResult | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<WildArenaEngine | null>(null);
  const screenRef = useRef<ScreenState>(screen);
  screenRef.current = screen;
  const settingsRef = useRef<GameSettings>(settings);
  settingsRef.current = settings;
  const tacticalMapOpenRef = useRef<boolean>(tacticalMapOpen);
  tacticalMapOpenRef.current = tacticalMapOpen;

  if (!engineRef.current) {
    engineRef.current = new WildArenaEngine(
      settings,
      (nextHud) => setHud(nextHud),
      (result) => {
        setMatchResult(result);
        setScreen(result.victory ? 'VICTORY' : 'DEFEAT');
        audio.setMusicDucked(true);
      }
    );
  }

  useEffect(() => {
    audio.updateSettings(settings);
    audio.startMusic();
    saveSettings(settings);
    engineRef.current?.updateSettings(settings);
  }, [settings]);

  const inMatch =
    screen === 'PLAYING' ||
    screen === 'PAUSED' ||
    screen === 'VICTORY' ||
    screen === 'DEFEAT';

  useEffect(() => {
    if (inMatch && canvasRef.current && engineRef.current) {
      engineRef.current.attachCanvas(canvasRef.current);
    }
  }, [inMatch]);

  const beginMatchNow = useCallback(
    (charId: CharacterId) => {
      const engine = engineRef.current;
      if (!engine) return;
      setMatchResult(null);
      setTacticalMapOpen(false);
      setShowMapInspector(false);
      setScreen('PLAYING');
      audio.playUiClick();
      audio.startMusic();
      requestAnimationFrame(() => {
        if (canvasRef.current) {
          engine.attachCanvas(canvasRef.current);
        }
        engine.startMatch(charId, gameMode);
      });
    },
    [gameMode]
  );

  const handlePlayClick = useCallback(() => {
    audio.playUiClick();
    if (!settings.tutorialSeen) {
      setShowFirstTutorial(true);
      return;
    }
    beginMatchNow(selectedCharId);
  }, [beginMatchNow, selectedCharId, settings.tutorialSeen]);

  const handleConfirmFirstTutorial = useCallback(() => {
    const nextSettings = { ...settings, tutorialSeen: true };
    setSettings(nextSettings);
    setShowFirstTutorial(false);
    beginMatchNow(selectedCharId);
  }, [beginMatchNow, selectedCharId, settings]);

  const handlePause = useCallback(() => {
    if (screenRef.current === 'PLAYING') {
      engineRef.current?.setPaused(true);
      setScreen('PAUSED');
      audio.setMusicDucked(true);
      audio.playUiClick();
    }
  }, []);

  const handleResume = useCallback(() => {
    if (screenRef.current === 'PAUSED') {
      engineRef.current?.setPaused(false);
      setScreen('PLAYING');
      audio.setMusicDucked(false);
      audio.playUiClick();
    }
  }, []);

  const handleRestart = useCallback(() => {
    beginMatchNow(selectedCharId);
  }, [beginMatchNow, selectedCharId]);

  const handleMainMenu = useCallback(() => {
    audio.playUiClick();
    audio.startMusic();
    engineRef.current?.stop();
    setMatchResult(null);
    setTacticalMapOpen(false);
    setScreen('MAIN_MENU');
  }, []);

  useEffect(() => {
    const onResize = () => {
      engineRef.current?.resize(window.innerWidth, window.innerHeight);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine) return;
      const key = e.key.toLowerCase();
      const kb = settingsRef.current.keybinds;

      const targetTag = (e.target as HTMLElement | null)?.tagName;
      const isTyping = targetTag === 'INPUT' || targetTag === 'TEXTAREA';

      if (key === 'escape') {
        if (tacticalMapOpenRef.current) {
          setTacticalMapOpen(false);
          return;
        }
        if (screenRef.current === 'PLAYING') handlePause();
        else if (screenRef.current === 'PAUSED') handleResume();
        return;
      }

      if (screenRef.current !== 'PLAYING' || isTyping) return;

      if (key === 'm') {
        setTacticalMapOpen((prev) => !prev);
        return;
      }

      if (tacticalMapOpenRef.current) return;

      if (key === kb.up || key === 'arrowup') engine.input.up = true;
      if (key === kb.down || key === 'arrowdown') engine.input.down = true;
      if (key === kb.left || key === 'arrowleft') engine.input.left = true;
      if (key === kb.right || key === 'arrowright') engine.input.right = true;
      if (key === kb.slot1) engine.selectPlayerWeapon(0);
      if (key === kb.slot2) engine.selectPlayerWeapon(1);
      if (key === kb.slot3) engine.selectPlayerWeapon(2);
      if (key === '4') engine.selectPlayerWeapon(3);
      if (key === kb.ability) engine.triggerPlayerAbility();
      if (key === kb.zoomOut || key === '-') engine.adjustCameraZoom(-0.15);
      if (key === kb.zoomIn || key === '=' || key === '+') engine.adjustCameraZoom(0.15);
      if (key === kb.toggleTilt) engine.toggleCameraTilt();
      if (key === kb.interact) engine.triggerInteract();
      if (key === kb.reload || key === ' ') {
        e.preventDefault();
        engine.triggerPlayerReload();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine) return;
      const key = e.key.toLowerCase();
      const kb = settingsRef.current.keybinds;
      if (key === kb.up || key === 'arrowup') engine.input.up = false;
      if (key === kb.down || key === 'arrowdown') engine.input.down = false;
      if (key === kb.left || key === 'arrowleft') engine.input.left = false;
      if (key === kb.right || key === 'arrowright') engine.input.right = false;
    };

    const onVisibility = () => {
      if (document.visibilityState === 'hidden' && screenRef.current === 'PLAYING') {
        engineRef.current?.setPaused(true);
        setScreen('PAUSED');
      }
    };

    const onBlur = () => {
      const engine = engineRef.current;
      if (!engine) return;
      engine.input.up = false;
      engine.input.down = false;
      engine.input.left = false;
      engine.input.right = false;
      engine.input.firing = false;
    };

    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [handlePause, handleResume]);

  useEffect(() => {
    return () => {
      engineRef.current?.stop();
      audio.stopMusic();
    };
  }, []);

  const selectedCharacter = CHARACTER_MAP[selectedCharId] ?? CHARACTERS[0];

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#081510]">
      {screen === 'MAIN_MENU' && (
        <MainMenu
          selectedCharacter={selectedCharacter}
          gameMode={gameMode}
          onChangeGameMode={setGameMode}
          onPlay={handlePlayClick}
          onOpenCharacters={() => {
            audio.playUiClick();
            setScreen('CHARACTER_SELECT');
          }}
          onOpenMapInspector={() => {
            audio.playUiClick();
            setShowMapInspector(true);
          }}
          onOpenSettings={() => {
            audio.playUiClick();
            setShowSettings(true);
          }}
          onOpenHowToPlay={() => {
            audio.playUiClick();
            setShowHowToPlay(true);
          }}
        />
      )}

      {screen === 'CHARACTER_SELECT' && (
        <CharacterSelect
          selectedId={selectedCharId}
          onSelect={(id) => {
            audio.playUiClick();
            setSelectedCharId(id);
          }}
          onPlay={handlePlayClick}
          onBack={() => {
            audio.playUiClick();
            setScreen('MAIN_MENU');
          }}
          onInspectMap={() => {
            audio.playUiClick();
            setShowMapInspector(true);
          }}
        />
      )}

      {inMatch && (
        <div className="relative h-full w-full">
          <canvas
            ref={canvasRef}
            className="block h-full w-full cursor-crosshair touch-none"
            onMouseMove={(e) => {
              if (!engineRef.current) return;
              engineRef.current.input.mouseScreenX = e.clientX;
              engineRef.current.input.mouseScreenY = e.clientY;
            }}
            onMouseDown={(e) => {
              if (e.button === 0 && engineRef.current) {
                engineRef.current.input.mouseScreenX = e.clientX;
                engineRef.current.input.mouseScreenY = e.clientY;
                engineRef.current.input.firing = true;
              }
            }}
            onMouseUp={(e) => {
              if (e.button === 0 && engineRef.current) {
                engineRef.current.input.firing = false;
              }
            }}
            onWheel={(e) => {
              if (screenRef.current === 'PLAYING' && engineRef.current) {
                engineRef.current.cyclePlayerWeapon(e.deltaY > 0 ? 1 : -1);
              }
            }}
            onContextMenu={(e) => e.preventDefault()}
          />

          {hud && (screen === 'PLAYING' || screen === 'PAUSED') && (
            <GameHUD
              hud={hud}
              character={selectedCharacter}
              tacticalMapOpen={tacticalMapOpen}
              onToggleTacticalMap={(open) =>
                setTacticalMapOpen((prev) => (open === undefined ? !prev : open))
              }
              onPause={handlePause}
              onAbility={() => engineRef.current?.triggerPlayerAbility()}
              onReload={() => engineRef.current?.triggerPlayerReload()}
              onInteract={() => engineRef.current?.triggerInteract()}
              onSelectWeapon={(idx) => engineRef.current?.selectPlayerWeapon(idx)}
              onZoomDelta={(delta) => engineRef.current?.adjustCameraZoom(delta)}
              onToggleTilt={() => engineRef.current?.toggleCameraTilt()}
              onTouchMove={(dx, dy) => {
                if (!engineRef.current) return;
                engineRef.current.input.touchMoveX = dx;
                engineRef.current.input.touchMoveY = dy;
                if (Math.hypot(dx, dy) > 0.2) {
                  engineRef.current.input.touchAimActive = true;
                  engineRef.current.input.touchAimX = dx;
                  engineRef.current.input.touchAimY = dy;
                }
              }}
              onTouchFire={(firing) => {
                if (!engineRef.current) return;
                engineRef.current.input.firing = firing;
              }}
            />
          )}

          {screen === 'PAUSED' && (
            <PauseModal
              onResume={handleResume}
              onRestart={handleRestart}
              onMainMenu={handleMainMenu}
            />
          )}

          {(screen === 'VICTORY' || screen === 'DEFEAT') && matchResult && (
            <EndScreenModal
              result={matchResult}
              onRestart={handleRestart}
              onMainMenu={handleMainMenu}
            />
          )}
        </div>
      )}

      {showSettings && (
        <SettingsModal
          settings={settings}
          onUpdate={setSettings}
          onClose={() => {
            audio.playUiClick();
            setShowSettings(false);
          }}
        />
      )}

      {showHowToPlay && (
        <HowToPlayModal
          keybinds={settings.keybinds}
          onClose={() => {
            audio.playUiClick();
            setShowHowToPlay(false);
          }}
        />
      )}

      {showFirstTutorial && (
        <HowToPlayModal
          startPrompt
          keybinds={settings.keybinds}
          onClose={() => setShowFirstTutorial(false)}
          onConfirmStart={handleConfirmFirstTutorial}
        />
      )}

      {showMapInspector && (
        <MapInspectorModal
          onClose={() => {
            audio.playUiClick();
            setShowMapInspector(false);
          }}
          onStartMatch={() => {
            setShowMapInspector(false);
            handlePlayClick();
          }}
        />
      )}
    </div>
  );
}
