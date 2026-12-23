import * as THREE from 'three';
import { BlockState, Schematic } from '../types/schematic';
import { getBlockFaceMap, getBlockSwatchDataUrl as getProceduralSwatch } from './textureAtlas';

const VANILLA_PRIMARY_ROOT =
  'https://raw.githubusercontent.com/misode/mcmeta/assets/assets/minecraft/textures/';
const VANILLA_FALLBACK_ROOT =
  'https://cdn.jsdelivr.net/gh/InventivetalentDev/minecraft-assets@1.21.4/assets/minecraft/textures/';
const VANILLA_PRIMARY_BASE = `${VANILLA_PRIMARY_ROOT}block/`;
const VANILLA_FALLBACK_BASE = `${VANILLA_FALLBACK_ROOT}block/`;

export const VANILLA_ATLAS_COLS = 32;
export const VANILLA_ATLAS_ROWS = 32;
export const VANILLA_TILE_SIZE = 32;

export interface VanillaFaceSpec {
  /** Key in the dynamic atlas (e.g. "oak_planks", "grass_block_side__tinted") */
  atlasKey: string;
  /** Primary vanilla texture filename without .png */
  textureName: string;
  /** Optional biome/foliage tint color applied to grayscale vanilla PNGs */
  tintHex?: string;
  /** Optional overlay texture (e.g. grass_block_side_overlay) drawn on top with tintHex */
  overlayTextureName?: string;
}

export interface VanillaBlockFaceMap {
  top: VanillaFaceSpec;
  bottom: VanillaFaceSpec;
  north: VanillaFaceSpec;
  south: VanillaFaceSpec;
  east: VanillaFaceSpec;
  west: VanillaFaceSpec;
}

const WOOD_TYPES = [
  'oak',
  'spruce',
  'birch',
  'jungle',
  'acacia',
  'dark_oak',
  'mangrove',
  'cherry',
  'bamboo',
  'crimson',
  'warped',
];

const LEAF_TINTS: Record<string, string> = {
  oak_leaves: '#6ab04c',
  dark_oak_leaves: '#558c38',
  birch_leaves: '#80a755',
  spruce_leaves: '#619961',
  jungle_leaves: '#59a832',
  acacia_leaves: '#72a33d',
  mangrove_leaves: '#6ca340',
  azalea_leaves: '#6ab04c',
  flowering_azalea_leaves: '#6ab04c',
};

function makeSpec(
  textureName: string,
  tintHex?: string,
  overlayTextureName?: string,
): VanillaFaceSpec {
  const atlasKey = `${textureName}${overlayTextureName ? `+${overlayTextureName}` : ''}${tintHex ? `@${tintHex}` : ''}`;
  return { atlasKey, textureName, tintHex, overlayTextureName };
}

function uniformVanilla(
  textureName: string,
  tintHex?: string,
  overlayTextureName?: string,
): VanillaBlockFaceMap {
  const spec = makeSpec(textureName, tintHex, overlayTextureName);
  return { top: spec, bottom: spec, north: spec, south: spec, east: spec, west: spec };
}

/**
 * Maps a Minecraft block's derived form (stairs, slab, fence, wall, pane, etc.)
 * to its base vanilla texture filename inside assets/minecraft/textures/block/.
 */
function resolveBaseTextureName(short: string): string {
  // Specific plural/irregular vanilla mappings
  const irregular: Record<string, string> = {
    stone_brick_stairs: 'stone_bricks',
    stone_brick_slab: 'stone_bricks',
    stone_brick_wall: 'stone_bricks',
    mossy_stone_brick_stairs: 'mossy_stone_bricks',
    mossy_stone_brick_slab: 'mossy_stone_bricks',
    mossy_stone_brick_wall: 'mossy_stone_bricks',
    brick_stairs: 'bricks',
    brick_slab: 'bricks',
    brick_wall: 'bricks',
    mud_brick_stairs: 'mud_bricks',
    mud_brick_slab: 'mud_bricks',
    mud_brick_wall: 'mud_bricks',
    nether_brick_stairs: 'nether_bricks',
    nether_brick_slab: 'nether_bricks',
    nether_brick_wall: 'nether_bricks',
    nether_brick_fence: 'nether_bricks',
    red_nether_brick_stairs: 'red_nether_bricks',
    red_nether_brick_slab: 'red_nether_bricks',
    red_nether_brick_wall: 'red_nether_bricks',
    deepslate_brick_stairs: 'deepslate_bricks',
    deepslate_brick_slab: 'deepslate_bricks',
    deepslate_brick_wall: 'deepslate_bricks',
    deepslate_tile_stairs: 'deepslate_tiles',
    deepslate_tile_slab: 'deepslate_tiles',
    deepslate_tile_wall: 'deepslate_tiles',
    polished_blackstone_brick_stairs: 'polished_blackstone_bricks',
    polished_blackstone_brick_slab: 'polished_blackstone_bricks',
    polished_blackstone_brick_wall: 'polished_blackstone_bricks',
    end_stone_brick_stairs: 'end_stone_bricks',
    end_stone_brick_slab: 'end_stone_bricks',
    end_stone_brick_wall: 'end_stone_bricks',
    prismarine_brick_stairs: 'prismarine_bricks',
    prismarine_brick_slab: 'prismarine_bricks',
    quartz_stairs: 'quartz_block_side',
    quartz_slab: 'quartz_block_side',
    smooth_quartz_stairs: 'quartz_block_bottom',
    smooth_quartz_slab: 'quartz_block_bottom',
    smooth_quartz: 'quartz_block_bottom',
    quartz_block: 'quartz_block_side',
    glass_pane: 'glass',
    wall_torch: 'torch',
    soul_wall_torch: 'soul_torch',
    redstone_wall_torch: 'redstone_torch',
    water: 'water_still',
    lava: 'lava_still',
    snow: 'snow',
    snow_block: 'snow',
    campfire: 'campfire_log_lit',
    soul_campfire: 'soul_campfire_log_lit',
    chest: 'chest_normal_front',
    trapped_chest: 'chest_trapped_front',
    ender_chest: 'chest_ender_front',
    red_bed: 'red_wool',
    lever: 'lever',
    ladder: 'ladder',
    flower_pot: 'flower_pot',
  };
  if (irregular[short]) return irregular[short];

  // Potted plants -> flower_pot base
  if (short.startsWith('potted_')) {
    return 'flower_pot';
  }

  // Signs & Hanging Signs -> wood planks
  for (const wood of WOOD_TYPES) {
    if (
      short === `${wood}_sign` ||
      short === `${wood}_wall_sign` ||
      short === `${wood}_hanging_sign` ||
      short === `${wood}_wall_hanging_sign`
    ) {
      return `${wood}_planks`;
    }
  }

  // Stained glass panes -> stained glass
  if (short.endsWith('_stained_glass_pane')) {
    return short.replace(/_pane$/, '');
  }

  // Colored carpets & beds -> wool
  if (short.endsWith('_carpet')) {
    return short.replace(/_carpet$/, '_wool');
  }
  if (short.endsWith('_bed')) {
    return short.replace(/_bed$/, '_wool');
  }

  // Wood stairs, slabs, fences, fence gates, pressure plates, buttons -> <wood>_planks
  for (const wood of WOOD_TYPES) {
    if (
      short === `${wood}_stairs` ||
      short === `${wood}_slab` ||
      short === `${wood}_fence` ||
      short === `${wood}_fence_gate` ||
      short === `${wood}_pressure_plate` ||
      short === `${wood}_button`
    ) {
      return `${wood}_planks`;
    }
  }

  // Generic stone/mineral stairs, slabs, walls, buttons, pressure plates
  if (short.endsWith('_stairs')) return short.replace(/_stairs$/, '');
  if (short.endsWith('_slab')) return short.replace(/_slab$/, '');
  if (short.endsWith('_wall')) return short.replace(/_wall$/, '');
  if (short.endsWith('_pressure_plate')) return short.replace(/_pressure_plate$/, '');
  if (short.endsWith('_button')) return short.replace(/_button$/, '');

  return short;
}

/**
 * Resolves exact vanilla Minecraft PNG texture names per face for a BlockState.
 */
export function getVanillaBlockFaceMap(state: BlockState): VanillaBlockFaceMap {
  const short = state.name.replace(/^minecraft:/, '');
  const props = state.properties;

  // Grass block (top tinted + side composited with green overlay!)
  if (short === 'grass_block') {
    const side = makeSpec('grass_block_side', '#79c05a', 'grass_block_side_overlay');
    return {
      top: makeSpec('grass_block_top', '#79c05a'),
      bottom: makeSpec('dirt'),
      north: side,
      south: side,
      east: side,
      west: side,
    };
  }

  // Leaves (biome tinted unless cherry)
  if (short in LEAF_TINTS) {
    return uniformVanilla(short, LEAF_TINTS[short]);
  }

  // Logs & Stems (respecting axis=x|y|z)
  if (short.endsWith('_log') || short.endsWith('_stem')) {
    const side = makeSpec(short);
    const end = makeSpec(`${short}_top`);
    const axis = props.axis ?? 'y';
    if (axis === 'x') {
      return { top: side, bottom: side, north: side, south: side, east: end, west: end };
    }
    if (axis === 'z') {
      return { top: side, bottom: side, north: end, south: end, east: side, west: side };
    }
    return { top: end, bottom: end, north: side, south: side, east: side, west: side };
  }

  // Doors (upper vs lower half)
  if (short.endsWith('_door')) {
    const tex = props.half === 'upper' ? `${short}_top` : `${short}_bottom`;
    return uniformVanilla(tex);
  }

  // Bookshelf
  if (short === 'bookshelf') {
    const top = makeSpec('oak_planks');
    const side = makeSpec('bookshelf');
    return { top, bottom: top, north: side, south: side, east: side, west: side };
  }

  // Crafting Table
  if (short === 'crafting_table') {
    const top = makeSpec('crafting_table_top');
    const bottom = makeSpec('oak_planks');
    const front = makeSpec('crafting_table_front');
    const side = makeSpec('crafting_table_side');
    return { top, bottom, north: front, south: front, east: side, west: side };
  }

  // Furnace / Blast Furnace / Smoker (with facing & lit=true support)
  if (short === 'furnace' || short === 'blast_furnace' || short === 'smoker') {
    const facing = props.facing ?? 'south';
    const isLit = props.lit === 'true';
    const top = makeSpec(`${short}_top`);
    const bottom = short === 'smoker' ? makeSpec('smoker_bottom') : top;
    const side = makeSpec(`${short}_side`);
    const front = makeSpec(isLit ? `${short}_front_on` : `${short}_front`);
    return {
      top,
      bottom,
      north: facing === 'north' ? front : side,
      south: facing === 'south' ? front : side,
      east: facing === 'east' ? front : side,
      west: facing === 'west' ? front : side,
    };
  }

  // Dispenser / Dropper (oriented in all 6 directions)
  if (short === 'dispenser' || short === 'dropper') {
    const facing = props.facing ?? 'north';
    const top = makeSpec('furnace_top');
    const side = makeSpec('furnace_side');
    const front = makeSpec(`${short}_front`);
    const frontVert = makeSpec(`${short}_front_vertical`);
    if (facing === 'up') return { top: frontVert, bottom: top, north: side, south: side, east: side, west: side };
    if (facing === 'down') return { top, bottom: frontVert, north: side, south: side, east: side, west: side };
    return {
      top,
      bottom: top,
      north: facing === 'north' ? front : side,
      south: facing === 'south' ? front : side,
      east: facing === 'east' ? front : side,
      west: facing === 'west' ? front : side,
    };
  }

  // Observer
  if (short === 'observer') {
    const facing = props.facing ?? 'north';
    const top = makeSpec('observer_top');
    const side = makeSpec('observer_side');
    const front = makeSpec('observer_front');
    const back = makeSpec(props.powered === 'true' ? 'observer_back_on' : 'observer_back');
    if (facing === 'up') return { top: front, bottom: back, north: side, south: side, east: side, west: side };
    if (facing === 'down') return { top: back, bottom: front, north: side, south: side, east: side, west: side };
    return {
      top,
      bottom: top,
      north: facing === 'north' ? front : facing === 'south' ? back : side,
      south: facing === 'south' ? front : facing === 'north' ? back : side,
      east: facing === 'east' ? front : facing === 'west' ? back : side,
      west: facing === 'west' ? front : facing === 'east' ? back : side,
    };
  }

  // Chest / Trapped Chest / Ender Chest (uses official Minecraft entity/chest/*.png!)
  if (short === 'chest' || short === 'trapped_chest' || short === 'ender_chest') {
    const facing = props.facing ?? 'south';
    const variant = short === 'ender_chest' ? 'ender' : short === 'trapped_chest' ? 'trapped' : 'normal';
    const top = makeSpec(`chest_${variant}_top`);
    const side = makeSpec(`chest_${variant}_side`);
    const front = makeSpec(`chest_${variant}_front`);
    return {
      top,
      bottom: top,
      north: facing === 'north' ? front : side,
      south: facing === 'south' ? front : side,
      east: facing === 'east' ? front : side,
      west: facing === 'west' ? front : side,
    };
  }

  // Beds (uses official Minecraft entity/bed/<color>.png with pillow, blanket & wood frame!)
  if (short.endsWith('_bed')) {
    const color = short.replace(/_bed$/, '');
    const facing = props.facing ?? 'north';
    const part = props.part === 'head' ? 'head' : 'foot';
    const top = makeSpec(`bed_${color}_${part}_top_${facing}`);
    const bottom = makeSpec('oak_planks');
    const side = makeSpec(`bed_${color}_${part}_side`);
    const end = makeSpec(`bed_${color}_${part}_end`);
    const opp: Record<string, string> = { north: 'south', south: 'north', east: 'west', west: 'east' };
    const outerFace = part === 'head' ? facing : (opp[facing] ?? 'south');
    return {
      top,
      bottom,
      north: outerFace === 'north' ? end : side,
      south: outerFace === 'south' ? end : side,
      east: outerFace === 'east' ? end : side,
      west: outerFace === 'west' ? end : side,
    };
  }

  // Barrel (supports all 6 facing directions + open=true)
  if (short === 'barrel') {
    const facing = props.facing ?? 'up';
    const top = makeSpec(props.open === 'true' ? 'barrel_top_open' : 'barrel_top');
    const bottom = makeSpec('barrel_bottom');
    const side = makeSpec('barrel_side');
    switch (facing) {
      case 'down':
        return { top: bottom, bottom: top, north: side, south: side, east: side, west: side };
      case 'north':
        return { top: side, bottom: side, north: top, south: bottom, east: side, west: side };
      case 'south':
        return { top: side, bottom: side, north: bottom, south: top, east: side, west: side };
      case 'east':
        return { top: side, bottom: side, north: side, south: side, east: top, west: bottom };
      case 'west':
        return { top: side, bottom: side, north: side, south: side, east: bottom, west: top };
      case 'up':
      default:
        return { top, bottom, north: side, south: side, east: side, west: side };
    }
  }

  // Beehive / Bee Nest
  if (short === 'beehive' || short === 'bee_nest') {
    const facing = props.facing ?? 'south';
    const top = makeSpec(`${short}_end`);
    const side = makeSpec(`${short}_side`);
    const front = makeSpec(`${short}_front`);
    return {
      top,
      bottom: top,
      north: facing === 'north' ? front : side,
      south: facing === 'south' ? front : side,
      east: facing === 'east' ? front : side,
      west: facing === 'west' ? front : side,
    };
  }

  // Hay block
  if (short === 'hay_block') {
    const top = makeSpec('hay_block_top');
    const side = makeSpec('hay_block_side');
    return { top, bottom: top, north: side, south: side, east: side, west: side };
  }

  // Sandstone / Red Sandstone
  if (short === 'sandstone' || short === 'red_sandstone') {
    return {
      top: makeSpec(`${short}_top`),
      bottom: makeSpec(`${short}_bottom`),
      north: makeSpec(short),
      south: makeSpec(short),
      east: makeSpec(short),
      west: makeSpec(short),
    };
  }

  // Quartz Block
  if (short === 'quartz_block') {
    return {
      top: makeSpec('quartz_block_top'),
      bottom: makeSpec('quartz_block_bottom'),
      north: makeSpec('quartz_block_side'),
      south: makeSpec('quartz_block_side'),
      east: makeSpec('quartz_block_side'),
      west: makeSpec('quartz_block_side'),
    };
  }

  // Water (tinted blue in vanilla)
  if (short === 'water') {
    return uniformVanilla('water_still', '#3f76e4');
  }

  const base = resolveBaseTextureName(short);
  return uniformVanilla(base);
}

/**
 * Minecraft textures that are UV-mapped sprites surrounded by transparent margins
 * inside a 16x16 frame. Cropping to their opaque region fills the atlas tile so
 * non-cube 3D models (lanterns, torches, chains, flower pots) never sample alpha=0.
 */
const SPRITE_CROPS: Record<string, { x: number; y: number; w: number; h: number }> = {
  lantern: { x: 0, y: 2, w: 6, h: 7 },
  soul_lantern: { x: 0, y: 2, w: 6, h: 7 },
  torch: { x: 7, y: 6, w: 2, h: 10 },
  soul_torch: { x: 7, y: 6, w: 2, h: 10 },
  redstone_torch: { x: 7, y: 6, w: 2, h: 10 },
  flower_pot: { x: 5, y: 10, w: 6, h: 6 },
  chain: { x: 0, y: 0, w: 3, h: 16 },
  lever: { x: 7, y: 6, w: 2, h: 10 },
};

// === Dynamic Atlas Manager ===

class VanillaAtlasManager {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private texture: THREE.CanvasTexture;
  private keyToSlot = new Map<string, number>();
  private imageCache = new Map<string, Promise<HTMLImageElement | null>>();
  private swatchCache = new Map<string, string>();
  private customPackUrls = new Map<string, string>();
  private customPackName: string | null = null;
  private nextSlot = 0;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = VANILLA_ATLAS_COLS * VANILLA_TILE_SIZE;
    this.canvas.height = VANILLA_ATLAS_ROWS * VANILLA_TILE_SIZE;
    this.ctx = this.canvas.getContext('2d')!;
    this.ctx.imageSmoothingEnabled = false;

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.magFilter = THREE.NearestFilter;
    this.texture.minFilter = THREE.NearestFilter;
    this.texture.generateMipmaps = false;
    this.texture.colorSpace = THREE.SRGBColorSpace;
  }

  getTexture(): THREE.CanvasTexture {
    return this.texture;
  }

  hasSlot(atlasKey: string): boolean {
    return this.keyToSlot.has(atlasKey);
  }

  getUVRect(atlasKey: string): { u0: number; v0: number; u1: number; v1: number } | null {
    const slot = this.keyToSlot.get(atlasKey);
    if (slot === undefined) return null;
    const col = slot % VANILLA_ATLAS_COLS;
    const row = Math.floor(slot / VANILLA_ATLAS_COLS);
    const eps = 0.0008;
    const u0 = col / VANILLA_ATLAS_COLS + eps;
    const u1 = (col + 1) / VANILLA_ATLAS_COLS - eps;
    const v1 = 1 - row / VANILLA_ATLAS_ROWS - eps;
    const v0 = 1 - (row + 1) / VANILLA_ATLAS_ROWS + eps;
    return { u0, v0, u1, v1 };
  }

  getActivePackName(): string | null {
    return this.customPackName;
  }

  getActivePackTextureCount(): number {
    return this.customPackUrls.size;
  }

  private resetAtlasState() {
    this.imageCache.clear();
    this.keyToSlot.clear();
    this.swatchCache.clear();
    this.nextSlot = 0;
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.texture.needsUpdate = true;
  }

  applyResourcePack(packName: string, textures: Map<string, Blob>) {
    // Revoke previous object URLs
    for (const url of this.customPackUrls.values()) {
      URL.revokeObjectURL(url);
    }
    this.customPackUrls.clear();
    for (const [name, blob] of textures.entries()) {
      this.customPackUrls.set(name, URL.createObjectURL(blob));
    }
    this.customPackName = packName;
    this.resetAtlasState();
  }

  clearResourcePack() {
    for (const url of this.customPackUrls.values()) {
      URL.revokeObjectURL(url);
    }
    this.customPackUrls.clear();
    this.customPackName = null;
    this.resetAtlasState();
  }

  private loadRawImage(textureName: string): Promise<HTMLImageElement | null> {
    if (textureName.startsWith('__procedural_')) {
      return Promise.resolve(null);
    }

    // Redirect synthetic chest & bed face keys to official Minecraft entity/*.png
    const chestMatch = textureName.match(/^chest_(normal|trapped|ender)_(front|side|top|latch)$/);
    const bedMatch = textureName.match(/^bed_([a-z_]+)_(head|foot)_(top|side|end)(?:_(north|south|east|west))?$/);
    const actualName = chestMatch
      ? `entity/chest/${chestMatch[1]}`
      : bedMatch
        ? `entity/bed/${bedMatch[1]}`
        : textureName;

    const existing = this.imageCache.get(actualName);
    if (existing) return existing;

    const tryUrl = (url: string): Promise<HTMLImageElement | null> =>
      new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = url;
      });

    const isEntity = actualName.startsWith('entity/');
    const promise = (async () => {
      // 1. Custom Resource Pack override takes highest priority
      const customUrl = this.customPackUrls.get(actualName.toLowerCase());
      if (customUrl) {
        const customImg = await tryUrl(customUrl);
        if (customImg) return customImg;
      }
      // 2. Vanilla Minecraft textures from misode/mcmeta
      const primaryUrl = isEntity
        ? `${VANILLA_PRIMARY_ROOT}${actualName}.png`
        : `${VANILLA_PRIMARY_BASE}${actualName}.png`;
      const primary = await tryUrl(primaryUrl);
      if (primary) return primary;
      // 3. Fallback mirror
      const fallbackUrl = isEntity
        ? `${VANILLA_FALLBACK_ROOT}${actualName}.png`
        : `${VANILLA_FALLBACK_BASE}${actualName}.png`;
      return await tryUrl(fallbackUrl);
    })();

    this.imageCache.set(actualName, promise);
    return promise;
  }

  private drawImageTintedToTile(
    targetCtx: CanvasRenderingContext2D,
    img: HTMLImageElement,
    dx: number,
    dy: number,
    tintHex?: string,
    textureName?: string,
  ) {
    // Official Minecraft entity/chest/*.png (64x64 layout) -> composite crisp 14x14 chest faces
    const chestMatch = textureName?.match(/^chest_(normal|trapped|ender)_(front|side|top|latch)$/);
    if (chestMatch) {
      const part = chestMatch[2];
      const u = (img.naturalWidth || 64) / 64;
      const v = (img.naturalHeight || 64) / 64;
      if (part === 'top') {
        // Outer lid top in MC 1.15+ chest texture is at (28, 0, 14, 14)
        targetCtx.drawImage(img, 28 * u, 0, 14 * u, 14 * v, dx, dy, VANILLA_TILE_SIZE, VANILLA_TILE_SIZE);
      } else if (part === 'latch') {
        // Official Minecraft 3D latch texture at (1, 1, 2, 4)
        targetCtx.drawImage(img, 1 * u, 1 * v, 2 * u, 4 * v, dx, dy, VANILLA_TILE_SIZE, VANILLA_TILE_SIZE);
      } else {
        // Lid front/side (top 5/14 of height) + Base front/side (bottom 9/14 of height)
        const lidH = Math.round((5 / 14) * VANILLA_TILE_SIZE);
        const baseH = VANILLA_TILE_SIZE - lidH;
        const srcX = part === 'front' ? 14 : 28;
        targetCtx.drawImage(img, srcX * u, 14 * v, 14 * u, 5 * v, dx, dy, VANILLA_TILE_SIZE, lidH);
        targetCtx.drawImage(img, srcX * u, 33 * v, 14 * u, 10 * v, dx, dy + lidH, VANILLA_TILE_SIZE, baseH);
      }
      return;
    }

    // Official Minecraft entity/bed/<color>.png (64x64 layout)
    const bedMatch = textureName?.match(/^bed_([a-z_]+)_(head|foot)_(top|side|end)(?:_(north|south|east|west))?$/);
    if (bedMatch) {
      const [, , half, faceType, facing = 'north'] = bedMatch;
      const u = (img.naturalWidth || 64) / 64;
      const v = (img.naturalHeight || 64) / 64;

      if (faceType === 'top') {
        // Head top (with white pillow): (6, 6, 16, 16); Foot top (blanket): (6, 28, 16, 16)
        const srcY = half === 'head' ? 6 : 28;
        const angle =
          facing === 'south'
            ? Math.PI
            : facing === 'east'
              ? Math.PI / 2
              : facing === 'west'
                ? -Math.PI / 2
                : 0;
        targetCtx.save();
        targetCtx.translate(dx + VANILLA_TILE_SIZE / 2, dy + VANILLA_TILE_SIZE / 2);
        targetCtx.rotate(angle);
        targetCtx.drawImage(
          img,
          6 * u,
          srcY * v,
          16 * u,
          16 * v,
          -VANILLA_TILE_SIZE / 2,
          -VANILLA_TILE_SIZE / 2,
          VANILLA_TILE_SIZE,
          VANILLA_TILE_SIZE,
        );
        targetCtx.restore();
      } else if (faceType === 'end') {
        // Headboard end: (6, 0, 16, 6); Footboard end: (22, 22, 16, 6)
        const sx = half === 'head' ? 6 : 22;
        const sy = half === 'head' ? 0 : 22;
        targetCtx.drawImage(img, sx * u, sy * v, 16 * u, 6 * v, dx, dy, VANILLA_TILE_SIZE, VANILLA_TILE_SIZE);
      } else {
        // Side strip is stored vertically (6x16) at (0, 6) for head or (0, 28) for foot -> rotate 90° horizontal
        const sy = half === 'head' ? 6 : 28;
        targetCtx.save();
        targetCtx.translate(dx + VANILLA_TILE_SIZE / 2, dy + VANILLA_TILE_SIZE / 2);
        targetCtx.rotate(-Math.PI / 2);
        targetCtx.drawImage(
          img,
          0,
          sy * v,
          6 * u,
          16 * v,
          -VANILLA_TILE_SIZE / 2,
          -VANILLA_TILE_SIZE / 2,
          VANILLA_TILE_SIZE,
          VANILLA_TILE_SIZE,
        );
        targetCtx.restore();
      }
      return;
    }

    // Crop top square frame (works for 16x16 vanilla, 32x32 Faithful, 64x64 packs, and animated vertical strips)
    const frameW = img.naturalWidth || 16;
    const frameH = Math.min(img.naturalHeight || frameW, frameW);

    let sx = 0;
    let sy = 0;
    let sw = frameW;
    let sh = frameH;

    const crop = textureName ? SPRITE_CROPS[textureName] : undefined;
    if (crop) {
      sx = (crop.x / 16) * frameW;
      sy = (crop.y / 16) * frameH;
      sw = (crop.w / 16) * frameW;
      sh = (crop.h / 16) * frameH;
    }

    if (!tintHex) {
      targetCtx.drawImage(img, sx, sy, sw, sh, dx, dy, VANILLA_TILE_SIZE, VANILLA_TILE_SIZE);
      return;
    }

    const tmp = document.createElement('canvas');
    tmp.width = VANILLA_TILE_SIZE;
    tmp.height = VANILLA_TILE_SIZE;
    const tctx = tmp.getContext('2d')!;
    tctx.imageSmoothingEnabled = false;
    tctx.drawImage(img, sx, sy, sw, sh, 0, 0, VANILLA_TILE_SIZE, VANILLA_TILE_SIZE);
    tctx.globalCompositeOperation = 'multiply';
    tctx.fillStyle = tintHex;
    tctx.fillRect(0, 0, VANILLA_TILE_SIZE, VANILLA_TILE_SIZE);
    tctx.globalCompositeOperation = 'destination-in';
    tctx.drawImage(img, sx, sy, sw, sh, 0, 0, VANILLA_TILE_SIZE, VANILLA_TILE_SIZE);

    targetCtx.drawImage(tmp, dx, dy);
  }

  /**
   * Loads all vanilla PNG textures required by the given schematic in parallel
   * and packs them into the GPU Texture Atlas.
   * Returns { loaded, total } counts.
   */
  async preloadForSchematic(schematic: Schematic): Promise<{ loaded: number; total: number }> {
    const needed = new Map<string, { spec: VanillaFaceSpec; fallbackBlockName: string }>();

    // Always include helper textures used by composite shapes (lantern cap/chain, campfire logs, bed legs, lever, potted plants, chest latch)
    const helperSpecs: Array<[string, VanillaFaceSpec, string]> = [
      ['iron_block', makeSpec('iron_block', '#4c525e'), 'minecraft:iron_bars'],
      ['oak_log', makeSpec('oak_log'), 'minecraft:oak_log'],
      ['oak_planks', makeSpec('oak_planks'), 'minecraft:oak_planks'],
      ['campfire_log_lit', makeSpec('campfire_log_lit'), 'minecraft:campfire'],
      ['cobblestone', makeSpec('cobblestone'), 'minecraft:cobblestone'],
      ['dirt', makeSpec('dirt'), 'minecraft:dirt'],
      ['oak_leaves', makeSpec('oak_leaves', '#6ab04c'), 'minecraft:oak_leaves'],
      ['chest_normal_latch', makeSpec('chest_normal_latch'), 'minecraft:chest'],
      ['chest_trapped_latch', makeSpec('chest_trapped_latch'), 'minecraft:trapped_chest'],
      ['chest_ender_latch', makeSpec('chest_ender_latch'), 'minecraft:ender_chest'],
    ];
    for (const [, spec, fb] of helperSpecs) {
      if (!this.keyToSlot.has(spec.atlasKey)) {
        needed.set(spec.atlasKey, { spec, fallbackBlockName: fb });
      }
    }

    for (let i = 1; i < schematic.palette.length; i++) {
      const state = schematic.palette[i];
      const map = getVanillaBlockFaceMap(state);
      const specs = [map.top, map.bottom, map.north, map.south, map.east, map.west];
      for (const spec of specs) {
        if (!this.keyToSlot.has(spec.atlasKey)) {
          needed.set(spec.atlasKey, { spec, fallbackBlockName: state.name });
        }
      }
    }

    if (needed.size === 0) {
      return { loaded: this.keyToSlot.size, total: this.keyToSlot.size };
    }

    let loadedVanilla = 0;
    const entries = Array.from(needed.values());

    await Promise.all(
      entries.map(async ({ spec, fallbackBlockName }) => {
        if (this.nextSlot >= VANILLA_ATLAS_COLS * VANILLA_ATLAS_ROWS) return;
        const baseImg = await this.loadRawImage(spec.textureName);
        const overlayImg =
          baseImg && spec.overlayTextureName
            ? await this.loadRawImage(spec.overlayTextureName)
            : null;

        if (this.keyToSlot.has(spec.atlasKey)) return;
        const slot = this.nextSlot++;
        const col = slot % VANILLA_ATLAS_COLS;
        const row = Math.floor(slot / VANILLA_ATLAS_COLS);
        const ox = col * VANILLA_TILE_SIZE;
        const oy = row * VANILLA_TILE_SIZE;

        this.ctx.clearRect(ox, oy, VANILLA_TILE_SIZE, VANILLA_TILE_SIZE);

        if (baseImg) {
          if (overlayImg) {
            this.drawImageTintedToTile(this.ctx, baseImg, ox, oy, undefined, spec.textureName);
            this.drawImageTintedToTile(
              this.ctx,
              overlayImg,
              ox,
              oy,
              spec.tintHex,
              spec.overlayTextureName,
            );
          } else {
            this.drawImageTintedToTile(this.ctx, baseImg, ox, oy, spec.tintHex, spec.textureName);
          }
          loadedVanilla += 1;
        } else {
          // Seamless procedural fallback baked into the same GPU atlas slot (works offline too!)
          const fallbackUrl = getProceduralSwatch(fallbackBlockName);
          await new Promise<void>((resolve) => {
            const fbImg = new Image();
            fbImg.onload = () => {
              this.ctx.drawImage(fbImg, ox, oy, VANILLA_TILE_SIZE, VANILLA_TILE_SIZE);
              resolve();
            };
            fbImg.onerror = () => resolve();
            fbImg.src = fallbackUrl;
          });
        }

        this.keyToSlot.set(spec.atlasKey, slot);
      }),
    );

    this.swatchCache.clear();
    this.texture.needsUpdate = true;

    return { loaded: loadedVanilla, total: entries.length };
  }

  /**
   * Returns a crisp 16x16 Data URL for a block's vanilla texture if loaded,
   * falling back seamlessly to the procedural pixel-art swatch.
   */
  getSwatchDataUrl(blockName: string): string {
    const cached = this.swatchCache.get(blockName);
    if (cached) return cached;

    const isBed = blockName.endsWith('_bed');
    const map = getVanillaBlockFaceMap({
      name: blockName,
      properties: isBed ? { part: 'head', facing: 'north' } : {},
    });
    const spec = isBed ? map.top : map.south;
    const slot = this.keyToSlot.get(spec.atlasKey);

    if (slot === undefined) {
      // Check procedural fallback (also ensures chest/bed look great)
      void getBlockFaceMap;
      return getProceduralSwatch(blockName);
    }

    const col = slot % VANILLA_ATLAS_COLS;
    const row = Math.floor(slot / VANILLA_ATLAS_COLS);
    const sx = col * VANILLA_TILE_SIZE;
    const sy = row * VANILLA_TILE_SIZE;

    const c = document.createElement('canvas');
    c.width = VANILLA_TILE_SIZE;
    c.height = VANILLA_TILE_SIZE;
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(
      this.canvas,
      sx,
      sy,
      VANILLA_TILE_SIZE,
      VANILLA_TILE_SIZE,
      0,
      0,
      VANILLA_TILE_SIZE,
      VANILLA_TILE_SIZE,
    );
    const url = c.toDataURL();
    this.swatchCache.set(blockName, url);
    return url;
  }
}

export const vanillaAtlas = new VanillaAtlasManager();
