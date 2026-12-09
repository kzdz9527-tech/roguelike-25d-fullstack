const tuning = require('./tuning');

const RARITIES = [
  {
    id: 'green',
    name: '精良',
    short: '绿',
    color: '#22c55e',
    beamColor: '#4ade80',
    weight: 46,
    mult: 1.0,
    beamH: 90,
    beamW: 14,
    salvageGold: 15
  },
  {
    id: 'blue',
    name: '稀有',
    short: '蓝',
    color: '#3b82f6',
    beamColor: '#60a5fa',
    weight: 29,
    mult: 1.6,
    beamH: 120,
    beamW: 18,
    salvageGold: 35
  },
  {
    id: 'purple',
    name: '史诗',
    short: '紫',
    color: '#a855f7',
    beamColor: '#c084fc',
    weight: 15,
    mult: 2.45,
    beamH: 155,
    beamW: 22,
    salvageGold: 75
  },
  {
    id: 'orange',
    name: '传说',
    short: '橙',
    color: '#f97316',
    beamColor: '#fb923c',
    weight: 7.5,
    mult: 3.7,
    beamH: 195,
    beamW: 26,
    salvageGold: 160
  },
  {
    id: 'red',
    name: '神话',
    short: '红',
    color: '#ef4444',
    beamColor: '#f87171',
    weight: 2.5,
    mult: 5.4,
    beamH: 245,
    beamW: 32,
    salvageGold: 360
  },
  {
    id: 'platinum',
    name: '至尊',
    short: '白金',
    color: '#f5d77f',
    beamColor: '#fffbeb',
    weight: 0.9,
    mult: 7.8,
    beamH: 300,
    beamW: 40,
    salvageGold: 800
  }
];

const RARITY_ORDER = RARITIES.map((r) => r.id);
const RARITY_MAP = RARITIES.reduce((acc, r) => {
  acc[r.id] = r;
  return acc;
}, {});

const EQUIP_SLOTS = [
  { id: 'weapon', name: '武器', icon: '⚔️' },
  { id: 'helmet', name: '头盔', icon: '🪖' },
  { id: 'armor', name: '护甲', icon: '🛡️' },
  { id: 'boots', name: '战靴', icon: '👢' },
  { id: 'ring', name: '戒指', icon: '💍' },
  { id: 'amulet', name: '护符', icon: '📿' }
];

const EQUIP_SLOT_MAP = EQUIP_SLOTS.reduce((acc, s) => {
  acc[s.id] = s;
  return acc;
}, {});

const EQUIP_NAMES = {
  weapon: {
    green: ['青锋莲刃', '碧玉太刀', '翠灵鱼叉'],
    blue: ['寒潮霜刃', '沧澜星刃', '冰晶斩月'],
    purple: ['紫微星轨刃', '虚空噬魂刀', '暗影莲华剑'],
    orange: ['烈阳金莲圣刃', '焚天炽焰斩', '星穹破晓刀'],
    red: ['赤霄灭世神刃', '猩红深渊主宰', '太初红莲帝剑']
  },
  helmet: {
    green: ['翠叶轻盔', '青藤女仆冠', '森语发箍'],
    blue: ['冰川护额', '深海晶冠', '沧浪头饰'],
    purple: ['紫晶星冕', '虚空秘银盔', '幻夜魔冠'],
    orange: ['耀阳圣光冕', '炽龙战盔', '天穹金冠'],
    red: ['绯红神谕帝冠', '血月永恒圣冕', '猩红星神头冠']
  },
  armor: {
    green: ['藤纹轻甲', '碧波女仆裙', '翠鳞护衣'],
    blue: ['霜纹战裙', '海晶鳞甲', '蓝宝石礼装'],
    purple: ['星辉紫罗兰甲', '虚空织影袍', '暗星圣裙'],
    orange: ['烈焰金缕战袍', '圣阳龙鳞甲', '辉光星穹裙'],
    red: ['红莲不朽神甲', '猩红帝皇战装', '创世赤炎圣袍']
  },
  boots: {
    green: ['疾风布靴', '青苔轻履', '森行小皮鞋'],
    blue: ['踏浪冰靴', '寒星快靴', '海风跃步履'],
    purple: ['瞬影虚空靴', '紫电凌波履', '星轨战靴'],
    orange: ['追日流星靴', '炽翼腾空履', '圣光疾行靴'],
    red: ['赤虹踏天圣靴', '红莲瞬空神履', '猩红光速战靴']
  },
  ring: {
    green: ['翡翠指环', '青灵戒', '微风草戒'],
    blue: ['海蓝晶戒', '霜华秘戒', '沧澜魔环'],
    purple: ['紫晶星核戒', '虚空共鸣环', '夜魅莲戒'],
    orange: ['烈阳莲印戒', '黄金星环', '炽炎神戒'],
    red: ['猩红万莲帝戒', '血晶创世指环', '太初赤星戒']
  },
  amulet: {
    green: ['生机叶符', '碧水护坠', '绿松石吊坠'],
    blue: ['寒冰心核', '深海鲸语坠', '潮汐护符'],
    purple: ['灵魂紫晶坠', '星辰秘典符', '虚空之眼'],
    orange: ['不灭金阳坠', '圣莲生命符', '炽心护符'],
    red: ['绯红不死之心', '猩红深渊圣印', '红莲永生神符']
  }
};

const RED_SLOT_SKILLS = {
  weapon: {
    id: 'red_crimson_lotus',
    name: '赤霄莲刃斩',
    cd: 5.5,
    tier: 'red',
    slot: 'weapon',
    desc: '向四周迸发 8 朵赤红莲刃并横扫星轨重斩（185% 伤害 + 灼烧）'
  },
  helmet: {
    id: 'red_abyss_gaze',
    name: '绯红神谕裁决',
    cd: 6.5,
    tier: 'red',
    slot: 'helmet',
    desc: '召唤 3 道绯红裁决天雷劈击强敌并连锁 2 名目标（240% 伤害 + 眩晕）'
  },
  armor: {
    id: 'red_blood_aegis',
    name: '红莲不朽火环',
    cd: 8.0,
    tier: 'red',
    slot: 'armor',
    desc: '引爆红莲烈焰冲击波（170% 伤害 + 击退），恢复 12% 生命并获 1.5s 无敌'
  },
  boots: {
    id: 'red_phantom_step',
    name: '赤虹踏天突袭',
    cd: 7.0,
    tier: 'red',
    slot: 'boots',
    desc: '获得 3.2s 疾风加速并向瞄准方向连发 3 道穿透赤虹波（190% 伤害）'
  },
  ring: {
    id: 'red_star_meteor',
    name: '猩红星陨轰击',
    cd: 6.0,
    tier: 'red',
    slot: 'ring',
    desc: '向敌群召唤 3 颗猩红秘法陨星坠击（220% 范围伤害 + 灼烧）'
  },
  amulet: {
    id: 'red_soul_reaper',
    name: '血印灵魂收割',
    cd: 7.5,
    tier: 'red',
    slot: 'amulet',
    desc: '释放血印收割新星（200% 范围伤害），每命中 1 敌汲取 6 点生命'
  }
};

const PLATINUM_SLOT_SKILLS = {
  weapon: {
    id: 'plat_celestial_arc',
    name: '穹光天罚斩',
    cd: 4.8,
    tier: 'platinum',
    slot: 'weapon',
    desc: '双重白金星轨斩击 + 10 道穿透白金星枪齐射（260% 伤害）'
  },
  helmet: {
    id: 'plat_aurora_storm',
    name: '圣辉极光雷暴',
    cd: 5.5,
    tier: 'platinum',
    slot: 'helmet',
    desc: '降下 5 道白金极光天雷并各连锁 3 名敌人（300% 伤害 + 1.5s 眩晕）'
  },
  armor: {
    id: 'plat_immortal_sanctuary',
    name: '白金圣域护壁',
    cd: 7.0,
    tier: 'platinum',
    slot: 'armor',
    desc: '释放大范围白金圣光震爆（240% 伤害 + 眩晕），回血 20% 并无敌 2.2s'
  },
  boots: {
    id: 'plat_chrono_surge',
    name: '辉光时空疾驰',
    cd: 6.5,
    tier: 'platinum',
    slot: 'boots',
    desc: '获得 4.2s 极速狂暴（攻击 1.45x）并放出 4 道穿透白金光波（220% 伤害）'
  },
  ring: {
    id: 'plat_supernova_rain',
    name: '白金超新星陨',
    cd: 5.2,
    tier: 'platinum',
    slot: 'ring',
    desc: '召唤 5 颗白金超新星陨石轰击敌阵（290% 范围伤害 + 强效灼烧）'
  },
  amulet: {
    id: 'plat_astral_beam',
    name: '苍穹星芒贯射',
    cd: 6.0,
    tier: 'platinum',
    slot: 'amulet',
    desc: '向敌群连发 3 道白金星芒雷枪（280% 伤害 + 连锁闪电）并回血 10%'
  }
};

const PLATINUM_SETS = {
  set_astral_sovereign: {
    id: 'set_astral_sovereign',
    name: '星穹圣皇套装',
    pieces: {
      weapon: '星穹圣皇·裁决剑',
      helmet: '星穹圣皇·天穹冕',
      armor: '星穹圣皇·流金圣甲',
      boots: '星穹圣皇·跃星神靴',
      ring: '星穹圣皇·永恒星戒',
      amulet: '星穹圣皇·创世圣印'
    },
    bonus2: '2件套：攻击力 +18%，所有装备技能冷却 -12%',
    bonus4: '4件套 [主动技·自动] 星穹天罚矩阵：6道白金天雷 + 4颗白金陨星齐坠（360% 伤害）',
    bonus6: '6件套 [终极技·自动] 白金皇权舰队：召唤强化星舰 + 5秒狂暴无敌 + 全场白金震爆（450% 伤害）',
    skill4: {
      id: 'set_sovereign_judgment',
      name: '星穹天罚矩阵',
      cd: 9.0,
      tier: 'set4',
      setId: 'set_astral_sovereign',
      desc: '【星穹圣皇 4件套】召唤 6 道连锁白金天雷与 4 颗白金陨星轰击全场（360% 伤害）'
    },
    skill6: {
      id: 'set_sovereign_fleet',
      name: '白金皇权舰队',
      cd: 16.0,
      tier: 'set6',
      setId: 'set_astral_sovereign',
      desc: '【星穹圣皇 6件套】自动召唤强化星际战舰 + 5s 狂暴与无敌 + 全场白金圣光震爆（450% 伤害）'
    }
  },
  set_primordial_lotus: {
    id: 'set_primordial_lotus',
    name: '太初白莲套装',
    pieces: {
      weapon: '太初白莲·圣华太刀',
      helmet: '太初白莲·冰晶圣冠',
      armor: '太初白莲·白金法裙',
      boots: '太初白莲·凌波仙履',
      ring: '太初白莲·万莲帝戒',
      amulet: '太初白莲·不灭莲心'
    },
    bonus2: '2件套：攻速 +25%，暴击率 +15%，扇形金莲 +2',
    bonus4: '4件套 [主动技·自动] 太初万莲风暴：360° 爆发 16 朵高穿透白金莲华 + 星轨重斩（340% 伤害）',
    bonus6: '6件套 [终极技·自动] 白金莲华登神：巨型白金冲击波 + 24 朵环绕莲华齐射 + 回血 40% + 6秒极限狂暴',
    skill4: {
      id: 'set_lotus_tempest',
      name: '太初万莲风暴',
      cd: 8.0,
      tier: 'set4',
      setId: 'set_primordial_lotus',
      desc: '【太初白莲 4件套】向四周爆发 16 朵高穿透白金莲华与 360° 星轨重斩（340% 伤害）'
    },
    skill6: {
      id: 'set_lotus_ascension',
      name: '白金莲华登神',
      cd: 14.0,
      tier: 'set6',
      setId: 'set_primordial_lotus',
      desc: '【太初白莲 6件套】巨型白金神莲冲击波（500% 伤害）+ 24 朵环绕莲华齐射 + 回血 40% + 6s 极限狂暴'
    }
  }
};

const PLATINUM_SET_IDS = Object.keys(PLATINUM_SETS);

const ITEM_TEMPLATES = {
  hp_potion: {
    itemType: 'hp_potion',
    icon: '🧪',
    baseName: '生命药剂',
    tiers: {
      green: { healPct: 0.3, desc: '立即恢复 30% 最大生命值' },
      blue: { healPct: 0.45, desc: '立即恢复 45% 最大生命值' },
      purple: { healPct: 0.65, desc: '立即恢复 65% 最大生命值' },
      orange: { healPct: 0.85, desc: '立即恢复 85% 最大生命值并获得短暂无敌' },
      red: { healPct: 1.0, desc: '立即回满 100% 生命值并获得 2.5 秒无敌护盾' },
      platinum: { healPct: 1.0, desc: '立即回满 100% 生命值并获得 4 秒白金无敌圣盾' }
    }
  },
  fury_elixir: {
    itemType: 'fury_elixir',
    icon: '🔥',
    baseName: '狂暴合剂',
    tiers: {
      green: { atkMult: 1.35, duration: 6, desc: '6秒内攻击力 +35% 并触发迅捷加速' },
      blue: { atkMult: 1.55, duration: 7, desc: '7秒内攻击力 +55% 并触发迅捷加速' },
      purple: { atkMult: 1.8, duration: 8, desc: '8秒内攻击力 +80% 并触发迅捷加速' },
      orange: { atkMult: 2.15, duration: 10, desc: '10秒内攻击力 +115% 并触发迅捷加速' },
      red: { atkMult: 2.6, duration: 12, desc: '12秒内攻击力 +160% 并触发极速狂潮' },
      platinum: { atkMult: 3.2, duration: 15, desc: '15秒内攻击力 +220% 并触发白金极速狂潮' }
    }
  },
  enchant_tome: {
    itemType: 'enchant_tome',
    icon: '📜',
    baseName: '附魔秘典',
    tiers: {
      green: { atk: 4, maxHp: 12, heal: 20, desc: '立即永久 攻击+4 · 生命上限+12 并恢复 20 生命' },
      blue: { atk: 7, maxHp: 22, heal: 40, desc: '立即永久 攻击+7 · 生命上限+22 并恢复 40 生命' },
      purple: { atk: 11, maxHp: 35, heal: 60, skillUp: 1, desc: '立即永久 攻击+11 · 生命上限+35 · 随机技能+1级' },
      orange: { atk: 16, maxHp: 50, skillUp: 1, resetCd: true, desc: '立即永久 攻击+16 · 生命上限+50 · 随机技能+1级 · 全技能刷新' },
      red: { atk: 24, maxHp: 80, allSkillUp: 1, resetCd: true, desc: '立即永久 攻击+24 · 生命上限+80 · 全技能+1级 · 全技能刷新' },
      platinum: { atk: 38, maxHp: 130, allSkillUp: 1, resetCd: true, desc: '立即永久 攻击+38 · 生命上限+130 · 全技能+1级 · 全技能刷新' }
    }
  },
  star_beacon: {
    itemType: 'star_beacon',
    icon: '🚀',
    baseName: '星舰信标',
    tiers: {
      green: { ships: 1, desc: '立即刷新全部技能冷却并召唤 1 艘星际战舰支援' },
      blue: { ships: 1, desc: '立即刷新全部技能冷却并召唤 1 艘星际战舰支援' },
      purple: { ships: 1, desc: '立即刷新全部技能冷却并召唤 1 艘强化星舰支援' },
      orange: { ships: 2, desc: '立即刷新全部技能冷却并召唤 2 艘星际战舰齐射' },
      red: { ships: 3, desc: '立即刷新全部技能冷却并召唤 3 艘星际舰队毁灭齐射！' },
      platinum: { ships: 4, desc: '立即刷新全部技能冷却并召唤 4 艘白金皇家舰队齐射！' }
    }
  },
  gem_pouch: {
    itemType: 'gem_pouch',
    icon: '💎',
    baseName: '宝石礼袋',
    tiers: {
      green: { gold: 45, desc: '打开获得 45 颗绿宝石' },
      blue: { gold: 110, desc: '打开获得 110 颗绿宝石' },
      purple: { gold: 240, desc: '打开获得 240 颗绿宝石' },
      orange: { gold: 520, desc: '打开获得 520 颗绿宝石' },
      red: { gold: 1200, desc: '打开获得 1200 颗绿宝石' },
      platinum: { gold: 2800, desc: '打开获得 2800 颗绿宝石' }
    }
  }
};

const ITEM_TYPE_KEYS = Object.keys(ITEM_TEMPLATES);

function _uid(prefix = 'lt') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function rollRarity(opts = {}) {
  const minId = opts.minRarity || 'green';
  const minIdx = Math.max(0, RARITY_ORDER.indexOf(minId));
  const luck = Math.max(0, Number(opts.luckBoost || 0));

  const pool = RARITIES.slice(minIdx).map((r, idx) => {
    const boost = 1 + luck * idx * 0.45;
    return { r, w: r.weight * boost };
  });

  let total = 0;
  for (const entry of pool) total += entry.w;
  let roll = Math.random() * total;
  for (const entry of pool) {
    roll -= entry.w;
    if (roll <= 0) return entry.r;
  }
  return pool[pool.length - 1].r;
}

function _randRange(min, max) {
  return min + Math.random() * (max - min);
}

function _calcEquipPower(stats, rarityMult) {
  let score = 0;
  if (stats.atk) score += stats.atk * 5;
  if (stats.maxHp) score += stats.maxHp * 1.4;
  if (stats.moveSpeed) score += stats.moveSpeed * 260;
  if (stats.attackSpeed) score += stats.attackSpeed * 320;
  if (stats.critChance) score += stats.critChance * 420;
  if (stats.cdr) score += stats.cdr * 380;
  if (stats.damageReduce) score += stats.damageReduce * 420;
  if (stats.lifeOnKill) score += stats.lifeOnKill * 18;
  if (stats.maxJumps) score += stats.maxJumps * 95;
  if (stats.fanCount) score += stats.fanCount * 110;
  if (stats.lotusPierce) score += stats.lotusPierce * 75;
  return Math.max(10, Math.round(score + rarityMult * 12));
}

function generateEquipment(rarityId, dangerLevel = 1, forcedSlot = null, forcedSetId = null) {
  const r = RARITY_MAP[rarityId] || RARITIES[0];
  const slotObj = forcedSlot && EQUIP_SLOT_MAP[forcedSlot]
    ? EQUIP_SLOT_MAP[forcedSlot]
    : EQUIP_SLOTS[Math.floor(Math.random() * EQUIP_SLOTS.length)];
  const slot = slotObj.id;

  let setId = null;
  let setName = null;
  let name = slotObj.name;
  let activeSkill = null;

  if (r.id === 'platinum') {
    const pickedSetId = forcedSetId && PLATINUM_SETS[forcedSetId]
      ? forcedSetId
      : PLATINUM_SET_IDS[Math.floor(Math.random() * PLATINUM_SET_IDS.length)];
    const setDef = PLATINUM_SETS[pickedSetId];
    setId = setDef.id;
    setName = setDef.name;
    name = (setDef.pieces && setDef.pieces[slot]) || `${setDef.name}·${slotObj.name}`;
    if (PLATINUM_SLOT_SKILLS[slot]) {
      activeSkill = { ...PLATINUM_SLOT_SKILLS[slot] };
    }
  } else {
    const names = (EQUIP_NAMES[slot] && EQUIP_NAMES[slot][r.id]) || [slotObj.name];
    name = names[Math.floor(Math.random() * names.length)];
    if (r.id === 'red' && RED_SLOT_SKILLS[slot]) {
      activeSkill = { ...RED_SLOT_SKILLS[slot] };
    }
  }

  const lvlScale = 1 + Math.max(0, dangerLevel - 1) * 0.1;
  const m = r.mult * lvlScale * _randRange(0.92, 1.12);
  const stats = {};

  if (slot === 'weapon') {
    stats.atk = Math.max(4, Math.round(8 * m));
    if (r.id !== 'green') {
      stats.critChance = Number(Math.min(0.42, 0.03 * r.mult * _randRange(0.9, 1.15)).toFixed(3));
    }
    if (r.id === 'orange') stats.lotusPierce = 1;
    if (r.id === 'red') stats.lotusPierce = 2;
    if (r.id === 'platinum') stats.lotusPierce = 3;
  } else if (slot === 'helmet') {
    stats.maxHp = Math.max(15, Math.round(28 * m));
    stats.cdr = Number(Math.min(0.28, 0.035 * r.mult * _randRange(0.9, 1.1)).toFixed(3));
  } else if (slot === 'armor') {
    stats.maxHp = Math.max(22, Math.round(42 * m));
    stats.damageReduce = Number(Math.min(0.36, 0.042 * r.mult * _randRange(0.9, 1.1)).toFixed(3));
  } else if (slot === 'boots') {
    stats.moveSpeed = Number(Math.min(0.52, 0.065 * r.mult * _randRange(0.9, 1.1)).toFixed(3));
    if (r.id === 'orange' || r.id === 'red') stats.maxJumps = 1;
    if (r.id === 'platinum') stats.maxJumps = 2;
  } else if (slot === 'ring') {
    stats.attackSpeed = Number(Math.min(0.62, 0.075 * r.mult * _randRange(0.9, 1.1)).toFixed(3));
    if (r.id === 'purple' || r.id === 'orange' || r.id === 'red' || r.id === 'platinum') {
      stats.critChance = Number(Math.min(0.3, 0.025 * r.mult).toFixed(3));
    }
    if (r.id === 'orange') stats.fanCount = 1;
    if (r.id === 'red') stats.fanCount = 2;
    if (r.id === 'platinum') stats.fanCount = 3;
  } else if (slot === 'amulet') {
    stats.lifeOnKill = Math.max(2, Math.round(2.4 * r.mult * _randRange(0.9, 1.15)));
    stats.atk = Math.max(2, Math.round(4 * m));
    if (r.id === 'orange' || r.id === 'red' || r.id === 'platinum') {
      stats.cdr = Number(Math.min(0.22, 0.028 * r.mult).toFixed(3));
    }
  }

  const skillBonusPower = r.id === 'platinum' ? 280 : r.id === 'red' ? 140 : 0;

  return {
    uid: _uid('eq'),
    kind: 'equip',
    slot,
    slotName: slotObj.name,
    rarity: r.id,
    rarityName: r.name,
    rarityShort: r.short,
    color: r.color,
    beamColor: r.beamColor,
    beamH: r.beamH,
    beamW: r.beamW,
    icon: slotObj.icon,
    name,
    setId,
    setName,
    activeSkill,
    stats,
    power: _calcEquipPower(stats, r.mult) + skillBonusPower,
    salvageGold: Math.round(r.salvageGold * (1 + Math.max(0, dangerLevel - 1) * 0.08))
  };
}

function generatePlatinumSet(setId = null, dangerLevel = 1) {
  const pickedSetId = setId && PLATINUM_SETS[setId]
    ? setId
    : PLATINUM_SET_IDS[Math.floor(Math.random() * PLATINUM_SET_IDS.length)];
  return EQUIP_SLOTS.map((s) => generateEquipment('platinum', dangerLevel, s.id, pickedSetId));
}

function generateConsumable(rarityId, forcedType = null) {
  const r = RARITY_MAP[rarityId] || RARITIES[0];
  const typeKey = forcedType && ITEM_TEMPLATES[forcedType]
    ? forcedType
    : ITEM_TYPE_KEYS[Math.floor(Math.random() * ITEM_TYPE_KEYS.length)];
  const tpl = ITEM_TEMPLATES[typeKey];
  const tier = tpl.tiers[r.id] || tpl.tiers.green;

  return {
    uid: _uid('it'),
    kind: 'item',
    itemType: tpl.itemType,
    stackKey: `${tpl.itemType}_${r.id}`,
    rarity: r.id,
    rarityName: r.name,
    rarityShort: r.short,
    color: r.color,
    beamColor: r.beamColor,
    beamH: r.beamH,
    beamW: r.beamW,
    icon: tpl.icon,
    name: `${r.name}${tpl.baseName}`,
    desc: tier.desc,
    effect: { ...tier },
    count: 1
  };
}

function generateRandomLoot(opts = {}) {
  const rarityObj = opts.forcedRarity
    ? (RARITY_MAP[opts.forcedRarity] || RARITIES[0])
    : rollRarity(opts);
  const cfgEquipRatio = Math.max(0, Math.min(1, Number(tuning.getTuning().physics.equipRatio)));
  const equipRatio = opts.forceKind === 'equip' ? 1 : opts.forceKind === 'item' ? 0 : cfgEquipRatio;
  if (Math.random() < equipRatio) {
    return generateEquipment(rarityObj.id, opts.dangerLevel || 1, opts.forcedSlot || null);
  }
  return generateConsumable(rarityObj.id, opts.forcedItemType || null);
}

module.exports = {
  RARITIES,
  RARITY_ORDER,
  RARITY_MAP,
  EQUIP_SLOTS,
  EQUIP_SLOT_MAP,
  ITEM_TEMPLATES,
  RED_SLOT_SKILLS,
  PLATINUM_SLOT_SKILLS,
  PLATINUM_SETS,
  rollRarity,
  generateEquipment,
  generatePlatinumSet,
  generateConsumable,
  generateRandomLoot
};
