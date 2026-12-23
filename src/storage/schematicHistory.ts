import { BlockState, Coord3, Schematic } from '../types/schematic';
import { parseSchematicFile } from '../parser/schematicLoader';

export interface HistoryMeta {
  id: string;
  fileName: string;
  displayName: string;
  format: string;
  size: Coord3;
  totalBlocks: number;
  openedAt: number;
  source: 'file' | 'ai';
  prompt?: string;
}

interface StoredHistoryRecord extends HistoryMeta {
  buffer?: ArrayBuffer;
  aiPayload?: {
    metadata: Schematic['metadata'];
    size: Coord3;
    palette: BlockState[];
    blocks: Uint16Array;
  };
}

const DB_NAME = 'litematicabuilder_history_db';
const DB_VERSION = 1;
const STORE_NAME = 'schematics';
const MAX_ENTRIES = 25;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('openedAt', 'openedAt', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function detectFormatLabel(fileName: string): string {
  const m = fileName.toLowerCase().match(/\.([a-z0-9]+)$/);
  return m ? `.${m[1]}` : '.litematic';
}

export async function listHistory(): Promise<HistoryMeta[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (req.result as StoredHistoryRecord[]).map((r) => ({
          id: r.id,
          fileName: r.fileName,
          displayName: r.displayName,
          format: r.format,
          size: r.size,
          totalBlocks: r.totalBlocks,
          openedAt: r.openedAt,
          source: r.source,
          prompt: r.prompt,
        }));
        rows.sort((a, b) => b.openedAt - a.openedAt);
        resolve(rows);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

async function trimOldEntries(db: IDBDatabase) {
  const all = await new Promise<StoredHistoryRecord[]>((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => resolve((req.result as StoredHistoryRecord[]) ?? []);
    req.onerror = () => resolve([]);
  });
  if (all.length <= MAX_ENTRIES) return;
  all.sort((a, b) => b.openedAt - a.openedAt);
  const toDelete = all.slice(MAX_ENTRIES);
  const tx = db.transaction(STORE_NAME, 'readwrite');
  const store = tx.objectStore(STORE_NAME);
  for (const item of toDelete) {
    store.delete(item.id);
  }
}

export async function saveFileToHistory(
  schematic: Schematic,
  fileName: string,
  buffer: ArrayBuffer,
): Promise<void> {
  try {
    const db = await openDb();
    const record: StoredHistoryRecord = {
      id: schematic.id,
      fileName,
      displayName: schematic.metadata.name,
      format: detectFormatLabel(fileName),
      size: schematic.size,
      totalBlocks: schematic.metadata.totalBlocks,
      openedAt: Date.now(),
      source: 'file',
      buffer: buffer.slice(0),
    };
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    await trimOldEntries(db);
  } catch {
    // Ignore IndexedDB quota/private-mode errors
  }
}

export async function saveGeneratedToHistory(
  schematic: Schematic,
  prompt: string,
): Promise<void> {
  try {
    const db = await openDb();
    const record: StoredHistoryRecord = {
      id: schematic.id,
      fileName: `${schematic.metadata.name}.litematic`,
      displayName: schematic.metadata.name,
      format: 'IA',
      size: schematic.size,
      totalBlocks: schematic.metadata.totalBlocks,
      openedAt: Date.now(),
      source: 'ai',
      prompt,
      aiPayload: {
        metadata: schematic.metadata,
        size: schematic.size,
        palette: schematic.palette,
        blocks: schematic.blocks,
      },
    };
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    await trimOldEntries(db);
  } catch {
    // Ignore errors
  }
}

function rebuildSchematicFromPayload(
  id: string,
  payload: NonNullable<StoredHistoryRecord['aiPayload']>,
): Schematic {
  const { size, palette, blocks, metadata } = payload;
  const layerBlockCounts = new Uint32Array(size.y);
  const totalMaterials = new Map<string, number>();
  const layerMaterials: Array<Map<string, number>> = Array.from({ length: size.y }, () => new Map());

  for (let y = 0; y < size.y; y++) {
    const layerMap = layerMaterials[y];
    for (let z = 0; z < size.z; z++) {
      for (let x = 0; x < size.x; x++) {
        const idx = blocks[(y * size.z + z) * size.x + x];
        if (idx === 0) continue;
        const name = palette[idx]?.name;
        if (!name) continue;
        layerBlockCounts[y] += 1;
        totalMaterials.set(name, (totalMaterials.get(name) ?? 0) + 1);
        layerMap.set(name, (layerMap.get(name) ?? 0) + 1);
      }
    }
  }

  return {
    id,
    metadata,
    size,
    palette,
    blocks,
    layerBlockCounts,
    totalMaterials,
    layerMaterials,
  };
}

export async function loadHistorySchematic(id: string): Promise<Schematic | null> {
  const db = await openDb();
  const record = await new Promise<StoredHistoryRecord | undefined>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(id);
    req.onsuccess = () => resolve(req.result as StoredHistoryRecord | undefined);
    req.onerror = () => reject(req.error);
  });

  if (!record) return null;

  // Touch openedAt timestamp
  try {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put({ ...record, openedAt: Date.now() });
  } catch {
    // Ignore
  }

  if (record.source === 'ai' && record.aiPayload) {
    return rebuildSchematicFromPayload(record.id, record.aiPayload);
  }
  if (record.buffer) {
    return await parseSchematicFile(record.buffer, record.fileName);
  }
  return null;
}

export async function deleteHistoryEntry(id: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearHistory(): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
