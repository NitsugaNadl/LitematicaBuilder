import { BlockState, Schematic } from '../types/schematic';
import { legacyIdToBlockState } from './legacyBlockIds';
import { parseLitematic } from './litematic';
import { NbtCompound, parseNbt } from './nbt';

const AIR_BLOCKS = new Set([
  'minecraft:air',
  'minecraft:cave_air',
  'minecraft:void_air',
  'minecraft:structure_void',
]);

const MAX_VOLUME = 25_000_000;

function serializeBlockState(state: BlockState): string {
  const keys = Object.keys(state.properties).sort();
  if (keys.length === 0) return state.name;
  return `${state.name}[${keys.map((k) => `${k}=${state.properties[k]}`).join(',')}]`;
}

/**
 * Parses a Sponge blockstate string like:
 * "minecraft:oak_stairs[facing=north,half=bottom,shape=straight]"
 */
function parseBlockStateString(raw: string): BlockState {
  const bracketIdx = raw.indexOf('[');
  if (bracketIdx === -1) {
    const name = raw.includes(':') ? raw : `minecraft:${raw}`;
    return { name, properties: {} };
  }
  const baseName = raw.slice(0, bracketIdx).trim();
  const name = baseName.includes(':') ? baseName : `minecraft:${baseName}`;
  const propsStr = raw.slice(bracketIdx + 1, raw.endsWith(']') ? raw.length - 1 : raw.length);
  const properties: Record<string, string> = {};
  if (propsStr.trim()) {
    for (const pair of propsStr.split(',')) {
      const eq = pair.indexOf('=');
      if (eq !== -1) {
        properties[pair.slice(0, eq).trim()] = pair.slice(eq + 1).trim();
      }
    }
  }
  return { name, properties };
}

function createSchematicBuilder(
  width: number,
  height: number,
  depth: number,
  meta: { name: string; author: string; description: string; version?: number; mcDataVersion?: number },
) {
  const volume = width * height * depth;
  if (volume <= 0) {
    throw new Error('La estructura tiene dimensiones vacías.');
  }
  if (volume > MAX_VOLUME) {
    throw new Error(
      `El volumen de la estructura (${width}×${height}×${depth}) supera el límite de 25 millones de voxels.`,
    );
  }

  const unifiedPalette: BlockState[] = [{ name: 'minecraft:air', properties: {} }];
  const paletteKeyToIndex = new Map<string, number>([['minecraft:air', 0]]);

  const getUnifiedIndex = (state: BlockState): number => {
    if (AIR_BLOCKS.has(state.name)) return 0;
    const key = serializeBlockState(state);
    const existing = paletteKeyToIndex.get(key);
    if (existing !== undefined) return existing;
    const idx = unifiedPalette.length;
    unifiedPalette.push(state);
    paletteKeyToIndex.set(key, idx);
    return idx;
  };

  const blocks = new Uint16Array(volume);
  const layerBlockCounts = new Uint32Array(height);
  const totalMaterials = new Map<string, number>();
  const layerMaterials: Array<Map<string, number>> = Array.from({ length: height }, () => new Map());
  let totalBlocks = 0;

  const setBlock = (x: number, y: number, z: number, unifiedIdx: number) => {
    if (unifiedIdx === 0) return;
    if (x < 0 || y < 0 || z < 0 || x >= width || y >= height || z >= depth) return;
    const flatIdx = (y * depth + z) * width + x;
    const prev = blocks[flatIdx];
    const layerMap = layerMaterials[y];
    if (prev !== 0) {
      const prevName = unifiedPalette[prev].name;
      totalMaterials.set(prevName, Math.max(0, (totalMaterials.get(prevName) ?? 1) - 1));
      layerMap.set(prevName, Math.max(0, (layerMap.get(prevName) ?? 1) - 1));
      layerBlockCounts[y] = Math.max(0, layerBlockCounts[y] - 1);
      totalBlocks = Math.max(0, totalBlocks - 1);
    }
    blocks[flatIdx] = unifiedIdx;
    const blockName = unifiedPalette[unifiedIdx].name;
    totalMaterials.set(blockName, (totalMaterials.get(blockName) ?? 0) + 1);
    layerMap.set(blockName, (layerMap.get(blockName) ?? 0) + 1);
    layerBlockCounts[y] += 1;
    totalBlocks += 1;
  };

  const finalize = (): Schematic => {
    const id = `${meta.name}_${width}x${height}x${depth}_${totalBlocks}`;
    return {
      id,
      metadata: {
        name: meta.name,
        author: meta.author,
        description: meta.description,
        version: meta.version,
        mcDataVersion: meta.mcDataVersion,
        regionCount: 1,
        totalBlocks,
      },
      size: { x: width, y: height, z: depth },
      palette: unifiedPalette,
      blocks,
      layerBlockCounts,
      totalMaterials,
      layerMaterials,
    };
  };

  return { getUnifiedIndex, setBlock, finalize };
}

/**
 * Decodes Sponge Schematic v2 & v3 (.schem)
 */
function parseSpongeSchem(root: NbtCompound, fileName: string): Schematic {
  const container =
    root.Schematic && typeof root.Schematic === 'object' && !Array.isArray(root.Schematic)
      ? (root.Schematic as NbtCompound)
      : root;

  const width = Number(container.Width ?? 0);
  const height = Number(container.Height ?? 0);
  const depth = Number(container.Length ?? 0);
  const version = typeof container.Version === 'number' ? container.Version : 2;
  const mcDataVersion =
    typeof container.DataVersion === 'number' ? container.DataVersion : undefined;

  const metaTag = (container.Metadata as NbtCompound | undefined) ?? {};
  const name =
    typeof metaTag.Name === 'string' && metaTag.Name.trim()
      ? metaTag.Name.trim()
      : fileName.replace(/\.schem$/i, '');
  const author =
    typeof metaTag.Author === 'string' && metaTag.Author.trim()
      ? metaTag.Author.trim()
      : 'WorldEdit / Sponge';
  const description =
    typeof metaTag.Description === 'string' ? metaTag.Description.trim() : 'Formato .schem';

  // Sponge v3 puts Palette & Data inside container.Blocks; v2 puts Palette & BlockData at top level
  const blocksCompound = container.Blocks as NbtCompound | undefined;
  const rawPalette = (
    blocksCompound && typeof blocksCompound === 'object' && 'Palette' in blocksCompound
      ? blocksCompound.Palette
      : container.Palette
  ) as NbtCompound | undefined;

  const rawData = (
    blocksCompound && typeof blocksCompound === 'object' && 'Data' in blocksCompound
      ? blocksCompound.Data
      : container.BlockData
  ) as Int8Array | undefined;

  if (!rawPalette || !(rawData instanceof Int8Array)) {
    throw new Error('El archivo .schem no contiene Palette o BlockData válidos.');
  }

  const builder = createSchematicBuilder(width, height, depth, {
    name,
    author,
    description,
    version,
    mcDataVersion,
  });

  // Invert Sponge palette (stateString -> id) into array indexed by id
  const idToUnified = new Map<number, number>();
  for (const [stateStr, rawId] of Object.entries(rawPalette)) {
    const id = Number(rawId);
    const parsedState = parseBlockStateString(stateStr);
    idToUnified.set(id, builder.getUnifiedIndex(parsedState));
  }

  // Decode varint stream in Y-Z-X order
  const totalVoxels = width * height * depth;
  let byteOffset = 0;
  let voxelIdx = 0;
  const layerSize = width * depth;

  while (byteOffset < rawData.length && voxelIdx < totalVoxels) {
    let value = 0;
    let shift = 0;
    while (byteOffset < rawData.length) {
      const b = rawData[byteOffset++] & 0xff;
      value |= (b & 0x7f) << shift;
      if ((b & 0x80) === 0) break;
      shift += 7;
      if (shift > 35) break;
    }

    const unifiedIdx = idToUnified.get(value) ?? 0;
    if (unifiedIdx !== 0) {
      const y = Math.floor(voxelIdx / layerSize);
      const rem = voxelIdx - y * layerSize;
      const z = Math.floor(rem / width);
      const x = rem - z * width;
      builder.setBlock(x, y, z, unifiedIdx);
    }
    voxelIdx++;
  }

  return builder.finalize();
}

/**
 * Decodes Legacy MCEdit / Alpha (.schematic)
 */
function parseLegacySchematic(root: NbtCompound, fileName: string): Schematic {
  const width = Number(root.Width ?? 0);
  const height = Number(root.Height ?? 0);
  const depth = Number(root.Length ?? 0);

  const blocksArr = root.Blocks;
  const dataArr = root.Data;
  const addBlocksArr = root.AddBlocks instanceof Int8Array ? root.AddBlocks : null;

  if (!(blocksArr instanceof Int8Array) || !(dataArr instanceof Int8Array)) {
    throw new Error('El archivo .schematic legacy no contiene arrays Blocks/Data válidos.');
  }

  const name = fileName.replace(/\.schematic$/i, '');
  const builder = createSchematicBuilder(width, height, depth, {
    name,
    author: 'Legacy .schematic',
    description: 'Convertido automáticamente desde IDs clásicos de Minecraft',
  });

  const legacyCache = new Map<number, number>();
  const layerSize = width * depth;
  const totalVoxels = Math.min(width * height * depth, blocksArr.length);

  for (let i = 0; i < totalVoxels; i++) {
    let blockId = blocksArr[i] & 0xff;
    if (addBlocksArr) {
      const addIdx = i >> 1;
      if (addIdx < addBlocksArr.length) {
        const addByte = addBlocksArr[addIdx] & 0xff;
        const nibble = (i & 1) === 0 ? addByte & 0x0f : (addByte >> 4) & 0x0f;
        blockId |= nibble << 8;
      }
    }
    if (blockId === 0) continue;

    const meta = i < dataArr.length ? dataArr[i] & 0x0f : 0;
    const cacheKey = (blockId << 4) | meta;
    let unifiedIdx = legacyCache.get(cacheKey);
    if (unifiedIdx === undefined) {
      const state = legacyIdToBlockState(blockId, meta);
      unifiedIdx = builder.getUnifiedIndex(state);
      legacyCache.set(cacheKey, unifiedIdx);
    }

    if (unifiedIdx !== 0) {
      const y = Math.floor(i / layerSize);
      const rem = i - y * layerSize;
      const z = Math.floor(rem / width);
      const x = rem - z * width;
      builder.setBlock(x, y, z, unifiedIdx);
    }
  }

  return builder.finalize();
}

/**
 * Decodes Vanilla Minecraft Structure Block (.nbt)
 */
function parseStructureNbt(root: NbtCompound, fileName: string): Schematic {
  const sizeList = root.size as number[] | undefined;
  if (!Array.isArray(sizeList) || sizeList.length < 3) {
    throw new Error('El archivo .nbt de Structure Block no contiene un campo "size" válido.');
  }

  const width = Number(sizeList[0] ?? 0);
  const height = Number(sizeList[1] ?? 0);
  const depth = Number(sizeList[2] ?? 0);

  let rawPalette = root.palette as NbtCompound[] | undefined;
  if (!Array.isArray(rawPalette) && Array.isArray(root.palettes) && root.palettes.length > 0) {
    rawPalette = root.palettes[0] as NbtCompound[];
  }
  const rawBlocks = root.blocks as NbtCompound[] | undefined;

  if (!Array.isArray(rawPalette) || !Array.isArray(rawBlocks)) {
    throw new Error('El archivo .nbt no contiene "palette" o "blocks" de Structure Block.');
  }

  const name = fileName.replace(/\.nbt$/i, '');
  const builder = createSchematicBuilder(width, height, depth, {
    name,
    author: typeof root.author === 'string' && root.author.trim() ? root.author.trim() : 'Structure Block',
    description: 'Estructura vanilla .nbt',
    mcDataVersion: typeof root.DataVersion === 'number' ? root.DataVersion : undefined,
  });

  const localToUnified = rawPalette.map((entry) => {
    const blockName = typeof entry.Name === 'string' ? entry.Name : 'minecraft:air';
    const properties: Record<string, string> = {};
    const rawProps = entry.Properties as NbtCompound | undefined;
    if (rawProps && typeof rawProps === 'object') {
      for (const [k, v] of Object.entries(rawProps)) {
        properties[k] = String(v);
      }
    }
    return builder.getUnifiedIndex({ name: blockName, properties });
  });

  for (const blk of rawBlocks) {
    const pos = blk.pos as number[] | undefined;
    const stateIdx = Number(blk.state ?? -1);
    if (!Array.isArray(pos) || pos.length < 3) continue;
    if (stateIdx < 0 || stateIdx >= localToUnified.length) continue;
    const unifiedIdx = localToUnified[stateIdx];
    if (unifiedIdx === 0) continue;
    builder.setBlock(Number(pos[0]), Number(pos[1]), Number(pos[2]), unifiedIdx);
  }

  return builder.finalize();
}

/**
 * Decodes Minecraft Bedrock Edition Structure (.mcstructure — Little-Endian NBT)
 */
function parseMcStructure(root: NbtCompound, fileName: string): Schematic {
  const sizeList = root.size as number[] | undefined;
  const structure = root.structure as NbtCompound | undefined;
  if (!Array.isArray(sizeList) || sizeList.length < 3 || !structure) {
    throw new Error('El archivo .mcstructure no contiene "size" o "structure" válidos.');
  }

  const width = Number(sizeList[0] ?? 0);
  const height = Number(sizeList[1] ?? 0);
  const depth = Number(sizeList[2] ?? 0);

  const paletteRoot = structure.palette as NbtCompound | undefined;
  const defaultPalette = paletteRoot?.default as NbtCompound | undefined;
  const rawPalette = (defaultPalette?.block_palette as NbtCompound[] | undefined) ?? [];

  const blockIndicesList = structure.block_indices as Array<number[] | Int32Array> | undefined;
  const primaryLayer = blockIndicesList?.[0];

  if (!primaryLayer || rawPalette.length === 0) {
    throw new Error('El archivo .mcstructure no contiene block_palette o block_indices.');
  }

  const name = fileName.replace(/\.mcstructure$/i, '');
  const builder = createSchematicBuilder(width, height, depth, {
    name,
    author: 'Bedrock .mcstructure',
    description: 'Estructura Minecraft Bedrock Edition',
  });

  const localToUnified = rawPalette.map((entry) => {
    const rawName = typeof entry.name === 'string' ? entry.name : 'minecraft:air';
    const blockName = rawName.includes(':') ? rawName : `minecraft:${rawName}`;
    const properties: Record<string, string> = {};
    const states = entry.states as NbtCompound | undefined;
    if (states && typeof states === 'object') {
      for (const [k, v] of Object.entries(states)) {
        // Translate common Bedrock state names to Java equivalents
        if (k === 'pillar_axis') properties.axis = String(v);
        else if (k === 'facing_direction' || k === 'minecraft:cardinal_direction') {
          properties.facing = String(v);
        } else if (k === 'upside_down_bit') {
          properties.half = Number(v) ? 'top' : 'bottom';
        } else if (k === 'open_bit') {
          properties.open = Number(v) ? 'true' : 'false';
        } else if (k === 'hanging') {
          properties.hanging = Number(v) ? 'true' : 'false';
        } else {
          properties[k] = String(v);
        }
      }
    }
    return builder.getUnifiedIndex({ name: blockName, properties });
  });

  // Bedrock .mcstructure indexing order: X outer, Y middle, Z inner
  let idx = 0;
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) {
      for (let z = 0; z < depth; z++) {
        if (idx >= primaryLayer.length) break;
        const pIdx = Number(primaryLayer[idx++]);
        if (pIdx >= 0 && pIdx < localToUnified.length) {
          const unifiedIdx = localToUnified[pIdx];
          if (unifiedIdx !== 0) {
            builder.setBlock(x, y, z, unifiedIdx);
          }
        }
      }
    }
  }

  return builder.finalize();
}

/**
 * Decodes MineColonies / Structurize (.blueprint) GZIP NBT format
 */
function parseStructurizeBlueprint(root: NbtCompound, fileName: string): Schematic {
  const width = Number(root.size_x ?? 0);
  const height = Number(root.size_y ?? 0);
  const depth = Number(root.size_z ?? 0);
  const rawPalette = (root.palette as NbtCompound[] | undefined) ?? [];
  const rawBlocks = root.blocks as Int32Array | Int8Array | number[] | undefined;

  if (width <= 0 || height <= 0 || depth <= 0 || !rawBlocks || rawPalette.length === 0) {
    throw new Error('El archivo .blueprint no contiene dimensiones, palette o blocks válidos.');
  }

  const name =
    typeof root.name === 'string' && root.name.trim()
      ? root.name.trim()
      : fileName.replace(/\.blueprint$/i, '');

  const builder = createSchematicBuilder(width, height, depth, {
    name,
    author: Array.isArray(root.architects) && root.architects.length > 0
      ? String(root.architects[0])
      : 'Structurize / MineColonies',
    description: 'Blueprint .blueprint',
  });

  const localToUnified = rawPalette.map((entry) => {
    const blockName = typeof entry.Name === 'string' ? entry.Name : 'minecraft:air';
    const properties: Record<string, string> = {};
    const rawProps = entry.Properties as NbtCompound | undefined;
    if (rawProps && typeof rawProps === 'object') {
      for (const [k, v] of Object.entries(rawProps)) {
        properties[k] = String(v);
      }
    }
    return builder.getUnifiedIndex({ name: blockName, properties });
  });

  // Structurize stores 16-bit big-endian indices in a byte array or int array in Y-Z-X order
  const totalVoxels = width * height * depth;
  const layerSize = width * depth;

  if (rawBlocks instanceof Int8Array && rawBlocks.length >= totalVoxels * 2) {
    for (let i = 0; i < totalVoxels; i++) {
      const hi = rawBlocks[i * 2] & 0xff;
      const lo = rawBlocks[i * 2 + 1] & 0xff;
      const pIdx = (hi << 8) | lo;
      if (pIdx < localToUnified.length) {
        const unifiedIdx = localToUnified[pIdx];
        if (unifiedIdx !== 0) {
          const y = Math.floor(i / layerSize);
          const rem = i - y * layerSize;
          const z = Math.floor(rem / width);
          const x = rem - z * width;
          builder.setBlock(x, y, z, unifiedIdx);
        }
      }
    }
  } else {
    const len = Math.min(totalVoxels, rawBlocks.length);
    for (let i = 0; i < len; i++) {
      const pIdx = Number(rawBlocks[i]);
      if (pIdx >= 0 && pIdx < localToUnified.length) {
        const unifiedIdx = localToUnified[pIdx];
        if (unifiedIdx !== 0) {
          const y = Math.floor(i / layerSize);
          const rem = i - y * layerSize;
          const z = Math.floor(rem / width);
          const x = rem - z * width;
          builder.setBlock(x, y, z, unifiedIdx);
        }
      }
    }
  }

  return builder.finalize();
}

/**
 * Decodes Axiom Blueprint (.bp) binary container format:
 * Magic (4B: 0x0AE5BB36) + HeaderNBT (len+bytes) + ThumbnailPNG (len+bytes) + BlockDataNBT (len+bytes)
 */
async function parseAxiomBlueprint(buffer: ArrayBuffer, fileName: string): Promise<Schematic> {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  if (bytes.length < 16 || view.getUint32(0, false) !== 0x0ae5bb36) {
    throw new Error('El archivo .bp no tiene la firma válida de Axiom Blueprint.');
  }

  let ptr = 4;
  // 1. Header NBT
  const headerLen = view.getInt32(ptr, false);
  ptr += 4;
  let bpName = fileName.replace(/\.bp$/i, '');
  let bpAuthor = 'Axiom Blueprint';
  if (headerLen > 0 && ptr + headerLen <= bytes.length) {
    try {
      const { root: hdr } = await parseNbt(buffer.slice(ptr, ptr + headerLen));
      if (typeof hdr.Name === 'string' && hdr.Name.trim()) bpName = hdr.Name.trim();
      if (typeof hdr.Author === 'string' && hdr.Author.trim()) bpAuthor = hdr.Author.trim();
    } catch {
      // Optional header
    }
  }
  ptr += Math.max(0, headerLen);

  // 2. Skip embedded PNG thumbnail
  const thumbLen = view.getInt32(ptr, false);
  ptr += 4 + Math.max(0, thumbLen);

  // 3. BlockData NBT (gzip or raw)
  const dataLen = view.getInt32(ptr, false);
  ptr += 4;
  if (dataLen <= 0 || ptr + dataLen > bytes.length) {
    throw new Error('La sección de bloques del archivo .bp está dañada o incompleta.');
  }

  const { root } = await parseNbt(buffer.slice(ptr, ptr + dataLen));
  const regions = (root.BlockRegion as NbtCompound[] | undefined) ?? [];
  if (!Array.isArray(regions) || regions.length === 0) {
    throw new Error('El archivo .bp de Axiom no contiene secciones BlockRegion.');
  }

  // First pass: find bounding box across 16x16x16 chunk sections
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  interface AxiomSection {
    cx: number;
    cy: number;
    cz: number;
    palette: BlockState[];
    data: BigInt64Array | null;
  }
  const sections: AxiomSection[] = [];

  for (const sec of regions) {
    const cx = Number(sec.X ?? 0) * 16;
    const cy = Number(sec.Y ?? 0) * 16;
    const cz = Number(sec.Z ?? 0) * 16;
    const bs = sec.BlockStates as NbtCompound | undefined;
    if (!bs) continue;
    const rawPal = (bs.palette as NbtCompound[] | undefined) ?? [];
    if (rawPal.length === 0) continue;

    const palette = rawPal.map((entry) => {
      const name = typeof entry.Name === 'string' ? entry.Name : 'minecraft:air';
      const properties: Record<string, string> = {};
      const rawProps = entry.Properties as NbtCompound | undefined;
      if (rawProps && typeof rawProps === 'object') {
        for (const [k, v] of Object.entries(rawProps)) properties[k] = String(v);
      }
      return { name, properties };
    });

    const data = bs.data instanceof BigInt64Array ? bs.data : null;
    sections.push({ cx, cy, cz, palette, data });
    minX = Math.min(minX, cx);
    minY = Math.min(minY, cy);
    minZ = Math.min(minZ, cz);
    maxX = Math.max(maxX, cx + 16);
    maxY = Math.max(maxY, cy + 16);
    maxZ = Math.max(maxZ, cz + 16);
  }

  if (sections.length === 0) {
    throw new Error('El archivo .bp de Axiom está vacío.');
  }

  const builder = createSchematicBuilder(maxX - minX, maxY - minY, maxZ - minZ, {
    name: bpName,
    author: bpAuthor,
    description: 'Axiom Blueprint (.bp)',
  });

  // Decode vanilla 1.16+ padded 64-bit LongArray per 16x16x16 section
  for (const sec of sections) {
    const localToUnified = sec.palette.map((st) => builder.getUnifiedIndex(st));
    const ox = sec.cx - minX;
    const oy = sec.cy - minY;
    const oz = sec.cz - minZ;

    if (sec.palette.length === 1 || !sec.data) {
      const u = localToUnified[0];
      if (u === 0) continue;
      for (let y = 0; y < 16; y++) {
        for (let z = 0; z < 16; z++) {
          for (let x = 0; x < 16; x++) {
            builder.setBlock(ox + x, oy + y, oz + z, u);
          }
        }
      }
      continue;
    }

    const bits = Math.max(4, Math.ceil(Math.log2(sec.palette.length)));
    const valuesPerLong = Math.floor(64 / bits);
    const mask = (1n << BigInt(bits)) - 1n;

    for (let i = 0; i < 4096; i++) {
      const longIdx = Math.floor(i / valuesPerLong);
      if (longIdx >= sec.data.length) break;
      const bitOffset = BigInt((i % valuesPerLong) * bits);
      const val = Number((BigInt.asUintN(64, sec.data[longIdx]) >> bitOffset) & mask);
      if (val >= localToUnified.length) continue;
      const u = localToUnified[val];
      if (u === 0) continue;
      const y = (i >> 8) & 15;
      const z = (i >> 4) & 15;
      const x = i & 15;
      builder.setBlock(ox + x, oy + y, oz + z, u);
    }
  }

  return builder.finalize();
}

/**
 * Universal schematic parser supporting ALL functional Minecraft schematic formats:
 * - .litematic (Litematica)
 * - .schem (WorldEdit / FAWE Sponge Schematic v2 & v3)
 * - .schematic (Legacy MCEdit / Schematica)
 * - .nbt (Vanilla Minecraft Structure Block & Create mod)
 * - .mcstructure (Minecraft Bedrock Edition)
 * - .blueprint (MineColonies / Structurize)
 * - .bp (Axiom Blueprint)
 */
export async function parseSchematicFile(
  buffer: ArrayBuffer,
  fileName: string,
): Promise<Schematic> {
  const lower = fileName.toLowerCase();
  const view = new DataView(buffer);

  // Axiom .bp binary magic check
  if (lower.endsWith('.bp') || (buffer.byteLength >= 4 && view.getUint32(0, false) === 0x0ae5bb36)) {
    return await parseAxiomBlueprint(buffer, fileName);
  }

  // Bedrock .mcstructure (Little-Endian NBT)
  if (lower.endsWith('.mcstructure')) {
    const { root } = await parseNbt(buffer, true);
    return parseMcStructure(root, fileName);
  }

  if (lower.endsWith('.litematic')) {
    return await parseLitematic(buffer, fileName);
  }

  let root: NbtCompound;
  try {
    ({ root } = await parseNbt(buffer, false));
  } catch {
    // Retry as Little-Endian NBT (in case a Bedrock .mcstructure was renamed)
    ({ root } = await parseNbt(buffer, true));
    if (root.structure && Array.isArray(root.size)) {
      return parseMcStructure(root, fileName);
    }
    throw new Error(`No se pudo decodificar el archivo NBT "${fileName}".`);
  }

  // Auto-detect by NBT structure regardless of file extension
  if (root.Regions && typeof root.Regions === 'object') {
    return await parseLitematic(buffer, fileName);
  }

  if (root.structure && Array.isArray(root.size)) {
    return parseMcStructure(root, fileName);
  }

  if ('size_x' in root && 'size_y' in root && 'size_z' in root && Array.isArray(root.palette)) {
    return parseStructurizeBlueprint(root, fileName);
  }

  if (
    root.Schematic ||
    'BlockData' in root ||
    (root.Blocks && typeof root.Blocks === 'object' && !(root.Blocks instanceof Int8Array))
  ) {
    return parseSpongeSchem(root, fileName);
  }

  if (Array.isArray(root.size) && Array.isArray(root.blocks)) {
    return parseStructureNbt(root, fileName);
  }

  if (root.Blocks instanceof Int8Array && root.Data instanceof Int8Array) {
    return parseLegacySchematic(root, fileName);
  }

  throw new Error(
    `Formato no reconocido para "${fileName}". Soportados: .litematic, .schem, .schematic, .nbt, .mcstructure, .blueprint y .bp.`,
  );
}
