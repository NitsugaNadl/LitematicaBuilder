import { BlockState } from '../types/schematic';

const DYES = [
  'white',
  'orange',
  'magenta',
  'light_blue',
  'yellow',
  'lime',
  'pink',
  'gray',
  'light_gray',
  'cyan',
  'purple',
  'blue',
  'brown',
  'green',
  'red',
  'black',
];

const WOODS = ['oak', 'spruce', 'birch', 'jungle', 'acacia', 'dark_oak'];

function stairProps(data: number): Record<string, string> {
  const facings = ['east', 'west', 'south', 'north'];
  return {
    facing: facings[data & 0x3] ?? 'north',
    half: (data & 0x4) !== 0 ? 'top' : 'bottom',
    shape: 'straight',
  };
}

function logAxis(data: number): Record<string, string> {
  const dir = data & 0xc;
  if (dir === 4) return { axis: 'x' };
  if (dir === 8) return { axis: 'z' };
  return { axis: 'y' };
}

function horizontalFacing(data: number): Record<string, string> {
  const map: Record<number, string> = { 2: 'north', 3: 'south', 4: 'west', 5: 'east' };
  return { facing: map[data & 0x7] ?? 'south' };
}

/**
 * Maps legacy pre-1.13 Minecraft numeric Block ID + 4-bit Data metadata
 * (used in classic MCEdit / WorldEdit .schematic files) to modern BlockStates.
 */
export function legacyIdToBlockState(id: number, data: number): BlockState {
  const d = data & 0x0f;

  switch (id) {
    case 0:
      return { name: 'minecraft:air', properties: {} };
    case 1: {
      const variants = [
        'stone',
        'granite',
        'polished_granite',
        'diorite',
        'polished_diorite',
        'andesite',
        'polished_andesite',
      ];
      return { name: `minecraft:${variants[d] ?? 'stone'}`, properties: {} };
    }
    case 2:
      return { name: 'minecraft:grass_block', properties: {} };
    case 3:
      return {
        name: d === 1 ? 'minecraft:coarse_dirt' : d === 2 ? 'minecraft:podzol' : 'minecraft:dirt',
        properties: {},
      };
    case 4:
      return { name: 'minecraft:cobblestone', properties: {} };
    case 5:
      return { name: `minecraft:${WOODS[d] ?? 'oak'}_planks`, properties: {} };
    case 7:
      return { name: 'minecraft:bedrock', properties: {} };
    case 8:
    case 9:
      return { name: 'minecraft:water', properties: {} };
    case 10:
    case 11:
      return { name: 'minecraft:lava', properties: {} };
    case 12:
      return { name: d === 1 ? 'minecraft:red_sand' : 'minecraft:sand', properties: {} };
    case 13:
      return { name: 'minecraft:gravel', properties: {} };
    case 14:
      return { name: 'minecraft:gold_ore', properties: {} };
    case 15:
      return { name: 'minecraft:iron_ore', properties: {} };
    case 16:
      return { name: 'minecraft:coal_ore', properties: {} };
    case 17: {
      const wood = WOODS[d & 0x3] ?? 'oak';
      return { name: `minecraft:${wood}_log`, properties: logAxis(d) };
    }
    case 18: {
      const wood = WOODS[d & 0x3] ?? 'oak';
      return { name: `minecraft:${wood}_leaves`, properties: {} };
    }
    case 19:
      return { name: 'minecraft:sponge', properties: {} };
    case 20:
      return { name: 'minecraft:glass', properties: {} };
    case 21:
      return { name: 'minecraft:lapis_ore', properties: {} };
    case 22:
      return { name: 'minecraft:lapis_block', properties: {} };
    case 23:
      return { name: 'minecraft:dispenser', properties: horizontalFacing(d) };
    case 24:
      return {
        name:
          d === 1
            ? 'minecraft:chiseled_sandstone'
            : d === 2
              ? 'minecraft:cut_sandstone'
              : 'minecraft:sandstone',
        properties: {},
      };
    case 25:
      return { name: 'minecraft:note_block', properties: {} };
    case 26:
      return { name: 'minecraft:red_bed', properties: {} };
    case 35:
      return { name: `minecraft:${DYES[d] ?? 'white'}_wool`, properties: {} };
    case 41:
      return { name: 'minecraft:gold_block', properties: {} };
    case 42:
      return { name: 'minecraft:iron_block', properties: {} };
    case 43:
    case 44: {
      const slabs = [
        'smooth_stone',
        'sandstone',
        'oak',
        'cobblestone',
        'brick',
        'stone_brick',
        'nether_brick',
        'quartz',
      ];
      const base = slabs[d & 0x7] ?? 'stone';
      const type = id === 43 ? 'double' : (d & 0x8) !== 0 ? 'top' : 'bottom';
      return { name: `minecraft:${base}_slab`, properties: { type } };
    }
    case 45:
      return { name: 'minecraft:bricks', properties: {} };
    case 46:
      return { name: 'minecraft:tnt', properties: {} };
    case 47:
      return { name: 'minecraft:bookshelf', properties: {} };
    case 48:
      return { name: 'minecraft:mossy_cobblestone', properties: {} };
    case 49:
      return { name: 'minecraft:obsidian', properties: {} };
    case 50: {
      if (d >= 1 && d <= 4) {
        const facings: Record<number, string> = { 1: 'east', 2: 'west', 3: 'south', 4: 'north' };
        return { name: 'minecraft:wall_torch', properties: { facing: facings[d] ?? 'north' } };
      }
      return { name: 'minecraft:torch', properties: {} };
    }
    case 53:
      return { name: 'minecraft:oak_stairs', properties: stairProps(d) };
    case 54:
      return { name: 'minecraft:chest', properties: horizontalFacing(d) };
    case 57:
      return { name: 'minecraft:diamond_block', properties: {} };
    case 58:
      return { name: 'minecraft:crafting_table', properties: {} };
    case 60:
      return { name: 'minecraft:farmland', properties: {} };
    case 61:
    case 62:
      return {
        name: 'minecraft:furnace',
        properties: { ...horizontalFacing(d), lit: id === 62 ? 'true' : 'false' },
      };
    case 63:
      return { name: 'minecraft:oak_sign', properties: { rotation: String(d) } };
    case 64:
    case 71:
    case 193:
    case 194:
    case 195:
    case 196:
    case 197: {
      const doorNames: Record<number, string> = {
        64: 'oak_door',
        71: 'iron_door',
        193: 'spruce_door',
        194: 'birch_door',
        195: 'jungle_door',
        196: 'acacia_door',
        197: 'dark_oak_door',
      };
      const isUpper = (d & 0x8) !== 0;
      const facings = ['east', 'south', 'west', 'north'];
      return {
        name: `minecraft:${doorNames[id] ?? 'oak_door'}`,
        properties: isUpper
          ? { half: 'upper', hinge: (d & 0x1) !== 0 ? 'right' : 'left' }
          : {
              half: 'lower',
              facing: facings[d & 0x3] ?? 'north',
              open: (d & 0x4) !== 0 ? 'true' : 'false',
            },
      };
    }
    case 65:
      return { name: 'minecraft:ladder', properties: horizontalFacing(d) };
    case 67:
      return { name: 'minecraft:cobblestone_stairs', properties: stairProps(d) };
    case 68:
      return { name: 'minecraft:oak_wall_sign', properties: horizontalFacing(d) };
    case 69:
      return { name: 'minecraft:lever', properties: { face: 'wall', facing: 'north' } };
    case 70:
      return { name: 'minecraft:stone_pressure_plate', properties: {} };
    case 72:
      return { name: 'minecraft:oak_pressure_plate', properties: {} };
    case 77:
      return { name: 'minecraft:stone_button', properties: { face: 'wall', facing: 'north' } };
    case 78:
      return { name: 'minecraft:snow', properties: { layers: String((d & 0x7) + 1) } };
    case 79:
      return { name: 'minecraft:ice', properties: {} };
    case 80:
      return { name: 'minecraft:snow_block', properties: {} };
    case 82:
      return { name: 'minecraft:clay', properties: {} };
    case 84:
      return { name: 'minecraft:jukebox', properties: {} };
    case 85:
      return { name: 'minecraft:oak_fence', properties: {} };
    case 86:
      return { name: 'minecraft:pumpkin', properties: {} };
    case 87:
      return { name: 'minecraft:netherrack', properties: {} };
    case 88:
      return { name: 'minecraft:soul_sand', properties: {} };
    case 89:
      return { name: 'minecraft:glowstone', properties: {} };
    case 95:
      return { name: `minecraft:${DYES[d] ?? 'white'}_stained_glass`, properties: {} };
    case 96: {
      const facings = ['north', 'south', 'west', 'east'];
      return {
        name: 'minecraft:oak_trapdoor',
        properties: {
          facing: facings[d & 0x3] ?? 'north',
          open: (d & 0x4) !== 0 ? 'true' : 'false',
          half: (d & 0x8) !== 0 ? 'top' : 'bottom',
        },
      };
    }
    case 98: {
      const v = ['stone_bricks', 'mossy_stone_bricks', 'cracked_stone_bricks', 'chiseled_stone_bricks'];
      return { name: `minecraft:${v[d & 0x3] ?? 'stone_bricks'}`, properties: {} };
    }
    case 101:
      return { name: 'minecraft:iron_bars', properties: {} };
    case 102:
      return { name: 'minecraft:glass_pane', properties: {} };
    case 107:
      return {
        name: 'minecraft:oak_fence_gate',
        properties: {
          facing: ['south', 'west', 'north', 'east'][d & 0x3] ?? 'north',
          open: (d & 0x4) !== 0 ? 'true' : 'false',
        },
      };
    case 108:
      return { name: 'minecraft:brick_stairs', properties: stairProps(d) };
    case 109:
      return { name: 'minecraft:stone_brick_stairs', properties: stairProps(d) };
    case 112:
      return { name: 'minecraft:nether_bricks', properties: {} };
    case 113:
      return { name: 'minecraft:nether_brick_fence', properties: {} };
    case 114:
      return { name: 'minecraft:nether_brick_stairs', properties: stairProps(d) };
    case 121:
      return { name: 'minecraft:end_stone', properties: {} };
    case 123:
    case 124:
      return { name: 'minecraft:redstone_lamp', properties: {} };
    case 125:
    case 126: {
      const wood = WOODS[d & 0x7] ?? 'oak';
      const type = id === 125 ? 'double' : (d & 0x8) !== 0 ? 'top' : 'bottom';
      return { name: `minecraft:${wood}_slab`, properties: { type } };
    }
    case 128:
      return { name: 'minecraft:sandstone_stairs', properties: stairProps(d) };
    case 130:
      return { name: 'minecraft:ender_chest', properties: horizontalFacing(d) };
    case 133:
      return { name: 'minecraft:emerald_block', properties: {} };
    case 134:
      return { name: 'minecraft:spruce_stairs', properties: stairProps(d) };
    case 135:
      return { name: 'minecraft:birch_stairs', properties: stairProps(d) };
    case 136:
      return { name: 'minecraft:jungle_stairs', properties: stairProps(d) };
    case 139:
      return {
        name: d === 1 ? 'minecraft:mossy_cobblestone_wall' : 'minecraft:cobblestone_wall',
        properties: {},
      };
    case 140:
      return { name: 'minecraft:flower_pot', properties: {} };
    case 143:
      return { name: 'minecraft:oak_button', properties: { face: 'wall', facing: 'north' } };
    case 145:
      return { name: 'minecraft:anvil', properties: {} };
    case 146:
      return { name: 'minecraft:trapped_chest', properties: horizontalFacing(d) };
    case 152:
      return { name: 'minecraft:redstone_block', properties: {} };
    case 155:
      return { name: 'minecraft:quartz_block', properties: {} };
    case 156:
      return { name: 'minecraft:quartz_stairs', properties: stairProps(d) };
    case 159:
      return { name: `minecraft:${DYES[d] ?? 'white'}_terracotta`, properties: {} };
    case 160:
      return { name: `minecraft:${DYES[d] ?? 'white'}_stained_glass_pane`, properties: {} };
    case 161:
      return { name: d & 0x1 ? 'minecraft:dark_oak_leaves' : 'minecraft:acacia_leaves', properties: {} };
    case 162:
      return {
        name: d & 0x1 ? 'minecraft:dark_oak_log' : 'minecraft:acacia_log',
        properties: logAxis(d),
      };
    case 163:
      return { name: 'minecraft:acacia_stairs', properties: stairProps(d) };
    case 164:
      return { name: 'minecraft:dark_oak_stairs', properties: stairProps(d) };
    case 168:
      return {
        name:
          d === 1
            ? 'minecraft:prismarine_bricks'
            : d === 2
              ? 'minecraft:dark_prismarine'
              : 'minecraft:prismarine',
        properties: {},
      };
    case 169:
      return { name: 'minecraft:sea_lantern', properties: {} };
    case 170:
      return { name: 'minecraft:hay_block', properties: {} };
    case 171:
      return { name: `minecraft:${DYES[d] ?? 'white'}_carpet`, properties: {} };
    case 172:
      return { name: 'minecraft:terracotta', properties: {} };
    case 173:
      return { name: 'minecraft:coal_block', properties: {} };
    case 174:
      return { name: 'minecraft:packed_ice', properties: {} };
    case 179:
      return { name: 'minecraft:red_sandstone', properties: {} };
    case 180:
      return { name: 'minecraft:red_sandstone_stairs', properties: stairProps(d) };
    case 183:
    case 184:
    case 185:
    case 186:
    case 187: {
      const wood = WOODS[id - 182] ?? 'spruce';
      return {
        name: `minecraft:${wood}_fence_gate`,
        properties: {
          facing: ['south', 'west', 'north', 'east'][d & 0x3] ?? 'north',
          open: (d & 0x4) !== 0 ? 'true' : 'false',
        },
      };
    }
    case 188:
    case 189:
    case 190:
    case 191:
    case 192: {
      const wood = WOODS[id - 187] ?? 'spruce';
      return { name: `minecraft:${wood}_fence`, properties: {} };
    }
    case 251:
      return { name: `minecraft:${DYES[d] ?? 'white'}_concrete`, properties: {} };
    case 252:
      return { name: `minecraft:${DYES[d] ?? 'white'}_concrete_powder`, properties: {} };
    default:
      return { name: 'minecraft:stone', properties: {} };
  }
}
