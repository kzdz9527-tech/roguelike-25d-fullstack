const { ENEMY_TYPES, pickMobSpriteId } = require('../config/gameData');
const tuning = require('../config/tuning');

function createPlayer() {
  const pt = tuning.getTuning().player;
  return {
    x: 0.5,
    y: 0.5,
    z: 1,
    vz: 0,
    groundZ: 1,
    onGround: true,
    coyoteTimer: 0,
    jumpBuffer: 0,
    jumpsLeft: pt.maxJumps,
    maxJumps: pt.maxJumps,
    squash: 0,
    facingLeft: false,
    radius: 0.36,
    hp: pt.maxHp,
    maxHp: pt.maxHp,
    rawMaxHp: pt.maxHp,
    xp: 0,
    xpToNext: 100,
    level: 1,
    gold: 0,
    kills: 0,
    baseSpeed: pt.baseSpeed,
    moveSpeedMult: 1,
    rawMoveSpeedMult: 1,
    baseDamage: pt.baseDamage,
    rawDamage: pt.baseDamage,
    attackSpeedMult: pt.attackSpeedMult,
    rawAttackSpeedMult: pt.attackSpeedMult,
    cdrMult: pt.cdrMult,
    rawCdrMult: pt.cdrMult,
    critChance: pt.critChance,
    rawCritChance: pt.critChance,
    lifeOnKill: pt.lifeOnKill,
    rawLifeOnKill: pt.lifeOnKill,
    damageReduce: 0,
    gearPower: 0,
    furyTimer: 0,
    furyAtkMult: 1,
    rawMaxJumps: pt.maxJumps,
    slashRange: 2.75,
    slashWaveLevel: 0,
    fanTimer: 0,
    fanBaseCd: pt.fanBaseCd,
    fanCdMult: 1,
    fanCount: pt.fanCount,
    rawFanCount: pt.fanCount,
    lotusPierce: pt.lotusPierce,
    rawLotusPierce: pt.lotusPierce,
    lotusBlastRadius: pt.lotusBlastRadius,
    equipment: {
      weapon: null,
      helmet: null,
      armor: null,
      boots: null,
      ring: null,
      amulet: null
    },
    inventory: [],
    maxInventory: pt.maxInventory,
    invVersion: 1,
    autoCastGearSkills: true,
    gearCdrMult: 1,
    gearSkillCooldowns: {},
    activeGearSkills: [],
    activeSets: [],
    aimX: 1,
    aimY: 0,
    lastMoveX: 1,
    lastMoveY: 0,
    moving: false,
    attackTimer: 0,
    comboIndex: 0,
    hasteTimer: 0,
    invulnTimer: 0,
    hitFlash: 0,
    skillCooldowns: {
      blink: 0,
      haste: 0,
      nova: 0,
      lance: 0,
      meteor: 0,
      battleship: 0
    },
    skillLevels: {
      blink: 1,
      haste: 1,
      nova: 1,
      lance: 1,
      meteor: 1,
      battleship: 1
    }
  };
}

function createEnemy(typeId, x, y, dangerLevel, groundZ = 1, forcedSpriteId = null, diff = null) {
  const tpl = ENEMY_TYPES[typeId] || ENEMY_TYPES.zombie;
  const dHp = diff ? diff.hpMult : 1;
  const dDmg = diff ? diff.dmgMult : 1;
  const dSpd = diff ? diff.speedMult : 1;
  const scaleHp = (1 + (dangerLevel - 1) * 0.22) * dHp;
  const scaleDmg = (1 + (dangerLevel - 1) * 0.13) * dDmg;
  const maxHp = Math.max(8, Math.round(tpl.hp * scaleHp));
  const spriteId = forcedSpriteId || pickMobSpriteId(!!tpl.isBoss);

  return {
    id: Math.random().toString(36).slice(2, 9),
    type: tpl.id,
    name: tpl.isBoss ? `深渊领主 #${spriteId.slice(-2)}` : tpl.name,
    isBoss: !!tpl.isBoss,
    spriteId,
    x,
    y,
    z: groundZ,
    vz: 0,
    groundZ,
    onGround: true,
    jumpCd: 0.3 + Math.random() * 0.5,
    squash: 0,
    facingLeft: false,
    vx: 0,
    vy: 0,
    radius: tpl.radius,
    hp: maxHp,
    maxHp,
    speed: tpl.speed * dSpd,
    damage: Math.max(1, Math.round(tpl.damage * scaleDmg)),
    xp: 0,
    gold: tpl.gold,
    color: tpl.color,
    accent: tpl.accent,
    height: tpl.height,
    hitFlash: 0,
    stunTimer: 0,
    burnTimer: 0,
    burnTick: 0,
    burnDmg: 0,
    aiState: 'chase',
    aiTimer: 0.9 + Math.random() * 0.9,
    fuseTimer: 0,
    tx: x,
    ty: y,
    hopPhase: Math.random() * Math.PI * 2
  };
}

module.exports = {
  createPlayer,
  createEnemy
};
