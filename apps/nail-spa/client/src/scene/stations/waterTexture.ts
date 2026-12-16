import * as THREE from 'three';

const TEXTURE_SIZE = 64;
const STREAK_COUNT = 6;

/** Vertical streak texture, scrolled on the water stream mesh to fake flowing water. */
export function createWaterTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = TEXTURE_SIZE;
  canvas.height = TEXTURE_SIZE;
  const context = canvas.getContext('2d');
  if (context) {
    context.fillStyle = 'rgba(190, 232, 255, 0.55)';
    context.fillRect(0, 0, TEXTURE_SIZE, TEXTURE_SIZE);
    context.fillStyle = 'rgba(255, 255, 255, 0.9)';
    for (let index = 0; index < STREAK_COUNT; index += 1) {
      const x = (index / STREAK_COUNT) * TEXTURE_SIZE + (index % 2) * 4;
      const y = (index * 23) % TEXTURE_SIZE;
      context.fillRect(x, y, 3, TEXTURE_SIZE * 0.4);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Diagonal raindrop streaks for the window in the "Mưa ASMR" ambiance. */
export function createRainTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = TEXTURE_SIZE * 2;
  canvas.height = TEXTURE_SIZE * 2;
  const context = canvas.getContext('2d');
  if (context) {
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.strokeStyle = 'rgba(235, 245, 255, 0.85)';
    context.lineWidth = 1.5;
    for (let index = 0; index < 40; index += 1) {
      const x = (index * 37) % canvas.width;
      const y = (index * 53) % canvas.height;
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x - 3, y + 14);
      context.stroke();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 2);
  return texture;
}
