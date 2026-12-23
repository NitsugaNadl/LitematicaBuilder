import { BlockState, Coord3, Schematic } from '../types/schematic';
import { NbtCompound, parseNbt } from './nbt';

const AIR_BLOCKS = new Set([
  'minecraft:air',
  'minecraft:cave_air',
  'minecraft:void_air',
]);

function readCoord(compound: NbtCompound | undefined): Coord3 {
  if (!compound) return { x: 0, y: 0, z: 0 };
  return {
    x: Number(compound.x ?? 0),
    y: Number(compound.y ?? 0),
    z: Number(compound.z ?? 0),
  };
}

function serializeBlockState(state: BlockState): string {
  const keys = Object.keys(state.properties).sort();
  if (keys.length === 0) return state.name;
  return `${state.name}[${keys.map((k) => `${k}=${state.properties[k]}`).join(',')}]`;
}

function parsePaletteEntry(entry: NbtCompound): BlockState {
  const name = typeof entry.Name === 'string' ? entry.Name : 'minecraft:air';
  const properties: Record<string, string> = {};
  const rawProps = entry.Properties as NbtCompound | undefined;
  if (rawProps && typeof rawProps === 'object') {
    for (const [k, v] of Object.entries(rawProps)) {
      properties[k] = String(v);
    }
  }
  return { name, properties };
}

/**
 * Decodes Litematica's bit-packed 64-bit LongArray where entries can span across
 * two consecutive 64-bit longs (unlike vanilla 1.16+ padded chunk bit storage).
 */
function getBitPackedValue(
  longs: BigInt64Array,
  index: number,
  bitsPerEntry: number,
  mask: bigint,
): number {
  const startOffset = BigInt(index) * BigInt(bitsPerEntry);
  const startLongIndex = Number(startOffset >> 6n);
  const bitOffset = startOffset & 63n;

  if (startLongIndex >= longs.length) return 0;

  const lowLong = BigInt.asUintN(64, longs[startLongIndex]);
  if (bitOffset + BigInt(bitsPerEntry) <= 64n) {
    return Number((lowLong >> bitOffset) & mask);
  }

  const lowPart = lowLong >> bitOffset;
  const highLong =
    startLongIndex + 1 < longs.length ? BigInt.asUintN(64, longs[startLongIndex + 1]) : 0n;
  const highPart = highLong << (64n - bitOffset);
  return Number((lowPart | highPart) & mask);
}

interface ParsedRegion {
  minX: number;
  minY: number;
  minZ: number;
  width: number;
  height: number;
  depth: number;
  palette: BlockState[];
  blockStates: BigInt64Array;
}

export async function parseLitematic(
  buffer: ArrayBuffer,
  fallbackName = 'Esquema sin nombre',
): Promise<Schematic> {
  const { root } = await parseNbt(buffer);

  const regionsTag = root.Regions as NbtCompound | undefined;
  if (!regionsTag || typeof regionsTag !== 'object') {
    throw new Error('El archivo no contiene una sección "Regions" válida de Litematica.');
  }

  const metadataTag = (root.Metadata as NbtCompound | undefined) ?? {};
  const regionEntries = Object.entries(regionsTag);
  if (regionEntries.length === 0) {
    throw new Error('El archivo .litematic no contiene regiones.');
  }

  const parsedRegions: ParsedRegion[] = [];
  let globalMinX = Infinity;
  let globalMinY = Infinity;
  let globalMinZ = Infinity;
  let globalMaxX = -Infinity;
  let globalMaxY = -Infinity;
  let globalMaxZ = -Infinity;

  for (const [, rawRegion] of regionEntries) {
    const region = rawRegion as NbtCompound;
    const pos = readCoord(region.Position as NbtCompound | undefined);
    const size = readCoord(region.Size as NbtCompound | undefined);

    const width = Math.abs(size.x);
    const height = Math.abs(size.y);
    const depth = Math.abs(size.z);
    if (width === 0 || height === 0 || depth === 0) continue;

    // Litematica allows negative region sizes; normalize to min corner
    const minX = size.x < 0 ? pos.x + size.x + 1 : pos.x;
    const minY = size.y < 0 ? pos.y + size.y + 1 : pos.y;
    const minZ = size.z < 0 ? pos.z + size.z + 1 : pos.z;

    globalMinX = Math.min(globalMinX, minX);
    globalMinY = Math.min(globalMinY, minY);
    globalMinZ = Math.min(globalMinZ, minZ);
    globalMaxX = Math.max(globalMaxX, minX + width);
    globalMaxY = Math.max(globalMaxY, minY + height);
    globalMaxZ = Math.max(globalMaxZ, minZ + depth);

    const rawPalette = (region.BlockStatePalette as NbtCompound[] | undefined) ?? [];
    const palette = rawPalette.map(parsePaletteEntry);
    const blockStates =
      region.BlockStates instanceof BigInt64Array ? region.BlockStates : new BigInt64Array(0);

    parsedRegions.push({
      minX,
      minY,
      minZ,
      width,
      height,
      depth,
      palette,
      blockStates,
    });
  }

  if (parsedRegions.length === 0) {
    throw new Error('Todas las regiones del archivo están vacías.');
  }

  const totalW = globalMaxX - globalMinX;
  const totalH = globalMaxY - globalMinY;
  const totalD = globalMaxZ - globalMinZ;

  const volume = totalW * totalH * totalD;
  if (volume > 25_000_000) {
    throw new Error(
      `El volumen de la estructura (${totalW}×${totalH}×${totalD}) supera el límite de 25 millones de voxels del prototipo.`,
    );
  }

  // Unified palette with index 0 = air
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
  const layerBlockCounts = new Uint32Array(totalH);
  const totalMaterials = new Map<string, number>();
  const layerMaterials: Array<Map<string, number>> = Array.from({ length: totalH }, () => new Map());

  let totalBlocks = 0;

  for (const reg of parsedRegions) {
    const paletteLen = reg.palette.length;
    if (paletteLen === 0) continue;
    const bitsPerEntry = Math.max(2, Math.ceil(Math.log2(paletteLen)));
    const mask = (1n << BigInt(bitsPerEntry)) - 1n;

    // Pre-map local palette indices to unified palette indices
    const localToUnified = new Uint16Array(paletteLen);
    for (let i = 0; i < paletteLen; i++) {
      localToUnified[i] = getUnifiedIndex(reg.palette[i]);
    }

    const offsetX = reg.minX - globalMinX;
    const offsetY = reg.minY - globalMinY;
    const offsetZ = reg.minZ - globalMinZ;

    const layerSize = reg.width * reg.depth;

    for (let y = 0; y < reg.height; y++) {
      const gy = offsetY + y;
      const layerMap = layerMaterials[gy];
      for (let z = 0; z < reg.depth; z++) {
        const gz = offsetZ + z;
        const rowBase = y * layerSize + z * reg.width;
        const globalRowBase = (gy * totalD + gz) * totalW + offsetX;

        for (let x = 0; x < reg.width; x++) {
          const localIdx = getBitPackedValue(reg.blockStates, rowBase + x, bitsPerEntry, mask);
          if (localIdx >= paletteLen) continue;
          const unifiedIdx = localToUnified[localIdx];
          if (unifiedIdx === 0) continue;

          const prev = blocks[globalRowBase + x];
          if (prev !== 0) {
            // Overwriting block from an earlier overlapping region
            const prevName = unifiedPalette[prev].name;
            totalMaterials.set(prevName, Math.max(0, (totalMaterials.get(prevName) ?? 1) - 1));
            layerMap.set(prevName, Math.max(0, (layerMap.get(prevName) ?? 1) - 1));
            layerBlockCounts[gy] = Math.max(0, layerBlockCounts[gy] - 1);
            totalBlocks = Math.max(0, totalBlocks - 1);
          }

          blocks[globalRowBase + x] = unifiedIdx;
          const blockName = unifiedPalette[unifiedIdx].name;
          totalMaterials.set(blockName, (totalMaterials.get(blockName) ?? 0) + 1);
          layerMap.set(blockName, (layerMap.get(blockName) ?? 0) + 1);
          layerBlockCounts[gy] += 1;
          totalBlocks += 1;
        }
      }
    }
  }

  const name =
    typeof metadataTag.Name === 'string' && metadataTag.Name.trim()
      ? metadataTag.Name.trim()
      : fallbackName.replace(/\.litematic$/i, '');
  const author =
    typeof metadataTag.Author === 'string' && metadataTag.Author.trim()
      ? metadataTag.Author.trim()
      : 'Desconocido';
  const description =
    typeof metadataTag.Description === 'string' ? metadataTag.Description.trim() : '';

  const id = `${name}_${totalW}x${totalH}x${totalD}_${totalBlocks}`;

  return {
    id,
    metadata: {
      name,
      author,
      description,
      version: typeof root.Version === 'number' ? root.Version : undefined,
      mcDataVersion:
        typeof root.MinecraftDataVersion === 'number' ? root.MinecraftDataVersion : undefined,
      regionCount: parsedRegions.length,
      totalBlocks,
    },
    size: { x: totalW, y: totalH, z: totalD },
    palette: unifiedPalette,
    blocks,
    layerBlockCounts,
    totalMaterials,
    layerMaterials,
  };
}
