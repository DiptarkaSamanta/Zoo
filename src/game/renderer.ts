import { GAME_CONFIG } from './config';
import { ArenaMap } from './map';
import { CameraController } from './map/CameraController';
import { PICKUP_DEFS } from './combat/PickupManager';
import {
  CharacterDef,
  CharacterPose,
  Fighter,
  FloatingText,
  GameMode,
  GraphicsQuality,
  GroundHazard,
  GuardEntity,
  Particle,
  PickupEntity,
  Projectile,
  SafeZoneState,
  VisualEffect,
  WeaponId,
} from './types';

function drawWeaponSprite(
  ctx: CanvasRenderingContext2D,
  weaponId: WeaponId,
  recoilOffset: number,
  bowCharge = 0,
  thrustOffset = 0,
  switchTimer = 0,
  attackSwing = 0
): void {
  ctx.save();
  const swingFwd = attackSwing > 0 ? Math.sin(attackSwing * Math.PI) * 7 : 0;
  const switchSpin = switchTimer > 0 ? Math.sin(switchTimer * Math.PI * 3.8) * 0.65 : 0;
  const switchScale = switchTimer > 0 ? 0.72 + 0.28 * (1 - switchTimer / 0.26) : 1;
  ctx.translate(16 - recoilOffset + thrustOffset + swingFwd, 10);
  ctx.rotate(switchSpin);
  ctx.scale(switchScale, switchScale);

  switch (weaponId) {
    case 'shotgun':
      ctx.fillStyle = '#78350F';
      ctx.fillRect(-6, -4, 14, 8);
      ctx.fillStyle = '#334155';
      ctx.fillRect(4, -4, 18, 3.5);
      ctx.fillRect(4, 0.5, 18, 3.5);
      break;
    case 'spear':
      ctx.fillStyle = '#92400E';
      ctx.fillRect(-10, -2, 28, 4);
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.moveTo(18, -5);
      ctx.lineTo(29, 0);
      ctx.lineTo(18, 5);
      ctx.closePath();
      ctx.fill();
      break;
    case 'bow': {
      const pull = bowCharge * 8;
      ctx.strokeStyle = '#92400E';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(4, 0, 14, -Math.PI * 0.45, Math.PI * 0.45);
      ctx.stroke();
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(6, -13);
      ctx.lineTo(6 - pull, 0);
      ctx.lineTo(6, 13);
      ctx.stroke();
      ctx.fillStyle = bowCharge > 0.7 ? '#FACC15' : '#F97316';
      ctx.fillRect(4 - pull, -1.5, 17, 3);
      break;
    }
    case 'bomb':
      ctx.fillStyle = '#1E293B';
      ctx.beginPath();
      ctx.arc(10, 0, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#EF4444';
      ctx.beginPath();
      ctx.arc(10, 0, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(14, -7, 2.5, 0, Math.PI * 2);
      ctx.fill();
      break;
  }
  ctx.restore();
}

export function drawAnimalCharacter(
  ctx: CanvasRenderingContext2D,
  charDef: CharacterDef,
  weaponId: WeaponId,
  options: {
    walkPhase: number;
    idlePhase?: number;
    recoil: number;
    hitFlash: number;
    shellActive: boolean;
    frenzyActive: boolean;
    frozen: boolean;
    poisoned: boolean;
    radius: number;
    bowCharge?: number;
    thrustOffset?: number;
    runIntensity?: number;
    attackSwing?: number;
    weaponSwitch?: number;
    knockback?: number;
    abilityActive?: number;
    abilityComplete?: number;
    healFlash?: number;
    shieldFlash?: number;
    victory?: number;
    flightWings?: boolean;
    swoopWings?: boolean;
    highGround?: boolean;
    waterCharge?: number;
    pose?: CharacterPose;
  }
): void {
  const {
    walkPhase,
    idlePhase = 0,
    recoil,
    hitFlash,
    shellActive,
    frenzyActive,
    frozen,
    poisoned,
    radius,
    bowCharge = 0,
    thrustOffset = 0,
    runIntensity = 0.5,
    attackSwing = 0,
    weaponSwitch = 0,
    knockback = 0,
    abilityActive = 0,
    abilityComplete = 0,
    healFlash = 0,
    shieldFlash = 0,
    victory = 0,
    flightWings = false,
    swoopWings = false,
    highGround = false,
    waterCharge = 0,
    pose,
  } = options;

  const isDeadPose = pose === 'death';
  const breathScale = 1 + Math.sin(idlePhase * 2.6) * 0.032;
  const abilityPop = abilityActive > 0 ? 1 + Math.sin((abilityActive / 0.38) * Math.PI) * 0.16 : 1;
  const completePop = abilityComplete > 0 ? 1 + Math.sin((abilityComplete / 0.32) * Math.PI) * 0.11 : 1;
  const kbSquash = knockback > 0 ? 1 - Math.sin((knockback / 0.28) * Math.PI) * 0.12 : 1;
  const strideAmp = 2.5 + runIntensity * 4.5;
  const stride = Math.sin(walkPhase) * strideAmp;
  const victoryHop = victory > 0 ? Math.abs(Math.sin(idlePhase * 8)) * 5 : 0;

  ctx.save();
  ctx.translate(-knockback * 10, -victoryHop);
  if (isDeadPose) {
    ctx.globalAlpha *= 0.65;
    ctx.rotate(0.42);
  } else if (knockback > 0) {
    ctx.rotate(-0.18 * (knockback / 0.28));
  } else if (runIntensity > 0.8) {
    ctx.scale(1.04, 0.96);
  }
  ctx.scale(breathScale * abilityPop * completePop * kbSquash, (2 - breathScale) * abilityPop * completePop);

  // Buddy Flight Mode gliding wing membranes OR Henry Vampire Flight bat wings
  if (flightWings) {
    ctx.save();
    ctx.fillStyle = 'rgba(253, 224, 71, 0.42)';
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 2;
    const flap = Math.sin(idlePhase * 10) * 3;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(radius * 0.35, side * radius * 0.55);
      ctx.quadraticCurveTo(-radius * 0.4, side * (radius * 1.65 + flap), -radius * 0.95, side * radius * 0.85);
      ctx.lineTo(-radius * 0.35, side * radius * 0.45);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
  if (swoopWings) {
    ctx.save();
    const wingFlap = Math.sin(idlePhase * 22) * 8;
    ctx.fillStyle = '#4C1D95';
    ctx.strokeStyle = '#EC4899';
    ctx.lineWidth = 2;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(2, side * radius * 0.5);
      ctx.lineTo(-4, side * (radius * 2.1 + wingFlap));
      ctx.lineTo(-15, side * (radius * 1.45 + wingFlap * 0.5));
      ctx.lineTo(-10, side * radius * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // Tail behind body
  ctx.save();
  if (charDef.tailStyle === 'tuft') {
    ctx.strokeStyle = charDef.secondaryColor;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-radius * 0.85, 0);
    ctx.quadraticCurveTo(-radius * 1.4, Math.sin(walkPhase * 0.5) * 6, -radius * 1.55, 2);
    ctx.stroke();
    ctx.fillStyle = charDef.secondaryColor;
    ctx.beginPath();
    ctx.arc(-radius * 1.55, 2, 5, 0, Math.PI * 2);
    ctx.fill();
  } else if (charDef.tailStyle === 'bushy') {
    ctx.fillStyle = charDef.primaryColor;
    ctx.beginPath();
    ctx.ellipse(-radius * 1.15, Math.sin(walkPhase * 0.6) * 3, 12, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = charDef.accentColor;
    ctx.beginPath();
    ctx.arc(-radius * 1.45, Math.sin(walkPhase * 0.6) * 3, 4.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (charDef.tailStyle === 'long' || charDef.tailStyle === 'stripe') {
    ctx.strokeStyle = charDef.tailStyle === 'stripe' ? charDef.secondaryColor : charDef.primaryColor;
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-radius * 0.85, 0);
    ctx.quadraticCurveTo(-radius * 1.4, -7 + Math.sin(walkPhase * 0.7) * 5, -radius * 1.65, 3);
    ctx.stroke();
  } else if (charDef.tailStyle === 'croc') {
    ctx.fillStyle = charDef.secondaryColor;
    ctx.beginPath();
    ctx.moveTo(-radius * 0.7, -7);
    ctx.lineTo(-radius * 1.75, 0);
    ctx.lineTo(-radius * 0.7, 7);
    ctx.closePath();
    ctx.fill();
  } else if (charDef.tailStyle === 'flat') {
    ctx.fillStyle = '#451A03';
    ctx.beginPath();
    ctx.ellipse(-radius * 1.25, 0, 12, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (charDef.tailStyle === 'fan') {
    ctx.fillStyle = charDef.secondaryColor;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.ellipse(-radius * 1.15, i * 4.5, 11, 3.5, i * 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (charDef.tailStyle === 'sting') {
    ctx.strokeStyle = charDef.secondaryColor;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-radius * 0.8, 0);
    ctx.lineTo(-radius * 1.6, -5);
    ctx.stroke();
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.arc(-radius * 1.65, -5, 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (charDef.tailStyle === 'tentacle') {
    ctx.strokeStyle = charDef.primaryColor;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(-radius * 0.7, i * 6);
      ctx.quadraticCurveTo(-radius * 1.4, i * 11, -radius * 1.6, i * 7);
      ctx.stroke();
    }
  } else if (charDef.tailStyle === 'star') {
    ctx.fillStyle = charDef.secondaryColor;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * radius * 0.9, Math.sin(a) * radius * 0.9, 6.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (charDef.tailStyle === 'stub') {
    ctx.fillStyle = charDef.accentColor;
    ctx.beginPath();
    ctx.arc(-radius * 0.95, 0, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Animated feet
  ctx.fillStyle = charDef.secondaryColor;
  ctx.beginPath();
  ctx.ellipse(stride, -radius * 0.72, 7, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-stride, radius * 0.72, 7, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  if (!shellActive) {
    drawWeaponSprite(ctx, weaponId, recoil, bowCharge, thrustOffset, weaponSwitch, attackSwing);
  }

  // Mane or Turtle Shell
  if (charDef.earStyle === 'mane') {
    ctx.fillStyle = charDef.secondaryColor;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * (radius * 0.78), Math.sin(a) * (radius * 0.78), 8.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (charDef.tailStyle === 'shell') {
    ctx.fillStyle = shellActive ? '#0EA5E9' : charDef.secondaryColor;
    ctx.beginPath();
    ctx.arc(-2, 0, radius + (shellActive ? 5 : 2), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = shellActive ? '#BAE6FD' : '#34D399';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  // Main body
  ctx.fillStyle = charDef.primaryColor;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.88, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = '#0F172A';
  ctx.stroke();

  // Unique markings
  if (charDef.id === 'jade' || charDef.id === 'paolo') {
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 2.4;
    for (const sy of [-9, 0, 9]) {
      ctx.beginPath();
      ctx.moveTo(-10, sy);
      ctx.lineTo(-2, sy * 0.7);
      ctx.stroke();
    }
  } else if (charDef.id === 'fuzzy' || charDef.id === 'wanda' || charDef.id === 'ollie') {
    ctx.fillStyle = charDef.id === 'ollie' ? '#0F172A' : '#F8FAFC';
    ctx.beginPath();
    ctx.arc(4, 0, radius * 0.52, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ears / Horns / Beaks / Frills / Antlers
  if (charDef.earStyle === 'round') {
    ctx.fillStyle = charDef.primaryColor;
    ctx.beginPath();
    ctx.arc(-5, -radius * 0.76, 7, 0, Math.PI * 2);
    ctx.arc(-5, radius * 0.76, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (charDef.earStyle === 'pointed') {
    ctx.fillStyle = charDef.primaryColor;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(-6, side * (radius * 0.55));
      ctx.lineTo(-14, side * (radius * 1.05));
      ctx.lineTo(3, side * (radius * 0.82));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else if (charDef.earStyle === 'long') {
    ctx.fillStyle = charDef.primaryColor;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(-9, side * (radius * 0.72), 11, 5, side * -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else if (charDef.earStyle === 'horn') {
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.moveTo(radius * 0.7, -5);
    ctx.lineTo(radius * 1.38, 0);
    ctx.lineTo(radius * 0.7, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (charDef.earStyle === 'tusk') {
    ctx.fillStyle = '#FEF3C7';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(radius * 0.55, side * 7);
      ctx.lineTo(radius * 1.2, side * 12);
      ctx.lineTo(radius * 0.75, side * 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else if (charDef.earStyle === 'frill') {
    ctx.fillStyle = charDef.secondaryColor;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(-2, side * radius * 0.95, 5, 0, Math.PI * 2);
      ctx.arc(4, side * radius * 0.88, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (charDef.earStyle === 'antler') {
    ctx.strokeStyle = '#78350F';
    ctx.lineWidth = 3;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(-4, side * radius * 0.65);
      ctx.lineTo(-12, side * radius * 1.28);
      ctx.stroke();
    }
  } else if (charDef.earStyle === 'fin') {
    ctx.fillStyle = charDef.secondaryColor;
    ctx.beginPath();
    ctx.moveTo(-8, -4);
    ctx.lineTo(-20, 0);
    ctx.lineTo(-8, 4);
    ctx.closePath();
    ctx.fill();
  }

  // Snout / Beak
  if (charDef.earStyle === 'beak') {
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.moveTo(radius * 0.68, -5);
    ctx.lineTo(radius * 1.24, 0);
    ctx.lineTo(radius * 0.68, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (charDef.id === 'donna' || charDef.id === 'nico') {
    ctx.fillStyle = charDef.primaryColor;
    ctx.beginPath();
    ctx.roundRect(radius * 0.35, -8, 17, 16, 6);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillStyle = charDef.accentColor;
    ctx.beginPath();
    ctx.ellipse(radius * 0.52, 0, 7.5, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(radius * 0.76, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Pepper telescopic extended neck / observation crest during High Ground
  if (highGround) {
    ctx.save();
    ctx.fillStyle = charDef.primaryColor;
    ctx.strokeStyle = '#FBBF24';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(radius * 0.45, -5, 16, 10, 4);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Eyes (with natural idle blink & death 'X' eyes)
  if (!shellActive) {
    const blinking = !isDeadPose && idlePhase > 0 && (idlePhase % 3.8) > 3.64;
    for (const side of [-1, 1]) {
      if (isDeadPose) {
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(radius * 0.16, side * 7.5 - 3);
        ctx.lineTo(radius * 0.36, side * 7.5 + 3);
        ctx.moveTo(radius * 0.36, side * 7.5 - 3);
        ctx.lineTo(radius * 0.16, side * 7.5 + 3);
        ctx.stroke();
      } else if (blinking) {
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(radius * 0.18, side * 7.5);
        ctx.lineTo(radius * 0.36, side * 7.5);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(radius * 0.25, side * 7.5, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = frenzyActive ? '#DC2626' : '#0F172A';
        ctx.beginPath();
        ctx.arc(radius * 0.34, side * 7.5, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  if (frozen) {
    ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.95, 0, Math.PI * 2);
    ctx.fill();
  }
  if (poisoned) {
    ctx.strokeStyle = 'rgba(132, 204, 22, 0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 1.04, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (frenzyActive) {
    const flamePulse = 1.12 + Math.sin(idlePhase * 14) * 0.08;
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.88)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, radius * flamePulse, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (waterCharge > 0) {
    ctx.strokeStyle = `rgba(56, 189, 248, ${0.45 + waterCharge * 0.4})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, radius * (1.06 + waterCharge * 0.1), 0, Math.PI * 2);
    ctx.stroke();
  }
  if (healFlash > 0) {
    ctx.strokeStyle = `rgba(52, 211, 153, ${Math.min(0.95, healFlash * 2.2)})`;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 1.18, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (shieldFlash > 0) {
    ctx.strokeStyle = `rgba(56, 189, 248, ${Math.min(0.95, shieldFlash * 2.2)})`;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 1.24, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (weaponSwitch > 0) {
    ctx.strokeStyle = `rgba(250, 204, 21, ${Math.min(0.9, weaponSwitch * 3.5)})`;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, radius * 1.14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (victory > 0) {
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 1.22, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (hitFlash > 0) {
    ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.75, hitFlash * 4)})`;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.96, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

export function drawCharacterPortrait(
  ctx: CanvasRenderingContext2D,
  charDef: CharacterDef,
  width: number,
  height: number,
  time = 0,
  pose: CharacterPose = 'idle'
): void {
  ctx.clearRect(0, 0, width, height);
  const grad = ctx.createRadialGradient(width * 0.5, height * 0.5, 4, width * 0.5, height * 0.5, width * 0.6);
  grad.addColorStop(0, `${charDef.primaryColor}33`);
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.translate(width * 0.48, height * 0.52);
  const scale = Math.min(width, height) / 76;
  ctx.scale(scale, scale);

  const cycle = time % 1.6;
  let rot = -0.35 + Math.sin(time * 1.8) * 0.08;
  let walkPhase = time * 3;
  let runIntensity = 0.25;
  let recoil = 0;
  let hitFlash = 0;
  let attackSwing = 0;
  let weaponSwitch = 0;
  let knockback = 0;
  let abilityActive = 0;
  let healFlash = 0;
  let shieldFlash = 0;
  let victory = 0;
  let bowCharge = 0;
  let thrustOffset = 0;
  let weaponIdx = 0;

  if (pose === 'walk') {
    walkPhase = time * 8;
    runIntensity = 0.55;
  } else if (pose === 'run') {
    walkPhase = time * 14;
    runIntensity = 1.0;
    rot = -0.2 + Math.sin(time * 6) * 0.08;
  } else if (pose === 'attack') {
    walkPhase = time * 4;
    attackSwing = Math.max(0, 0.24 - (cycle % 0.8));
    recoil = attackSwing * 24;
    bowCharge = charDef.weapons[0] === 'bow' ? Math.min(1, (cycle % 0.8) / 0.55) : 0;
    thrustOffset = charDef.weapons[0] === 'spear' ? Math.sin(attackSwing * Math.PI * 3) * 14 : 0;
  } else if (pose === 'switch') {
    weaponSwitch = Math.max(0, 0.26 - (cycle % 0.7));
    weaponIdx = Math.floor(time / 0.7) % 3;
  } else if (pose === 'hurt') {
    hitFlash = cycle < 0.25 ? 0.18 : 0;
    knockback = cycle < 0.28 ? 0.25 : 0;
  } else if (pose === 'ability') {
    abilityActive = Math.max(0.05, 0.38 - (cycle % 0.9) * 0.4);
  } else if (pose === 'heal') {
    healFlash = 0.45;
  } else if (pose === 'shield') {
    shieldFlash = 0.45;
  } else if (pose === 'victory') {
    victory = 1;
    rot = -0.3 + Math.sin(time * 5) * 0.16;
  }

  ctx.rotate(rot);
  drawAnimalCharacter(ctx, charDef, charDef.weapons[weaponIdx] ?? 'bow', {
    walkPhase,
    idlePhase: time,
    recoil,
    hitFlash,
    shellActive: pose === 'ability' && charDef.id === 'shelly',
    frenzyActive: pose === 'ability' && (charDef.id === 'rocky' || charDef.id === 'bali' || charDef.id === 'duke'),
    frozen: false,
    poisoned: false,
    radius: 22,
    bowCharge,
    thrustOffset,
    runIntensity,
    attackSwing,
    weaponSwitch,
    knockback,
    abilityActive,
    healFlash,
    shieldFlash,
    victory,
    flightWings: charDef.id === 'buddy' && pose === 'ability',
    swoopWings: charDef.id === 'henry' && pose === 'ability',
    highGround: charDef.id === 'pepper' && pose === 'ability',
    waterCharge: charDef.id === 'frank' && pose === 'ability' ? 1 : 0,
    pose,
  });
  ctx.restore();
}

export class ArenaRenderer {
  public render(
    ctx: CanvasRenderingContext2D,
    viewW: number,
    viewH: number,
    camera: CameraController,
    map: ArenaMap,
    fighters: Fighter[],
    projectiles: Projectile[],
    hazards: GroundHazard[],
    effects: VisualEffect[],
    particles: Particle[],
    floatingTexts: FloatingText[],
    pickups: PickupEntity[],
    safeZone: SafeZoneState,
    player: Fighter | null,
    mouseWorldX: number,
    mouseWorldY: number,
    time: number,
    quality: GraphicsQuality,
    gameMode: GameMode
  ): void {
    const bounds = camera.getViewportWorldBounds(viewW, viewH);
    const minX = bounds.minX - 140;
    const minY = bounds.minY - 140;
    const maxX = bounds.maxX + 140;
    const maxY = bounds.maxY + 140;

    ctx.save();
    ctx.fillStyle = '#0B2E22';
    ctx.fillRect(0, 0, viewW, viewH);

    // Apply True Top-Down Camera Zoom + Adjustable Slight Viewing Angle Tilt
    ctx.scale(camera.zoom, camera.zoom * camera.tilt);
    ctx.translate(-camera.x, -camera.y);

    this.drawGround(ctx, minX, minY, maxX, maxY, map, time, quality);
    this.drawIceZones(ctx, map, time);
    this.drawInteriorsAndSpawnPedestals(ctx, minX, minY, maxX, maxY, map, time);
    this.drawWaterAndBridges(ctx, map, time);
    this.drawWaterfalls(ctx, map, time);
    this.drawHazards(ctx, hazards, time, player);
    this.drawPickups(ctx, minX, minY, maxX, maxY, pickups, time, map);
    this.drawLowerObstacles(ctx, minX, minY, maxX, maxY, map, time);
    this.drawFighters(ctx, fighters, player, map, time);
    this.drawGuards(ctx, map.guardManager.guards, player, map, time);
    this.drawProjectiles(ctx, projectiles, time);
    this.drawCanopiesAndRoofs(ctx, minX, minY, maxX, maxY, map, player);
    this.drawBushes(ctx, minX, minY, maxX, maxY, map, player, time);
    map.effectsManager.render(ctx, minX, minY, maxX, maxY);
    this.drawEffects(ctx, effects);
    this.drawParticles(ctx, particles, fighters);
    this.drawFloatingTexts(ctx, floatingTexts);

    if (gameMode === 'battle_royale' || gameMode === 'team_2' || gameMode === 'team_3') {
      this.drawSafeZone(ctx, map, safeZone, time);
    }

    if (player && player.alive && gameMode !== 'biome_explorer') {
      this.drawAimReticle(ctx, player, mouseWorldX, mouseWorldY);
    }

    ctx.restore();

    // Screen-space vision obstruction vignette when blinded (Faye Ink / Paco Spit / Ravi Mesmerize)
    if (player && player.alive && player.blindTimer > 0) {
      ctx.save();
      const intensity = Math.min(0.75, 0.35 + player.blindTimer * 0.16);
      const grad = ctx.createRadialGradient(
        viewW * 0.5,
        viewH * 0.5,
        Math.min(viewW, viewH) * 0.14,
        viewW * 0.5,
        viewH * 0.5,
        Math.max(viewW, viewH) * 0.65
      );
      grad.addColorStop(0, 'rgba(15, 23, 42, 0.08)');
      grad.addColorStop(1, `rgba(15, 23, 42, ${intensity})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, viewW, viewH);
      ctx.restore();
    }
  }

  private drawPickups(
    ctx: CanvasRenderingContext2D,
    minX: number,
    minY: number,
    maxX: number,
    maxY: number,
    pickups: PickupEntity[],
    time: number,
    map?: ArenaMap
  ): void {
    for (const pk of pickups) {
      if (pk.x < minX - 40 || pk.x > maxX + 40 || pk.y < minY - 40 || pk.y > maxY + 40) continue;
      const def = PICKUP_DEFS[pk.type];
      const tierColor =
        pk.quality === 'golden'
          ? '#FACC15'
          : pk.quality === 'high'
            ? '#C084FC'
            : pk.quality === 'medium'
              ? '#34D399'
              : def.color;
      const isLocked = Boolean(
        pk.lockedByObstacleId && map?.obstacles.some((o) => o.id === pk.lockedByObstacleId && o.hp > 0)
      );
      ctx.save();

      if (!pk.active) {
        // Subtle respawn progress ring on empty node
        const prog = Math.max(0, Math.min(1, 1 - pk.respawnTimer / Math.max(1, pk.maxRespawnTime)));
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.32)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(pk.x, pk.y, 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = tierColor;
        ctx.globalAlpha = 0.45;
        ctx.beginPath();
        ctx.arc(pk.x, pk.y, 14, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * prog);
        ctx.stroke();
        ctx.restore();
        continue;
      }

      const bob = Math.sin(pk.bobPhase + time) * 3.5;
      // Glow halo
      ctx.fillStyle = `${tierColor}33`;
      ctx.beginPath();
      ctx.arc(pk.x, pk.y, pk.radius + (pk.quality === 'golden' ? 12 : 7), 0, Math.PI * 2);
      ctx.fill();

      if (pk.quality === 'golden') {
        ctx.strokeStyle = `rgba(250, 204, 21, ${0.55 + Math.sin(time * 4) * 0.3})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(pk.x, pk.y, pk.radius + 9 + Math.sin(time * 3) * 2, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Shadow
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath();
      ctx.ellipse(pk.x, pk.y + 12, 13, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      const cy = pk.y - 4 + bob;
      if (pk.type === 'health_box') {
        ctx.fillStyle = '#065F46';
        ctx.fillRect(pk.x - 13, cy - 11, 26, 22);
        ctx.strokeStyle = '#34D399';
        ctx.lineWidth = 2.2;
        ctx.strokeRect(pk.x - 13, cy - 11, 26, 22);
        ctx.fillStyle = '#ECFDF5';
        ctx.fillRect(pk.x - 2.5, cy - 7, 5, 14);
        ctx.fillRect(pk.x - 7, cy - 2.5, 14, 5);
      } else if (pk.type === 'med_kit') {
        ctx.fillStyle = '#F8FAFC';
        ctx.fillRect(pk.x - 14, cy - 11, 28, 22);
        ctx.strokeStyle = '#EF4444';
        ctx.lineWidth = 2.6;
        ctx.strokeRect(pk.x - 14, cy - 11, 28, 22);
        ctx.fillStyle = '#EF4444';
        ctx.fillRect(pk.x - 2.8, cy - 7.5, 5.6, 15);
        ctx.fillRect(pk.x - 7.5, cy - 2.8, 15, 5.6);
      } else if (pk.type === 'ammo_box') {
        ctx.fillStyle = '#78350F';
        ctx.fillRect(pk.x - 13, cy - 11, 26, 22);
        ctx.strokeStyle = '#FBBF24';
        ctx.lineWidth = 2.4;
        ctx.strokeRect(pk.x - 13, cy - 11, 26, 22);
        ctx.fillStyle = '#FDE047';
        for (const ox of [-6, 0, 6]) {
          ctx.fillRect(pk.x + ox - 2, cy - 6, 4, 12);
        }
      } else if (pk.type === 'shield_box') {
        ctx.fillStyle = '#075985';
        ctx.beginPath();
        ctx.moveTo(pk.x, cy - 13);
        ctx.lineTo(pk.x + 12, cy - 6);
        ctx.lineTo(pk.x + 9, cy + 7);
        ctx.lineTo(pk.x, cy + 14);
        ctx.lineTo(pk.x - 9, cy + 7);
        ctx.lineTo(pk.x - 12, cy - 6);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 2.4;
        ctx.stroke();
        ctx.fillStyle = '#BAE6FD';
        ctx.beginPath();
        ctx.arc(pk.x, cy, 4.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (pk.type === 'barrier_box') {
        // Special Barrier Core hexagon
        ctx.fillStyle = '#581C87';
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2 + time * 0.8;
          const rx = pk.x + Math.cos(a) * 14;
          const ry = cy + Math.sin(a) * 14;
          if (k === 0) ctx.moveTo(rx, ry);
          else ctx.lineTo(rx, ry);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#E879F9';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.fillStyle = '#F5D0FE';
        ctx.beginPath();
        ctx.arc(pk.x, cy, 5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Weapon Pickup Drop (weapon_bow, weapon_spear, weapon_shotgun, weapon_bomb)
        ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
        ctx.beginPath();
        ctx.arc(pk.x, cy, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = tierColor;
        ctx.lineWidth = pk.quality === 'golden' ? 3 : 2.2;
        ctx.stroke();

        ctx.save();
        ctx.translate(pk.x, cy);
        ctx.fillStyle = tierColor;
        ctx.strokeStyle = tierColor;
        if (pk.type === 'weapon_shotgun') {
          ctx.rotate(-0.45);
          ctx.fillRect(-9, -3, 16, 5.5);
          ctx.fillStyle = '#D97706';
          ctx.fillRect(-11, -1.5, 5, 5.5);
        } else if (pk.type === 'weapon_spear') {
          ctx.rotate(-0.65);
          ctx.fillRect(-10, -1.5, 16, 3);
          ctx.beginPath();
          ctx.moveTo(6, -4.5);
          ctx.lineTo(12, 0);
          ctx.lineTo(6, 4.5);
          ctx.closePath();
          ctx.fill();
        } else if (pk.type === 'weapon_bow') {
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(-2, 0, 8.5, -Math.PI * 0.45, Math.PI * 0.45);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(-6, 0);
          ctx.lineTo(9, 0);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(0, 1.5, 6.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FDE047';
          ctx.fillRect(-2, -8, 4, 3);
        }
        ctx.restore();

        if (isLocked) {
          ctx.font = '800 9px "Outfit", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#0F172A';
          ctx.fillRect(pk.x - 24, cy - 28, 48, 13);
          ctx.strokeStyle = '#FACC15';
          ctx.lineWidth = 1.2;
          ctx.strokeRect(pk.x - 24, cy - 28, 48, 13);
          ctx.fillStyle = '#FDE047';
          ctx.fillText('[E] VAULT', pk.x, cy - 18.5);
        }
      }

      ctx.restore();
    }
  }

  private drawGround(
    ctx: CanvasRenderingContext2D,
    minX: number,
    minY: number,
    maxX: number,
    maxY: number,
    map: ArenaMap,
    time: number,
    quality: GraphicsQuality
  ): void {
    // Base continuous lush meadow/forest floor
    ctx.fillStyle = '#227447';
    ctx.fillRect(0, 0, map.width, map.height);

    // 1. North Village Biome (Sunlit lime meadow + warm sandstone cobble plaza)
    const vilGrad = ctx.createRadialGradient(2400, 740, 320, 2400, 740, 1650);
    vilGrad.addColorStop(0, '#84CC16');
    vilGrad.addColorStop(0.58, '#65A30D');
    vilGrad.addColorStop(0.86, '#3F6212');
    vilGrad.addColorStop(1, 'rgba(34, 116, 71, 0)');
    ctx.fillStyle = vilGrad;
    ctx.fillRect(700, 0, 3400, 1800);

    // Village Circular Peach/Cobblestone Plaza around Fountain (2400, 580)
    ctx.save();
    ctx.fillStyle = '#FDBA74';
    ctx.beginPath();
    ctx.ellipse(2400, 575, 455, 295, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FDE68A';
    ctx.beginPath();
    ctx.ellipse(2400, 575, 405, 250, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(180, 83, 9, 0.32)';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();

    // 2. West Forest Biome (Deep emerald mossy floor)
    const forGrad = ctx.createRadialGradient(860, 2080, 280, 860, 2080, 1380);
    forGrad.addColorStop(0, '#166534');
    forGrad.addColorStop(0.65, '#1E6B45');
    forGrad.addColorStop(1, 'rgba(34, 116, 71, 0)');
    ctx.fillStyle = forGrad;
    ctx.fillRect(0, 700, 2200, 2600);

    // 3. East Savannah Biome (Warm ochre & canyon terracotta)
    const savGrad = ctx.createRadialGradient(3940, 2080, 340, 3940, 2080, 1380);
    savGrad.addColorStop(0, '#F59E0B');
    savGrad.addColorStop(0.55, '#EA580C');
    savGrad.addColorStop(0.85, '#C2410C');
    savGrad.addColorStop(1, 'rgba(34, 116, 71, 0)');
    ctx.fillStyle = savGrad;
    ctx.fillRect(2600, 700, 2200, 2600);

    // 4. Center Museum Courtyard (Warm sandstone plaza)
    const musGrad = ctx.createRadialGradient(2400, 2120, 360, 2400, 2120, 980);
    musGrad.addColorStop(0, '#E7E5E4');
    musGrad.addColorStop(0.68, '#D6D3D1');
    musGrad.addColorStop(0.88, '#A8A29E');
    musGrad.addColorStop(1, 'rgba(34, 116, 71, 0)');
    ctx.fillStyle = musGrad;
    ctx.fillRect(1400, 1250, 2000, 1750);

    // 5. South Arctic Biome (Crisp snowfields spanning the southern crescent)
    const arcGrad = ctx.createRadialGradient(2400, 3820, 480, 2400, 3820, 2050);
    arcGrad.addColorStop(0, '#F8FAFC');
    arcGrad.addColorStop(0.65, '#DBEAFE');
    arcGrad.addColorStop(0.88, '#93C5FD');
    arcGrad.addColorStop(1, 'rgba(34, 116, 71, 0)');
    ctx.fillStyle = arcGrad;
    ctx.fillRect(200, 2750, 4400, 2050);

    // Connecting Biome Cobble & Dirt Pathways
    ctx.save();
    ctx.strokeStyle = 'rgba(217, 160, 102, 0.48)';
    ctx.lineWidth = 78;
    ctx.lineCap = 'round';
    ctx.beginPath();
    // North-South Central Spine: Village Plaza -> Museum -> Arctic
    ctx.moveTo(2400, 620);
    ctx.lineTo(2400, 1660);
    ctx.moveTo(2400, 2520);
    ctx.lineTo(2400, 3260);
    // West-East Spine: Forest Cave / Golden Stump -> Museum -> Savannah Bridges
    ctx.moveTo(760, 1180);
    ctx.quadraticCurveTo(980, 1680, 1080, 1920);
    ctx.quadraticCurveTo(1480, 2060, 1880, 2090);
    ctx.moveTo(2920, 2090);
    ctx.lineTo(3420, 1870);
    ctx.lineTo(4050, 1740);
    ctx.stroke();
    ctx.restore();

    // Soft biome grass clearings & glades
    for (const clr of map.clearings) {
      if (
        clr.x + clr.radius < minX ||
        clr.x - clr.radius > maxX ||
        clr.y + clr.radius < minY ||
        clr.y - clr.radius > maxY
      ) {
        continue;
      }
      ctx.save();
      ctx.fillStyle = clr.tone;
      ctx.beginPath();
      ctx.arc(clr.x, clr.y, clr.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.16)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    // Subtle ground foliage & biome micro-details (viewport culled)
    if (quality !== 'low') {
      const tileSize = 180;
      const startX = Math.max(0, Math.floor(minX / tileSize) * tileSize);
      const startY = Math.max(0, Math.floor(minY / tileSize) * tileSize);
      const endX = Math.min(map.width, maxX + tileSize);
      const endY = Math.min(map.height, maxY + tileSize);

      ctx.lineWidth = 2;
      for (let gx = startX; gx <= endX; gx += tileSize) {
        for (let gy = startY; gy <= endY; gy += tileSize) {
          const hash = ((gx * 37 + gy * 17) % 100) / 100;
          if (hash <= 0.42) continue;
          const ox = gx + hash * 95;
          const oy = gy + ((hash * 73) % 1) * 95;
          const biome = map.biomeManager.getBiomeAt(ox, oy);
          const sway = Math.sin(time * 2 + ox * 0.02) * 2.2;

          if (biome === 'forest' || biome === 'village') {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
            ctx.beginPath();
            ctx.moveTo(ox, oy);
            ctx.lineTo(ox - 4 + sway, oy - 10);
            ctx.moveTo(ox + 4, oy);
            ctx.lineTo(ox + 6 + sway, oy - 9);
            ctx.stroke();
          } else if (biome === 'savannah') {
            ctx.strokeStyle = 'rgba(120, 53, 15, 0.25)';
            ctx.beginPath();
            ctx.moveTo(ox, oy);
            ctx.lineTo(ox - 5 + sway, oy - 8);
            ctx.moveTo(ox + 3, oy);
            ctx.lineTo(ox + 7 + sway, oy - 7);
            ctx.stroke();
          } else if (biome === 'arctic') {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
            ctx.beginPath();
            ctx.arc(ox, oy, 2.5, 0, Math.PI * 2);
            ctx.fill();
          } else if (biome === 'museum') {
            ctx.strokeStyle = 'rgba(120, 113, 108, 0.14)';
            ctx.strokeRect(gx + 10, gy + 10, tileSize - 20, tileSize - 20);
          }
        }
      }
    }

    // Stylized Cliff Perimeter Frame
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 24;
    ctx.strokeRect(0, 0, map.width, map.height);
  }

  private drawIceZones(ctx: CanvasRenderingContext2D, map: ArenaMap, time: number): void {
    for (const ice of map.iceZones) {
      // Snow rim
      ctx.fillStyle = '#BFDBFE';
      ctx.beginPath();
      ctx.arc(ice.x, ice.y, ice.radius + 16, 0, Math.PI * 2);
      ctx.fill();

      // Slippery Frozen Lake Surface
      const grad = ctx.createRadialGradient(ice.x - 40, ice.y - 40, 30, ice.x, ice.y, ice.radius);
      grad.addColorStop(0, '#E0F2FE');
      grad.addColorStop(0.55, '#7DD3FC');
      grad.addColorStop(1, '#38BDF8');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(ice.x, ice.y, ice.radius, 0, Math.PI * 2);
      ctx.fill();

      // Glint & Ice Cracks
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(ice.x - ice.radius * 0.45, ice.y - ice.radius * 0.2);
      ctx.lineTo(ice.x - ice.radius * 0.1, ice.y - ice.radius * 0.05);
      ctx.lineTo(ice.x + ice.radius * 0.25, ice.y - ice.radius * 0.28);
      ctx.moveTo(ice.x + ice.radius * 0.15, ice.y + ice.radius * 0.35);
      ctx.lineTo(ice.x + ice.radius * 0.45, ice.y + ice.radius * 0.2);
      ctx.stroke();

      // Subtle ice sheen sweep
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.22 + Math.sin(time * 1.4) * 0.08})`;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(ice.x, ice.y, ice.radius * 0.72, -0.8, 0.4);
      ctx.stroke();
    }
  }

  private drawInteriorsAndSpawnPedestals(
    ctx: CanvasRenderingContext2D,
    minX: number,
    minY: number,
    maxX: number,
    maxY: number,
    map: ArenaMap,
    time: number
  ): void {
    // Draw Interior Floors (Museum, Igloo, Village Houses, Forest Cave)
    for (const zone of map.interiorZones) {
      if (
        zone.x + zone.width < minX ||
        zone.x > maxX ||
        zone.y + zone.height < minY ||
        zone.y > maxY
      ) {
        continue;
      }
      ctx.fillStyle = zone.floorColor;
      ctx.fillRect(zone.x, zone.y, zone.width, zone.height);

      if (zone.id === 'museum_main_hall') {
        // Warm checkerboard marble tiles + crimson cross exhibition carpet
        ctx.fillStyle = 'rgba(217, 119, 6, 0.1)';
        const tile = 48;
        for (let tx = zone.x; tx < zone.x + zone.width; tx += tile) {
          for (let ty = zone.y; ty < zone.y + zone.height; ty += tile) {
            if (((Math.floor(tx / tile) + Math.floor(ty / tile)) & 1) === 0) {
              ctx.fillRect(tx, ty, tile, tile);
            }
          }
        }
        ctx.fillStyle = 'rgba(190, 18, 60, 0.24)';
        ctx.fillRect(2235, 1900, 330, 380);
        ctx.fillRect(2335, 1686, 130, 808);
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
        ctx.lineWidth = 3;
        ctx.strokeRect(2235, 1900, 330, 380);
      } else if (zone.id === 'forest_cave_interior') {
        const caveGrad = ctx.createRadialGradient(
          zone.x + zone.width / 2,
          zone.y + zone.height / 2,
          10,
          zone.x + zone.width / 2,
          zone.y + zone.height / 2,
          68
        );
        caveGrad.addColorStop(0, 'rgba(249, 115, 22, 0.42)');
        caveGrad.addColorStop(0.55, 'rgba(30, 41, 59, 0.85)');
        caveGrad.addColorStop(1, 'rgba(15, 23, 42, 0.92)');
        ctx.fillStyle = caveGrad;
        ctx.beginPath();
        ctx.ellipse(zone.x + zone.width / 2, zone.y + zone.height / 2, 64, 50, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Draw Non-Blocking Biome Decorative Props (rugs, tables, flowerbeds, lamps, fossil cases, hearths)
    for (const prop of map.decorativeProps) {
      if (
        prop.x + prop.width < minX - 40 ||
        prop.x - prop.width > maxX + 40 ||
        prop.y + prop.height < minY - 40 ||
        prop.y - prop.height > maxY + 40
      ) {
        continue;
      }
      ctx.save();
      if (prop.kind === 'rug' || prop.kind === 'carpet') {
        ctx.fillStyle = prop.color;
        ctx.fillRect(prop.x, prop.y, prop.width, prop.height);
        if (prop.accentColor) {
          ctx.strokeStyle = prop.accentColor;
          ctx.lineWidth = 2;
          ctx.strokeRect(prop.x + 3, prop.y + 3, Math.max(4, prop.width - 6), Math.max(4, prop.height - 6));
        }
      } else if (prop.kind === 'table' || prop.kind === 'counter' || prop.kind === 'bench') {
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(prop.x + 2, prop.y + 3, prop.width, prop.height);
        ctx.fillStyle = prop.color;
        ctx.fillRect(prop.x, prop.y, prop.width, prop.height);
        ctx.strokeStyle = prop.accentColor ?? '#451A03';
        ctx.lineWidth = 1.8;
        ctx.strokeRect(prop.x, prop.y, prop.width, prop.height);
      } else if (prop.kind === 'flowerbed') {
        ctx.fillStyle = '#57534E';
        ctx.fillRect(prop.x, prop.y, prop.width, prop.height);
        ctx.fillStyle = prop.color;
        ctx.fillRect(prop.x + 3, prop.y + 3, Math.max(4, prop.width - 6), Math.max(4, prop.height - 6));
        ctx.fillStyle = prop.accentColor ?? '#F472B6';
        for (let fx = prop.x + 10; fx < prop.x + prop.width - 6; fx += 14) {
          ctx.beginPath();
          ctx.arc(fx, prop.y + prop.height * 0.5, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (prop.kind === 'lamp') {
        ctx.fillStyle = 'rgba(253, 224, 71, 0.22)';
        ctx.beginPath();
        ctx.arc(prop.x, prop.y, 26, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = prop.color;
        ctx.beginPath();
        ctx.arc(prop.x, prop.y, 6, 0, Math.PI * 2);
        ctx.fill();
      } else if (prop.kind === 'hearth') {
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.arc(prop.x, prop.y, prop.width * 0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = prop.accentColor ?? '#FB923C';
        ctx.beginPath();
        ctx.arc(prop.x, prop.y, prop.width * 0.28 + Math.sin(time * 7) * 1.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // fossil_case, relic_pedestal, gem_cluster
        ctx.fillStyle = prop.color;
        ctx.fillRect(prop.x, prop.y, prop.width, prop.height);
        ctx.strokeStyle = prop.accentColor ?? '#FACC15';
        ctx.lineWidth = 2;
        ctx.strokeRect(prop.x, prop.y, prop.width, prop.height);
      }
      ctx.restore();
    }

    // Weapon Spawn Pedestals with Category Silhouettes (Shotgun, Spear, Bow, Grenade, Golden)
    for (const wp of map.lootSpawnManager.weaponSpawns) {
      if (wp.x < minX - 40 || wp.x > maxX + 40 || wp.y < minY - 40 || wp.y > maxY + 40) continue;
      const isGolden = wp.quality === 'golden';
      const pulse = 0.72 + Math.sin(time * 3.5 + wp.x) * 0.28;
      const catColor = isGolden
        ? '#FACC15'
        : wp.weaponCategory === 'shotgun'
          ? '#F87171'
          : wp.weaponCategory === 'spear'
            ? '#38BDF8'
            : wp.weaponCategory === 'bow'
              ? '#C084FC'
              : '#4ADE80';

      ctx.save();
      ctx.fillStyle = isGolden ? 'rgba(250, 204, 21, 0.28)' : `${catColor}29`;
      ctx.beginPath();
      ctx.arc(wp.x, wp.y, isGolden ? 26 : 19, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = isGolden ? `rgba(250, 204, 21, ${pulse})` : catColor;
      ctx.lineWidth = isGolden ? 3 : 2;
      ctx.beginPath();
      ctx.arc(wp.x, wp.y, isGolden ? 18 : 14, 0, Math.PI * 2);
      ctx.stroke();

      ctx.translate(wp.x, wp.y);
      ctx.fillStyle = catColor;
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.5;

      if (isGolden) {
        ctx.rotate(Math.sin(time * 2) * 0.2);
        ctx.fillStyle = '#FDE047';
        ctx.fillRect(-11, -4, 22, 8);
        ctx.fillStyle = '#F59E0B';
        ctx.fillRect(-5, -7, 10, 14);
      } else if (wp.weaponCategory === 'shotgun') {
        ctx.rotate(-0.45);
        ctx.fillRect(-10, -3, 18, 6);
        ctx.fillStyle = '#78350F';
        ctx.fillRect(-12, -2, 6, 6);
      } else if (wp.weaponCategory === 'spear') {
        ctx.rotate(-0.65);
        ctx.fillRect(-11, -1.5, 18, 3);
        ctx.beginPath();
        ctx.moveTo(7, -4.5);
        ctx.lineTo(13, 0);
        ctx.lineTo(7, 4.5);
        ctx.closePath();
        ctx.fill();
      } else if (wp.weaponCategory === 'bow') {
        ctx.strokeStyle = catColor;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(-2, 0, 9, -Math.PI * 0.45, Math.PI * 0.45);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-6, 0);
        ctx.lineTo(10, 0);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(0, 1, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FACC15';
        ctx.fillRect(-2, -8, 4, 3);
      }
      ctx.restore();
    }

    // Loot Spawn Pads
    for (const lp of map.lootSpawnManager.lootSpawns) {
      if (lp.x < minX - 40 || lp.x > maxX + 40 || lp.y < minY - 40 || lp.y > maxY + 40) continue;
      const color =
        lp.quality === 'golden'
          ? '#FACC15'
          : lp.quality === 'high'
            ? '#A855F7'
            : lp.quality === 'medium'
              ? '#22C55E'
              : '#94A3B8';
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(lp.x, lp.y, 13, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = `${color}44`;
      ctx.fill();
      ctx.restore();
    }
  }

  private drawWaterAndBridges(ctx: CanvasRenderingContext2D, map: ArenaMap, time: number): void {
    // Banks
    for (const w of map.waterZones) {
      ctx.fillStyle = w.biome === 'village' ? '#A8A29E' : '#D9B973';
      if (w.shape === 'circle' && w.radius) {
        ctx.beginPath();
        ctx.arc(w.x, w.y, w.radius + 12, 0, Math.PI * 2);
        ctx.fill();
      } else if (w.shape === 'rect' && w.width && w.height) {
        ctx.fillRect(w.x - 10, w.y - 10, w.width + 20, w.height + 20);
      }
    }

    // Water Surface + Animated Ripples
    for (const w of map.waterZones) {
      if (w.shape === 'circle' && w.radius) {
        ctx.fillStyle = '#0284C7';
        ctx.beginPath();
        ctx.arc(w.x, w.y, w.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.35)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(w.x, w.y, Math.max(14, w.radius - 22 + Math.sin(time * 2.2) * 5), 0, Math.PI * 2);
        ctx.stroke();
      } else if (w.shape === 'rect' && w.width && w.height) {
        ctx.fillStyle = '#0369A1';
        ctx.fillRect(w.x, w.y, w.width, w.height);
        ctx.fillStyle = '#0EA5E9';
        ctx.fillRect(w.x + 6, w.y + 6, w.width - 12, w.height - 12);

        ctx.strokeStyle = 'rgba(224, 242, 254, 0.35)';
        ctx.lineWidth = 2;
        const waveShift = (time * 32) % 60;
        for (let rx = w.x + 24 + waveShift; rx < w.x + w.width - 20; rx += 90) {
          const ry = w.y + w.height * 0.5 + Math.sin(time * 2 + rx * 0.03) * 14;
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx + 26, ry);
          ctx.stroke();
        }
      }
    }

    // Bridges (Timber planks + Village central stone deck)
    for (const b of map.bridges) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.fillRect(b.x + 6, b.y + 8, b.width, b.height);

      const isCentralPlaza = b.id === 'bridge_village_plaza';
      ctx.fillStyle = isCentralPlaza ? '#CBD5E1' : '#92400E';
      ctx.fillRect(b.x, b.y, b.width, b.height);

      ctx.strokeStyle = isCentralPlaza ? '#64748B' : '#451A03';
      ctx.lineWidth = 3;
      ctx.strokeRect(b.x, b.y, b.width, b.height);

      if (!isCentralPlaza) {
        const step = 20;
        ctx.lineWidth = 2;
        if (b.vertical) {
          for (let py = b.y + step; py < b.y + b.height; py += step) {
            ctx.beginPath();
            ctx.moveTo(b.x, py);
            ctx.lineTo(b.x + b.width, py);
            ctx.stroke();
          }
        } else {
          for (let px = b.x + step; px < b.x + b.width; px += step) {
            ctx.beginPath();
            ctx.moveTo(px, b.y);
            ctx.lineTo(px, b.y + b.height);
            ctx.stroke();
          }
        }
      }
    }
  }

  private drawWaterfalls(ctx: CanvasRenderingContext2D, map: ArenaMap, time: number): void {
    for (const wf of map.waterfalls) {
      // Cliff ledge behind waterfall
      ctx.fillStyle = '#78350F';
      ctx.fillRect(wf.x - 10, wf.y - 18, wf.width + 20, 28);

      // Animated cascading water streams
      const grad = ctx.createLinearGradient(wf.x, wf.y, wf.x, wf.y + wf.height);
      grad.addColorStop(0, '#38BDF8');
      grad.addColorStop(0.6, '#7DD3FC');
      grad.addColorStop(1, '#E0F2FE');
      ctx.fillStyle = grad;
      ctx.fillRect(wf.x, wf.y, wf.width, wf.height);

      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      const offset = (time * 130) % 28;
      for (let sx = wf.x + 12; sx < wf.x + wf.width - 8; sx += 22) {
        for (let sy = wf.y + offset; sy < wf.y + wf.height - 6; sy += 28) {
          ctx.fillRect(sx, sy, 6, 14);
        }
      }

      // Splash foam at base
      ctx.fillStyle = 'rgba(240, 249, 255, 0.8)';
      ctx.beginPath();
      ctx.ellipse(
        wf.x + wf.width * 0.5,
        wf.y + wf.height,
        wf.width * 0.58 + Math.sin(time * 6) * 5,
        16,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
  }

  private drawHazards(
    ctx: CanvasRenderingContext2D,
    hazards: GroundHazard[],
    time: number,
    player: Fighter | null
  ): void {
    for (const h of hazards) {
      const alpha = Math.min(0.85, h.life / h.maxLife + 0.2);
      if (h.type === 'ice') {
        ctx.fillStyle = `rgba(56, 189, 248, ${alpha * 0.45})`;
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
        ctx.fill();
      } else if (h.type === 'poison') {
        ctx.fillStyle = `rgba(132, 204, 22, ${alpha * 0.38})`;
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
        ctx.fill();
      } else if (h.type === 'ink') {
        // Faye multi-lobe ink splash puddle + splatter droplets
        ctx.save();
        ctx.fillStyle = `rgba(88, 28, 135, ${alpha * 0.62})`;
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgba(219, 39, 119, ${alpha * 0.42})`;
        for (let d = 0; d < 6; d++) {
          const da = (d / 6) * Math.PI * 2 + 0.4;
          ctx.beginPath();
          ctx.arc(h.x + Math.cos(da) * h.radius * 0.72, h.y + Math.sin(da) * h.radius * 0.72, 10 + (d % 3) * 4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      } else if (h.type === 'music') {
        ctx.strokeStyle = `rgba(167, 139, 250, ${alpha * 0.7})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
        ctx.stroke();
      } else if (h.type === 'quill') {
        const isFriendly = player && h.ownerId === player.id;
        const distPlayer = player ? Math.hypot(h.x - player.x, h.y - player.y) : Infinity;
        // Hidden thorn traps: visible to owner, hidden from enemies until right next to them
        if (!isFriendly && distPlayer > 82) continue;
        ctx.save();
        ctx.globalAlpha = isFriendly ? 0.92 : Math.max(0.28, 1 - distPlayer / 90);
        // Jagged thorn star spikes
        ctx.fillStyle = isFriendly ? '#D97706' : '#DC2626';
        ctx.beginPath();
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * Math.PI * 2 + time * 0.8;
          const r = k % 2 === 0 ? 15 : 8;
          const px = h.x + Math.cos(a) * r;
          const py = h.y + Math.sin(a) * r;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#FEF3C7';
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.restore();
      } else if (h.type === 'egg') {
        ctx.fillStyle = '#FCE7F3';
        ctx.beginPath();
        ctx.ellipse(h.x, h.y, 12, 15, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#EC4899';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (h.type === 'wall') {
        // Betsy constructible & upgradeable timber wall with growth bounce
        const lvl = h.level ?? 1;
        const age = h.maxLife - h.life;
        const buildScale = age < 0.25 ? 0.65 + (age / 0.25) * 0.35 : 1;
        ctx.save();
        ctx.translate(h.x, h.y);
        ctx.scale(buildScale, buildScale);
        ctx.fillStyle = lvl >= 3 ? '#451A03' : lvl === 2 ? '#6B2F0B' : '#78350F';
        ctx.beginPath();
        ctx.arc(0, 0, h.radius, 0, Math.PI * 2);
        ctx.fill();
        // Timber plank seams
        ctx.strokeStyle = '#451A03';
        ctx.lineWidth = 2;
        for (const ox of [-h.radius * 0.42, 0, h.radius * 0.42]) {
          ctx.beginPath();
          ctx.moveTo(ox, -h.radius * 0.72);
          ctx.lineTo(ox, h.radius * 0.72);
          ctx.stroke();
        }
        ctx.strokeStyle = h.reflects ? '#38BDF8' : '#D97706';
        ctx.lineWidth = 2.5 + lvl;
        ctx.beginPath();
        ctx.arc(0, 0, h.radius, 0, Math.PI * 2);
        ctx.stroke();
        if (lvl > 1) {
          ctx.strokeStyle = '#FCD34D';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(0, 0, h.radius - 6, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      } else if (h.type === 'scarecrow' || h.type === 'hive') {
        ctx.strokeStyle = `${h.color}55`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = h.color;
        ctx.beginPath();
        ctx.arc(h.x, h.y, 18 + Math.sin(time * 5) * 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }
    }
  }

  private drawLowerObstacles(
    ctx: CanvasRenderingContext2D,
    minX: number,
    minY: number,
    maxX: number,
    maxY: number,
    map: ArenaMap,
    time: number
  ): void {
    const visibleObs = map.collisionManager.queryObstacles(
      (minX + maxX) * 0.5,
      (minY + maxY) * 0.5,
      Math.max(maxX - minX, maxY - minY) * 0.65
    );

    for (const obs of visibleObs) {
      if (obs.type === 'rock' || obs.type === 'cave') {
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.beginPath();
        ctx.ellipse(obs.x + 5, obs.y + 8, obs.radius, obs.radius * 0.88, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = obs.biome === 'savannah' ? '#92400E' : obs.type === 'cave' ? '#334155' : '#64748B';
        ctx.beginPath();
        ctx.arc(obs.x, obs.y, obs.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = obs.biome === 'savannah' ? '#B45309' : obs.type === 'cave' ? '#475569' : '#94A3B8';
        ctx.beginPath();
        ctx.arc(obs.x - obs.radius * 0.22, obs.y - obs.radius * 0.22, obs.radius * 0.56, 0, Math.PI * 2);
        ctx.fill();
      } else if (obs.type === 'iceberg') {
        ctx.fillStyle = 'rgba(14, 116, 144, 0.25)';
        ctx.beginPath();
        ctx.ellipse(obs.x + 6, obs.y + 8, obs.radius, obs.radius * 0.85, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#BAE6FD';
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + 0.2;
          const r = obs.radius * (i % 2 === 0 ? 1.0 : 0.78);
          const px = obs.x + Math.cos(a) * r;
          const py = obs.y + Math.sin(a) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#F0F9FF';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      } else if (obs.type === 'igloo_wall') {
        ctx.fillStyle = '#BAE6FD';
        ctx.beginPath();
        ctx.arc(obs.x, obs.y, obs.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#E0F2FE';
        ctx.lineWidth = 3;
        ctx.stroke();
      } else if (obs.type === 'stump') {
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.beginPath();
        ctx.arc(obs.x + 3, obs.y + 5, obs.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#78350F';
        ctx.beginPath();
        ctx.arc(obs.x, obs.y, obs.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#D97706';
        ctx.beginPath();
        ctx.arc(obs.x, obs.y, obs.radius * 0.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#92400E';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(obs.x, obs.y, obs.radius * 0.4, 0, Math.PI * 2);
        ctx.stroke();
      } else if (obs.type === 'log' && obs.width && obs.height) {
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.fillRect(obs.x + 4, obs.y + 6, obs.width, obs.height);
        ctx.fillStyle = '#78350F';
        ctx.fillRect(obs.x, obs.y, obs.width, obs.height);
        ctx.strokeStyle = '#451A03';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(obs.x, obs.y, obs.width, obs.height);
      } else if (obs.type === 'pillar') {
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.beginPath();
        ctx.arc(obs.x + 5, obs.y + 6, obs.radius + 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#E2E8F0';
        ctx.beginPath();
        ctx.arc(obs.x, obs.y, obs.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#64748B';
        ctx.lineWidth = 3;
        ctx.stroke();
      } else if (obs.type === 'display_stand' && obs.width && obs.height) {
        ctx.fillStyle = '#475569';
        ctx.fillRect(obs.x, obs.y, obs.width, obs.height);
        ctx.fillStyle = '#FDE047';
        ctx.beginPath();
        ctx.arc(obs.x + obs.width * 0.5, obs.y + obs.height * 0.5, 8, 0, Math.PI * 2);
        ctx.fill();
      } else if (obs.type === 'glass_display' && obs.width && obs.height) {
        // Destructible glass display protecting Golden Weapon placeholder
        ctx.save();
        ctx.fillStyle = obs.hitFlash > 0 ? 'rgba(255, 255, 255, 0.7)' : 'rgba(56, 189, 248, 0.34)';
        ctx.fillRect(obs.x, obs.y, obs.width, obs.height);
        ctx.strokeStyle = '#BAE6FD';
        ctx.lineWidth = 3.5;
        ctx.strokeRect(obs.x, obs.y, obs.width, obs.height);

        // Specular diagonal glass gleam & crack lines if damaged
        ctx.strokeStyle = 'rgba(255,255,255,0.65)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(obs.x + 10, obs.y + 18);
        ctx.lineTo(obs.x + 28, obs.y + 8);
        ctx.stroke();

        if (obs.hp < obs.maxHp) {
          ctx.strokeStyle = '#E0F2FE';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(obs.x + obs.width * 0.2, obs.y + obs.height * 0.2);
          ctx.lineTo(obs.x + obs.width * 0.55, obs.y + obs.height * 0.5);
          ctx.lineTo(obs.x + obs.width * 0.85, obs.y + obs.height * 0.35);
          ctx.stroke();

          // HP bar above glass case
          const pct = Math.max(0, obs.hp / obs.maxHp);
          ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
          ctx.fillRect(obs.x, obs.y - 12, obs.width, 6);
          ctx.fillStyle = '#38BDF8';
          ctx.fillRect(obs.x + 1, obs.y - 11, (obs.width - 2) * pct, 4);
        }
        ctx.restore();
      } else if ((obs.type === 'wall' || obs.type === 'house_wall') && obs.width && obs.height) {
        ctx.fillStyle = 'rgba(0,0,0,0.26)';
        ctx.fillRect(obs.x + 5, obs.y + 7, obs.width, obs.height);
        ctx.fillStyle = obs.type === 'wall' ? '#D97706' : '#92400E';
        ctx.fillRect(obs.x, obs.y, obs.width, obs.height);
        // Sunlit top cap for 2.5D depth
        ctx.fillStyle = obs.type === 'wall' ? '#F59E0B' : '#B45309';
        ctx.fillRect(obs.x + 2, obs.y + 2, Math.max(2, obs.width - 4), Math.max(2, obs.height - 6));
        ctx.strokeStyle = obs.type === 'wall' ? '#78350F' : '#451A03';
        ctx.lineWidth = 2;
        ctx.strokeRect(obs.x, obs.y, obs.width, obs.height);
      } else if (obs.type === 'mesa' && obs.width && obs.height) {
        // Stylized 2.5D Flat-Topped Savannah Canyon Mesa
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.beginPath();
        ctx.roundRect(obs.x + 6, obs.y + 10, obs.width, obs.height, 22);
        ctx.fill();

        // Canyon side face
        ctx.fillStyle = '#9A3412';
        ctx.beginPath();
        ctx.roundRect(obs.x, obs.y, obs.width, obs.height, 20);
        ctx.fill();

        // Sunlit plateau top
        ctx.fillStyle = '#EA580C';
        ctx.beginPath();
        ctx.roundRect(obs.x + 6, obs.y + 4, obs.width - 12, obs.height - 16, 16);
        ctx.fill();
        ctx.fillStyle = '#FB923C';
        ctx.beginPath();
        ctx.roundRect(obs.x + 12, obs.y + 8, obs.width - 24, obs.height - 26, 12);
        ctx.fill();
      } else if (obs.type === 'chest') {
        const s = obs.radius * 1.7;
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.fillRect(obs.x - s / 2 + 3, obs.y - s / 2 + 5, s, s * 0.86);
        ctx.fillStyle = obs.hitFlash > 0 ? '#FEF08A' : '#92400E';
        ctx.fillRect(obs.x - s / 2, obs.y - s / 2, s, s * 0.85);
        ctx.strokeStyle = '#FACC15';
        ctx.lineWidth = 3;
        ctx.strokeRect(obs.x - s / 2, obs.y - s / 2, s, s * 0.85);
        // Gold clasp
        ctx.fillStyle = '#FDE047';
        ctx.fillRect(obs.x - 4, obs.y - 4, 8, 8);
      } else if (obs.type === 'golden_stump') {
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.beginPath();
        ctx.arc(obs.x + 5, obs.y + 7, obs.radius + 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = obs.hitFlash > 0 ? '#FDE68A' : '#78350F';
        ctx.beginPath();
        ctx.arc(obs.x, obs.y, obs.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#F59E0B';
        ctx.beginPath();
        ctx.arc(obs.x, obs.y, obs.radius * 0.72, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FDE047';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.font = '900 26px "Outfit", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#FFFBEB';
        ctx.fillText('?', obs.x, obs.y + 1);
        ctx.textBaseline = 'alphabetic';
      } else if (obs.type === 'lion_statue') {
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.fillRect(obs.x - 24, obs.y - 20, 52, 46);
        ctx.fillStyle = '#94A3B8';
        ctx.fillRect(obs.x - 24, obs.y - 24, 48, 48);
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(obs.x - 24, obs.y - 24, 48, 48);
        // Golden Lion Head & Mane
        ctx.fillStyle = '#B45309';
        ctx.beginPath();
        ctx.arc(obs.x, obs.y, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FACC15';
        ctx.beginPath();
        ctx.arc(obs.x, obs.y + 2, 10, 0, Math.PI * 2);
        ctx.fill();
      } else if (obs.type === 'fountain') {
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.beginPath();
        ctx.arc(obs.x + 4, obs.y + 6, obs.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#CBD5E1';
        ctx.beginPath();
        ctx.arc(obs.x, obs.y, obs.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0EA5E9';
        ctx.beginPath();
        ctx.arc(obs.x, obs.y, obs.radius * 0.76, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#E2E8F0';
        ctx.beginPath();
        ctx.arc(obs.x, obs.y, obs.radius * 0.28, 0, Math.PI * 2);
        ctx.fill();
        // Animated water arcs
        ctx.strokeStyle = 'rgba(224, 242, 254, 0.85)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(obs.x, obs.y, obs.radius * (0.45 + ((time * 0.8) % 0.3)), 0, Math.PI * 2);
        ctx.stroke();
      } else if (obs.type === 'crate') {
        const s = obs.radius * 1.6;
        ctx.fillStyle = obs.hitFlash > 0 ? '#FDE68A' : '#B45309';
        ctx.fillRect(obs.x - s / 2, obs.y - s / 2, s, s);
        ctx.strokeStyle = '#451A03';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(obs.x - s / 2, obs.y - s / 2, s, s);
      } else if (obs.type === 'barrel') {
        ctx.fillStyle = obs.hitFlash > 0 ? '#FCA5A5' : '#DC2626';
        ctx.beginPath();
        ctx.arc(obs.x, obs.y, obs.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FACC15';
        ctx.beginPath();
        ctx.arc(obs.x, obs.y, obs.radius * 0.4, 0, Math.PI * 2);
        ctx.fill();
      } else if (obs.type === 'tree') {
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.beginPath();
        ctx.ellipse(obs.x + 12, obs.y + 14, obs.radius * 1.45, obs.radius * 1.25, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#78350F';
        ctx.beginPath();
        ctx.arc(obs.x, obs.y, obs.radius * 0.56, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private drawCanopiesAndRoofs(
    ctx: CanvasRenderingContext2D,
    minX: number,
    minY: number,
    maxX: number,
    maxY: number,
    map: ArenaMap,
    player: Fighter | null
  ): void {
    // 1. Overlapping Tree Canopies
    const nearby = map.collisionManager.queryObstacles(
      (minX + maxX) * 0.5,
      (minY + maxY) * 0.5,
      Math.max(maxX - minX, maxY - minY) * 0.72
    );

    for (const obs of nearby) {
      if (obs.type !== 'tree') continue;
      const canopyR = obs.radius * 1.95;
      let alpha = 0.94;
      if (player && (player.forestHidden || Math.hypot(player.x - obs.x, player.y - obs.y) < canopyR + 40)) {
        alpha = 0.42;
      }

      ctx.save();
      ctx.globalAlpha = alpha;
      const isSnowPine = obs.variant === 1 && obs.biome === 'arctic';
      const isCherryBlossom = obs.variant === 2 && obs.biome === 'village';
      const isAcacia = obs.variant === 3 && obs.biome === 'savannah';
      if (isSnowPine) {
        ctx.fillStyle = '#0F766E';
        ctx.beginPath();
        ctx.arc(obs.x, obs.y - 6, canopyR * 0.92, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#E0F2FE';
        ctx.beginPath();
        ctx.arc(obs.x - 4, obs.y - 12, canopyR * 0.58, 0, Math.PI * 2);
        ctx.fill();
      } else if (isCherryBlossom) {
        ctx.fillStyle = '#DB2777';
        ctx.beginPath();
        ctx.arc(obs.x, obs.y - 6, canopyR * 0.96, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#F472B6';
        ctx.beginPath();
        ctx.arc(obs.x - 4, obs.y - 10, canopyR * 0.72, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FBCFE8';
        ctx.beginPath();
        ctx.arc(obs.x - 8, obs.y - 14, canopyR * 0.42, 0, Math.PI * 2);
        ctx.fill();
      } else if (isAcacia) {
        ctx.fillStyle = '#854D0E';
        ctx.beginPath();
        ctx.ellipse(obs.x, obs.y - 8, canopyR * 1.25, canopyR * 0.78, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#CA8A04';
        ctx.beginPath();
        ctx.ellipse(obs.x - 4, obs.y - 12, canopyR * 1.0, canopyR * 0.6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#A3E635';
        ctx.beginPath();
        ctx.ellipse(obs.x - 6, obs.y - 15, canopyR * 0.6, canopyR * 0.38, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#14532D';
        ctx.beginPath();
        ctx.arc(obs.x, obs.y - 6, canopyR, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#166534';
        ctx.beginPath();
        ctx.arc(obs.x - 4, obs.y - 10, canopyR * 0.76, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#22C55E';
        ctx.beginPath();
        ctx.arc(obs.x - 8, obs.y - 14, canopyR * 0.44, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 2. Soft Forest Canopy Concealment Mist Zone Hint
    for (const cz of map.canopyZones) {
      if (
        cz.x + cz.radius < minX ||
        cz.x - cz.radius > maxX ||
        cz.y + cz.radius < minY ||
        cz.y - cz.radius > maxY
      ) {
        continue;
      }
      const playerInside =
        player !== null && Math.hypot(player.x - cz.x, player.y - cz.y) <= cz.radius;
      ctx.save();
      ctx.strokeStyle = playerInside ? 'rgba(74, 222, 128, 0.55)' : 'rgba(20, 83, 45, 0.35)';
      ctx.lineWidth = 3;
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.arc(cz.x, cz.y, cz.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 3. Museum North Rotunda Blue Glass Dome (2400, 1790)
    const domeCenter = { x: 2400, y: 1790 };
    if (
      domeCenter.x + 170 >= minX &&
      domeCenter.x - 170 <= maxX &&
      domeCenter.y + 170 >= minY &&
      domeCenter.y - 170 <= maxY
    ) {
      const playerUnderDome =
        player !== null && Math.hypot(player.x - domeCenter.x, player.y - domeCenter.y) < 175;
      ctx.save();
      ctx.globalAlpha = playerUnderDome ? 0.22 : 0.86;
      const domeGrad = ctx.createRadialGradient(
        domeCenter.x - 36,
        domeCenter.y - 36,
        18,
        domeCenter.x,
        domeCenter.y,
        142
      );
      domeGrad.addColorStop(0, '#BAE6FD');
      domeGrad.addColorStop(0.55, '#38BDF8');
      domeGrad.addColorStop(1, '#0369A1');
      ctx.fillStyle = domeGrad;
      ctx.beginPath();
      ctx.arc(domeCenter.x, domeCenter.y, 138, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 5;
      ctx.stroke();
      // Glass dome ribs
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.55)';
      ctx.lineWidth = 2;
      for (let r = 0; r < 6; r++) {
        const ra = (r / 6) * Math.PI;
        ctx.beginPath();
        ctx.moveTo(domeCenter.x + Math.cos(ra) * 136, domeCenter.y + Math.sin(ra) * 136);
        ctx.lineTo(domeCenter.x - Math.cos(ra) * 136, domeCenter.y - Math.sin(ra) * 136);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 4. Arctic Central Crystal Igloo Dome Roof (2400, 3740)
    const iglooCenter = { x: 2400, y: 3740 };
    const playerInIgloo =
      player !== null && Math.hypot(player.x - iglooCenter.x, player.y - iglooCenter.y) < 168;
    ctx.save();
    ctx.globalAlpha = playerInIgloo ? 0.22 : 0.88;
    const iglooGrad = ctx.createRadialGradient(
      iglooCenter.x - 32,
      iglooCenter.y - 32,
      16,
      iglooCenter.x,
      iglooCenter.y,
      144
    );
    iglooGrad.addColorStop(0, '#F0F9FF');
    iglooGrad.addColorStop(0.65, '#BAE6FD');
    iglooGrad.addColorStop(1, '#7DD3FC');
    ctx.fillStyle = iglooGrad;
    ctx.beginPath();
    ctx.arc(iglooCenter.x, iglooCenter.y, 142, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(iglooCenter.x, iglooCenter.y, 95, 0, Math.PI * 2);
    ctx.arc(iglooCenter.x, iglooCenter.y, 50, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // 5. Village Enterable House Roofs (fade translucent when player enters interior)
    for (const roof of map.houseRoofs) {
      if (
        roof.x + roof.width < minX ||
        roof.x > maxX ||
        roof.y + roof.height < minY ||
        roof.y > maxY
      ) {
        continue;
      }
      const playerInside =
        player !== null &&
        player.x >= roof.x &&
        player.x <= roof.x + roof.width &&
        player.y >= roof.y &&
        player.y <= roof.y + roof.height;

      ctx.save();
      ctx.globalAlpha = playerInside ? 0.16 : 0.94;
      ctx.fillStyle = roof.roofColor;
      ctx.fillRect(roof.x - 8, roof.y - 8, roof.width + 16, roof.height + 16);
      ctx.strokeStyle = roof.trimColor;
      ctx.lineWidth = 4;
      ctx.strokeRect(roof.x - 8, roof.y - 8, roof.width + 16, roof.height + 16);

      // Pitched ridge line & tile ribs
      ctx.beginPath();
      ctx.moveTo(roof.x + 12, roof.y + roof.height * 0.5);
      ctx.lineTo(roof.x + roof.width - 12, roof.y + roof.height * 0.5);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawBushes(
    ctx: CanvasRenderingContext2D,
    minX: number,
    minY: number,
    maxX: number,
    maxY: number,
    map: ArenaMap,
    player: Fighter | null,
    time: number
  ): void {
    for (const bush of map.bushes) {
      if (
        bush.x + bush.radius < minX ||
        bush.x - bush.radius > maxX ||
        bush.y + bush.radius < minY ||
        bush.y - bush.radius > maxY
      ) {
        continue;
      }
      const playerInside =
        player !== null && Math.hypot(player.x - bush.x, player.y - bush.y) <= bush.radius + player.radius * 0.5;
      ctx.save();
      ctx.globalAlpha = playerInside ? 0.42 : 0.92;
      const sway = Math.sin(time * 1.8 + bush.x * 0.05) * 2;
      const isSav = bush.biome === 'savannah';
      const isArctic = bush.biome === 'arctic';
      ctx.fillStyle = isSav ? '#A16207' : isArctic ? '#0F766E' : '#15803D';
      ctx.beginPath();
      ctx.arc(bush.x + sway, bush.y, bush.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = isSav ? '#CA8A04' : isArctic ? '#5EEAD4' : '#22C55E';
      ctx.beginPath();
      ctx.arc(bush.x - bush.radius * 0.28 + sway, bush.y - bush.radius * 0.22, bush.radius * 0.62, 0, Math.PI * 2);
      ctx.arc(bush.x + bush.radius * 0.3 + sway, bush.y + bush.radius * 0.15, bush.radius * 0.54, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawFighters(
    ctx: CanvasRenderingContext2D,
    fighters: Fighter[],
    player: Fighter | null,
    map: ArenaMap,
    time: number
  ): void {
    const sorted = [...fighters].filter((f) => f.alive).sort((a, b) => a.y - b.y);
    const observer = player
      ? {
          id: player.id,
          ownerId: player.ownerId,
          teamId: player.teamId,
          x: player.x,
          y: player.y,
          inBush: player.inBush,
          forestHidden: player.forestHidden,
          charId: player.charDef.id,
        }
      : null;

    for (const f of sorted) {
      const vis = map.concealmentManager.canObserverSeeTarget(observer, f);
      if (!vis.visible) {
        // Completely hide character model, shadow, health bar, player name, and targeting indicators
        continue;
      }

      const sameTeam = player !== null && player.teamId !== undefined && f.teamId === player.teamId;
      const isFriendly = player !== null && (f.id === player.id || f.ownerId === player.id || sameTeam);
      let renderAlpha = vis.alpha;

      let elevation = 0;
      let airScale = 1;
      if (f.airborneTimer > 0) {
        const prog = 1 - f.airborneTimer / f.airborneDuration;
        if (f.airborneType === 'burrow') {
          renderAlpha *= 0.28;
          // Nina swirling underground burrow dirt mound ring
          ctx.save();
          ctx.fillStyle = 'rgba(120, 113, 108, 0.72)';
          ctx.beginPath();
          ctx.ellipse(f.x, f.y + 4, f.radius * 0.95, f.radius * 0.65, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#D6D3D1';
          ctx.lineWidth = 2;
          ctx.arc(f.x, f.y + 4, f.radius * 0.95, time * 6, time * 6 + Math.PI * 1.2);
          ctx.stroke();
          ctx.restore();
        } else {
          elevation = Math.sin(prog * Math.PI) * (f.airborneType === 'swoop' ? 92 : 48);
          airScale = 1 + Math.sin(prog * Math.PI) * 0.35;
        }
      } else if (f.perchTimer > 0) {
        elevation = 24;
        airScale = 1.12;
      } else if (f.charDef.id === 'frank' && (f.inWater || f.waterCharge > 0)) {
        airScale = 1 + Math.max(f.inWater ? 0.24 : 0, f.waterCharge * 0.24);
      } else if (f.charDef.id === 'buddy' && f.flightMode) {
        elevation = 14 + Math.sin(time * 7) * 3;
        airScale = 1.1;
      } else if (f.minionKind === 'joey') {
        // Molly's Joey playful bounce hop while moving
        const moving = Math.hypot(f.vx, f.vy) > 15;
        elevation = moving ? Math.abs(Math.sin(f.walkPhase * 1.1)) * 9 : Math.abs(Math.sin(time * 4)) * 3;
      }

      // Shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
      ctx.beginPath();
      ctx.ellipse(f.x + 2, f.y + 8, f.radius * 1.05, f.radius * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();

      // Larry translucent camo shimmer ring
      if (f.stealthTimer > 0 && isFriendly) {
        ctx.save();
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.55)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.radius + 6, time * 2, time * 2 + Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      // Pepper High Ground rotating binocular observation radar
      if (f.charDef.id === 'pepper' && f.highGroundTimer > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.45)';
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.arc(f.x, f.y - elevation, f.radius + 18, time * 1.8, time * 1.8 + Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      // Pepper Bush-Sight observation cue over hidden enemies detected inside bushes/canopies
      if (
        player &&
        player.charDef.id === 'pepper' &&
        !isFriendly &&
        (f.inBush || f.forestHidden)
      ) {
        ctx.save();
        ctx.strokeStyle = '#FACC15';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(f.x, f.y - elevation, f.radius + 9, 0, Math.PI * 2);
        ctx.stroke();
        ctx.font = '800 10px "Outfit", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#FDE047';
        ctx.fillText('SPOTTED', f.x, f.y - elevation - f.radius - 28);
        ctx.restore();
      }

      if (f.teamId !== undefined) {
        const teamColors = ['#38BDF8', '#FB7185', '#FACC15'];
        ctx.strokeStyle = teamColors[f.teamId % teamColors.length];
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.radius + 9, 0, Math.PI * 2);
        ctx.stroke();
      }

      const currentSlot = f.weaponSlots[f.activeWeaponIdx];
      if (currentSlot?.tier === 'golden') {
        ctx.save();
        ctx.strokeStyle = `rgba(250, 204, 21, ${0.6 + Math.sin(time * 6) * 0.25})`;
        ctx.lineWidth = 2.6;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.arc(f.x, f.y - elevation, f.radius + 12, time * 2, time * 2 + Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      if (f.isPlayer) {
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.75)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.radius + 7, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (f.shield > 0 || f.invulnTimer > 0) {
        ctx.strokeStyle = f.invulnTimer > 0 ? '#38BDF8' : '#60A5FA';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(f.x, f.y - elevation, f.radius + 4, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Special Energy Barrier Dome
      if (f.barrierHp > 0 && f.barrierTimer > 0) {
        ctx.save();
        ctx.strokeStyle = '#E879F9';
        ctx.fillStyle = 'rgba(168, 85, 247, 0.14)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2 + time * 1.4;
          const bx = f.x + Math.cos(a) * (f.radius + 11);
          const by = f.y - elevation + Math.sin(a) * (f.radius + 11);
          if (k === 0) ctx.moveTo(bx, by);
          else ctx.lineTo(bx, by);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      const spd = Math.hypot(f.vx, f.vy);
      const runIntensity =
        f.dashTimer > 0 || spd > f.charDef.speed * 0.86
          ? 1.0
          : spd > 12
            ? 0.5
            : 0;

      ctx.save();
      ctx.globalAlpha = renderAlpha;
      ctx.translate(f.x, f.y - elevation);
      ctx.scale(airScale, airScale);
      ctx.rotate(f.angle);

      const activeWeaponId =
        f.activeWeaponIdx === 3 && f.chameleonWeaponTimer > 0 && f.chameleonSlot
          ? f.chameleonSlot.weaponId
          : (f.weaponSlots[f.activeWeaponIdx]?.weaponId ?? 'bow');
      const thrustOffset = f.thrustAnimTimer > 0 ? Math.sin((f.thrustAnimTimer / 0.22) * Math.PI) * 18 : 0;
      drawAnimalCharacter(ctx, f.charDef, activeWeaponId, {
        walkPhase: f.walkPhase,
        idlePhase: f.idlePhase,
        recoil: f.recoil,
        hitFlash: f.hitFlash,
        shellActive: f.shellTimer > 0,
        frenzyActive: f.frenzyTimer > 0 || f.rageTimer > 0,
        frozen: f.slowTimer > 0 || f.chillStacks > 0,
        poisoned: f.poisonTimer > 0,
        radius: f.radius,
        bowCharge: f.bowCharge,
        thrustOffset,
        runIntensity,
        attackSwing: f.attackSwingTimer,
        weaponSwitch: f.weaponSwitchTimer,
        knockback: f.knockbackTimer,
        abilityActive: f.abilityAnimTimer,
        abilityComplete: f.abilityCompleteTimer,
        healFlash: f.healFlashTimer,
        shieldFlash: f.shieldFlashTimer,
        victory: f.victoryTimer,
        flightWings: f.charDef.id === 'buddy' && f.flightMode,
        swoopWings: f.charDef.id === 'henry' && f.airborneType === 'swoop' && f.airborneTimer > 0,
        highGround: f.charDef.id === 'pepper' && f.highGroundTimer > 0,
        waterCharge: f.charDef.id === 'frank' ? f.waterCharge : 0,
      });
      ctx.restore();

      // Henry crimson life-drain beam connecting to enemies during Vampire Flight
      if (f.charDef.id === 'henry' && f.airborneType === 'swoop' && f.airborneTimer > 0) {
        for (const drainedId of f.dashHitIds) {
          const target = fighters.find((o) => o.id === drainedId && o.alive);
          if (!target) continue;
          ctx.save();
          ctx.strokeStyle = 'rgba(239, 68, 68, 0.85)';
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.moveTo(f.x, f.y - elevation);
          ctx.lineTo(target.x, target.y);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Bow Charge Arc when drawing
      if (f.isChargingBow && f.bowCharge > 0.02) {
        ctx.save();
        ctx.strokeStyle = f.bowCharge >= 0.9 ? '#FACC15' : '#FB923C';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(f.x, f.y - elevation, f.radius + 13, f.angle - 0.55 * f.bowCharge, f.angle + 0.55 * f.bowCharge);
        ctx.stroke();
        ctx.restore();
      }

      const barY = f.y - elevation - f.radius - 18;
      const barW = f.isMinion ? 30 : 50;
      const barH = 6;
      const hpPct = Math.max(0, Math.min(1, f.hp / f.maxHp));
      const shieldPct = f.maxShield > 0 && f.shield > 0 ? Math.min(1, f.shield / f.maxShield) : 0;
      const barrierPct = f.barrierMaxHp > 0 && f.barrierHp > 0 ? Math.min(1, f.barrierHp / f.barrierMaxHp) : 0;

      ctx.save();
      ctx.globalAlpha = Math.max(0.65, renderAlpha);
      if (!f.isMinion) {
        ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fillText(f.name, f.x + 1, barY - 7);
        ctx.fillStyle = f.isPlayer ? '#FDE047' : isFriendly ? '#C084FC' : '#F8FAFC';
        ctx.fillText(f.name, f.x, barY - 8);
      }

      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(f.x - barW / 2 - 1, barY - 1, barW + 2, barH + 2);
      ctx.fillStyle = f.isPlayer ? '#10B981' : isFriendly ? '#A855F7' : '#EF4444';
      ctx.fillRect(f.x - barW / 2, barY, barW * hpPct, barH);
      if (shieldPct > 0) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(f.x - barW / 2 - 1, barY - 5, barW + 2, 3.5);
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(f.x - barW / 2, barY - 4.5, barW * shieldPct, 2.5);
      }
      if (barrierPct > 0) {
        ctx.fillStyle = '#E879F9';
        ctx.fillRect(f.x - barW / 2, barY - 7.5, barW * barrierPct, 2);
      }

      if (f.isPlayer && (f.forestHidden || f.inBush || f.stealthTimer > 0 || f.bushExitStealthTimer > 0)) {
        ctx.globalAlpha = 0.78 + Math.sin(time * 5) * 0.22;
        ctx.font = '700 10px "Outfit", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle =
          f.stealthTimer > 0 || f.bushExitStealthTimer > 0
            ? '#A5B4FC'
            : f.forestHidden
              ? '#4ADE80'
              : '#86EFAC';
        ctx.fillText(
          f.stealthTimer > 0 || f.bushExitStealthTimer > 0
            ? 'STEALTH'
            : f.forestHidden
              ? 'FOREST HIDDEN'
              : 'HIDDEN',
          f.x,
          barY - 17
        );
      }
      ctx.restore();
    }
  }

  private drawGuards(
    ctx: CanvasRenderingContext2D,
    guards: GuardEntity[],
    player: Fighter | null,
    map: ArenaMap,
    time: number
  ): void {
    for (const g of guards) {
      if (g.state === 'DEFEAT') continue;
      // Hide guards patrolling deep in forest canopies if opposing observer is outside or blind
      if (player && map.concealmentManager.isPointInCanopy(g.x, g.y)) {
        const d = Math.hypot(g.x - player.x, g.y - player.y);
        if (d > 260) continue;
      }

      ctx.save();
      // Shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
      ctx.beginPath();
      ctx.ellipse(g.x + 2, g.y + 8, g.radius * 1.05, g.radius * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();

      // Armored Guard Body
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(g.angle);

      // Guard Spear & Shield
      ctx.fillStyle = '#475569';
      ctx.fillRect(-4, 12, 26, 4);
      ctx.fillStyle = '#E2E8F0';
      ctx.beginPath();
      ctx.moveTo(22, 9);
      ctx.lineTo(31, 14);
      ctx.lineTo(22, 19);
      ctx.closePath();
      ctx.fill();

      // Shoulders + Helmet
      ctx.fillStyle = g.hitFlash > 0 ? '#FFFFFF' : g.accentColor;
      ctx.beginPath();
      ctx.arc(0, 0, g.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.fillStyle = g.color;
      ctx.beginPath();
      ctx.arc(2, 0, g.radius * 0.65, 0, Math.PI * 2);
      ctx.fill();

      // Visor
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(6, -7, 6, 14);
      ctx.restore();

      // Guard Name + HP Bar + State Alert Indicator
      const barY = g.y - g.radius - 18;
      const barW = 46;
      const pct = Math.max(0, g.hp / g.maxHp);
      ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#CBD5E1';
      ctx.fillText(g.name, g.x, barY - 4);

      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(g.x - barW / 2 - 1, barY - 1, barW + 2, 6);
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(g.x - barW / 2, barY, barW * pct, 4);

      if (g.state === 'DETECTION' || g.state === 'CHASE' || g.state === 'ATTACK') {
        ctx.font = '800 13px "Outfit", sans-serif';
        ctx.fillStyle = g.state === 'DETECTION' ? '#FACC15' : '#EF4444';
        ctx.fillText(g.state === 'DETECTION' ? '!' : '⚔', g.x, barY - 16 + Math.sin(time * 8) * 2);
      }
      ctx.restore();
    }
  }

  private drawProjectiles(ctx: CanvasRenderingContext2D, projectiles: Projectile[], time: number): void {
    for (const p of projectiles) {
      ctx.save();
      const angle = Math.atan2(p.vy, p.vx);

      if (p.pattern === 'hook') {
        ctx.strokeStyle = p.trailColor;
        ctx.lineWidth = 3;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(p.startX, p.startY);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      if (p.pattern === 'boomerang') {
        ctx.translate(p.x, p.y);
        ctx.rotate(time * 18);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius, -Math.PI * 0.55, Math.PI * 0.55);
        ctx.stroke();
      } else if (p.pattern === 'spear') {
        // Distinct Spear lance graphic with sleek air-slice ribbon trail
        const trailLen = Math.min(34, p.traveled * 0.45);
        if (trailLen > 4) {
          ctx.strokeStyle = p.returning ? 'rgba(186, 230, 253, 0.72)' : 'rgba(56, 189, 248, 0.55)';
          ctx.lineWidth = 4;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - Math.cos(angle) * trailLen, p.y - Math.sin(angle) * trailLen);
          ctx.stroke();
        }
        ctx.translate(p.x, p.y);
        ctx.rotate(angle);
        ctx.fillStyle = p.returning ? '#BAE6FD' : '#92400E';
        ctx.fillRect(-16, -2.5, 22, 5);
        ctx.fillStyle = p.returning ? '#7DD3FC' : p.color;
        ctx.beginPath();
        ctx.moveTo(6, -5.5);
        ctx.lineTo(18, 0);
        ctx.lineTo(6, 5.5);
        ctx.closePath();
        ctx.fill();
      } else if (p.pattern === 'bow') {
        // Sleek arrow with fletching & glowing charged tip
        const trailLen = 26 + (p.bowChargeRatio ?? 0) * 18;
        ctx.strokeStyle = p.trailColor;
        ctx.lineWidth = 2.5 + (p.bowChargeRatio ?? 0) * 1.8;
        ctx.lineCap = 'round';
        ctx.globalAlpha = 0.7;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - Math.cos(angle) * trailLen, p.y - Math.sin(angle) * trailLen);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.translate(p.x, p.y);
        ctx.rotate(angle);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.lineTo(-4, -4.5);
        ctx.lineTo(-4, 4.5);
        ctx.closePath();
        ctx.fill();
      } else if (p.pattern === 'shotgun') {
        // Crisp hot shotgun pellet tracer streak
        ctx.strokeStyle = p.trailColor;
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.globalAlpha = 0.65;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - Math.cos(angle) * 24, p.y - Math.sin(angle) * 24);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.pattern === 'bomb') {
        if (p.landed) {
          // Grounded ticking grenade with visible fuse countdown & AoE blast warning ring
          const fusePct = Math.max(0, Math.min(1, (p.fuseTimer ?? 0) / Math.max(0.1, p.maxFuseTime ?? 0.72)));
          const pulse = 0.4 + Math.abs(Math.sin(time * 18)) * 0.5;
          ctx.strokeStyle = `rgba(239, 68, 68, ${pulse})`;
          ctx.lineWidth = 2.5;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.splashRadius, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.fillStyle = '#1E293B';
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = fusePct < 0.35 ? '#FDE047' : '#EF4444';
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius * 0.55, 0, Math.PI * 2);
          ctx.fill();

          // Countdown arc around grenade
          ctx.strokeStyle = '#FACC15';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius + 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * fusePct);
          ctx.stroke();
        } else if (p.rolling) {
          // Ground-hugging spinning rolling bomb
          ctx.fillStyle = 'rgba(0,0,0,0.28)';
          ctx.beginPath();
          ctx.ellipse(p.x, p.y + 4, p.radius * 0.95, p.radius * 0.55, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.translate(p.x, p.y);
          ctx.rotate(time * 16);
          ctx.fillStyle = '#1E293B';
          ctx.beginPath();
          ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#F97316';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(-p.radius * 0.7, 0);
          ctx.lineTo(p.radius * 0.7, 0);
          ctx.stroke();
        } else {
          const prog = Math.min(1, (p.flightElapsed ?? 0) / (p.flightDuration || 1));
          const arc = Math.sin(prog * Math.PI) * 58;
          ctx.fillStyle = 'rgba(0,0,0,0.28)';
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, p.radius * 0.9, p.radius * 0.6, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#1E293B';
          ctx.beginPath();
          ctx.arc(p.x, p.y - arc, p.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y - arc, p.radius * 0.45, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        ctx.strokeStyle = p.trailColor;
        ctx.lineWidth = Math.max(2, p.radius * 0.85);
        ctx.lineCap = 'round';
        ctx.globalAlpha = 0.55;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - Math.cos(angle) * 20, p.y - Math.sin(angle) * 20);
        ctx.stroke();

        ctx.globalAlpha = 1;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawEffects(ctx: CanvasRenderingContext2D, effects: VisualEffect[]): void {
    for (const fx of effects) {
      const alpha = Math.max(0, fx.life / fx.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (
        fx.type === 'roar' ||
        fx.type === 'ring' ||
        fx.type === 'frost' ||
        fx.type === 'smash' ||
        fx.type === 'poison' ||
        fx.type === 'heal' ||
        fx.type === 'shield_up' ||
        fx.type === 'barrier_up'
      ) {
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = fx.type === 'roar' ? 7 : 4.5;
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, fx.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = fx.color;
        ctx.globalAlpha = alpha * 0.2;
        ctx.fill();
        if (fx.type === 'smash') {
          ctx.globalAlpha = alpha * 0.78;
          ctx.strokeStyle = '#FDE047';
          ctx.lineWidth = 2.5;
          for (let c = 0; c < 6; c++) {
            const ca = (c / 6) * Math.PI * 2 + 0.3;
            ctx.beginPath();
            ctx.moveTo(fx.x + Math.cos(ca) * 12, fx.y + Math.sin(ca) * 12);
            ctx.lineTo(fx.x + Math.cos(ca) * fx.radius * 0.85, fx.y + Math.sin(ca) * fx.radius * 0.85);
            ctx.stroke();
          }
        }
      } else if (fx.type === 'shield_break' || fx.type === 'barrier_break') {
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = 4;
        for (let s = 0; s < 6; s++) {
          const sa = (s / 6) * Math.PI * 2 + (1 - alpha) * 0.5;
          ctx.beginPath();
          ctx.arc(fx.x, fx.y, fx.radius, sa, sa + 0.45);
          ctx.stroke();
        }
      } else if (fx.type === 'thrust') {
        ctx.translate(fx.x, fx.y);
        ctx.rotate(fx.angle ?? 0);
        ctx.fillStyle = fx.color;
        ctx.beginPath();
        ctx.moveTo(fx.radius, 0);
        ctx.lineTo(-fx.radius * 0.4, -12);
        ctx.lineTo(-fx.radius * 0.2, 0);
        ctx.lineTo(-fx.radius * 0.4, 12);
        ctx.closePath();
        ctx.fill();
      } else if (fx.type === 'explosion') {
        ctx.fillStyle = '#F97316';
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, fx.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FDE047';
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, fx.radius * 0.58, 0, Math.PI * 2);
        ctx.fill();
      } else if (fx.type === 'slash') {
        ctx.translate(fx.x, fx.y);
        ctx.rotate(fx.angle ?? 0);
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(10, 0, fx.radius, -0.8, 0.8);
        ctx.stroke();
      } else {
        ctx.fillStyle = fx.color;
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, fx.radius * (1.2 - alpha * 0.3), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawParticles(
    ctx: CanvasRenderingContext2D,
    particles: Particle[],
    _fighters: Fighter[]
  ): void {
    for (const pt of particles) {
      const lifeRatio = Math.max(0, pt.life / pt.maxLife);
      const sz = pt.endSize + (pt.size - pt.endSize) * lifeRatio;
      ctx.save();
      ctx.globalAlpha = pt.alpha * lifeRatio;
      ctx.translate(pt.x, pt.y);
      if (pt.rotation) ctx.rotate(pt.rotation);

      if (pt.shape === 'note') {
        ctx.font = `800 ${Math.round(sz * 2)}px "Outfit", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = pt.color;
        ctx.fillText(pt.label ?? '♪', 0, 0);
      } else if (pt.shape === 'plus') {
        ctx.fillStyle = pt.color;
        ctx.fillRect(-sz * 0.3, -sz, sz * 0.6, sz * 2);
        ctx.fillRect(-sz, -sz * 0.3, sz * 2, sz * 0.6);
      } else if (pt.shape === 'spark') {
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = Math.max(1.5, sz * 0.55);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-sz * 1.3, 0);
        ctx.lineTo(sz * 1.3, 0);
        ctx.stroke();
      } else if (pt.shape === 'chunk') {
        ctx.fillStyle = pt.color;
        ctx.fillRect(-sz * 0.6, -sz * 0.6, sz * 1.2, sz * 1.2);
      } else if (pt.shape === 'afterimage') {
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(0, 0, sz, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(0, 0, sz, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawFloatingTexts(ctx: CanvasRenderingContext2D, texts: FloatingText[]): void {
    for (const ft of texts) {
      const alpha = Math.max(0, Math.min(1, (ft.life / ft.maxLife) * 1.3));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `800 ${Math.round(14 * ft.scale)}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#0F172A';
      ctx.fillText(ft.text, ft.x + 1.5, ft.y + 1.5);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }

  private drawSafeZone(ctx: CanvasRenderingContext2D, map: ArenaMap, safeZone: SafeZoneState, time: number): void {
    ctx.save();
    ctx.fillStyle = 'rgba(136, 19, 55, 0.34)';
    ctx.beginPath();
    ctx.rect(0, 0, map.width, map.height);
    ctx.arc(safeZone.x, safeZone.y, Math.max(0, safeZone.radius), 0, Math.PI * 2, true);
    ctx.fill('evenodd');

    if (safeZone.targetRadius > 0 && Math.abs(safeZone.radius - safeZone.targetRadius) > 8) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.arc(safeZone.targetX, safeZone.targetY, safeZone.targetRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.strokeStyle = safeZone.shrinking
      ? `rgba(251, 113, 133, ${0.75 + Math.sin(time * 6) * 0.2})`
      : '#FB7185';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(safeZone.x, safeZone.y, Math.max(1, safeZone.radius), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private drawAimReticle(ctx: CanvasRenderingContext2D, player: Fighter, mouseWorldX: number, mouseWorldY: number): void {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(player.x, player.y);
    ctx.lineTo(mouseWorldX, mouseWorldY);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(mouseWorldX, mouseWorldY, 11, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}
