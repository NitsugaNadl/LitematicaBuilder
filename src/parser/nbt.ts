/**
 * Lightweight, browser-native Java Edition Big-Endian NBT binary parser.
 * Supports GZIP-compressed files (like .litematic) via native DecompressionStream.
 */

export type NbtValue =
  | number
  | bigint
  | string
  | Int8Array
  | Int32Array
  | BigInt64Array
  | NbtValue[]
  | NbtCompound;

export interface NbtCompound {
  [key: string]: NbtValue;
}

export interface ParsedNbt {
  name: string;
  root: NbtCompound;
}

const TAG_END = 0;
const TAG_BYTE = 1;
const TAG_SHORT = 2;
const TAG_INT = 3;
const TAG_LONG = 4;
const TAG_FLOAT = 5;
const TAG_DOUBLE = 6;
const TAG_BYTE_ARRAY = 7;
const TAG_STRING = 8;
const TAG_LIST = 9;
const TAG_COMPOUND = 10;
const TAG_INT_ARRAY = 11;
const TAG_LONG_ARRAY = 12;

const textDecoder = new TextDecoder('utf-8');

class NbtReader {
  private view: DataView;
  private bytes: Uint8Array;
  private offset = 0;
  private littleEndian: boolean;

  constructor(buffer: ArrayBuffer, littleEndian = false) {
    this.view = new DataView(buffer);
    this.bytes = new Uint8Array(buffer);
    this.littleEndian = littleEndian;
  }

  readByte(): number {
    const v = this.view.getInt8(this.offset);
    this.offset += 1;
    return v;
  }

  readUShort(): number {
    const v = this.view.getUint16(this.offset, this.littleEndian);
    this.offset += 2;
    return v;
  }

  readShort(): number {
    const v = this.view.getInt16(this.offset, this.littleEndian);
    this.offset += 2;
    return v;
  }

  readInt(): number {
    const v = this.view.getInt32(this.offset, this.littleEndian);
    this.offset += 4;
    return v;
  }

  readLong(): bigint {
    const v = this.view.getBigInt64(this.offset, this.littleEndian);
    this.offset += 8;
    return v;
  }

  readFloat(): number {
    const v = this.view.getFloat32(this.offset, this.littleEndian);
    this.offset += 4;
    return v;
  }

  readDouble(): number {
    const v = this.view.getFloat64(this.offset, this.littleEndian);
    this.offset += 8;
    return v;
  }

  readString(): string {
    const len = this.readUShort();
    const slice = this.bytes.subarray(this.offset, this.offset + len);
    this.offset += len;
    return textDecoder.decode(slice);
  }

  readPayload(tagType: number): NbtValue {
    switch (tagType) {
      case TAG_BYTE:
        return this.readByte();
      case TAG_SHORT:
        return this.readShort();
      case TAG_INT:
        return this.readInt();
      case TAG_LONG:
        return this.readLong();
      case TAG_FLOAT:
        return this.readFloat();
      case TAG_DOUBLE:
        return this.readDouble();
      case TAG_BYTE_ARRAY: {
        const len = this.readInt();
        const arr = new Int8Array(len);
        for (let i = 0; i < len; i++) {
          arr[i] = this.view.getInt8(this.offset + i);
        }
        this.offset += len;
        return arr;
      }
      case TAG_STRING:
        return this.readString();
      case TAG_LIST: {
        const itemType = this.readByte();
        const len = this.readInt();
        const list: NbtValue[] = new Array(Math.max(0, len));
        for (let i = 0; i < len; i++) {
          list[i] = this.readPayload(itemType);
        }
        return list;
      }
      case TAG_COMPOUND:
        return this.readCompound();
      case TAG_INT_ARRAY: {
        const len = this.readInt();
        const arr = new Int32Array(len);
        for (let i = 0; i < len; i++) {
          arr[i] = this.view.getInt32(this.offset + i * 4, this.littleEndian);
        }
        this.offset += len * 4;
        return arr;
      }
      case TAG_LONG_ARRAY: {
        const len = this.readInt();
        const arr = new BigInt64Array(len);
        for (let i = 0; i < len; i++) {
          arr[i] = this.view.getBigInt64(this.offset + i * 8, this.littleEndian);
        }
        this.offset += len * 8;
        return arr;
      }
      default:
        throw new Error(`Tipo de tag NBT desconocido: ${tagType} en offset ${this.offset}`);
    }
  }

  readCompound(): NbtCompound {
    const obj: NbtCompound = {};
    while (true) {
      const tagType = this.readByte();
      if (tagType === TAG_END) break;
      const name = this.readString();
      obj[name] = this.readPayload(tagType);
    }
    return obj;
  }
}

export async function maybeGunzip(buffer: ArrayBuffer): Promise<ArrayBuffer> {
  const bytes = new Uint8Array(buffer);
  // GZIP magic header: 0x1f 0x8b
  if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('Tu navegador no soporta DecompressionStream(gzip). Usá Chrome, Edge o Firefox actualizado.');
    }
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    return await new Response(stream).arrayBuffer();
  }
  // ZLIB magic header: 0x78 0x01 | 0x78 0x5e | 0x78 0x9c | 0x78 0xda
  if (
    bytes.length >= 2 &&
    bytes[0] === 0x78 &&
    (bytes[1] === 0x01 || bytes[1] === 0x5e || bytes[1] === 0x9c || bytes[1] === 0xda)
  ) {
    if (typeof DecompressionStream !== 'undefined') {
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
      return await new Response(stream).arrayBuffer();
    }
  }
  return buffer;
}

export async function parseNbt(buffer: ArrayBuffer, littleEndian = false): Promise<ParsedNbt> {
  const raw = await maybeGunzip(buffer);
  const reader = new NbtReader(raw, littleEndian);
  const rootType = reader.readByte();
  if (rootType !== TAG_COMPOUND) {
    throw new Error(`El archivo no es un NBT Compound válido (root tag: ${rootType}).`);
  }
  const name = reader.readString();
  const root = reader.readCompound();
  return { name, root };
}
