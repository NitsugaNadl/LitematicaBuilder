export interface BlockVisual {
  color: string;
  translucent?: boolean;
  emissive?: boolean;
}

const EXACT_COLORS: Record<string, BlockVisual> = {
  // Stone & Bricks
  'minecraft:stone': { color: '#7d7d7d' },
  'minecraft:cobblestone': { color: '#6e6e6e' },
  'minecraft:mossy_cobblestone': { color: '#5f7355' },
  'minecraft:stone_bricks': { color: '#7a7a7a' },
  'minecraft:cracked_stone_bricks': { color: '#737373' },
  'minecraft:mossy_stone_bricks': { color: '#677860' },
  'minecraft:chiseled_stone_bricks': { color: '#787878' },
  'minecraft:smooth_stone': { color: '#9c9c9c' },
  'minecraft:andesite': { color: '#878787' },
  'minecraft:polished_andesite': { color: '#8f9190' },
  'minecraft:diorite': { color: '#c8c8c8' },
  'minecraft:polished_diorite': { color: '#d4d4d4' },
  'minecraft:granite': { color: '#9b6b56' },
  'minecraft:polished_granite': { color: '#a5715b' },
  'minecraft:deepslate': { color: '#4c4c52' },
  'minecraft:cobbled_deepslate': { color: '#49494f' },
  'minecraft:deepslate_bricks': { color: '#45454b' },
  'minecraft:deepslate_tiles': { color: '#39393f' },
  'minecraft:bricks': { color: '#9a5443' },
  'minecraft:mud_bricks': { color: '#8d725b' },
  'minecraft:sandstone': { color: '#dfd3a4' },
  'minecraft:red_sandstone': { color: '#b5602c' },
  'minecraft:quartz_block': { color: '#ece7df' },
  'minecraft:smooth_quartz': { color: '#f0ece4' },
  'minecraft:blackstone': { color: '#2b262d' },
  'minecraft:basalt': { color: '#4f4f54' },
  'minecraft:calcite': { color: '#e2e1dc' },
  'minecraft:tuff': { color: '#6c6e68' },

  // Wood (Logs, Planks, etc.)
  'minecraft:oak_planks': { color: '#a88754' },
  'minecraft:oak_log': { color: '#6d5533' },
  'minecraft:stripped_oak_log': { color: '#b08f59' },
  'minecraft:spruce_planks': { color: '#735431' },
  'minecraft:spruce_log': { color: '#3c2715' },
  'minecraft:stripped_spruce_log': { color: '#755836' },
  'minecraft:birch_planks': { color: '#c8b77a' },
  'minecraft:birch_log': { color: '#d7d5ce' },
  'minecraft:dark_oak_planks': { color: '#452c16' },
  'minecraft:dark_oak_log': { color: '#3b2919' },
  'minecraft:jungle_planks': { color: '#a87651' },
  'minecraft:acacia_planks': { color: '#ad5d32' },
  'minecraft:mangrove_planks': { color: '#783631' },
  'minecraft:cherry_planks': { color: '#e2b2ac' },
  'minecraft:bamboo_planks': { color: '#c4b156' },
  'minecraft:crimson_planks': { color: '#6b3248' },
  'minecraft:warped_planks': { color: '#2b6b67' },

  // Natural & Terrain
  'minecraft:grass_block': { color: '#689d47' },
  'minecraft:dirt': { color: '#875f41' },
  'minecraft:coarse_dirt': { color: '#7c573c' },
  'minecraft:dirt_path': { color: '#9c834f' },
  'minecraft:sand': { color: '#ddd19e' },
  'minecraft:gravel': { color: '#837f7e' },
  'minecraft:clay': { color: '#9da3b0' },
  'minecraft:snow_block': { color: '#f0f7f7' },
  'minecraft:ice': { color: '#8cb8f5', translucent: true },
  'minecraft:packed_ice': { color: '#84b0f0' },
  'minecraft:water': { color: '#3574d4', translucent: true },
  'minecraft:lava': { color: '#e6631c', emissive: true },
  'minecraft:oak_leaves': { color: '#4c7c32' },
  'minecraft:spruce_leaves': { color: '#3c6137' },
  'minecraft:birch_leaves': { color: '#668846' },
  'minecraft:dark_oak_leaves': { color: '#426b2a' },
  'minecraft:cherry_leaves': { color: '#e5a4bd' },
  'minecraft:moss_block': { color: '#5c7d32' },

  // Glass
  'minecraft:glass': { color: '#b9e3f0', translucent: true },
  'minecraft:glass_pane': { color: '#b9e3f0', translucent: true },
  'minecraft:tinted_glass': { color: '#473e4f', translucent: true },

  // Lighting & Decor
  'minecraft:torch': { color: '#ffca4b', emissive: true },
  'minecraft:wall_torch': { color: '#ffca4b', emissive: true },
  'minecraft:lantern': { color: '#f5b942', emissive: true },
  'minecraft:soul_lantern': { color: '#49d3db', emissive: true },
  'minecraft:glowstone': { color: '#e8c468', emissive: true },
  'minecraft:sea_lantern': { color: '#a8e3d9', emissive: true },
  'minecraft:shroomlight': { color: '#f0a054', emissive: true },
  'minecraft:campfire': { color: '#d96b27', emissive: true },

  // Utility & Furniture
  'minecraft:chest': { color: '#a8742a' },
  'minecraft:barrel': { color: '#87643b' },
  'minecraft:crafting_table': { color: '#9c6b3b' },
  'minecraft:furnace': { color: '#6b6b6b' },
  'minecraft:bookshelf': { color: '#8f6c43' },
  'minecraft:hay_block': { color: '#c4a635' },
  'minecraft:iron_bars': { color: '#8b8f94' },
  'minecraft:chain': { color: '#454a54' },
  'minecraft:flower_pot': { color: '#8c4c38' },
  'minecraft:white_wool': { color: '#e6e8e8' },
  'minecraft:red_wool': { color: '#a62b24' },
  'minecraft:blue_wool': { color: '#353d9c' },
  'minecraft:green_wool': { color: '#546e26' },
  'minecraft:yellow_wool': { color: '#e5bc35' },
  'minecraft:black_wool': { color: '#212227' },
};

const DYE_COLORS: Record<string, string> = {
  white: '#e6e8e8',
  orange: '#e07a24',
  magenta: '#bd4cb3',
  light_blue: '#5da6d6',
  yellow: '#e8c235',
  lime: '#72b82a',
  pink: '#de8ca7',
  gray: '#484d52',
  light_gray: '#9b9e9c',
  cyan: '#24858f',
  purple: '#7b35a6',
  blue: '#3643a3',
  brown: '#6e472b',
  green: '#516b25',
  red: '#a62c26',
  black: '#222329',
};

function hashColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0;
  }
  const h = Math.abs(hash) % 360;
  const s = 34 + (Math.abs(hash >> 8) % 24);
  const l = 42 + (Math.abs(hash >> 16) % 20);
  return `hsl(${h}, ${s}%, ${l}%)`;
}

export function getBlockVisual(blockName: string): BlockVisual {
  const exact = EXACT_COLORS[blockName];
  if (exact) return exact;

  const short = blockName.replace(/^minecraft:/, '');

  // Glass variants
  if (short.includes('glass')) {
    for (const [dye, hex] of Object.entries(DYE_COLORS)) {
      if (short.startsWith(`${dye}_`)) {
        return { color: hex, translucent: true };
      }
    }
    return { color: '#b9e3f0', translucent: true };
  }

  // Wood variants (stairs, slabs, fences, doors, trapdoors, buttons, signs)
  if (short.includes('dark_oak')) return { color: '#452c16' };
  if (short.includes('spruce')) return { color: '#6b4d2c' };
  if (short.includes('birch')) return { color: '#c8b77a' };
  if (short.includes('oak')) return { color: '#a88754' };
  if (short.includes('jungle')) return { color: '#a87651' };
  if (short.includes('acacia')) return { color: '#ad5d32' };
  if (short.includes('mangrove')) return { color: '#783631' };
  if (short.includes('cherry')) return { color: '#e2b2ac' };
  if (short.includes('bamboo')) return { color: '#c4b156' };
  if (short.includes('crimson')) return { color: '#6b3248' };
  if (short.includes('warped')) return { color: '#2b6b67' };

  // Stone / Brick variants
  if (short.includes('deepslate')) return { color: '#47474e' };
  if (short.includes('blackstone')) return { color: '#2f2a33' };
  if (short.includes('cobblestone')) return { color: '#6e6e6e' };
  if (short.includes('stone_brick')) return { color: '#7a7a7a' };
  if (short.includes('red_sandstone')) return { color: '#b5602c' };
  if (short.includes('sandstone')) return { color: '#dfd3a4' };
  if (short.includes('quartz')) return { color: '#ece7df' };
  if (short.includes('brick')) return { color: '#9a5443' };
  if (short.includes('stone')) return { color: '#828282' };
  if (short.includes('copper')) return { color: '#b86a4c' };
  if (short.includes('iron')) return { color: '#c5c7c9' };
  if (short.includes('gold')) return { color: '#e8c23c' };
  if (short.includes('diamond')) return { color: '#58d4cc' };
  if (short.includes('emerald')) return { color: '#2ec45c' };
  if (short.includes('leaves')) return { color: '#4c7c32' };

  // Dyed blocks (wool, concrete, terracotta, carpet, bed, candle)
  for (const [dye, hex] of Object.entries(DYE_COLORS)) {
    if (short.startsWith(`${dye}_`)) {
      return { color: hex };
    }
  }

  return { color: hashColor(short) };
}

export function formatBlockName(blockName: string): string {
  const short = blockName.replace(/^minecraft:/, '');
  return short
    .split('_')
    .map((word) => (word.length > 0 ? word[0].toUpperCase() + word.slice(1) : ''))
    .join(' ');
}

export function formatStackCount(count: number): string {
  if (count < 64) return `${count}`;
  const shulkers = Math.floor(count / 1728);
  const remAfterShulker = count % 1728;
  const stacks = Math.floor(remAfterShulker / 64);
  const items = remAfterShulker % 64;

  const parts: string[] = [];
  if (shulkers > 0) parts.push(`${shulkers} SB`);
  if (stacks > 0) parts.push(`${stacks} st`);
  if (items > 0) parts.push(`+${items}`);
  return parts.join(' ');
}
