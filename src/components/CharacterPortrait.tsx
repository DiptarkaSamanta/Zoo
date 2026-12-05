import React, { useEffect, useRef } from 'react';
import { drawCharacterPortrait } from '../game/renderer';
import { CharacterDef, CharacterPose } from '../game/types';

interface CharacterPortraitProps {
  character: CharacterDef;
  size?: number;
  animate?: boolean;
  pose?: CharacterPose;
  className?: string;
}

export const CharacterPortrait: React.FC<CharacterPortraitProps> = ({
  character,
  size = 84,
  animate = false,
  pose = 'idle',
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (!animate) {
      drawCharacterPortrait(ctx, character, size, size, 0, pose);
      return;
    }

    let rafId = 0;
    const renderLoop = (now: number) => {
      drawCharacterPortrait(ctx, character, size, size, now / 1000, pose);
      rafId = requestAnimationFrame(renderLoop);
    };
    rafId = requestAnimationFrame(renderLoop);
    return () => cancelAnimationFrame(rafId);
  }, [character, size, animate, pose]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: size, height: size }}
      className={className}
      aria-label={`${character.name} the ${character.species}`}
    />
  );
};
