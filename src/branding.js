// Official club asset, shared by the header and the 3D signs. No redrawn crests.
import * as THREE from 'three';

let crestImage;
const textures = new Map();
export async function loadBranding() {
  const image = new Image();
  image.src = new URL('../assets/cska-crest.webp', import.meta.url).href;
  await image.decode().catch(() => { throw new Error('Could not load club crest: ' + image.src); });
  crestImage = image;
}

export function drawCrest(ctx, x, y, width, height) {
  if (!crestImage) throw Error('Club crest must load before building the stadium');
  const scale = Math.min(width / crestImage.width, height / crestImage.height);
  const w = crestImage.width * scale, h = crestImage.height * scale;
  ctx.drawImage(crestImage, x + (width - w) / 2, y + (height - h) / 2, w, h);
}

export function crestTexture(background) {
  const key = background || 'transparent';
  if (textures.has(key)) return textures.get(key);
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (background) { ctx.fillStyle = background; ctx.fillRect(0, 0, 512, 512); }
  drawCrest(ctx, 32, 16, 448, 480);
  const texture = new THREE.CanvasTexture(canvas);
  texture.name = 'Official CSKA Sofia crest'; texture.encoding = THREE.sRGBEncoding; texture.anisotropy = 8;
  textures.set(key, texture); return texture;
}
