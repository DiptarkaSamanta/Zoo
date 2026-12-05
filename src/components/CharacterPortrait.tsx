import React, { useEffect, useRef, useState } from 'react';
import { drawCharacterPortrait } from '../game/renderer';
import { CharacterDef, CharacterPose } from '../game/types';

interface CharacterPortraitProps {
  character: CharacterDef;
  size?: number;
  animate?: boolean;
  pose?: CharacterPose;
  forceCanvasSprite?: boolean;
  className?: string;
}

export const CharacterPortrait: React.FC<CharacterPortraitProps> = ({
  character,
  size = 84,
  animate = false,
  pose = 'idle',
  forceCanvasSprite = false,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const hasArtworkAsset =
    !forceCanvasSprite &&
    !imgFailed &&
    Boolean(character.imageRef) &&
    !character.imageRef.startsWith('portrait://');

  useEffect(() => {
    setImgFailed(false);
  }, [character.id, character.imageRef]);

  useEffect(() => {
    if (hasArtworkAsset) return;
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
  }, [character, size, animate, pose, hasArtworkAsset]);

  if (hasArtworkAsset) {
    return (
      <div
        style={{ width: size, height: size }}
        className={`relative flex items-center justify-center overflow-hidden select-none ${className}`}
      >
        <img
          src={character.imageRef}
          alt={`${character.name} the ${character.species}`}
          referrerPolicy="no-referrer"
          draggable={false}
          onError={() => setImgFailed(true)}
          className={`h-full w-full object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.55)] transition-transform duration-200 ${
            animate ? 'hover:scale-105' : ''
          }`}
        />
      </div>
    );
  }

  return (
    <canvas
      ref={canvasRef}
      style={{ width: size, height: size }}
      className={className}
      aria-label={`${character.name} the ${character.species}`}
    />
  );
};
