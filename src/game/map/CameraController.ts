import { GAME_CONFIG } from '../config';

export class CameraController {
  public x = 0;
  public y = 0;
  public zoom = 1.0;
  public targetZoom = 1.0;
  public readonly minZoom = 0.65;
  public readonly maxZoom = 1.45;
  /**
   * Slight top-down camera viewing tilt:
   * 1.0 = strict overhead 90deg top-down
   * 0.90 = subtle angled top-down perspective (Zooba-style depth feel)
   */
  public tilt = 0.92;
  public targetTilt = 0.92;

  private worldWidth: number;
  private worldHeight: number;

  constructor(worldWidth: number, worldHeight: number) {
    this.worldWidth = worldWidth;
    this.worldHeight = worldHeight;
  }

  public setWorldSize(width: number, height: number): void {
    this.worldWidth = width;
    this.worldHeight = height;
  }

  public adjustZoom(delta: number): void {
    this.targetZoom = Math.max(this.minZoom, Math.min(this.maxZoom, this.targetZoom + delta));
  }

  public setZoom(zoom: number): void {
    this.targetZoom = Math.max(this.minZoom, Math.min(this.maxZoom, zoom));
  }

  public toggleTilt(): void {
    if (this.targetTilt > 0.96) this.targetTilt = 0.88;
    else if (this.targetTilt < 0.91) this.targetTilt = 0.92;
    else this.targetTilt = 1.0;
  }

  public snapTo(focusX: number, focusY: number, viewW: number, viewH: number): void {
    this.zoom = this.targetZoom;
    this.tilt = this.targetTilt;
    const effW = viewW / this.zoom;
    const effH = viewH / (this.zoom * this.tilt);
    this.x = this.clampX(focusX - effW * 0.5, effW);
    this.y = this.clampY(focusY - effH * 0.5, effH);
  }

  public update(
    focusX: number,
    focusY: number,
    aimWorldX: number,
    aimWorldY: number,
    viewW: number,
    viewH: number,
    sensitivity: number,
    highGround: boolean,
    dt: number
  ): void {
    const zoomLerp = 1 - Math.exp(-8 * dt);
    this.zoom += (this.targetZoom - this.zoom) * zoomLerp;
    this.tilt += (this.targetTilt - this.tilt) * zoomLerp;

    const effW = Math.min(this.worldWidth, viewW / this.zoom);
    const effH = Math.min(this.worldHeight, viewH / (this.zoom * this.tilt));

    const aimScale = (highGround ? 0.16 : 0.08) * sensitivity;
    const lookX = Math.max(-150, Math.min(150, (aimWorldX - focusX) * aimScale));
    const lookY = Math.max(-115, Math.min(115, (aimWorldY - focusY) * aimScale));

    const desiredX = this.clampX(focusX + lookX - effW * 0.5, effW);
    const desiredY = this.clampY(focusY + lookY - effH * 0.5, effH);

    const followLerp = 1 - Math.exp(-GAME_CONFIG.CAMERA_SMOOTH * dt);
    this.x += (desiredX - this.x) * followLerp;
    this.y += (desiredY - this.y) * followLerp;

    this.x = this.clampX(this.x, effW);
    this.y = this.clampY(this.y, effH);
  }

  private clampX(cx: number, effW: number): number {
    if (effW >= this.worldWidth) return 0;
    return Math.max(0, Math.min(this.worldWidth - effW, cx));
  }

  private clampY(cy: number, effH: number): number {
    if (effH >= this.worldHeight) return 0;
    return Math.max(0, Math.min(this.worldHeight - effH, cy));
  }

  public getViewportWorldBounds(viewW: number, viewH: number): {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
    effW: number;
    effH: number;
  } {
    const effW = viewW / this.zoom;
    const effH = viewH / (this.zoom * this.tilt);
    return {
      minX: this.x,
      minY: this.y,
      maxX: this.x + effW,
      maxY: this.y + effH,
      effW,
      effH,
    };
  }

  public screenToWorld(screenX: number, screenY: number): { x: number; y: number } {
    return {
      x: this.x + screenX / this.zoom,
      y: this.y + screenY / (this.zoom * this.tilt),
    };
  }
}
