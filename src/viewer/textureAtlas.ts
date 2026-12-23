import * as THREE from 'three';
import { getBlockVisual } from '../data/blockColors';
import { BlockState } from '../types/schematic';

export const ATLAS_COLS = 8;
export const ATLAS_ROWS = 8;
export const TILE_SIZE = 16;

export type TileId =
  | 'planks'
  | 'log_side'
  | 'log_top'
  | 'bricks'
  | 'cobblestone'
  | 'stone'
  | 'smooth_stone'
  | 'sandstone_side'
  | 'sandstone_top'
  | 'leaves'
  | 'glass'
  | 'wool'
  | 'concrete'
  | 'sand'
  | 'door'
  | 'trapdoor'
  | 'water'
  | 'ice'
  | 'hay_side'
  | 'ore'
  | 'pillar'
  | 'deepslate_tiles'
  | 'iron_metal'
  | 'grass_top'
  | 'grass_side'
  | 'dirt'
  | 'birch_log_side'
  | 'mossy_cobble'
  | 'mossy_bricks'
  | 'bookshelf_side'
  | 'crafting_top'
  | 'crafting_side'
  | 'chest_front'
  | 'chest_side'
  | 'furnace_front'
  | 'furnace_top'
  | 'barrel_side'
  | 'barrel_top'
  | 'lantern'
  | 'soul_lantern'
  | 'torch'
  | 'campfire'
  | 'glowstone'
  | 'sea_lantern'
  | 'red_bed_top';

const TILE_INDEX: Record<TileId, number> = {
  // Grayscale tintable patterns (0..22)
  planks: 0,
  log_side: 1,
  log_top: 2,
  bricks: 3,
  cobblestone: 4,
  stone: 5,
  smooth_stone: 6,
  sandstone_side: 7,
  sandstone_top: 8,
  leaves: 9,
  glass: 10,
  wool: 11,
  concrete: 12,
  sand: 13,
  door: 14,
  trapdoor: 15,
  water: 16,
  ice: 17,
  hay_side: 18,
  ore: 19,
  pillar: 20,
  deepslate_tiles: 21,
  iron_metal: 22,

  // Full-color multi-tone textures (24..45)
  grass_top: 24,
  grass_side: 25,
  dirt: 26,
  birch_log_side: 27,
  mossy_cobble: 28,
  mossy_bricks: 29,
  bookshelf_side: 30,
  crafting_top: 31,
  crafting_side: 32,
  chest_front: 33,
  chest_side: 34,
  furnace_front: 35,
  furnace_top: 36,
  barrel_side: 37,
  barrel_top: 38,
  lantern: 39,
  soul_lantern: 40,
  torch: 41,
  campfire: 42,
  glowstone: 43,
  sea_lantern: 44,
  red_bed_top: 45,
};

export interface FaceTextureSpec {
  tile: TileId;
  /** If true, vertex color tints the grayscale tile; if false, tile has full built-in color */
  tinted: boolean;
  /** Optional color override when tinted is true */
  tintHex?: string;
}

export interface BlockFaceMap {
  top: FaceTextureSpec;
  bottom: FaceTextureSpec;
  north: FaceTextureSpec;
  south: FaceTextureSpec;
  east: FaceTextureSpec;
  west: FaceTextureSpec;
}

// Deterministic pseudo-random helper for crisp repeatable pixel art
function prng(x: number, y: number, seed: number): number {
  let n = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967296;
}

function drawTilePixels(
  ctx: CanvasRenderingContext2D,
  tileId: TileId,
  fn: (x: number, y: number) => string | null,
) {
  const idx = TILE_INDEX[tileId];
  const ox = (idx % ATLAS_COLS) * TILE_SIZE;
  const oy = Math.floor(idx / ATLAS_COLS) * TILE_SIZE;
  ctx.clearRect(ox, oy, TILE_SIZE, TILE_SIZE);

  for (let y = 0; y < TILE_SIZE; y++) {
    for (let x = 0; x < TILE_SIZE; x++) {
      const col = fn(x, y);
      if (col) {
        ctx.fillStyle = col;
        ctx.fillRect(ox + x, oy + y, 1, 1);
      }
    }
  }
}

function gray(v: number, alpha = 1): string {
  const c = Math.max(0, Math.min(255, Math.round(v)));
  return alpha >= 1 ? `rgb(${c},${c},${c})` : `rgba(${c},${c},${c},${alpha})`;
}

let cachedAtlasCanvas: HTMLCanvasElement | null = null;
let cachedAtlasTexture: THREE.CanvasTexture | null = null;

function buildAtlasCanvas(): HTMLCanvasElement {
  if (cachedAtlasCanvas) return cachedAtlasCanvas;

  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_COLS * TILE_SIZE;
  canvas.height = ATLAS_ROWS * TILE_SIZE;
  const ctx = canvas.getContext('2d')!;

  // 0: Planks (4 horizontal boards + staggered vertical joints + wood grain)
  drawTilePixels(ctx, 'planks', (x, y) => {
    const row = Math.floor(y / 4);
    const localY = y % 4;
    const jointX = (row * 5 + 3) % 16;
    if (localY === 3) return gray(165);
    if (x === jointX) return gray(172);
    const grain = prng(Math.floor(x / 2), y, 11);
    const base = localY === 0 ? 245 : 228;
    return gray(base + (grain - 0.5) * 32);
  });

  // 1: Log side (vertical bark grooves)
  drawTilePixels(ctx, 'log_side', (x, y) => {
    const strip = x % 4;
    const r = prng(x, Math.floor(y / 2), 23);
    let v = strip === 0 ? 175 : strip === 2 ? 235 : 208;
    if (r < 0.25) v -= 24;
    if (r > 0.8) v += 18;
    return gray(v);
  });

  // 2: Log top (concentric wood rings + dark outer bark)
  drawTilePixels(ctx, 'log_top', (x, y) => {
    if (x === 0 || y === 0 || x === 15 || y === 15) return gray(135);
    const dx = Math.abs(x - 7.5);
    const dy = Math.abs(y - 7.5);
    const ring = Math.floor(Math.max(dx, dy));
    const n = (prng(x, y, 29) - 0.5) * 20;
    const base = ring % 2 === 0 ? 242 : 200;
    return gray(base + n);
  });

  // 3: Bricks (staggered brick courses with mortar)
  drawTilePixels(ctx, 'bricks', (x, y) => {
    const row = Math.floor(y / 4);
    const ly = y % 4;
    const offset = (row % 2) * 4;
    const lx = (x + offset) % 8;
    if (ly === 0 || lx === 0) return gray(155); // mortar
    const n = (prng(x, y, 37) - 0.5) * 28;
    const shade = ly === 1 ? 244 : ly === 3 ? 206 : 226;
    return gray(shade + n);
  });

  // 4: Cobblestone (interlocking stone chunks)
  drawTilePixels(ctx, 'cobblestone', (x, y) => {
    const cx = Math.floor((x + (Math.floor(y / 4) % 2) * 2) / 4);
    const cy = Math.floor(y / 4);
    const lx = (x + (cy % 2) * 2) % 4;
    const ly = y % 4;
    const isCrack = lx === 0 || ly === 0 || (lx === 3 && ly === 3);
    if (isCrack) return gray(150 + prng(x, y, 41) * 25);
    const stoneVal = 195 + prng(cx, cy, 43) * 52;
    const micro = (prng(x, y, 47) - 0.5) * 22;
    return gray(stoneVal + micro);
  });

  // 5: Stone (subtle horizontal-streaked stone noise)
  drawTilePixels(ctx, 'stone', (x, y) => {
    const streak = prng(Math.floor(x / 2), y, 53);
    const fine = prng(x, y, 59);
    return gray(212 + (streak - 0.5) * 32 + (fine - 0.5) * 20);
  });

  // 6: Smooth stone (subtle crisp beveled border)
  drawTilePixels(ctx, 'smooth_stone', (x, y) => {
    if (x === 0 || y === 0) return gray(245);
    if (x === 15 || y === 15) return gray(170);
    if (x === 1 || y === 1 || x === 14 || y === 14) return gray(198);
    return gray(224 + (prng(x, y, 61) - 0.5) * 16);
  });

  // 7: Sandstone side
  drawTilePixels(ctx, 'sandstone_side', (x, y) => {
    const n = (prng(x, y, 67) - 0.5) * 22;
    if (y < 3) return gray(242 + n * 0.6);
    if (y === 3) return gray(188);
    return gray(222 + ((y % 3 === 0 ? -12 : 8) + n));
  });

  // 8: Sandstone top
  drawTilePixels(ctx, 'sandstone_top', (x, y) => {
    return gray(228 + (prng(x, y, 71) - 0.5) * 28);
  });

  // 9: Leaves (dappled foliage clusters)
  drawTilePixels(ctx, 'leaves', (x, y) => {
    const r = prng(x, y, 73);
    const cluster = prng(Math.floor(x / 2), Math.floor(y / 2), 79);
    if (r < 0.22 && cluster < 0.45) return gray(115);
    if (r > 0.72) return gray(248);
    return gray(175 + cluster * 65);
  });

  // 10: Glass (crisp frame + diagonal reflection streaks + translucent center)
  drawTilePixels(ctx, 'glass', (x, y) => {
    const border = x === 0 || y === 0 || x === 15 || y === 15;
    if (border) return gray(245, 0.94);
    const innerBorder = x === 1 || y === 1 || x === 14 || y === 14;
    if (innerBorder) return gray(215, 0.55);
    // Diagonal Minecraft glass reflection glints
    const glint =
      (x === 3 && y === 3) ||
      (x === 4 && y === 3) ||
      (x === 3 && y === 4) ||
      (x === 5 && y === 4) ||
      (x === 11 && y === 11) ||
      (x === 12 && y === 11) ||
      (x === 11 && y === 12);
    if (glint) return gray(255, 0.88);
    return gray(235, 0.24);
  });

  // 11: Wool (soft woven fiber texture)
  drawTilePixels(ctx, 'wool', (x, y) => {
    const weave = (x + y) % 2 === 0 ? 10 : -8;
    const n = (prng(x, y, 83) - 0.5) * 26;
    return gray(226 + weave + n);
  });

  // 12: Concrete (clean matte finish)
  drawTilePixels(ctx, 'concrete', (x, y) => {
    const n = (prng(x, y, 89) - 0.5) * 14;
    return gray(232 + n);
  });

  // 13: Sand / Gravel / Snow fine speckle
  drawTilePixels(ctx, 'sand', (x, y) => {
    const n = (prng(x, y, 97) - 0.5) * 42;
    return gray(224 + n);
  });

  // 14: Door (wooden paneled door with top window slats & handle)
  drawTilePixels(ctx, 'door', (x, y) => {
    if (x <= 1 || x >= 14 || y === 0 || y === 15) return gray(172);
    // Upper recessed panels
    if (y >= 2 && y <= 6 && ((x >= 3 && x <= 6) || (x >= 9 && x <= 12))) {
      return gray(138 + prng(x, y, 101) * 16);
    }
    // Door handle
    if (x === 12 && (y === 8 || y === 9)) return gray(255);
    // Vertical planks
    if (x % 4 === 0) return gray(185);
    return gray(226 + (prng(x, y, 103) - 0.5) * 20);
  });

  // 15: Trapdoor (framed wood with 4 grid openings)
  drawTilePixels(ctx, 'trapdoor', (x, y) => {
    if (x <= 1 || x >= 14 || y <= 1 || y >= 14) return gray(205);
    if (x === 7 || x === 8 || y === 7 || y === 8) return gray(212);
    return gray(135 + (prng(x, y, 107) - 0.5) * 18);
  });

  // 16: Water
  drawTilePixels(ctx, 'water', (x, y) => {
    const wave = Math.sin((x + y * 0.7) * 0.9) * 16;
    return gray(220 + wave, 0.72);
  });

  // 17: Ice
  drawTilePixels(ctx, 'ice', (x, y) => {
    const streak = (x + y) % 7 === 0 ? 255 : 220;
    return gray(streak, 0.72);
  });

  // 18: Hay side
  drawTilePixels(ctx, 'hay_side', (x, y) => {
    if (y === 4 || y === 11) return 'rgb(168,46,38)';
    return gray(216 + (prng(x, Math.floor(y / 3), 109) - 0.5) * 44);
  });

  // 19: Ore / speckled mineral
  drawTilePixels(ctx, 'ore', (x, y) => {
    const r = prng(x, y, 113);
    if (r > 0.85) return gray(255);
    return gray(195 + (r - 0.5) * 28);
  });

  // 20: Pillar (vertical fluted grooves)
  drawTilePixels(ctx, 'pillar', (x, y) => {
    if (y === 0 || y === 15) return gray(192);
    const flute = x % 4 === 0 ? 185 : x % 4 === 1 ? 245 : 225;
    return gray(flute + (prng(x, y, 127) - 0.5) * 12);
  });

  // 21: Deepslate tiles
  drawTilePixels(ctx, 'deepslate_tiles', (x, y) => {
    const row = Math.floor(y / 4);
    const ly = y % 4;
    const lx = (x + (row % 2) * 3) % 6;
    if (ly === 0 || lx === 0) return gray(145);
    return gray(212 + (prng(x, y, 131) - 0.5) * 26);
  });

  // 22: Iron / metal bars / chain
  drawTilePixels(ctx, 'iron_metal', (x, y) => {
    const border = x === 0 || y === 0 || x === 15 || y === 15;
    if (border) return gray(155);
    return gray(225 + (prng(x, y, 137) - 0.5) * 24);
  });

  // === FULL-COLOR MULTI-TONE TEXTURES ===

  // 24: Grass Top
  drawTilePixels(ctx, 'grass_top', (x, y) => {
    const r = prng(x, y, 201);
    const palette = ['#5c943c', '#69a246', '#72ad4c', '#538835'];
    return palette[Math.floor(r * palette.length)];
  });

  // 25: Grass Side (green grass overhang over earthy dirt!)
  drawTilePixels(ctx, 'grass_side', (x, y) => {
    const overhang = 3 + Math.floor(prng(x, 0, 203) * 3);
    if (y < overhang) {
      const g = ['#5b933b', '#6ca648', '#78b552'][Math.floor(prng(x, y, 205) * 3)];
      return g;
    }
    const d = ['#875e40', '#7a5438', '#966b4b', '#6d4a31', '#80644e'][
      Math.floor(prng(x, y, 207) * 5)
    ];
    return d;
  });

  // 26: Dirt
  drawTilePixels(ctx, 'dirt', (x, y) => {
    const d = ['#875e40', '#7a5438', '#966b4b', '#6d4a31', '#8d6c53'][
      Math.floor(prng(x, y, 209) * 5)
    ];
    return d;
  });

  // 27: Birch Log Side (white bark with dark horizontal dashes)
  drawTilePixels(ctx, 'birch_log_side', (x, y) => {
    const isDash =
      (y === 3 && x >= 2 && x <= 5) ||
      (y === 6 && x >= 10 && x <= 14) ||
      (y === 10 && x >= 4 && x <= 8) ||
      (y === 13 && x >= 11 && x <= 13) ||
      (y === 1 && x >= 8 && x <= 10);
    if (isDash) return '#3a3936';
    const r = prng(x, y, 211);
    return r > 0.65 ? '#e4e2dc' : r < 0.25 ? '#cac7bf' : '#d8d6cf';
  });

  // 28: Mossy Cobblestone
  drawTilePixels(ctx, 'mossy_cobble', (x, y) => {
    const r = prng(x, y, 213);
    const lx = (x + (Math.floor(y / 4) % 2) * 2) % 4;
    const ly = y % 4;
    if ((lx === 0 || ly === 0) && r > 0.35) {
      return r > 0.65 ? '#4c7338' : '#5e8744';
    }
    const g = ['#737373', '#666666', '#828282', '#595959'][Math.floor(r * 4)];
    return g;
  });

  // 29: Mossy Stone Bricks
  drawTilePixels(ctx, 'mossy_bricks', (x, y) => {
    const row = Math.floor(y / 4);
    const ly = y % 4;
    const lx = (x + (row % 2) * 4) % 8;
    const r = prng(x, y, 215);
    if ((ly === 0 || lx === 0) && r > 0.3) return '#50783c';
    if (r > 0.84) return '#5d8a45';
    return ly === 0 || lx === 0 ? '#5a5a5a' : r > 0.5 ? '#7c7c7c' : '#707070';
  });

  // 30: Bookshelf Side (oak top/bottom/mid shelf + colorful books!)
  drawTilePixels(ctx, 'bookshelf_side', (x, y) => {
    if (y <= 1 || y >= 14 || y === 7 || y === 8) {
      return y === 1 || y === 8 ? '#87673c' : '#a88754';
    }
    if (x === 0 || x === 15) return '#8f6f42';
    const shelfRow = y < 7 ? 0 : 1;
    const bookCol = Math.floor((x - 1) / 2);
    const bookColors = ['#a8322c', '#2d5fa3', '#3b823c', '#d4a635', '#7c3f8c', '#c9672a', '#d8d4c8'];
    const color = bookColors[(bookCol * 3 + shelfRow * 4) % bookColors.length];
    // Slight dark gap at top of some books
    if ((y === 2 || y === 9) && (bookCol + shelfRow) % 3 === 0) return '#2d231a';
    return x % 2 === 0 ? color : '#33261b';
  });

  // 31: Crafting Table Top (3x3 dark grid on warm oak)
  drawTilePixels(ctx, 'crafting_top', (x, y) => {
    if (x === 0 || y === 0 || x === 15 || y === 15) return '#6b4c28';
    if (x === 5 || x === 10 || y === 5 || y === 10) return '#52381c';
    return (x + y) % 2 === 0 ? '#b88f56' : '#ab834b';
  });

  // 32: Crafting Table Side
  drawTilePixels(ctx, 'crafting_side', (x, y) => {
    if (y <= 2) return '#855c32';
    if (x === 0 || x === 15 || y === 15) return '#6b4c28';
    // Saw & hammer silhouettes
    if ((x >= 3 && x <= 5 && y >= 5 && y <= 12) || (x >= 10 && x <= 12 && y >= 5 && y <= 11)) {
      return y <= 7 ? '#b8bec7' : '#573b20';
    }
    return y % 4 === 0 ? '#8c693c' : '#a88450';
  });

  // 33: Chest Front (oak + dark iron trim + golden latch)
  drawTilePixels(ctx, 'chest_front', (x, y) => {
    if (x === 0 || y === 0 || x === 15 || y === 15) return '#3a2c1c';
    if (y === 5) return '#2b2218';
    if (x >= 7 && x <= 8 && y >= 4 && y <= 7) return '#e8c443';
    return y % 3 === 0 ? '#966623' : '#ad792d';
  });

  // 34: Chest Side / Top
  drawTilePixels(ctx, 'chest_side', (x, y) => {
    if (x === 0 || y === 0 || x === 15 || y === 15) return '#3a2c1c';
    if (y === 5) return '#2b2218';
    return y % 3 === 0 ? '#966623' : '#ad792d';
  });

  // 35: Furnace Front
  drawTilePixels(ctx, 'furnace_front', (x, y) => {
    if (x === 0 || y === 0 || x === 15 || y === 15) return '#4f4f4f';
    if (y >= 3 && y <= 6 && x >= 3 && x <= 12) return '#262626';
    if (y >= 10 && y <= 14 && x >= 4 && x <= 11) {
      return y >= 12 ? '#d96e26' : '#1f1f1f';
    }
    return prng(x, y, 221) > 0.5 ? '#757575' : '#696969';
  });

  // 36: Furnace Top
  drawTilePixels(ctx, 'furnace_top', (x, y) => {
    if (x === 0 || y === 0 || x === 15 || y === 15) return '#4f4f4f';
    if (x === 1 || y === 1 || x === 14 || y === 14) return '#858585';
    return prng(x, y, 223) > 0.5 ? '#6e6e6e' : '#636363';
  });

  // 37: Barrel Side (spruce vertical staves + dark iron hoops)
  drawTilePixels(ctx, 'barrel_side', (x, y) => {
    if (y === 3 || y === 12) return '#3c3e45';
    if (x % 4 === 0) return '#593e22';
    return prng(x, y, 227) > 0.5 ? '#7d5a34' : '#70502d';
  });

  // 38: Barrel Top
  drawTilePixels(ctx, 'barrel_top', (x, y) => {
    if (x === 0 || y === 0 || x === 15 || y === 15) return '#4d351d';
    if (x >= 7 && x <= 9 && y >= 7 && y <= 8) return '#29221c';
    return y % 4 === 0 ? '#5c4024' : '#7a5833';
  });

  // 39: Lantern
  drawTilePixels(ctx, 'lantern', (x, y) => {
    if (y <= 2 || y >= 13 || x <= 1 || x >= 14) return '#3a3f4a';
    if (x >= 5 && x <= 10 && y >= 5 && y <= 10) return '#fff2a6';
    return '#f5b338';
  });

  // 40: Soul Lantern
  drawTilePixels(ctx, 'soul_lantern', (x, y) => {
    if (y <= 2 || y >= 13 || x <= 1 || x >= 14) return '#3a3f4a';
    if (x >= 5 && x <= 10 && y >= 5 && y <= 10) return '#b5f8ff';
    return '#3cd1db';
  });

  // 41: Torch
  drawTilePixels(ctx, 'torch', (_x, y) => {
    if (y <= 3) return '#fff3a1';
    if (y <= 6) return '#ff9d2e';
    return '#7d5630';
  });

  // 42: Campfire
  drawTilePixels(ctx, 'campfire', (x, y) => {
    const r = prng(x, y, 233);
    if (r > 0.68) return '#ffcf40';
    if (r > 0.35) return '#e8681c';
    return '#5c3c22';
  });

  // 43: Glowstone
  drawTilePixels(ctx, 'glowstone', (x, y) => {
    const r = prng(x, y, 239);
    if (r > 0.72) return '#fff3ba';
    if (r > 0.35) return '#e3b554';
    return '#9e7030';
  });

  // 44: Sea Lantern
  drawTilePixels(ctx, 'sea_lantern', (x, y) => {
    if (x <= 1 || y <= 1 || x >= 14 || y >= 14) return '#6ea8a1';
    if (x >= 4 && x <= 11 && y >= 4 && y <= 11) return '#e6fffc';
    return '#a8e3dc';
  });

  // 45: Red Bed Top
  drawTilePixels(ctx, 'red_bed_top', (_x, y) => {
    if (y <= 4) return '#eceef0'; // pillow
    if (y === 5) return '#cfd4d9';
    return y % 3 === 0 ? '#96241f' : '#b52e28';
  });

  cachedAtlasCanvas = canvas;
  return canvas;
}

export function getMinecraftAtlasTexture(): THREE.CanvasTexture {
  if (cachedAtlasTexture) return cachedAtlasTexture;
  const canvas = buildAtlasCanvas();
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  cachedAtlasTexture = texture;
  return texture;
}

export function getTileUVRect(tileId: TileId): { u0: number; v0: number; u1: number; v1: number } {
  const idx = TILE_INDEX[tileId];
  const col = idx % ATLAS_COLS;
  const row = Math.floor(idx / ATLAS_COLS);
  // Small inset prevents edge bleeding across tiles
  const eps = 0.0015;
  const u0 = col / ATLAS_COLS + eps;
  const u1 = (col + 1) / ATLAS_COLS - eps;
  // Canvas Y=0 is top, WebGL UV V=1 is top
  const v1 = 1 - row / ATLAS_ROWS - eps;
  const v0 = 1 - (row + 1) / ATLAS_ROWS + eps;
  return { u0, v0, u1, v1 };
}

function uniformFaces(tile: TileId, tinted = true, tintHex?: string): BlockFaceMap {
  const spec: FaceTextureSpec = { tile, tinted, tintHex };
  return { top: spec, bottom: spec, north: spec, south: spec, east: spec, west: spec };
}

/**
 * Resolves per-face textures for any Minecraft BlockState (including log axis,
 * grass top/side/bottom, furnace/chest facing, bookshelf, crafting table, etc.).
 */
export function getBlockFaceMap(state: BlockState): BlockFaceMap {
  const short = state.name.replace(/^minecraft:/, '');
  const props = state.properties;

  // Grass Block
  if (short === 'grass_block') {
    return {
      top: { tile: 'grass_top', tinted: false },
      bottom: { tile: 'dirt', tinted: false },
      north: { tile: 'grass_side', tinted: false },
      south: { tile: 'grass_side', tinted: false },
      east: { tile: 'grass_side', tinted: false },
      west: { tile: 'grass_side', tinted: false },
    };
  }

  if (short === 'dirt' || short === 'coarse_dirt' || short === 'rooted_dirt') {
    return uniformFaces('dirt', false);
  }

  // Logs & Wood (respecting axis=x|y|z)
  if (short.endsWith('_log') || short.endsWith('_stem')) {
    const isBirch = short === 'birch_log';
    const sideSpec: FaceTextureSpec = isBirch
      ? { tile: 'birch_log_side', tinted: false }
      : { tile: 'log_side', tinted: true };
    const endSpec: FaceTextureSpec = {
      tile: 'log_top',
      tinted: true,
      tintHex: isBirch ? '#d2c28e' : undefined,
    };
    const axis = props.axis ?? 'y';
    if (axis === 'x') {
      return {
        top: sideSpec,
        bottom: sideSpec,
        north: sideSpec,
        south: sideSpec,
        east: endSpec,
        west: endSpec,
      };
    }
    if (axis === 'z') {
      return {
        top: sideSpec,
        bottom: sideSpec,
        north: endSpec,
        south: endSpec,
        east: sideSpec,
        west: sideSpec,
      };
    }
    return {
      top: endSpec,
      bottom: endSpec,
      north: sideSpec,
      south: sideSpec,
      east: sideSpec,
      west: sideSpec,
    };
  }

  // Iconic multi-face functional blocks
  if (short === 'bookshelf') {
    const woodTop: FaceTextureSpec = { tile: 'planks', tinted: true, tintHex: '#a88754' };
    const books: FaceTextureSpec = { tile: 'bookshelf_side', tinted: false };
    return { top: woodTop, bottom: woodTop, north: books, south: books, east: books, west: books };
  }

  if (short === 'crafting_table') {
    const top: FaceTextureSpec = { tile: 'crafting_top', tinted: false };
    const bottom: FaceTextureSpec = { tile: 'planks', tinted: true, tintHex: '#a88754' };
    const side: FaceTextureSpec = { tile: 'crafting_side', tinted: false };
    return { top, bottom, north: side, south: side, east: side, west: side };
  }

  if (short === 'chest' || short === 'trapped_chest') {
    const facing = props.facing ?? 'south';
    const side: FaceTextureSpec = { tile: 'chest_side', tinted: false };
    const front: FaceTextureSpec = { tile: 'chest_front', tinted: false };
    return {
      top: side,
      bottom: side,
      north: facing === 'north' ? front : side,
      south: facing === 'south' ? front : side,
      east: facing === 'east' ? front : side,
      west: facing === 'west' ? front : side,
    };
  }

  if (short === 'furnace' || short === 'blast_furnace' || short === 'smoker') {
    const facing = props.facing ?? 'south';
    const top: FaceTextureSpec = { tile: 'furnace_top', tinted: false };
    const side: FaceTextureSpec = { tile: 'stone', tinted: true, tintHex: '#6e6e6e' };
    const front: FaceTextureSpec = { tile: 'furnace_front', tinted: false };
    return {
      top,
      bottom: top,
      north: facing === 'north' ? front : side,
      south: facing === 'south' ? front : side,
      east: facing === 'east' ? front : side,
      west: facing === 'west' ? front : side,
    };
  }

  if (short === 'barrel') {
    const top: FaceTextureSpec = { tile: 'barrel_top', tinted: false };
    const side: FaceTextureSpec = { tile: 'barrel_side', tinted: false };
    return { top, bottom: top, north: side, south: side, east: side, west: side };
  }

  if (short === 'mossy_cobblestone') return uniformFaces('mossy_cobble', false);
  if (short === 'mossy_stone_bricks') return uniformFaces('mossy_bricks', false);
  if (short === 'lantern') return uniformFaces('lantern', false);
  if (short === 'soul_lantern') return uniformFaces('soul_lantern', false);
  if (short.includes('torch')) return uniformFaces('torch', false);
  if (short.includes('campfire')) return uniformFaces('campfire', false);
  if (short === 'glowstone') return uniformFaces('glowstone', false);
  if (short === 'sea_lantern') return uniformFaces('sea_lantern', false);
  if (short === 'hay_block') {
    return {
      top: { tile: 'sand', tinted: true, tintHex: '#c4a635' },
      bottom: { tile: 'sand', tinted: true, tintHex: '#c4a635' },
      north: { tile: 'hay_side', tinted: true, tintHex: '#c4a635' },
      south: { tile: 'hay_side', tinted: true, tintHex: '#c4a635' },
      east: { tile: 'hay_side', tinted: true, tintHex: '#c4a635' },
      west: { tile: 'hay_side', tinted: true, tintHex: '#c4a635' },
    };
  }

  if (short.endsWith('_bed')) {
    if (short === 'red_bed') {
      return {
        top: { tile: 'red_bed_top', tinted: false },
        bottom: { tile: 'planks', tinted: true, tintHex: '#a88754' },
        north: { tile: 'wool', tinted: true, tintHex: '#a62b24' },
        south: { tile: 'wool', tinted: true, tintHex: '#a62b24' },
        east: { tile: 'wool', tinted: true, tintHex: '#a62b24' },
        west: { tile: 'wool', tinted: true, tintHex: '#a62b24' },
      };
    }
    return uniformFaces('wool', true);
  }

  // Pattern categories
  if (short.includes('glass')) return uniformFaces('glass', true);
  if (short.includes('water')) return uniformFaces('water', true);
  if (short.includes('ice')) return uniformFaces('ice', true);
  if (short.includes('leaves')) return uniformFaces('leaves', true);
  if (short.endsWith('_door')) return uniformFaces('door', true);
  if (short.endsWith('_trapdoor')) return uniformFaces('trapdoor', true);
  if (short.includes('deepslate_tile')) return uniformFaces('deepslate_tiles', true);
  if (short.includes('brick')) return uniformFaces('bricks', true);
  if (short.includes('cobble')) return uniformFaces('cobblestone', true);
  if (short.includes('smooth_stone') || short.includes('polished_')) {
    return uniformFaces('smooth_stone', true);
  }
  if (short.includes('sandstone')) {
    return {
      top: { tile: 'sandstone_top', tinted: true },
      bottom: { tile: 'sandstone_top', tinted: true },
      north: { tile: 'sandstone_side', tinted: true },
      south: { tile: 'sandstone_side', tinted: true },
      east: { tile: 'sandstone_side', tinted: true },
      west: { tile: 'sandstone_side', tinted: true },
    };
  }
  if (short.includes('pillar')) return uniformFaces('pillar', true);
  if (short.includes('wool') || short.includes('carpet')) return uniformFaces('wool', true);
  if (short.includes('concrete') || short.includes('terracotta') || short.includes('quartz')) {
    return uniformFaces('concrete', true);
  }
  if (short.includes('sand') || short.includes('gravel') || short.includes('snow') || short.includes('clay')) {
    return uniformFaces('sand', true);
  }
  if (short.includes('ore')) return uniformFaces('ore', true);
  if (short.includes('iron') || short === 'chain' || short.includes('anvil')) {
    return uniformFaces('iron_metal', true);
  }

  // Wood blocks (planks, stairs, slabs, fences, gates, signs, buttons)
  const woodKeywords = [
    'oak',
    'spruce',
    'birch',
    'jungle',
    'acacia',
    'mangrove',
    'cherry',
    'bamboo',
    'crimson',
    'warped',
    'planks',
  ];
  if (woodKeywords.some((w) => short.includes(w))) {
    return uniformFaces('planks', true);
  }

  return uniformFaces('stone', true);
}

// Cached crisp 24x24 pixel-art preview data URLs for MaterialsPanel & InspectorBar
const swatchCache = new Map<string, string>();

export function getBlockSwatchDataUrl(blockName: string): string {
  const existing = swatchCache.get(blockName);
  if (existing) return existing;

  const atlas = buildAtlasCanvas();
  const faceMap = getBlockFaceMap({ name: blockName, properties: {} });
  const spec = faceMap.south;
  const idx = TILE_INDEX[spec.tile];
  const sx = (idx % ATLAS_COLS) * TILE_SIZE;
  const sy = Math.floor(idx / ATLAS_COLS) * TILE_SIZE;

  const c = document.createElement('canvas');
  c.width = TILE_SIZE;
  c.height = TILE_SIZE;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(atlas, sx, sy, TILE_SIZE, TILE_SIZE, 0, 0, TILE_SIZE, TILE_SIZE);

  if (spec.tinted) {
    const tint = spec.tintHex ?? getBlockVisual(blockName).color;
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, TILE_SIZE, TILE_SIZE);
    // Restore original alpha channel
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(atlas, sx, sy, TILE_SIZE, TILE_SIZE, 0, 0, TILE_SIZE, TILE_SIZE);
  }

  const url = c.toDataURL();
  swatchCache.set(blockName, url);
  return url;
}
