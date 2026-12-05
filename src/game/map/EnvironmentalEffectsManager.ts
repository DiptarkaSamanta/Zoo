import { BiomeId, BiomeManager } from './BiomeManager';
import { GraphicsQuality } from '../types';

export type EnvParticleKind = 'snow' | 'leaf' | 'waterfall_mist' | 'water_ripple' | 'dust';

export interface EnvParticle {
  active: boolean;
  kind: EnvParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
}

export interface WaterfallFeature {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export class EnvironmentalEffectsManager {
  private pool: EnvParticle[] = [];
  private maxParticles = 240;
  private spawnAccum = 0;
  private rippleAccum = 0;
  private waterfallAccum = 0;
  public waterfalls: WaterfallFeature[] = [];
  private biomeManager: BiomeManager;

  constructor(biomeManager: BiomeManager, waterfalls: WaterfallFeature[] = []) {
    this.biomeManager = biomeManager;
    this.waterfalls = waterfalls;
    for (let i = 0; i < this.maxParticles; i++) {
      this.pool.push({
        active: false,
        kind: 'leaf',
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 3,
        alpha: 0.7,
        life: 0,
        maxLife: 1,
      });
    }
  }

  private allocParticle(): EnvParticle | null {
    for (let i = 0; i < this.pool.length; i++) {
      if (!this.pool[i].active) return this.pool[i];
    }
    return null;
  }

  public update(
    dt: number,
    camX: number,
    camY: number,
    viewW: number,
    viewH: number,
    quality: GraphicsQuality
  ): void {
    const budgetMult = quality === 'low' ? 0.25 : quality === 'medium' ? 0.6 : 1.0;

    for (const p of this.pool) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    // Biome ambient particles inside visible viewport
    this.spawnAccum += dt * 18 * budgetMult;
    while (this.spawnAccum >= 1) {
      this.spawnAccum -= 1;
      const px = camX + Math.random() * viewW;
      const py = camY + Math.random() * viewH;
      const biome: BiomeId = this.biomeManager.getBiomeAt(px, py);
      const p = this.allocParticle();
      if (!p) break;

      if (biome === 'arctic') {
        p.active = true;
        p.kind = 'snow';
        p.x = px;
        p.y = py - 20;
        p.vx = 18 + Math.random() * 22;
        p.vy = 28 + Math.random() * 24;
        p.size = 2 + Math.random() * 2.5;
        p.alpha = 0.75;
        p.life = 1.8 + Math.random() * 1.4;
        p.maxLife = p.life;
      } else if (biome === 'forest') {
        p.active = true;
        p.kind = 'leaf';
        p.x = px;
        p.y = py - 15;
        p.vx = (Math.random() - 0.5) * 28;
        p.vy = 16 + Math.random() * 18;
        p.size = 3.2 + Math.random() * 2.2;
        p.alpha = 0.65;
        p.life = 2.0 + Math.random() * 1.3;
        p.maxLife = p.life;
      } else if (biome === 'savannah') {
        p.active = true;
        p.kind = 'dust';
        p.x = px;
        p.y = py;
        p.vx = 25 + Math.random() * 35;
        p.vy = (Math.random() - 0.5) * 12;
        p.size = 2 + Math.random() * 2;
        p.alpha = 0.42;
        p.life = 1.4 + Math.random();
        p.maxLife = p.life;
      }
    }

    // Waterfall mist & splash foam
    this.waterfallAccum += dt * 26 * budgetMult;
    while (this.waterfallAccum >= 1) {
      this.waterfallAccum -= 1;
      for (const wf of this.waterfalls) {
        if (
          wf.x + wf.width < camX - 180 ||
          wf.x > camX + viewW + 180 ||
          wf.y + wf.height < camY - 180 ||
          wf.y > camY + viewH + 180
        ) {
          continue;
        }
        const p = this.allocParticle();
        if (!p) break;
        p.active = true;
        p.kind = 'waterfall_mist';
        p.x = wf.x + Math.random() * wf.width;
        p.y = wf.y + wf.height - 6 + Math.random() * 16;
        p.vx = (Math.random() - 0.5) * 44;
        p.vy = -12 + Math.random() * 26;
        p.size = 4 + Math.random() * 6;
        p.alpha = 0.68;
        p.life = 0.55 + Math.random() * 0.45;
        p.maxLife = p.life;
      }
    }

    // Gentle ripples near waterfalls & fountain
    this.rippleAccum += dt * 4 * budgetMult;
    if (this.rippleAccum >= 1) {
      this.rippleAccum -= 1;
      for (const wf of this.waterfalls) {
        if (
          wf.x + wf.width < camX - 150 ||
          wf.x > camX + viewW + 150 ||
          wf.y + wf.height < camY - 150 ||
          wf.y > camY + viewH + 150
        ) {
          continue;
        }
        const p = this.allocParticle();
        if (!p) break;
        p.active = true;
        p.kind = 'water_ripple';
        p.x = wf.x + wf.width * 0.5 + (Math.random() - 0.5) * 45;
        p.y = wf.y + wf.height + 14 + Math.random() * 18;
        p.vx = 0;
        p.vy = 0;
        p.size = 8;
        p.alpha = 0.55;
        p.life = 0.9;
        p.maxLife = 0.9;
      }
    }
  }

  public render(
    ctx: CanvasRenderingContext2D,
    minX: number,
    minY: number,
    maxX: number,
    maxY: number
  ): void {
    for (const p of this.pool) {
      if (!p.active) continue;
      if (p.x < minX - 40 || p.x > maxX + 40 || p.y < minY - 40 || p.y > maxY + 40) {
        continue;
      }
      const lifeRatio = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = p.alpha * lifeRatio;
      if (p.kind === 'snow') {
        ctx.fillStyle = '#F8FAFC';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'leaf') {
        ctx.fillStyle = '#4ADE80';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, p.size, p.size * 0.55, p.life * 3, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'dust') {
        ctx.fillStyle = '#FDE68A';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'waterfall_mist') {
        ctx.fillStyle = '#E0F2FE';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1.4 - lifeRatio * 0.4), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'water_ripple') {
        ctx.strokeStyle = '#BAE6FD';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size + (1 - lifeRatio) * 26, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
}
