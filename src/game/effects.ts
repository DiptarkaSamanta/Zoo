import { FloatingText, Particle, VisualEffect } from './types';

let fxSeq = 1;

export const MAX_PARTICLES = 260;

const EXPANDING_RING_TYPES = new Set<VisualEffect['type']>([
  'ring',
  'roar',
  'frost',
  'smash',
  'heal',
  'shield_up',
  'shield_break',
  'barrier_up',
  'barrier_break',
]);

export function spawnEffect(
  effects: VisualEffect[],
  type: VisualEffect['type'],
  x: number,
  y: number,
  maxRadius: number,
  maxLife: number,
  color: string,
  extra?: Partial<VisualEffect>
): void {
  effects.push({
    id: `fx_${fxSeq++}`,
    type,
    x,
    y,
    radius: EXPANDING_RING_TYPES.has(type) ? 10 : maxRadius,
    maxRadius,
    life: maxLife,
    maxLife,
    color,
    ...extra,
  });
}

export function spawnParticle(
  particles: Particle[],
  opts: Omit<Particle, 'id'>
): void {
  if (particles.length >= MAX_PARTICLES) {
    particles.shift();
  }
  particles.push({
    id: `pt_${fxSeq++}`,
    ...opts,
  });
}

export function spawnParticleBurst(
  particles: Particle[],
  x: number,
  y: number,
  count: number,
  color: string,
  options?: {
    minSpeed?: number;
    maxSpeed?: number;
    minSize?: number;
    maxSize?: number;
    life?: number;
    shape?: Particle['shape'];
    spreadAngle?: number;
    baseAngle?: number;
    label?: string;
  }
): void {
  const minSpd = options?.minSpeed ?? 45;
  const maxSpd = options?.maxSpeed ?? 165;
  const minSz = options?.minSize ?? 3;
  const maxSz = options?.maxSize ?? 6.5;
  const life = options?.life ?? 0.42;
  const shape = options?.shape ?? 'circle';
  const spread = options?.spreadAngle ?? Math.PI * 2;
  const baseAng = options?.baseAngle ?? 0;

  for (let i = 0; i < count; i++) {
    const ang =
      spread >= Math.PI * 1.99
        ? (i / Math.max(1, count)) * Math.PI * 2 + (Math.random() - 0.5) * 0.45
        : baseAng + (Math.random() - 0.5) * spread;
    const spd = minSpd + Math.random() * (maxSpd - minSpd);
    const sz = minSz + Math.random() * (maxSz - minSz);
    spawnParticle(particles, {
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      size: sz,
      endSize: shape === 'afterimage' ? sz * 0.85 : 0.6,
      color,
      alpha: 0.92,
      life: life * (0.8 + Math.random() * 0.4),
      maxLife: life,
      shape,
      rotation: ang,
      vRot: (Math.random() - 0.5) * 8,
      label: options?.label,
    });
  }
}

export function spawnFloatingText(
  texts: FloatingText[],
  x: number,
  y: number,
  text: string,
  color: string,
  scale = 1
): void {
  texts.push({
    id: `ft_${fxSeq++}`,
    x: x + (Math.random() - 0.5) * 18,
    y: y - 24,
    vy: -42,
    text,
    color,
    life: 0.78,
    maxLife: 0.78,
    scale,
  });
}

export function updateEffects(
  effects: VisualEffect[],
  texts: FloatingText[],
  dt: number,
  particles?: Particle[]
): void {
  for (let i = effects.length - 1; i >= 0; i--) {
    const fx = effects[i];
    fx.life -= dt;
    if (fx.life <= 0) {
      effects.splice(i, 1);
      continue;
    }
    const progress = 1 - fx.life / fx.maxLife;
    if (EXPANDING_RING_TYPES.has(fx.type)) {
      fx.radius = 12 + (fx.maxRadius - 12) * Math.min(1, progress * 1.15);
    } else if (fx.type === 'explosion') {
      fx.radius = fx.maxRadius * (0.45 + 0.55 * Math.sin(progress * Math.PI * 0.65));
    }
  }

  for (let i = texts.length - 1; i >= 0; i--) {
    const ft = texts[i];
    ft.life -= dt;
    ft.y += ft.vy * dt;
    ft.vy *= 0.94;
    if (ft.life <= 0) {
      texts.splice(i, 1);
    }
  }

  if (particles) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.92;
      pt.vy *= 0.92;
      if (pt.rotation !== undefined && pt.vRot !== undefined) {
        pt.rotation += pt.vRot * dt;
      }
    }
  }
}
