import { BlockState, Schematic } from '../types/schematic';

export type BuildStyle =
  | 'medieval'
  | 'modern'
  | 'japanese'
  | 'tower'
  | 'greenhouse'
  | 'lighthouse'
  | 'cabin';

export interface AiBuildOptions {
  decorateInterior: boolean;
  forceBasement?: boolean;
  geminiApiKey?: string;
}

export interface BlueprintPlan {
  name: string;
  style: BuildStyle;
  width: number;
  depth: number;
  floors: number;
  wallBlock: string;
  foundationBlock: string;
  pillarBlock: string;
  floorBlock: string;
  roofBase: string;
  glassBlock: string;
  doorBlock: string;
  hasPool: boolean;
  hasChimney: boolean;
  hasGarden: boolean;
  hasBalcony: boolean;
  hasBasement: boolean;
  decorateInterior: boolean;
  customOps?: Array<{
    op: 'fill' | 'hollow' | 'set';
    x1: number;
    y1: number;
    z1: number;
    x2?: number;
    y2?: number;
    z2?: number;
    block: string;
    props?: Record<string, string>;
  }>;
}

class VoxelCanvas {
  readonly sizeX: number;
  readonly sizeY: number;
  readonly sizeZ: number;
  private palette: BlockState[] = [{ name: 'minecraft:air', properties: {} }];
  private paletteMap = new Map<string, number>([['minecraft:air', 0]]);
  private blocks: Uint16Array;

  constructor(sizeX: number, sizeY: number, sizeZ: number) {
    this.sizeX = sizeX;
    this.sizeY = sizeY;
    this.sizeZ = sizeZ;
    this.blocks = new Uint16Array(sizeX * sizeY * sizeZ);
  }

  private getIdx(name: string, properties: Record<string, string> = {}): number {
    const full = name.includes(':') ? name : `minecraft:${name}`;
    if (full === 'minecraft:air') return 0;
    const keys = Object.keys(properties).sort();
    const key =
      keys.length === 0 ? full : `${full}[${keys.map((k) => `${k}=${properties[k]}`).join(',')}]`;
    const found = this.paletteMap.get(key);
    if (found !== undefined) return found;
    const idx = this.palette.length;
    this.palette.push({ name: full, properties });
    this.paletteMap.set(key, idx);
    return idx;
  }

  set(x: number, y: number, z: number, name: string, props: Record<string, string> = {}) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    const iz = Math.round(z);
    if (ix < 0 || iy < 0 || iz < 0 || ix >= this.sizeX || iy >= this.sizeY || iz >= this.sizeZ) {
      return;
    }
    this.blocks[(iy * this.sizeZ + iz) * this.sizeX + ix] = this.getIdx(name, props);
  }

  fill(
    x1: number,
    y1: number,
    z1: number,
    x2: number,
    y2: number,
    z2: number,
    name: string,
    props: Record<string, string> = {},
  ) {
    const minX = Math.min(x1, x2);
    const maxX = Math.max(x1, x2);
    const minY = Math.min(y1, y2);
    const maxY = Math.max(y1, y2);
    const minZ = Math.min(z1, z2);
    const maxZ = Math.max(z1, z2);
    const idx = this.getIdx(name, props);
    for (let y = minY; y <= maxY; y++) {
      if (y < 0 || y >= this.sizeY) continue;
      for (let z = minZ; z <= maxZ; z++) {
        if (z < 0 || z >= this.sizeZ) continue;
        for (let x = minX; x <= maxX; x++) {
          if (x < 0 || x >= this.sizeX) continue;
          this.blocks[(y * this.sizeZ + z) * this.sizeX + x] = idx;
        }
      }
    }
  }

  hollowBox(
    x1: number,
    y1: number,
    z1: number,
    x2: number,
    y2: number,
    z2: number,
    name: string,
    props: Record<string, string> = {},
  ) {
    for (let y = y1; y <= y2; y++) {
      for (let z = z1; z <= z2; z++) {
        for (let x = x1; x <= x2; x++) {
          if (x === x1 || x === x2 || z === z1 || z === z2) {
            this.set(x, y, z, name, props);
          }
        }
      }
    }
  }

  placeDoor(x: number, y: number, z: number, doorBlock: string, facing = 'north') {
    this.set(x, y, z, doorBlock, { facing, half: 'lower', hinge: 'left', open: 'false' });
    this.set(x, y + 1, z, doorBlock, { facing, half: 'upper', hinge: 'left', open: 'false' });
  }

  placeTree(cx: number, baseY: number, cz: number, logBlock: string, leavesBlock: string) {
    for (let y = 0; y < 4; y++) {
      this.set(cx, baseY + y, cz, logBlock, { axis: 'y' });
    }
    for (let dy = 3; dy <= 5; dy++) {
      const r = dy === 5 ? 1 : 2;
      for (let dx = -r; dx <= r; dx++) {
        for (let dz = -r; dz <= r; dz++) {
          if (Math.abs(dx) === r && Math.abs(dz) === r && dy !== 3) continue;
          if (dx === 0 && dz === 0 && dy === 3) continue;
          this.set(cx + dx, baseY + dy, cz + dz, leavesBlock);
        }
      }
    }
  }

  toSchematic(name: string, prompt: string, author = 'IA Architect'): Schematic {
    const layerBlockCounts = new Uint32Array(this.sizeY);
    const totalMaterials = new Map<string, number>();
    const layerMaterials: Array<Map<string, number>> = Array.from(
      { length: this.sizeY },
      () => new Map(),
    );
    let totalBlocks = 0;

    for (let y = 0; y < this.sizeY; y++) {
      const layerMap = layerMaterials[y];
      for (let z = 0; z < this.sizeZ; z++) {
        for (let x = 0; x < this.sizeX; x++) {
          const idx = this.blocks[(y * this.sizeZ + z) * this.sizeX + x];
          if (idx === 0) continue;
          const bName = this.palette[idx].name;
          layerBlockCounts[y] += 1;
          totalBlocks += 1;
          totalMaterials.set(bName, (totalMaterials.get(bName) ?? 0) + 1);
          layerMap.set(bName, (layerMap.get(bName) ?? 0) + 1);
        }
      }
    }

    const id = `ai_${Date.now()}_${this.sizeX}x${this.sizeY}x${this.sizeZ}_${totalBlocks}`;
    return {
      id,
      metadata: {
        name,
        author,
        description: prompt,
        regionCount: 1,
        totalBlocks,
      },
      size: { x: this.sizeX, y: this.sizeY, z: this.sizeZ },
      palette: this.palette,
      blocks: this.blocks,
      layerBlockCounts,
      totalMaterials,
      layerMaterials,
    };
  }
}

/**
 * Analyzes a Spanish/English natural language prompt into a structured BlueprintPlan.
 */
export function analyzePromptLocally(
  rawPrompt: string,
  options: AiBuildOptions = { decorateInterior: true },
): BlueprintPlan {
  const p = rawPrompt.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  let style: BuildStyle = 'medieval';
  if (/modern|minimalis|contemporan|cuarzo|concreto|lujo|villa|mansion/.test(p)) {
    style = 'modern';
  } else if (/japon|pagoda|templo|oriental|dojo|samurai|cerezo|sakura/.test(p)) {
    style = 'japanese';
  } else if (/faro|lighthouse/.test(p)) {
    style = 'lighthouse';
  } else if (/torre|castillo|fortaleza|atalaya|tower|castle/.test(p)) {
    style = 'tower';
  } else if (/invernadero|greenhouse|vivero|cristal|vidrio/.test(p)) {
    style = 'greenhouse';
  } else if (/cabana|nordic|bosque|montana|madera|cabin|rustic/.test(p)) {
    style = 'cabin';
  }

  let floors = 1;
  if (/3 pisos|tres pisos|3 plantas/.test(p)) floors = 3;
  else if (/2 pisos|dos pisos|2 plantas|mansion|grande|villa/.test(p)) floors = 2;
  if (style === 'tower' && floors < 3) floors = 3;
  if (style === 'japanese' && floors < 2) floors = 2;

  let width = 11;
  let depth = 9;
  if (/pequen|chic|compact|mini/.test(p)) {
    width = 9;
    depth = 7;
  } else if (/grand|enorm|mansion|villa/.test(p)) {
    width = 15;
    depth = 11;
  }
  if (style === 'tower' || style === 'lighthouse') {
    width = 9;
    depth = 9;
  }

  let wallBlock = 'oak_planks';
  let foundationBlock = 'cobblestone';
  let pillarBlock = 'oak_log';
  let floorBlock = 'spruce_planks';
  let roofBase = 'dark_oak';
  let glassBlock = 'glass_pane';
  let doorBlock = 'spruce_door';

  if (style === 'modern') {
    wallBlock = 'white_concrete';
    foundationBlock = 'smooth_quartz';
    pillarBlock = 'gray_concrete';
    floorBlock = 'birch_planks';
    roofBase = 'smooth_quartz';
    glassBlock = 'light_blue_stained_glass_pane';
    doorBlock = 'dark_oak_door';
  } else if (style === 'japanese') {
    wallBlock = 'white_concrete';
    foundationBlock = 'stone_bricks';
    pillarBlock = 'dark_oak_log';
    floorBlock = 'spruce_planks';
    roofBase = 'deepslate_tile';
    glassBlock = 'white_stained_glass_pane';
    doorBlock = 'dark_oak_door';
  } else if (style === 'tower') {
    wallBlock = 'stone_bricks';
    foundationBlock = 'cobbled_deepslate';
    pillarBlock = 'deepslate_bricks';
    floorBlock = 'spruce_planks';
    roofBase = 'deepslate_tile';
    glassBlock = 'glass_pane';
    doorBlock = 'dark_oak_door';
  } else if (style === 'greenhouse') {
    wallBlock = 'glass';
    foundationBlock = 'stone_bricks';
    pillarBlock = 'oak_log';
    floorBlock = 'grass_block';
    roofBase = 'oak';
    glassBlock = 'glass';
    doorBlock = 'oak_door';
  } else if (style === 'lighthouse') {
    wallBlock = 'white_concrete';
    foundationBlock = 'cobblestone';
    pillarBlock = 'red_concrete';
    floorBlock = 'spruce_planks';
    roofBase = 'deepslate_tile';
    glassBlock = 'glass_pane';
    doorBlock = 'spruce_door';
  } else if (style === 'cabin') {
    wallBlock = 'spruce_planks';
    foundationBlock = 'cobblestone';
    pillarBlock = 'spruce_log';
    floorBlock = 'oak_planks';
    roofBase = 'spruce';
    glassBlock = 'glass_pane';
    doorBlock = 'spruce_door';
  }

  // Material overrides from prompt
  if (/cerezo|cherry|rosa/.test(p)) {
    pillarBlock = 'cherry_log';
    roofBase = 'cherry';
    doorBlock = 'cherry_door';
    if (style !== 'japanese') wallBlock = 'cherry_planks';
  }
  if (/abeto|spruce/.test(p)) {
    pillarBlock = 'spruce_log';
    floorBlock = 'spruce_planks';
    if (style === 'medieval' || style === 'cabin') wallBlock = 'spruce_planks';
  }
  if (/abedul|birch/.test(p)) {
    pillarBlock = 'birch_log';
    wallBlock = 'birch_planks';
    doorBlock = 'birch_door';
  }
  if (/pizarra|deepslate|oscur/.test(p)) {
    foundationBlock = 'deepslate_bricks';
    roofBase = 'deepslate_tile';
  }
  if (/ladrillo rojo|ladrillos|brick/.test(p)) {
    wallBlock = 'bricks';
    roofBase = 'deepslate_tile';
  }
  if (/arenisca|desiert|sandstone/.test(p)) {
    wallBlock = 'sandstone';
    foundationBlock = 'smooth_sandstone';
    roofBase = 'sandstone';
  }
  if (/cuarzo|quartz/.test(p)) {
    wallBlock = 'quartz_block';
    foundationBlock = 'smooth_quartz';
  }

  const hasPool = /pileta|piscina|agua|pool|fuente/.test(p) || style === 'modern';
  const hasChimney =
    /chimenea|fuego|hogar|fireplace/.test(p) || style === 'cabin' || style === 'medieval';
  const hasGarden =
    /jardin|arbol|flores|bosque|patio|garden/.test(p) ||
    style === 'japanese' ||
    style === 'greenhouse';
  const hasBalcony = /balcon|terraza|mirador/.test(p) || (style === 'modern' && floors >= 2);
  const hasBasement =
    Boolean(options.forceBasement) ||
    /sotano|subsuelo|subterran|bodega|bunker|calabozo|basement|cellar/.test(p);

  const trimmed = rawPrompt.trim();
  const name =
    trimmed.length > 0
      ? trimmed.charAt(0).toUpperCase() + trimmed.slice(1, 38) + (trimmed.length > 38 ? '…' : '')
      : 'Construcción IA';

  return {
    name,
    style,
    width,
    depth,
    floors,
    wallBlock,
    foundationBlock,
    pillarBlock,
    floorBlock,
    roofBase,
    glassBlock,
    doorBlock,
    hasPool,
    hasChimney,
    hasGarden,
    hasBalcony,
    hasBasement,
    decorateInterior: options.decorateInterior,
  };
}

function getStyleCarpet(style: BuildStyle): string {
  if (style === 'modern') return 'light_gray_carpet';
  if (style === 'japanese') return 'white_carpet';
  if (style === 'tower') return 'blue_carpet';
  if (style === 'cabin') return 'brown_carpet';
  return 'red_carpet';
}

function getStyleBed(style: BuildStyle): string {
  if (style === 'modern') return 'white_bed';
  if (style === 'japanese') return 'pink_bed';
  if (style === 'tower') return 'blue_bed';
  return 'red_bed';
}

/**
 * Decorates a room floor richly with rugs, furniture, lighting, bookshelves, and plants.
 */
function decorateRoom(
  v: VoxelCanvas,
  hx1: number,
  hx2: number,
  hz1: number,
  hz2: number,
  floorY: number,
  ceilingY: number,
  role: 'ground' | 'bedroom' | 'attic' | 'basement',
  style: BuildStyle,
  doorX: number,
) {
  const ix1 = hx1 + 1;
  const ix2 = hx2 - 1;
  const iz1 = hz1 + 1;
  const iz2 = hz2 - 1;
  const cx = Math.floor((ix1 + ix2) / 2);
  const cz = Math.floor((iz1 + iz2) / 2);
  const carpet = getStyleCarpet(style);
  const bedBlock = getStyleBed(style);

  // Hanging ceiling lantern in center
  if (ceilingY >= floorY + 2) {
    v.set(cx, ceilingY, cz, role === 'basement' ? 'soul_lantern' : 'lantern', { hanging: 'true' });
  }

  if (role === 'basement') {
    // Underground storage cellar: double chests, barrels, blast furnaces, oak support pillars, lanterns
    for (let x = ix1 + 1; x <= ix2 - 1; x++) {
      if (x === ix1 + 1) continue; // Keep ladder clearance
      if ((x - ix1) % 2 === 0) {
        v.set(x, floorY, iz1, 'barrel', { facing: 'south' });
        v.set(x, floorY + 1, iz1, 'barrel', { facing: 'south' });
      } else {
        v.set(x, floorY, iz1, 'chest', { facing: 'south', type: 'single' });
      }
    }
    // Smelting / forge corner on right wall
    v.set(ix2, floorY, iz2 - 1, 'blast_furnace', { facing: 'west', lit: 'true' });
    v.set(ix2, floorY, iz2 - 2, 'smoker', { facing: 'west', lit: 'true' });
    v.set(ix2, floorY + 1, iz2 - 1, 'lantern');
    // Rug & workbench
    if (ix2 - ix1 >= 4 && iz2 - iz1 >= 4) {
      v.fill(cx - 1, floorY, cz - 1, cx + 1, floorY, cz + 1, 'gray_carpet');
    }
    v.set(ix1, floorY, iz2, 'crafting_table');
    v.set(ix1 + 1, floorY, iz2, 'barrel', { facing: 'up' });
    v.set(ix1 + 1, floorY + 1, iz2, 'potted_poppy');
    return;
  }

  // Central woven carpet (avoiding front door tile on ground floor)
  if (ix2 - ix1 >= 4 && iz2 - iz1 >= 3) {
    for (let x = cx - 1; x <= cx + 1; x++) {
      for (let z = cz - 1; z <= cz + 1; z++) {
        if (role === 'ground' && x === doorX && z >= iz2 - 1) continue;
        v.set(x, floorY, z, carpet);
      }
    }
  }

  if (role === 'ground') {
    // Kitchen & crafting station along north-left wall (leaving ix1, iz1 clear for ladder)
    v.set(ix1 + 2, floorY, iz1, 'crafting_table');
    v.set(ix1 + 3, floorY, iz1, 'furnace', { facing: 'south', lit: 'true' });
    if (ix1 + 4 <= ix2 - 2) {
      v.set(ix1 + 4, floorY, iz1, 'smoker', { facing: 'south', lit: 'true' });
    }

    // Storage chests + barrel on right wall
    v.set(ix2, floorY, iz1, 'bookshelf');
    v.set(ix2, floorY + 1, iz1, 'bookshelf');
    v.set(ix2, floorY, iz1 + 1, 'barrel', { facing: 'west' });
    v.set(ix2, floorY + 1, iz1 + 1, 'potted_dandelion');
    v.set(ix2, floorY, iz2 - 1, 'chest', { facing: 'west', type: 'single' });

    // Cozy sitting / table corner on left-front
    v.set(ix1, floorY, iz2 - 1, 'oak_stairs', { facing: 'east', half: 'bottom' });
    v.set(ix1, floorY, iz2, 'barrel', { facing: 'up' });
    v.set(ix1, floorY + 1, iz2, 'potted_poppy');
    return;
  }

  if (role === 'bedroom') {
    // Full 2-block bed + nightstand + bookshelf + wardrobe chests
    v.set(ix2 - 1, floorY, iz1, bedBlock, { facing: 'north', part: 'head' });
    v.set(ix2 - 1, floorY, iz1 + 1, bedBlock, { facing: 'north', part: 'foot' });
    v.set(ix2, floorY, iz1, 'barrel', { facing: 'up' });
    v.set(ix2, floorY + 1, iz1, 'lantern');

    // Study desk & bookshelves
    v.set(ix1 + 2, floorY, iz1, 'bookshelf');
    v.set(ix1 + 3, floorY, iz1, 'bookshelf');
    v.set(ix1 + 2, floorY + 1, iz1, 'bookshelf');
    v.set(ix1 + 3, floorY + 1, iz1, 'potted_blue_orchid');

    v.set(ix2, floorY, iz2 - 1, 'chest', { facing: 'west', type: 'single' });
    v.set(ix1, floorY, iz2 - 1, 'oak_stairs', { facing: 'east', half: 'bottom' });
    return;
  }

  // Attic / 3rd floor library & ender chest sanctuary
  v.set(ix2, floorY, iz1, 'bookshelf');
  v.set(ix2 - 1, floorY, iz1, 'bookshelf');
  v.set(ix2, floorY + 1, iz1, 'bookshelf');
  v.set(ix2 - 1, floorY + 1, iz1, 'bookshelf');
  v.set(cx, floorY, iz1, 'ender_chest', { facing: 'south' });
  v.set(ix1, floorY, iz2 - 1, 'barrel', { facing: 'up' });
  v.set(ix1, floorY + 1, iz2 - 1, 'potted_allium');
}

/**
 * Compiles a BlueprintPlan into a rich, structurally coherent Minecraft Schematic.
 * Supports real underground basements (shifting groundY up to Y=4 so Y=0..3 is subterranean!).
 */
export function buildSchematicFromPlan(
  plan: BlueprintPlan,
  prompt: string,
  author = 'IA Local',
): Schematic {
  const padX = plan.hasPool ? 6 : plan.hasGarden ? 5 : 3;
  const padZ = 4;
  const totalX = plan.width + padX * 2;
  const totalZ = plan.depth + padZ * 2;

  const basementDepth = plan.hasBasement ? 4 : 0; // Y=0 floor, Y=1..3 interior, Y=4 ground level
  const groundY = basementDepth;
  const floorH = 4;
  const roofH =
    plan.style === 'modern'
      ? 3
      : plan.style === 'tower' || plan.style === 'lighthouse'
        ? 7
        : Math.ceil(plan.depth / 2) + 3;
  const totalY = Math.min(42, groundY + 1 + plan.floors * floorH + roofH + 2);

  const v = new VoxelCanvas(totalX, totalY, totalZ);

  const hx1 = Math.floor((totalX - plan.width) / 2);
  const hx2 = hx1 + plan.width - 1;
  const hz1 = Math.floor((totalZ - plan.depth) / 2);
  const hz2 = hz1 + plan.depth - 1;
  const doorX = Math.floor((hx1 + hx2) / 2);

  // === UNDERGROUND TERRAIN + BASEMENT (Y = 0 .. groundY - 1) ===
  if (plan.hasBasement) {
    // Subterranean earth/stone cut-away around the basement
    v.fill(0, 0, 0, totalX - 1, 0, totalZ - 1, 'stone');
    v.fill(0, 1, 0, totalX - 1, groundY - 1, totalZ - 1, 'dirt');

    // Carve out basement interior
    v.fill(hx1 + 1, 1, hz1 + 1, hx2 - 1, groundY - 1, hz2 - 1, 'minecraft:air');

    // Basement floor (Y=0) & reinforced stone/deepslate walls (Y=1..groundY-1)
    v.fill(hx1, 0, hz1, hx2, 0, hz2, 'deepslate_bricks');
    v.hollowBox(hx1, 1, hz1, hx2, groundY - 1, hz2, 'stone_bricks');

    // Corner support pillars in basement
    for (let y = 1; y < groundY; y++) {
      v.set(hx1, y, hz1, 'deepslate_bricks');
      v.set(hx2, y, hz1, 'deepslate_bricks');
      v.set(hx1, y, hz2, 'deepslate_bricks');
      v.set(hx2, y, hz2, 'deepslate_bricks');
    }

    // Access ladder from basement (Y=1) up through groundY into ground floor
    for (let y = 1; y <= groundY; y++) {
      v.set(hx1 + 1, y, hz1 + 1, 'ladder', { facing: 'south' });
    }

    if (plan.decorateInterior) {
      decorateRoom(v, hx1, hx2, hz1, hz2, 1, groundY - 1, 'basement', plan.style, doorX);
    } else {
      // Minimal lighting even without full decoration
      v.set(Math.floor((hx1 + hx2) / 2), groundY - 1, Math.floor((hz1 + hz2) / 2), 'lantern', {
        hanging: 'true',
      });
    }
  }

  // === GROUND LEVEL (Y = groundY) ===
  v.fill(0, groundY, 0, totalX - 1, groundY, totalZ - 1, 'grass_block');
  v.fill(
    doorX - 1,
    groundY,
    hz2 + 1,
    doorX + 1,
    groundY,
    totalZ - 1,
    plan.style === 'modern' ? 'smooth_stone' : 'cobblestone',
  );

  // Optional swimming pool on the right yard
  if (plan.hasPool && hx2 + 5 < totalX) {
    const px1 = hx2 + 2;
    const px2 = Math.min(totalX - 2, hx2 + 5);
    const pz1 = hz1 + 1;
    const pz2 = hz2 - 1;
    v.fill(px1 - 1, groundY, pz1 - 1, px2 + 1, groundY, pz2 + 1, 'smooth_quartz');
    v.fill(px1, groundY, pz1, px2, groundY, pz2, 'water');
  }

  // Optional garden / trees on the left yard
  if (plan.hasGarden && hx1 >= 4) {
    const log = plan.style === 'japanese' ? 'cherry_log' : 'oak_log';
    const leaves = plan.style === 'japanese' ? 'cherry_leaves' : 'oak_leaves';
    v.placeTree(2, groundY + 1, hz1 + 2, log, leaves);
    v.set(hx1 - 2, groundY + 1, hz2 - 1, 'potted_poppy');
    v.set(hx1 - 2, groundY + 1, hz2 - 2, 'potted_dandelion');
  }

  // House ground floor & foundation
  v.fill(hx1, groundY, hz1, hx2, groundY, hz2, plan.floorBlock);
  v.hollowBox(hx1, groundY, hz1, hx2, groundY, hz2, plan.foundationBlock);

  // Re-open basement hatch on groundY so ladder goes cleanly through!
  if (plan.hasBasement) {
    v.set(hx1 + 1, groundY, hz1 + 1, 'ladder', { facing: 'south' });
  }

  // === SPECIAL ARCHETYPE: LIGHTHOUSE ===
  if (plan.style === 'lighthouse') {
    const cx = Math.floor((hx1 + hx2) / 2);
    const cz = Math.floor((hz1 + hz2) / 2);
    const towerH = 14;
    for (let dy = 1; dy <= towerH; dy++) {
      const y = groundY + dy;
      const r = dy <= 5 ? 3 : 2;
      const stripe = Math.floor((dy - 1) / 3) % 2 === 0 ? 'white_concrete' : 'red_concrete';
      for (let dx = -r; dx <= r; dx++) {
        for (let dz = -r; dz <= r; dz++) {
          const dist = Math.hypot(dx, dz);
          if (dist <= r + 0.35 && dist >= r - 0.85) {
            v.set(cx + dx, y, cz + dz, stripe);
          }
        }
      }
      v.set(cx, y, cz - (r - 1), 'ladder', { facing: 'south' });
    }
    v.placeDoor(cx, groundY + 1, cz + 3, plan.doorBlock, 'north');
    const ly = groundY + towerH + 1;
    v.fill(cx - 2, ly, cz - 2, cx + 2, ly, cz + 2, 'deepslate_bricks');
    v.hollowBox(cx - 2, ly + 1, cz - 2, cx + 2, ly + 2, cz + 2, 'glass_pane');
    v.fill(cx - 1, ly + 1, cz - 1, cx + 1, ly + 2, cz + 1, 'sea_lantern');
    v.fill(cx - 2, ly + 3, cz - 2, cx + 2, ly + 3, cz + 2, 'deepslate_tile_slab', {
      type: 'bottom',
    });
    v.set(cx, ly + 4, cz, 'lightning_rod');
    return v.toSchematic(plan.name, prompt, author);
  }

  // === SPECIAL ARCHETYPE: GREENHOUSE ===
  if (plan.style === 'greenhouse') {
    const wallTop = groundY + 4;
    v.hollowBox(hx1, groundY + 1, hz1, hx2, groundY + 1, hz2, plan.foundationBlock);
    v.hollowBox(hx1, groundY + 2, hz1, hx2, wallTop, hz2, 'glass');
    for (let y = groundY + 1; y <= wallTop; y++) {
      v.set(hx1, y, hz1, plan.pillarBlock, { axis: 'y' });
      v.set(hx2, y, hz1, plan.pillarBlock, { axis: 'y' });
      v.set(hx1, y, hz2, plan.pillarBlock, { axis: 'y' });
      v.set(hx2, y, hz2, plan.pillarBlock, { axis: 'y' });
    }
    const halfD = Math.floor((hz2 - hz1) / 2);
    for (let step = 0; step <= halfD; step++) {
      const y = wallTop + 1 + step;
      const zN = hz1 + step;
      const zS = hz2 - step;
      for (let x = hx1; x <= hx2; x++) {
        const isTrim = x === hx1 || x === hx2;
        v.set(x, y, zN, isTrim ? plan.pillarBlock : 'glass');
        v.set(x, y, zS, isTrim ? plan.pillarBlock : 'glass');
      }
    }
    v.fill(doorX, groundY, hz1 + 1, doorX, groundY, hz2 - 1, 'cobblestone');
    if (plan.decorateInterior) {
      for (let z = hz1 + 2; z <= hz2 - 2; z++) {
        v.set(hx1 + 2, groundY + 1, z, z % 2 === 0 ? 'potted_poppy' : 'potted_dandelion');
        v.set(hx2 - 2, groundY + 1, z, z % 2 === 0 ? 'potted_blue_orchid' : 'potted_allium');
      }
    }
    v.placeDoor(doorX, groundY + 1, hz2, plan.doorBlock, 'north');
    v.set(doorX - 1, groundY + 3, hz2 + 1, 'lantern', { hanging: 'true' });
    v.set(doorX + 1, groundY + 3, hz2 + 1, 'lantern', { hanging: 'true' });
    return v.toSchematic(plan.name, prompt, author);
  }

  // === MULTI-FLOOR BUILDINGS ===
  for (let f = 0; f < plan.floors; f++) {
    const baseY = groundY + 1 + f * floorH;
    const topY = baseY + floorH - 1;

    if (f > 0) {
      v.fill(hx1, baseY - 1, hz1, hx2, baseY - 1, hz2, plan.floorBlock);
    }

    v.hollowBox(hx1, baseY, hz1, hx2, topY, hz2, plan.wallBlock);

    if (f === 0 && plan.style !== 'modern') {
      v.hollowBox(hx1, baseY, hz1, hx2, baseY, hz2, plan.foundationBlock);
    }

    for (let y = baseY; y <= topY; y++) {
      v.set(hx1, y, hz1, plan.pillarBlock, { axis: 'y' });
      v.set(hx2, y, hz1, plan.pillarBlock, { axis: 'y' });
      v.set(hx1, y, hz2, plan.pillarBlock, { axis: 'y' });
      v.set(hx2, y, hz2, plan.pillarBlock, { axis: 'y' });
    }

    // Windows
    for (let x = hx1 + 2; x <= hx2 - 2; x += 2) {
      if (f === 0 && Math.abs(x - doorX) <= 1) continue;
      v.set(x, baseY + 1, hz2, plan.glassBlock, { east: 'true', west: 'true' });
      v.set(x, baseY + 2, hz2, plan.glassBlock, { east: 'true', west: 'true' });
      v.set(x, baseY + 1, hz1, plan.glassBlock, { east: 'true', west: 'true' });
      v.set(x, baseY + 2, hz1, plan.glassBlock, { east: 'true', west: 'true' });
    }
    for (let z = hz1 + 2; z <= hz2 - 2; z += 2) {
      v.set(hx1, baseY + 1, z, plan.glassBlock, { north: 'true', south: 'true' });
      v.set(hx1, baseY + 2, z, plan.glassBlock, { north: 'true', south: 'true' });
      v.set(hx2, baseY + 1, z, plan.glassBlock, { north: 'true', south: 'true' });
      v.set(hx2, baseY + 2, z, plan.glassBlock, { north: 'true', south: 'true' });
    }

    if (plan.style === 'japanese') {
      const ey = topY;
      for (let x = hx1 - 1; x <= hx2 + 1; x++) {
        v.set(x, ey, hz1 - 1, `${plan.roofBase}_stairs`, { facing: 'south', half: 'bottom' });
        v.set(x, ey, hz2 + 1, `${plan.roofBase}_stairs`, { facing: 'north', half: 'bottom' });
      }
      for (let z = hz1 - 1; z <= hz2 + 1; z++) {
        v.set(hx1 - 1, ey, z, `${plan.roofBase}_stairs`, { facing: 'east', half: 'bottom' });
        v.set(hx2 + 1, ey, z, `${plan.roofBase}_stairs`, { facing: 'west', half: 'bottom' });
      }
      v.set(hx1 - 1, ey + 1, hz1 - 1, `${plan.roofBase}_slab`, { type: 'bottom' });
      v.set(hx2 + 1, ey + 1, hz1 - 1, `${plan.roofBase}_slab`, { type: 'bottom' });
      v.set(hx1 - 1, ey + 1, hz2 + 1, `${plan.roofBase}_slab`, { type: 'bottom' });
      v.set(hx2 + 1, ey + 1, hz2 + 1, `${plan.roofBase}_slab`, { type: 'bottom' });
    }

    if (f === 1 && plan.hasBalcony) {
      v.fill(hx1 + 1, baseY - 1, hz2 + 1, hx2 - 1, baseY - 1, hz2 + 2, plan.floorBlock);
      for (let x = hx1 + 1; x <= hx2 - 1; x++) {
        v.set(x, baseY, hz2 + 2, plan.style === 'modern' ? plan.glassBlock : 'oak_fence');
      }
      v.set(hx1 + 1, baseY, hz2 + 1, plan.style === 'modern' ? plan.glassBlock : 'oak_fence');
      v.set(hx2 - 1, baseY, hz2 + 1, plan.style === 'modern' ? plan.glassBlock : 'oak_fence');
      v.placeDoor(doorX, baseY, hz2, plan.doorBlock, 'north');
    }

    // Ladder connecting floors
    if (f < plan.floors - 1) {
      for (let y = baseY; y <= topY; y++) {
        v.set(hx1 + 1, y, hz1 + 1, 'ladder', { facing: 'south' });
      }
    }

    // Rich interior decoration per floor (only if enabled!)
    if (plan.decorateInterior) {
      const role = f === 0 ? 'ground' : f === 1 ? 'bedroom' : 'attic';
      decorateRoom(v, hx1, hx2, hz1, hz2, baseY, topY, role, plan.style, doorX);
      // If single-story house, also add a complete bed on ground floor!
      if (f === 0 && plan.floors === 1) {
        const bedBlock = getStyleBed(plan.style);
        v.set(hx2 - 2, baseY, hz1 + 1, bedBlock, { facing: 'north', part: 'head' });
        v.set(hx2 - 2, baseY, hz1 + 2, bedBlock, { facing: 'north', part: 'foot' });
      }
    }
  }

  // Front Door + Porch Lanterns
  v.placeDoor(doorX, groundY + 1, hz2, plan.doorBlock, 'north');
  v.set(doorX - 1, groundY + 3, hz2 + 1, 'lantern', { hanging: 'true' });
  v.set(doorX + 1, groundY + 3, hz2 + 1, 'lantern', { hanging: 'true' });

  // === ROOF GENERATION ===
  const roofBaseY = groundY + 1 + plan.floors * floorH;

  if (plan.style === 'modern') {
    v.fill(hx1 - 1, roofBaseY, hz1 - 1, hx2 + 1, roofBaseY, hz2 + 1, plan.foundationBlock);
    v.fill(hx1 + 2, roofBaseY, hz1 + 2, hx2 - 2, roofBaseY, hz2 - 2, 'light_blue_stained_glass');
    v.hollowBox(
      hx1 - 1,
      roofBaseY + 1,
      hz1 - 1,
      hx2 + 1,
      roofBaseY + 1,
      hz2 + 1,
      `${plan.roofBase}_slab`,
      { type: 'bottom' },
    );
  } else if (plan.style === 'tower') {
    v.fill(hx1 - 1, roofBaseY, hz1 - 1, hx2 + 1, roofBaseY, hz2 + 1, plan.foundationBlock);
    for (let x = hx1 - 1; x <= hx2 + 1; x++) {
      if ((x - hx1) % 2 === 0) {
        v.set(x, roofBaseY + 1, hz1 - 1, plan.wallBlock);
        v.set(x, roofBaseY + 1, hz2 + 1, plan.wallBlock);
      }
    }
    for (let z = hz1 - 1; z <= hz2 + 1; z++) {
      if ((z - hz1) % 2 === 0) {
        v.set(hx1 - 1, roofBaseY + 1, z, plan.wallBlock);
        v.set(hx2 + 1, roofBaseY + 1, z, plan.wallBlock);
      }
    }
    v.set(hx1 - 1, roofBaseY + 2, hz2 + 1, 'lantern');
    v.set(hx2 + 1, roofBaseY + 2, hz2 + 1, 'lantern');
  } else {
    const halfD = Math.ceil((hz2 - hz1 + 2) / 2);
    for (let step = 0; step <= halfD; step++) {
      const y = roofBaseY + step;
      const zN = hz1 - 1 + step;
      const zS = hz2 + 1 - step;
      if (zN > zS) break;

      for (let x = hx1 - 1; x <= hx2 + 1; x++) {
        const isTrim = x === hx1 - 1 || x === hx2 + 1;
        const stairMat = isTrim ? 'stone_brick_stairs' : `${plan.roofBase}_stairs`;
        const slabMat = isTrim ? 'stone_brick_slab' : `${plan.roofBase}_slab`;
        if (zN < zS) {
          v.set(x, y, zN, stairMat, { facing: 'south', half: 'bottom' });
          v.set(x, y, zS, stairMat, { facing: 'north', half: 'bottom' });
        } else {
          v.set(x, y, zN, slabMat, { type: 'bottom' });
        }
      }

      if (zN + 1 <= zS - 1) {
        for (let z = zN + 1; z <= zS - 1; z++) {
          v.set(hx1, y, z, plan.wallBlock);
          v.set(hx2, y, z, plan.wallBlock);
        }
      }
    }
  }

  // Optional Chimney
  if (plan.hasChimney) {
    const chX = hx1 + 2;
    const chZ = hz1 + 1;
    const chTop = Math.min(totalY - 1, roofBaseY + Math.ceil(plan.depth / 2) + 2);
    for (let y = groundY + 2; y < chTop; y++) {
      v.set(chX, y, chZ, 'bricks');
    }
    v.set(chX, chTop, chZ, 'campfire');
  }

  // Custom operations from Gemini API
  if (Array.isArray(plan.customOps)) {
    for (const op of plan.customOps) {
      if (op.op === 'set') {
        v.set(op.x1, op.y1, op.z1, op.block, op.props);
      } else if (
        op.op === 'fill' &&
        op.x2 !== undefined &&
        op.y2 !== undefined &&
        op.z2 !== undefined
      ) {
        v.fill(op.x1, op.y1, op.z1, op.x2, op.y2, op.z2, op.block, op.props);
      } else if (
        op.op === 'hollow' &&
        op.x2 !== undefined &&
        op.y2 !== undefined &&
        op.z2 !== undefined
      ) {
        v.hollowBox(op.x1, op.y1, op.z1, op.x2, op.y2, op.z2, op.block, op.props);
      }
    }
  }

  return v.toSchematic(plan.name, prompt, author);
}

/**
 * Generates a Minecraft Schematic from a text prompt.
 * Supports basement/subterranean layers, toggleable interior decoration,
 * and optional Gemini API integration.
 */
export async function generateBuildFromPrompt(
  prompt: string,
  options: AiBuildOptions = { decorateInterior: true },
): Promise<Schematic> {
  const cleanPrompt = prompt.trim();
  if (!cleanPrompt) {
    throw new Error('Escribí una descripción de lo que querés construir.');
  }

  const localPlan = analyzePromptLocally(cleanPrompt, options);

  if (!options.geminiApiKey || !options.geminiApiKey.trim()) {
    return buildSchematicFromPlan(localPlan, cleanPrompt, 'Arquitecto IA Local');
  }

  const systemInstruction = `Sos un arquitecto experto de Minecraft Java Edition.
Devolvé ÚNICAMENTE un objeto JSON válido (sin markdown ni texto extra) con esta estructura exacta:
{
  "name": "Nombre corto en español",
  "style": "medieval" | "modern" | "japanese" | "tower" | "greenhouse" | "lighthouse" | "cabin",
  "width": 9..17,
  "depth": 7..15,
  "floors": 1..3,
  "wallBlock": "oak_planks | spruce_planks | white_concrete | stone_bricks | bricks | sandstone | quartz_block | cherry_planks",
  "foundationBlock": "cobblestone | stone_bricks | deepslate_bricks | smooth_quartz",
  "pillarBlock": "oak_log | spruce_log | dark_oak_log | cherry_log | gray_concrete | deepslate_bricks",
  "floorBlock": "spruce_planks | oak_planks | birch_planks | smooth_stone",
  "roofBase": "dark_oak | spruce | oak | cherry | deepslate_tile | brick | smooth_quartz | sandstone",
  "glassBlock": "glass_pane | light_blue_stained_glass_pane | white_stained_glass_pane | black_stained_glass_pane",
  "doorBlock": "spruce_door | oak_door | dark_oak_door | cherry_door | birch_door",
  "hasPool": boolean,
  "hasChimney": boolean,
  "hasGarden": boolean,
  "hasBalcony": boolean,
  "hasBasement": boolean
}`;

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(options.geminiApiKey.trim())}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [{ text: `${systemInstruction}\n\nPedido del usuario: ${cleanPrompt}` }],
            },
          ],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.5,
          },
        }),
      },
    );

    if (!res.ok) {
      throw new Error(`Gemini API respondió ${res.status}`);
    }

    const data = await res.json();
    const text: string = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    const parsed = JSON.parse(text) as Partial<BlueprintPlan>;

    const merged: BlueprintPlan = {
      ...localPlan,
      ...parsed,
      hasBasement: Boolean(options.forceBasement || parsed.hasBasement || localPlan.hasBasement),
      decorateInterior: options.decorateInterior,
      width: Math.max(7, Math.min(19, Number(parsed.width) || localPlan.width)),
      depth: Math.max(7, Math.min(17, Number(parsed.depth) || localPlan.depth)),
      floors: Math.max(1, Math.min(3, Number(parsed.floors) || localPlan.floors)),
    };

    return buildSchematicFromPlan(merged, cleanPrompt, 'Gemini IA');
  } catch {
    return buildSchematicFromPlan(localPlan, cleanPrompt, 'Arquitecto IA Local');
  }
}
