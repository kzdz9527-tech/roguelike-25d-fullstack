const { RARITIES, EQUIP_SLOTS, PLATINUM_SETS } = require('./lootData');
const tuning = require('./tuning');

const DIFFICULTIES = [
  {
    id: 'relaxed',
    name: '🌿 休闲观光',
    short: '休闲',
    desc: '怪少血薄，轻松试技能与逛地图',
    maxEnemies: 24,
    initialSpawn: 10,
    spawnInterval: 2.1,
    packSize: 4,
    hpMult: 0.5,
    dmgMult: 0.4,
    speedMult: 0.85,
    bossEveryKills: 50
  },
  {
    id: 'normal',
    name: '⚔️ 标准怪潮',
    short: '标准',
    desc: '四面八方持续涌来，爽快平衡',
    maxEnemies: 52,
    initialSpawn: 18,
    spawnInterval: 1.25,
    packSize: 6,
    hpMult: 1.0,
    dmgMult: 1.0,
    speedMult: 1.0,
    bossEveryKills: 35
  },
  {
    id: 'horde',
    name: '🌊 狂潮涌动',
    short: '狂潮',
    desc: '高密度全方向包围，割草节奏拉满',
    maxEnemies: 88,
    initialSpawn: 28,
    spawnInterval: 0.82,
    packSize: 9,
    hpMult: 1.45,
    dmgMult: 1.3,
    speedMult: 1.12,
    bossEveryKills: 28
  },
  {
    id: 'nightmare',
    name: '😈 噩梦深渊',
    short: '噩梦',
    desc: '百怪压境，强敌与 Boss 频繁突袭',
    maxEnemies: 125,
    initialSpawn: 38,
    spawnInterval: 0.55,
    packSize: 12,
    hpMult: 2.5,
    dmgMult: 1.9,
    speedMult: 1.24,
    bossEveryKills: 22
  },
  {
    id: 'inferno',
    name: '🔥 炼狱无双',
    short: '炼狱',
    desc: '超高跨度血海，考验走位与爆发构筑',
    maxEnemies: 165,
    initialSpawn: 50,
    spawnInterval: 0.36,
    packSize: 16,
    hpMult: 4.8,
    dmgMult: 2.8,
    speedMult: 1.36,
    bossEveryKills: 18
  },
  {
    id: 'apocalypse',
    name: '💀 混沌末日',
    short: '末日',
    desc: '极限 220 怪满屏围攻，10倍血量终极试炼',
    maxEnemies: 220,
    initialSpawn: 68,
    spawnInterval: 0.24,
    packSize: 22,
    hpMult: 10.0,
    dmgMult: 5.0,
    speedMult: 1.5,
    bossEveryKills: 14
  }
];

const PLANETS = [
  {
    id: 'ice',
    name: '❄️ 冰雪星球',
    shortName: '冰雪星球',
    subtitle: '冰川雪峰 · 极光冻湖',
    desc: '万里冰封的极光冰原与高耸雪峰，冻结冰湖可自由滑跃探索。',
    themeColor: '#7dd3fc',
    ringColor: '#bae6fd',
    bgColor: '#102030',
    minimapColor: '#dcecf5',
    waterColor: '#7dd3fc',
    skyTint: 'rgba(186, 230, 253, 0.07)',
    mobs: ['skeleton', 'enderman', 'zombie']
  },
  {
    id: 'lava',
    name: '🌋 岩浆星球',
    shortName: '岩浆星球',
    subtitle: '黑曜熔岩 · 烈焰深渊',
    desc: '熔岩河流纵横的火山玄武岩高地，烈焰秘术怪与黑曜石柱林立。',
    themeColor: '#f97316',
    ringColor: '#fb7185',
    bgColor: '#231214',
    minimapColor: '#8c2d2d',
    waterColor: '#f97316',
    skyTint: 'rgba(249, 115, 22, 0.09)',
    mobs: ['blaze', 'enderman', 'creeper']
  },
  {
    id: 'jungle',
    name: '🌿 丛林星球',
    shortName: '丛林星球',
    subtitle: '翠绿梯田 · 山谷花海',
    desc: '层峦叠翠的无树开放山丘与花海溪谷，视野开阔畅爽割草。',
    themeColor: '#4ade80',
    ringColor: '#86efac',
    bgColor: '#14241c',
    minimapColor: '#4f9c37',
    waterColor: '#2589d8',
    skyTint: 'rgba(120, 210, 140, 0.05)',
    mobs: ['zombie', 'creeper', 'skeleton']
  },
  {
    id: 'desert',
    name: '🏜️ 沙漠星球',
    shortName: '沙漠星球',
    subtitle: '黄金沙丘 · 砂岩遗迹',
    desc: '连绵起伏的黄金沙丘与砂岩高台，绿洲散落其间，适合高速游击。',
    themeColor: '#facc15',
    ringColor: '#fde047',
    bgColor: '#262014',
    minimapColor: '#dcc780',
    waterColor: '#38bdf8',
    skyTint: 'rgba(250, 204, 21, 0.06)',
    mobs: ['skeleton', 'creeper', 'zombie']
  },
  {
    id: 'ocean',
    name: '🌊 水星球',
    shortName: '水星球',
    subtitle: '珊瑚群岛 · 蔚蓝海礁',
    desc: '晶莹蔚蓝的海洋群岛与发光海晶礁盘，跳跃穿梭于珊瑚孤岛之间！',
    themeColor: '#38bdf8',
    ringColor: '#22d3ee',
    bgColor: '#0c2233',
    minimapColor: '#22d3ee',
    waterColor: '#0284c7',
    skyTint: 'rgba(56, 189, 248, 0.07)',
    mobs: ['zombie', 'skeleton', 'blaze']
  }
];

const BIOMES = PLANETS.reduce((acc, p) => {
  acc[p.id] = p;
  return acc;
}, {});

const SKILLS = [
  {
    id: 'blink',
    key: '1',
    name: '末影瞬移',
    icon: '🟣',
    color: '#c084fc',
    baseCd: 3.0,
    desc: '瞬间传送跨越地形与水域，获得短暂无敌并在落点爆发虚空震波。'
  },
  {
    id: 'haste',
    key: '2',
    name: '迅捷加速',
    icon: '💨',
    color: '#38e8ff',
    baseCd: 8.5,
    duration: 5.0,
    desc: '5秒内移速 +65%、射速 +45%，留下大肥鱼疾风残影。'
  },
  {
    id: 'nova',
    key: '3',
    name: '烈焰新星',
    icon: '🔥',
    color: '#fb923c',
    baseCd: 6.0,
    desc: '主动技：360° 烈焰爆破冲击波，强力击退四面围攻的怪群并附带灼烧。'
  },
  {
    id: 'lance',
    key: '4',
    name: '雷霆三叉戟',
    icon: '🔱',
    color: '#38bdf8',
    baseCd: 4.8,
    desc: '主动技：投掷附魔引雷三叉戟，穿透敌人并触发连锁雷击与眩晕。'
  },
  {
    id: 'meteor',
    key: '5',
    name: '陨石天降',
    icon: '☄️',
    color: '#f43f5e',
    baseCd: 10.5,
    desc: '主动技：召唤炽热陨石从高空轰炸怪群，造成大范围毁灭伤害。'
  },
  {
    id: 'battleship',
    key: '6',
    altKey: 'R',
    name: '星舰轰炸',
    icon: '🚀',
    imgIcon: 'assets/battleship.png',
    color: '#ef4444',
    baseCd: 22.0,
    duration: 10.0,
    isUltimate: true,
    desc: '终极大招（6 / R）：召唤巨型星际战舰悬停上空 10 秒，发射多道赤红轨道激光持续扫射轰炸全场！'
  }
];

const ENEMY_TYPES = {
  zombie: {
    id: 'zombie',
    name: '近战突袭怪',
    hp: 54,
    speed: 2.45,
    damage: 11,
    radius: 0.36,
    xp: 0,
    gold: 7,
    color: '#4d9b3b',
    accent: '#14b8a6',
    height: 1.4
  },
  creeper: {
    id: 'creeper',
    name: '爆破自爆怪',
    hp: 48,
    speed: 2.7,
    damage: 24,
    radius: 0.36,
    xp: 0,
    gold: 11,
    color: '#22c55e',
    accent: '#86efac',
    height: 1.35
  },
  skeleton: {
    id: 'skeleton',
    name: '远程狙击怪',
    hp: 46,
    speed: 2.2,
    damage: 13,
    radius: 0.34,
    xp: 0,
    gold: 10,
    color: '#e2e8f0',
    accent: '#94a3b8',
    height: 1.45
  },
  enderman: {
    id: 'enderman',
    name: '虚空瞬移怪',
    hp: 88,
    speed: 2.85,
    damage: 18,
    radius: 0.38,
    xp: 0,
    gold: 18,
    color: '#18181b',
    accent: '#d946ef',
    height: 1.85
  },
  blaze: {
    id: 'blaze',
    name: '弹幕秘术怪',
    hp: 76,
    speed: 2.15,
    damage: 17,
    radius: 0.38,
    xp: 0,
    gold: 16,
    color: '#f59e0b',
    accent: '#fef08a',
    height: 1.5
  },
  boss: {
    id: 'boss',
    name: '深渊大领主',
    hp: 760,
    speed: 2.25,
    damage: 26,
    radius: 0.72,
    xp: 0,
    gold: 140,
    color: '#0f3d4c',
    accent: '#38e8ff',
    height: 2.35,
    isBoss: true
  }
};

const UPGRADE_POOL = [
  {
    id: 'lotus_power',
    name: '金莲盛放',
    icon: '🪷',
    rarity: 'common',
    rarityLabel: '普通',
    desc: '金莲射击与所有技能伤害永久 +25%，莲花爆炸半径扩大。',
    apply(session) {
      session.player.rawDamage = Math.round(session.player.rawDamage * 1.25);
      session.player.lotusBlastRadius += 0.18;
      session.recalcPlayerStats();
    }
  },
  {
    id: 'lotus_rapid',
    name: '连珠莲射',
    icon: '⚡',
    rarity: 'common',
    rarityLabel: '普通',
    desc: '左键单莲射速 +28%，右键扇形散射冷却缩短 15%。',
    apply(session) {
      session.player.rawAttackSpeedMult *= 1.28;
      session.player.fanCdMult *= 0.85;
      session.recalcPlayerStats();
    }
  },
  {
    id: 'lotus_fan_count',
    name: '万莲齐发',
    icon: '✨',
    rarity: 'legendary',
    rarityLabel: '传说',
    desc: '右键【扇形莲花】发射数量 +2 朵，覆盖更广的扇形弹幕！',
    apply(session) {
      session.player.rawFanCount += 2;
      session.recalcPlayerStats();
    }
  },
  {
    id: 'lotus_pierce',
    name: '穿透金莲',
    icon: '💎',
    rarity: 'epic',
    rarityLabel: '史诗',
    desc: '左键与右键发射的每一朵金莲穿透次数 +2，轻松洞穿尸潮！',
    apply(session) {
      session.player.rawLotusPierce += 2;
      session.recalcPlayerStats();
    }
  },
  {
    id: 'golden_apple',
    name: '附魔金苹果',
    icon: '🍎',
    rarity: 'common',
    rarityLabel: '普通',
    desc: '最大生命值 +50，并立即恢复 60 点生命值。',
    apply(session) {
      session.player.rawMaxHp += 50;
      session.recalcPlayerStats();
      session.player.hp = Math.min(session.player.maxHp, session.player.hp + 60);
    }
  },
  {
    id: 'redstone_clock',
    name: '红石超频',
    icon: '⏳',
    rarity: 'epic',
    rarityLabel: '史诗',
    desc: '所有技能冷却时间永久缩减 18%（可叠加）。',
    apply(session) {
      session.player.rawCdrMult *= 0.82;
      session.recalcPlayerStats();
    }
  },
  {
    id: 'blink_up',
    name: '末影强化',
    icon: '🟣',
    rarity: 'epic',
    rarityLabel: '史诗',
    desc: '【1 末影瞬移】等级 +1：传送更远，落点虚空震波伤害大幅提高。',
    apply(session) {
      session.player.skillLevels.blink += 1;
    }
  },
  {
    id: 'haste_up',
    name: '迅捷信标',
    icon: '💨',
    rarity: 'epic',
    rarityLabel: '史诗',
    desc: '【2 迅捷加速】等级 +1：持续时间 +1.5 秒，常驻移速 +12%。',
    apply(session) {
      session.player.skillLevels.haste += 1;
      session.player.rawMoveSpeedMult *= 1.12;
      session.recalcPlayerStats();
    }
  },
  {
    id: 'nova_up',
    name: '火焰附加',
    icon: '🔥',
    rarity: 'epic',
    rarityLabel: '史诗',
    desc: '【3 烈焰新星】等级 +1：爆发半径与灼烧伤害显著提升。',
    apply(session) {
      session.player.skillLevels.nova += 1;
    }
  },
  {
    id: 'lance_up',
    name: '引雷多重戟',
    icon: '🔱',
    rarity: 'legendary',
    rarityLabel: '传说',
    desc: '【4 雷霆三叉戟】等级 +1：投掷更多三叉戟并增加连锁闪电次数！',
    apply(session) {
      session.player.skillLevels.lance += 1;
    }
  },
  {
    id: 'meteor_up',
    name: '末日陨星雨',
    icon: '☄️',
    rarity: 'legendary',
    rarityLabel: '传说',
    desc: '【5 陨石天降】等级 +1：额外召唤 2 颗巨型陨石并扩大爆炸范围！',
    apply(session) {
      session.player.skillLevels.meteor += 1;
    }
  },
  {
    id: 'lifesteal',
    name: '灵魂汲取',
    icon: '🩸',
    rarity: 'legendary',
    rarityLabel: '传说',
    desc: '暴击率 +18%，每次击杀恢复 7 点生命值。',
    apply(session) {
      session.player.rawCritChance = Math.min(0.85, session.player.rawCritChance + 0.18);
      session.player.rawLifeOnKill += 7;
      session.recalcPlayerStats();
    }
  },
  {
    id: 'battleship_up',
    name: '轨道火力矩阵',
    icon: '🚀',
    rarity: 'legendary',
    rarityLabel: '传说',
    desc: '【6 星舰轰炸】等级 +1：额外增加 1 道同步赤红轨道激光，轰炸伤害与灼烧范围大幅提升！',
    apply(session) {
      session.player.skillLevels.battleship += 1;
    }
  },
  {
    id: 'double_jump',
    name: '星跃轻功',
    icon: '🦘',
    rarity: 'epic',
    rarityLabel: '史诗',
    desc: '获得额外空中跳跃次数（可二段跳/多段跳），轻松飞跃怪群与高台！',
    apply(session) {
      session.player.rawMaxJumps += 1;
      session.recalcPlayerStats();
    }
  }
];

const BOSS_MOB_IDS = new Set(['mob_03', 'mob_14', 'mob_27', 'mob_31', 'mob_32', 'mob_33', 'mob_39', 'mob_40']);
const ALL_MOB_IDS = Array.from({ length: 47 }, (_, i) => `mob_${String(i).padStart(2, '0')}`);

function pickMobSpriteId(isBoss = false) {
  if (isBoss) {
    const bosses = Array.from(BOSS_MOB_IDS);
    return bosses[Math.floor(Math.random() * bosses.length)];
  }
  return ALL_MOB_IDS[Math.floor(Math.random() * ALL_MOB_IDS.length)];
}

function getClientConfig() {
  return {
    DIFFICULTIES,
    PLANETS,
    BIOMES,
    SKILLS,
    ENEMY_TYPES,
    RARITIES,
    EQUIP_SLOTS,
    PLATINUM_SETS,
    UPGRADE_POOL: UPGRADE_POOL.map(({ apply, ...meta }) => meta)
  };
}

tuning.registerTables({ DIFFICULTIES, SKILLS, ENEMY_TYPES, RARITIES });

module.exports = {
  DIFFICULTIES,
  PLANETS,
  BIOMES,
  SKILLS,
  ENEMY_TYPES,
  UPGRADE_POOL,
  pickMobSpriteId,
  getClientConfig
};
