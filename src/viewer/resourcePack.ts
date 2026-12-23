/**
 * Zero-dependency browser-native ZIP reader for Minecraft Resource Packs (.zip).
 * Extracts PNG block textures from `assets/minecraft/textures/block/*.png`
 * using the browser's native DecompressionStream('deflate-raw').
 */

export interface LoadedResourcePack {
  name: string;
  description: string;
  textures: Map<string, Blob>;
}

const EOCD_SIGNATURE = 0x06054b50;
const CD_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;
const textDecoder = new TextDecoder('utf-8');

async function inflateRaw(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Tu navegador no soporta DecompressionStream para descomprimir archivos .zip.');
  }
  const copy = new Uint8Array(compressed.byteLength);
  copy.set(compressed);
  const decompressedStream = new Blob([copy])
    .stream()
    .pipeThrough(new DecompressionStream('deflate-raw'));
  const ab = await new Response(decompressedStream).arrayBuffer();
  return new Uint8Array(ab);
}

interface ZipEntry {
  fileName: string;
  compressionMethod: number;
  compressedSize: number;
  localHeaderOffset: number;
}

function parseZipCentralDirectory(buffer: ArrayBuffer): ZipEntry[] {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);

  // Locate End of Central Directory (EOCD) scanning backwards (max comment 65535 bytes)
  const minOffset = Math.max(0, bytes.length - 65557);
  let eocdOffset = -1;
  for (let i = bytes.length - 22; i >= minOffset; i--) {
    if (view.getUint32(i, true) === EOCD_SIGNATURE) {
      eocdOffset = i;
      break;
    }
  }

  if (eocdOffset === -1) {
    throw new Error('El archivo no es un .zip válido (no se encontró el directorio central).');
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);

  const entries: ZipEntry[] = [];
  let ptr = cdOffset;

  for (let i = 0; i < totalEntries; i++) {
    if (ptr + 46 > bytes.length || view.getUint32(ptr, true) !== CD_SIGNATURE) break;
    const compressionMethod = view.getUint16(ptr + 10, true);
    const compressedSize = view.getUint32(ptr + 20, true);
    const fileNameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localHeaderOffset = view.getUint32(ptr + 42, true);

    const nameBytes = bytes.subarray(ptr + 46, ptr + 46 + fileNameLen);
    const fileName = textDecoder.decode(nameBytes).replace(/\\/g, '/');

    entries.push({
      fileName,
      compressionMethod,
      compressedSize,
      localHeaderOffset,
    });

    ptr += 46 + fileNameLen + extraLen + commentLen;
  }

  return entries;
}

async function extractEntryBytes(buffer: ArrayBuffer, entry: ZipEntry): Promise<Uint8Array | null> {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const lh = entry.localHeaderOffset;

  if (lh + 30 > bytes.length || view.getUint32(lh, true) !== LOCAL_SIGNATURE) {
    return null;
  }

  const nameLen = view.getUint16(lh + 26, true);
  const extraLen = view.getUint16(lh + 28, true);
  const dataStart = lh + 30 + nameLen + extraLen;
  const dataEnd = dataStart + entry.compressedSize;
  if (dataEnd > bytes.length) return null;

  const slice = bytes.subarray(dataStart, dataEnd);
  if (entry.compressionMethod === 0) {
    const out = new Uint8Array(slice.byteLength);
    out.set(slice);
    return out;
  }
  if (entry.compressionMethod === 8) {
    return await inflateRaw(slice);
  }
  return null;
}

/**
 * Parses a Minecraft Resource Pack `.zip` and extracts all block PNG textures.
 * Supports packs zipped either at root (`assets/minecraft/textures/block/...`)
 * or wrapped inside one subfolder (`MyPack/assets/minecraft/textures/block/...`).
 */
export async function parseResourcePackZip(
  buffer: ArrayBuffer,
  fileName: string,
): Promise<LoadedResourcePack> {
  const entries = parseZipCentralDirectory(buffer);

  // Match assets/minecraft/textures/block/<name>.png AND entity/chest|bed/<name>.png
  const blockTexRegex = /(?:^|\/)assets\/minecraft\/textures\/blocks?\/([^/]+)\.png$/i;
  const entityTexRegex = /(?:^|\/)assets\/minecraft\/textures\/entity\/(chest|bed)\/([^/]+)\.png$/i;
  const mcmetaRegex = /(?:^|\/)pack\.mcmeta$/i;

  const textures = new Map<string, Blob>();
  let description = '';

  const tasks: Promise<void>[] = [];

  for (const entry of entries) {
    if (entry.fileName.endsWith('/')) continue;

    if (mcmetaRegex.test(entry.fileName)) {
      tasks.push(
        extractEntryBytes(buffer, entry)
          .then((data) => {
            if (!data) return;
            try {
              const json = JSON.parse(textDecoder.decode(data));
              const desc = json?.pack?.description;
              if (typeof desc === 'string') {
                description = desc.replace(/§[0-9a-fk-or]/gi, '').trim();
              }
            } catch {
              // Ignore malformed pack.mcmeta
            }
          })
          .catch(() => {}),
      );
      continue;
    }

    const match = entry.fileName.match(blockTexRegex);
    if (match) {
      const texName = match[1].toLowerCase();
      tasks.push(
        extractEntryBytes(buffer, entry)
          .then((data) => {
            if (!data || data.byteLength === 0) return;
            const copy = new Uint8Array(data.byteLength);
            copy.set(data);
            textures.set(texName, new Blob([copy], { type: 'image/png' }));
          })
          .catch(() => {}),
      );
      continue;
    }

    const entityMatch = entry.fileName.match(entityTexRegex);
    if (entityMatch) {
      const entityKey = `entity/${entityMatch[1].toLowerCase()}/${entityMatch[2].toLowerCase()}`;
      tasks.push(
        extractEntryBytes(buffer, entry)
          .then((data) => {
            if (!data || data.byteLength === 0) return;
            const copy = new Uint8Array(data.byteLength);
            copy.set(data);
            textures.set(entityKey, new Blob([copy], { type: 'image/png' }));
          })
          .catch(() => {}),
      );
    }
  }

  await Promise.all(tasks);

  if (textures.size === 0) {
    throw new Error(
      'No se encontraron texturas de bloques (assets/minecraft/textures/block/*.png) dentro del .zip.',
    );
  }

  return {
    name: fileName.replace(/\.zip$/i, ''),
    description,
    textures,
  };
}
