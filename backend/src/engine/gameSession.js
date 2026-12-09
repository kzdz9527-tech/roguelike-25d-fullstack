const { DIFFICULTIES, BIOMES, SKILLS } = require('../config/gameData');
const tuning = require('../config/tuning');
const {
  RARITIES,
  EQUIP_SLOTS,
  PLATINUM_SETS,
  generateEquipment,
  generatePlatinumSet,
  generateConsumable,
  generateRandomLoot
} = require('../config/lootData');
const { VoxelWorld } = require('./world');
const { createPlayer, createEnemy } = require('./entities');

const r2 = (n) => Math.round(n * 100) / 100;

class GameSession {
  constructor(sessionId, options = {}) {
    this.id = sessionId;
    this.onGameOver = options.onGameOver || null;
    this.playerName = options.playerName || '大肥鱼';
    this.planetId = options.planetId || 'ice';

    this.state = 'start';
    this.time = 0;

    this.gm = {
      godMode: false,
      noCooldown: false,
      oneHitKill: false,
      fullMagnet: false,
      freezeEnemies: false,
      infiniteJump: false,
      debugDraw: false,
      difficultyId: options.difficultyId || 'normal',
      speedMult: 1,
      damageMult: 1,
      attackSpeedMult: 1,
      timeScale: 1
    };

    // Client input state
    this.input = {
      up: false,
      down: false,
      left: false,
      right: false,
      leftDown: false,
      rightDown: false,
      aimX: 1,
      aimY: 0,
      aimActive: false,
      cursorWorldX: 0,
      cursorWorldY: 0,
      facingLeftHint: null
    };

    this.world = null;
    this.player = null;
    this.dangerLevel = 1;
    this.spawnTimer = 0;
    this._spawnAngleOffset = 0;
    this.nextBossKills = 35;

    this.enemies = [];
    this.projectiles = [];
    this.meteors = [];
    this.hazards = [];
    this.shockwaves = [];
    this.slashes = [];
    this.lightnings = [];
    this.afterimages = [];
    this.pickups = [];
    this.lootDrops = [];
    this.battleships = [];

    this.pendingEvents = [];
    this._tickSfx = new Set();
    this._tickParticles = 0;
    this._autoCastGap = 0;
    this._gmSetToggle = 0;
    this._runRecorded = false;

    this._initRun(true);
  }

  _bumpInvVersion() {
    if (this.player) this.player.invVersion = (this.player.invVersion || 0) + 1;
  }

  _emit(evt) {
    this.pendingEvents.push(evt);
  }

  _sfx(name) {
    if (this._tickSfx.has(name)) return;
    this._tickSfx.add(name);
    this._emit({ type: 'sfx', name });
  }

  _burstParticles(x, y, z, color, count = 10) {
    if (this._tickParticles >= 10) return;
    this._tickParticles++;
    this._emit({ type: 'particles', x, y, z, color, count });
  }

  addFloatingText(x, y, z, text, color = '#fff', size = 13) {
    this._emit({ type: 'floatingText', x, y, z, text, color, size });
  }

  toast(msg) {
    this._emit({ type: 'toast', msg });
  }

  _shake(amount) {
    this._emit({ type: 'shake', amount });
  }

  getDifficulty() {
    return DIFFICULTIES.find((d) => d.id === this.gm.difficultyId) || DIFFICULTIES[1];
  }

  setDifficulty(diffId) {
    const diff = DIFFICULTIES.find((d) => d.id === diffId);
    if (!diff) return;
    this.gm.difficultyId = diff.id;
    this.nextBossKills = Math.min(this.nextBossKills, this.player.kills + diff.bossEveryKills);
    this.toast(`🎚️ 难度已切换：${diff.name}（上限 ${diff.maxEnemies} 怪 · 血量 ${diff.hpMult}x）`);
    const deficit = Math.min(diff.packSize, Math.max(0, diff.maxEnemies - this.enemies.length));
    if (deficit > 0 && this.state === 'playing') {
      this._spawnSurroundWave(deficit);
    }
  }

  _initRun(keepStartScreen = false, planetId = null) {
    if (planetId && BIOMES[planetId]) {
      this.planetId = planetId;
    }
    this.world = new VoxelWorld(undefined, this.planetId);
    this.player = createPlayer();
    this.player.groundZ = this.world.getGroundZ(this.player.x, this.player.y);
    this.player.z = this.player.groundZ;
    const diff = this.getDifficulty();
    this.dangerLevel = 1;
    this.spawnTimer = 0.5;
    this._spawnAngleOffset = 0;
    this.nextBossKills = diff.bossEveryKills;
    this.time = 0;
    this._autoCastGap = 0;
    this._runRecorded = false;

    this.enemies = [];
    this.projectiles = [];
    this.meteors = [];
    this.hazards = [];
    this.shockwaves = [];
    this.slashes = [];
    this.lightnings = [];
    this.afterimages = [];
    this.pickups = [];
    this.lootDrops = [];
    this.battleships = [];

    this.recalcPlayerStats();
    this.world.spawnChestNear(4.5, -3.5);
    this._spawnStarterLoot();
    this._spawnSurroundWave(diff.initialSpawn);

    this.state = keepStartScreen ? 'start' : 'playing';
    this._emit({
      type: 'worldReset',
      seed: this.world.seed,
      planetId: this.planetId,
      mutations: this.world.mutations.slice()
    });
  }

  startNewRun(planetId = null) {
    this._initRun(false, planetId);
    const pInfo = BIOMES[this.planetId] || { name: '❄️ 冰雪星球' };
    this.toast(`🪐 已降落 ${pInfo.name}！击杀怪物与开宝箱掉落 5 色光柱装备/道具，靠近自动拾取，按 B 打开背包穿戴！`);
  }

  returnToPlanets() {
    this.state = 'start';
    this.input.leftDown = false;
    this.input.rightDown = false;
  }

  togglePause() {
    if (this.state === 'playing') {
      this.state = 'paused';
      this.toast('⏸️ 游戏已暂停');
    } else if (this.state === 'paused') {
      this.state = 'playing';
      this.toast('▶️ 继续冒险');
    }
  }

  setInput(patch) {
    Object.assign(this.input, patch);
  }

  triggerJump() {
    if (this.state !== 'playing') return;
    this.player.jumpBuffer = 0.14;
  }

  setGMFlag(key, value) {
    if (key in this.gm) {
      this.gm[key] = value;
    }
  }

  _spawnSurroundWave(count = 6) {
    const p = this.player;
    const diff = this.getDifficulty();
    const biomeId = this.world.getBiomeAt(Math.floor(p.x), Math.floor(p.y));
    const pool = BIOMES[biomeId].mobs;

    this._spawnAngleOffset += 0.43;
    for (let i = 0; i < count; i++) {
      if (this.enemies.length >= diff.maxEnemies) break;
      const baseAng = this._spawnAngleOffset + (Math.PI * 2 * i) / count;
      let pt = null;
      for (let attempt = 0; attempt < 6; attempt++) {
        const ang = baseAng + (Math.random() - 0.5) * 0.42;
        const dist = 10.5 + Math.random() * 7.0;
        const wx = p.x + Math.cos(ang) * dist;
        const wy = p.y + Math.sin(ang) * dist;
        if (this.world.isStandableSpot(wx, wy, 0.42)) {
          pt = { x: wx, y: wy };
          break;
        }
      }
      if (!pt) pt = this.world.findSpawnPointAround(p.x, p.y, 10, 17);
      const type = pool[Math.floor(Math.random() * pool.length)];
      const gz = this.world.getGroundZ(pt.x, pt.y);
      this.enemies.push(createEnemy(type, pt.x, pt.y, this.dangerLevel, gz, null, diff));
    }
  }

  _stepVerticalPhysics(ent, dt, isPlayer = false) {
    const phys = tuning.getTuning().physics;
    ent.vz -= phys.gravity * dt;
    ent.z += ent.vz * dt;
    if (ent.squash > 0) ent.squash = Math.max(0, ent.squash - dt * 4.5);

    const supportZ = this.world.getSupportZ(ent.x, ent.y, ent.radius, ent.z);
    ent.groundZ = supportZ;

    if (ent.z <= supportZ && ent.vz <= 0) {
      if (!ent.onGround && ent.vz < -4.2) {
        ent.squash = 1.0;
        this._burstParticles(ent.x, ent.y, supportZ + 0.1, '#e2e8f0', isPlayer ? 7 : 4);
        if (isPlayer) this._sfx('land');
      }
      ent.z = supportZ;
      ent.vz = 0;
      ent.onGround = true;
      if (isPlayer) {
        ent.coyoteTimer = 0.12;
        ent.jumpsLeft = ent.maxJumps;
      }
    } else {
      ent.onGround = false;
      if (isPlayer && ent.coyoteTimer > 0) {
        ent.coyoteTimer = Math.max(0, ent.coyoteTimer - dt);
      }
    }

    const curTile = this.world.getTile(Math.floor(ent.x), Math.floor(ent.y));
    if (curTile.liquid && ent.z <= 0.8) {
      ent.vz = isPlayer ? phys.playerJumpVz * 0.92 : phys.mobJumpVz * 0.9;
      ent.z = 0.85;
      ent.onGround = false;
      this._burstParticles(ent.x, ent.y, 0.85, curTile.block === 'lava' ? '#fb923c' : '#38bdf8', 10);
      if (isPlayer && curTile.block === 'lava') this._damagePlayer(10);
    }
  }

  _triggerPlayerJump() {
    const p = this.player;
    const canGroundJump = p.onGround || p.coyoteTimer > 0;
    const canAirJump = this.gm.infiniteJump || p.jumpsLeft > 0;

    if (!canGroundJump && !canAirJump) return false;

    p.vz = tuning.getTuning().physics.playerJumpVz;
    p.onGround = false;
    p.coyoteTimer = 0;
    p.jumpBuffer = 0;
    if (!canGroundJump && !this.gm.infiniteJump) {
      p.jumpsLeft = Math.max(0, p.jumpsLeft - 1);
    } else if (canGroundJump && !this.gm.infiniteJump) {
      p.jumpsLeft = Math.max(0, p.maxJumps - 1);
    }
    this._sfx('jump');
    this._burstParticles(p.x, p.y, p.z + 0.1, canGroundJump ? '#cbd5e1' : '#e879f9', 8);
    return true;
  }

  getSkillCooldown(skillId) {
    if (this.gm.noCooldown) return 0;
    const def = SKILLS.find((s) => s.id === skillId);
    if (!def) return 1;
    const lv = this.player.skillLevels[skillId] || 1;
    const hasteFactor = this.player.hasteTimer > 0 ? 0.85 : 1;
    const levelFactor = Math.max(0.55, 1 - (lv - 1) * 0.08);
    return def.baseCd * this.player.cdrMult * hasteFactor * levelFactor;
  }

  castSkill(skillId) {
    if (this.state !== 'playing') return;
    const p = this.player;
    if (!this.gm.noCooldown && p.skillCooldowns[skillId] > 0) return;

    const lv = p.skillLevels[skillId] || 1;
    p.skillCooldowns[skillId] = this.getSkillCooldown(skillId);

    this._emit({ type: 'skillPulse', skillId });

    if (skillId === 'blink') this._skillBlink(lv);
    else if (skillId === 'haste') this._skillHaste(lv);
    else if (skillId === 'nova') this._skillNova(lv);
    else if (skillId === 'lance') this._skillLance(lv);
    else if (skillId === 'meteor') this._skillMeteor(lv);
    else if (skillId === 'battleship') this._skillBattleship(lv);
  }

  _skillBlink(lv) {
    const p = this.player;
    const dir = this._getMoveInputWorld();
    let dx = dir.x;
    let dy = dir.y;
    if (Math.hypot(dx, dy) < 0.01) {
      dx = p.aimX;
      dy = p.aimY;
    }
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;

    const maxDist = 4.6 + (lv - 1) * 0.7;
    const startX = p.x;
    const startY = p.y;
    const startZ = p.z;

    let destX = startX;
    let destY = startY;
    const steps = 18;
    for (let i = 1; i <= steps; i++) {
      const tx = startX + dx * (maxDist * (i / steps));
      const ty = startY + dy * (maxDist * (i / steps));
      if (this.world.isStandableSpot(tx, ty, p.radius)) {
        destX = tx;
        destY = ty;
      }
    }

    for (let i = 0; i < 4; i++) {
      const t = i / 4;
      this.afterimages.push({
        x: startX + (destX - startX) * t,
        y: startY + (destY - startY) * t,
        z: startZ + 0.15,
        facingLeft: p.facingLeft,
        life: 0.34,
        maxLife: 0.34,
        color: 'rgba(192, 132, 252, 0.72)'
      });
    }

    p.x = destX;
    p.y = destY;
    p.groundZ = this.world.getGroundZ(destX, destY);
    p.z = Math.max(p.groundZ, p.z);
    p.vz = Math.max(0, p.vz);
    p.invulnTimer = Math.max(p.invulnTimer, 0.45);
    this._sfx('blink');
    this._burstParticles(startX, startY, startZ + 0.5, '#c084fc', 16);
    this._burstParticles(destX, destY, p.z + 0.5, '#e879f9', 20);

    const radius = 2.4 + (lv - 1) * 0.35;
    const dmg = this._calcDamage(1.25 + (lv - 1) * 0.45);
    this.shockwaves.push({
      x: destX,
      y: destY,
      z: p.groundZ,
      radius: 0.3,
      maxRadius: radius,
      life: 0.28,
      maxLife: 0.28,
      color: '#c084fc'
    });

    this._damageEnemiesInRadius(destX, destY, radius, dmg, { knockback: 3.8, stun: 0.35 });
    this._interactPropsInRadius(destX, destY, radius, dmg.amount);
  }

  _skillHaste(lv) {
    const p = this.player;
    const dur = 5.0 + (lv - 1) * 1.5;
    p.hasteTimer = Math.max(p.hasteTimer, dur);
    this._sfx('haste');
    this.shockwaves.push({
      x: p.x,
      y: p.y,
      z: p.groundZ,
      radius: 0.2,
      maxRadius: 2.3,
      life: 0.3,
      maxLife: 0.3,
      color: '#38e8ff'
    });
    this._burstParticles(p.x, p.y, p.z + 0.5, '#38e8ff', 24);
    this.addFloatingText(p.x, p.y, p.z + 1.6, '💨 迅捷加速!', '#38e8ff', 15);
  }

  _skillNova(lv) {
    const p = this.player;
    const radius = 3.7 + (lv - 1) * 0.55;
    const dmg = this._calcDamage(2.15 + (lv - 1) * 0.55);
    this._sfx('nova');
    this._shake(9);

    this.shockwaves.push({
      x: p.x,
      y: p.y,
      z: p.groundZ,
      radius: 0.3,
      maxRadius: radius,
      life: 0.36,
      maxLife: 0.36,
      color: '#fb923c'
    });
    this._burstParticles(p.x, p.y, p.z + 0.4, '#fb923c', 32);
    this._burstParticles(p.x, p.y, p.z + 0.6, '#fde047', 16);

    this._damageEnemiesInRadius(p.x, p.y, radius, dmg, {
      knockback: 6.8,
      burnDuration: 4.0,
      burnDps: Math.max(4, Math.round(dmg.amount * 0.25))
    });
    this._interactPropsInRadius(p.x, p.y, radius, dmg.amount);
  }

  _skillLance(lv) {
    const p = this.player;
    const count = 1 + Math.min(4, lv - 1);
    const baseAngle = Math.atan2(p.aimY, p.aimX);
    const spread = 0.2;
    const dmg = this._calcDamage(2.05 + (lv - 1) * 0.42);
    this._sfx('lance');
    this._shake(5);

    for (let i = 0; i < count; i++) {
      const offset = (i - (count - 1) * 0.5) * spread;
      const ang = baseAngle + offset;
      this.projectiles.push({
        fromPlayer: true,
        kind: 'lance',
        x: p.x + Math.cos(ang) * 0.45,
        y: p.y + Math.sin(ang) * 0.45,
        z: p.z + 0.75,
        vx: Math.cos(ang) * 18.5,
        vy: Math.sin(ang) * 18.5,
        radius: 0.42,
        damage: dmg,
        pierce: 4 + lv,
        chainCount: 2 + lv,
        hitIds: new Set(),
        life: 1.15,
        color: '#c084fc'
      });
    }
  }

  _skillMeteor(lv) {
    const p = this.player;
    const count = 3 + (lv - 1) * 2;
    const radius = 2.5 + (lv - 1) * 0.35;
    const dmg = this._calcDamage(2.9 + (lv - 1) * 0.65);

    const cursorWorld = this.input.aimActive
      ? { x: this.input.cursorWorldX, y: this.input.cursorWorldY }
      : { x: p.x + p.aimX * 4, y: p.y + p.aimY * 4 };

    const nearEnemies = this.enemies.filter((e) => Math.hypot(e.x - p.x, e.y - p.y) < 12);

    for (let i = 0; i < count; i++) {
      let tx;
      let ty;
      if (nearEnemies.length > 0 && i < nearEnemies.length) {
        const target = nearEnemies[Math.floor(Math.random() * nearEnemies.length)];
        tx = target.x + (Math.random() - 0.5) * 1.1;
        ty = target.y + (Math.random() - 0.5) * 1.1;
      } else {
        tx = cursorWorld.x + (Math.random() - 0.5) * 4.6;
        ty = cursorWorld.y + (Math.random() - 0.5) * 4.6;
      }
      const gz = this.world.getGroundZ(tx, ty);
      this.meteors.push({
        x: tx,
        y: ty,
        groundZ: gz,
        z: gz + 9.5 + i * 1.5,
        vz: 15.5,
        delay: i * 0.14,
        radius,
        damage: dmg
      });
    }
    this.addFloatingText(p.x, p.y, p.z + 1.6, '☄️ 陨石天降!', '#fb7185', 16);
  }

  _skillBattleship(lv) {
    const p = this.player;
    const beamCount = Math.min(7, 3 + (lv - 1));
    const hardpoints = [
      [-0.31, 0.24],
      [-0.14, 0.11],
      [0.09, -0.02],
      [-0.02, 0.03],
      [-0.22, -0.06],
      [0.2, -0.15],
      [-0.26, 0.16]
    ];

    const formationSlots = [
      { rx: 0.55, ry: 0.20, scale: 1.00 },
      { rx: 0.28, ry: 0.24, scale: 0.90 },
      { rx: 0.78, ry: 0.25, scale: 0.90 },
      { rx: 0.42, ry: 0.13, scale: 0.84 },
      { rx: 0.68, ry: 0.14, scale: 0.84 },
      { rx: 0.22, ry: 0.35, scale: 0.82 },
      { rx: 0.82, ry: 0.36, scale: 0.82 },
      { rx: 0.50, ry: 0.32, scale: 0.94 }
    ];
    const slotIdx = this.battleships.length % formationSlots.length;
    const slot = formationSlots[slotIdx];
    const jitterX = (Math.random() - 0.5) * 44;
    const jitterY = (Math.random() - 0.5) * 24;

    const beams = [];
    for (let i = 0; i < beamCount; i++) {
      const hp = hardpoints[i % hardpoints.length];
      const ang = (Math.PI * 2 * i) / beamCount + Math.random() * 0.8;
      const tx = p.x + Math.cos(ang) * (4.0 + Math.random() * 3.0);
      const ty = p.y + Math.sin(ang) * (4.0 + Math.random() * 3.0);
      beams.push({
        ox: hp[0],
        oy: hp[1],
        tx,
        ty,
        tz: this.world.getGroundZ(tx, ty),
        targetId: null,
        damageTick: Math.random() * 0.14,
        charge: 0,
        firing: true,
        sweepPhase: ang,
        seed: Math.random() * 10 + i * 1.7
      });
    }

    const newShip = {
      id: Math.random().toString(36).slice(2, 8),
      active: true,
      elapsed: 0,
      remaining: 10.0,
      duration: 10.0,
      level: lv,
      anchorRx: slot.rx,
      anchorRy: slot.ry,
      jitterX,
      jitterY,
      scale: slot.scale,
      cruisePhase: Math.random() * Math.PI * 2,
      beams
    };

    if (this.battleships.length >= 12) {
      this.battleships.shift();
    }
    this.battleships.push(newShip);

    this._sfx('battleshipWarp');
    this._shake(11);
    const countNow = this.battleships.length;
    this.toast(
      countNow > 1
        ? `🚀 星际舰队集结（当前 ${countNow} 艘）！轨道激光齐射轰炸！`
        : `🚀 星际战舰跃迁降临！${beamCount} 道赤红轨道激光轰炸 10 秒！`
    );
    this.addFloatingText(p.x, p.y, p.z + 1.9, countNow > 1 ? `🚀 星舰舰队 ×${countNow}!` : '🚀 轨道激光打击启动!', '#f87171', 18);
  }

  _updateBattleships(dt) {
    if (!this.battleships || this.battleships.length === 0) return;

    const p = this.player;
    const usedTargets = new Set();
    let anyFiring = false;

    for (let sIdx = this.battleships.length - 1; sIdx >= 0; sIdx--) {
      const ship = this.battleships[sIdx];
      ship.elapsed += dt;
      ship.remaining -= dt;
      if (ship.remaining <= 0) {
        ship.active = false;
        this.battleships.splice(sIdx, 1);
        continue;
      }

      const isFiring = ship.elapsed > 0.45 && ship.remaining > 0.35;
      if (!isFiring) continue;
      anyFiring = true;

      const blastRadius = 1.65 + (ship.level - 1) * 0.22;

      for (const beam of ship.beams) {
        beam.firing = true;
        beam.charge = Math.min(1, beam.charge + dt * 5);

        let targetEnemy = null;
        if (beam.targetId) {
          const found = this.enemies.find((e) => e.id === beam.targetId && e.hp > 0);
          if (found && Math.hypot(found.x - p.x, found.y - p.y) < 15.5) {
            targetEnemy = found;
          }
        }
        if (!targetEnemy && this.enemies.length > 0) {
          let best = null;
          let bestDist = 15.5;
          for (const e of this.enemies) {
            if (e.hp <= 0 || usedTargets.has(e.id)) continue;
            const d = Math.hypot(e.x - p.x, e.y - p.y);
            if (d < bestDist) {
              bestDist = d;
              best = e;
            }
          }
          if (!best) {
            best = this.enemies.find((e) => e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) < 16);
          }
          targetEnemy = best;
          beam.targetId = best ? best.id : null;
        }

        let goalX;
        let goalY;
        if (targetEnemy) {
          usedTargets.add(targetEnemy.id);
          goalX = targetEnemy.x;
          goalY = targetEnemy.y;
        } else {
          beam.sweepPhase += dt * 1.45;
          goalX = p.x + Math.cos(beam.sweepPhase) * (4.5 + Math.sin(ship.elapsed * 2 + beam.seed) * 2.2);
          goalY = p.y + Math.sin(beam.sweepPhase) * (4.5 + Math.cos(ship.elapsed * 2 + beam.seed) * 2.2);
        }

        const trackSpeed = targetEnemy ? 9.5 : 6.0;
        beam.tx += (goalX - beam.tx) * Math.min(1, dt * trackSpeed);
        beam.ty += (goalY - beam.ty) * Math.min(1, dt * trackSpeed);
        beam.tz = this.world.getGroundZ(beam.tx, beam.ty);

        if (Math.random() < (0.45 / Math.max(1, this.battleships.length * 0.6))) {
          this._burstParticles(beam.tx, beam.ty, beam.tz + 0.25, Math.random() < 0.4 ? '#fef08a' : '#ef4444', 1);
        }

        beam.damageTick -= dt;
        if (beam.damageTick <= 0) {
          beam.damageTick = 0.16;
          this._shake(3.0);
          const tickDmg = this._calcDamage(0.95 + (ship.level - 1) * 0.32);
          this._damageEnemiesInRadius(beam.tx, beam.ty, blastRadius, tickDmg, {
            knockback: 2.2,
            burnDuration: 2.5,
            burnDps: Math.max(6, Math.round(tickDmg.amount * 0.35))
          });
          this._interactPropsInRadius(beam.tx, beam.ty, blastRadius, tickDmg.amount);
        }
      }
    }

    if (anyFiring) {
      this._sfx('orbitalLaser');
    }
  }

  getFanCooldown() {
    if (this.gm.noCooldown) return 0;
    const p = this.player;
    const hasteFactor = p.hasteTimer > 0 ? 0.78 : 1;
    return Math.max(0.22, p.fanBaseCd * p.fanCdMult * p.cdrMult * hasteFactor / Math.max(0.5, this.gm.attackSpeedMult * 0.6 + 0.4));
  }

  _spawnLotusProjectile(ang, dmg, speed, scale, pierce, isFan = false) {
    const p = this.player;
    this.projectiles.push({
      fromPlayer: true,
      kind: 'lotus',
      x: p.x + Math.cos(ang) * 0.55,
      y: p.y + Math.sin(ang) * 0.55,
      z: p.z + 0.78,
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed,
      radius: isFan ? 0.44 : 0.48,
      scale,
      damage: dmg,
      blastRadius: p.lotusBlastRadius * (isFan ? 0.85 : 1.0),
      pierce,
      hitIds: new Set(),
      life: isFan ? 1.05 : 1.35,
      maxLife: isFan ? 1.05 : 1.35,
      spin: Math.random() * Math.PI * 2,
      color: '#facc15'
    });
  }

  performLotusSingleShot() {
    if (this.state !== 'playing') return;
    const p = this.player;
    if (p.attackTimer > 0) return;

    const hasteBonus = p.hasteTimer > 0 ? 1.45 : 1;
    const totalAspd = p.attackSpeedMult * hasteBonus * this.gm.attackSpeedMult;
    p.attackTimer = 0.24 / Math.max(0.2, totalAspd);

    const ang = Math.atan2(p.aimY, p.aimX);
    const dmg = this._calcDamage(tuning.getTuning().player.lotusSingleMult);

    this._sfx('lotusShot');
    this._spawnLotusProjectile(ang, dmg, 16.0, 1.05, p.lotusPierce, false);
    this._burstParticles(p.x + Math.cos(ang) * 0.6, p.y + Math.sin(ang) * 0.6, p.z + 0.8, '#fde047', 4);
    this._burstParticles(p.x + Math.cos(ang) * 0.6, p.y + Math.sin(ang) * 0.6, p.z + 0.8, '#c084fc', 3);
  }

  performLotusFanAttack() {
    if (this.state !== 'playing') return;
    const p = this.player;
    if (!this.gm.noCooldown && p.fanTimer > 0) return;

    p.fanTimer = this.getFanCooldown();
    p.comboIndex = (p.comboIndex + 1) % 2;

    const ang = Math.atan2(p.aimY, p.aimX);
    const count = p.fanCount;
    const totalSpread = Math.min(2.15, 0.95 + (count - 5) * 0.14);
    const dmg = this._calcDamage(tuning.getTuning().player.lotusFanMult);

    this._sfx('lotusFan');
    this._shake(4.5);

    for (let i = 0; i < count; i++) {
      const u = count === 1 ? 0 : i / (count - 1) - 0.5;
      const a = ang + u * totalSpread;
      this._spawnLotusProjectile(a, dmg, 13.8, 0.92, Math.max(1, p.lotusPierce), true);
    }

    const starCount = 6;
    const stars = [];
    for (let i = 0; i < starCount; i++) {
      const u = 0.08 + (i / (starCount - 1)) * 0.84;
      stars.push({
        u,
        r: 0.78 + ((i % 2 === 0 ? 1 : -1) * 0.16),
        size: 2.3 + Math.random() * 1.5
      });
    }
    this.slashes.push({
      x: p.x,
      y: p.y,
      z: p.z + 0.72,
      angle: ang,
      range: p.slashRange * 1.05,
      arc: totalSpread + 0.55,
      flip: p.comboIndex % 2 === 1,
      seed: Math.floor(Math.random() * 10),
      stars,
      life: 0.25,
      maxLife: 0.25
    });

    for (let k = 0; k < 8; k++) {
      const sa = ang + (Math.random() - 0.5) * (totalSpread + 0.3);
      this._burstParticles(p.x + Math.cos(sa) * 0.8, p.y + Math.sin(sa) * 0.8, p.z + 0.7, k % 2 === 0 ? '#fde047' : '#e879f9', 1);
    }
  }

  _interactPropsInRadius(wx, wy, radius, damage) {
    const minX = Math.floor(wx - radius);
    const maxX = Math.floor(wx + radius);
    const minY = Math.floor(wy - radius);
    const maxY = Math.floor(wy + radius);

    for (let ix = minX; ix <= maxX; ix++) {
      for (let iy = minY; iy <= maxY; iy++) {
        const cx = ix + 0.5;
        const cy = iy + 0.5;
        if (Math.hypot(cx - wx, cy - wy) > radius + 0.5) continue;
        const tile = this.world.getTile(ix, iy);
        if (!tile.prop) continue;

        if (tile.prop.type === 'chest') {
          const mut = this.world.openChestAt(ix, iy);
          if (mut) {
            this._emit({ type: 'worldMutation', mutation: mut });
            this._onChestOpened(cx, cy, tile.h);
          }
        } else if (tile.prop.destructible) {
          tile.prop.hp -= damage;
          this._burstParticles(cx, cy, tile.h + 0.8, tile.prop.type === 'diamond_ore' ? '#38e8ff' : '#facc15', 8);
          if (tile.prop.hp <= 0) {
            const res = this.world.breakOreAt(ix, iy);
            this._emit({ type: 'worldMutation', mutation: res.mutation });
            this._sfx('pickup');
            this._burstParticles(cx, cy, tile.h + 0.8, res.type === 'diamond_ore' ? '#38e8ff' : '#facc15', 18);
            this._spawnPickup(cx + 0.2, cy - 0.1, tile.h, 'gold', res.type === 'diamond_ore' ? 50 : 30);
            this.addFloatingText(cx, cy, tile.h + 1.4, res.type === 'diamond_ore' ? '💎 采掘钻石矿!' : '🪙 采掘金矿!', '#fde047', 14);
          }
        }
      }
    }
  }

  _onChestOpened(x, y, z) {
    this._sfx('levelUp');
    this._burstParticles(x, y, z + 0.8, '#fde047', 28);
    this._spawnPickup(x, y, z, 'gold', 60);
    this._spawnPickup(x - 0.3, y + 0.2, z, 'hp', 45);
    const chestCount = Math.max(0, Math.round(tuning.getTuning().physics.chestDropCount));
    for (let i = 0; i < chestCount; i++) {
      const ang = (Math.PI * 2 * i) / Math.max(1, chestCount);
      this._spawnLootDrop(
        x + Math.cos(ang) * 0.45,
        y + Math.sin(ang) * 0.45,
        z,
        generateRandomLoot({ minRarity: i === 0 ? 'purple' : 'blue', luckBoost: 0.7, dangerLevel: this.dangerLevel })
      );
    }
    this.toast('📦 开启黄金宝箱！爆出高阶光柱装备与道具！');
  }

  _calcDamage(mult = 1) {
    if (this.gm.oneHitKill) return { amount: 99999, isCrit: true };
    const p = this.player;
    const isCrit = Math.random() < p.critChance;
    const furyBoost = p.furyTimer > 0 ? p.furyAtkMult : 1;
    const critMult = tuning.getTuning().player.critDamageMult || 1.8;
    const raw = p.baseDamage * mult * furyBoost * this.gm.damageMult * (isCrit ? critMult : 1);
    return {
      amount: Math.max(1, Math.round(raw * (0.94 + Math.random() * 0.12))),
      isCrit
    };
  }

  _applyDamageToEnemy(e, dmgObj, opts = {}) {
    if (e.hp <= 0) return;
    const amount = typeof dmgObj === 'number' ? dmgObj : dmgObj.amount;
    const isCrit = typeof dmgObj === 'object' && dmgObj.isCrit;

    e.hp -= amount;
    e.hitFlash = 0.12;
    this._sfx('hit');

    if (opts.knockback && !e.isBoss) {
      const sx = opts.srcX !== undefined ? opts.srcX : this.player.x;
      const sy = opts.srcY !== undefined ? opts.srcY : this.player.y;
      const dx = e.x - sx;
      const dy = e.y - sy;
      const dist = Math.hypot(dx, dy) || 1;
      e.vx += (dx / dist) * opts.knockback;
      e.vy += (dy / dist) * opts.knockback;
      if (e.onGround) {
        e.vz = Math.max(e.vz, 3.2);
        e.onGround = false;
      }
    }
    if (opts.stun && !e.isBoss) e.stunTimer = Math.max(e.stunTimer, opts.stun);
    if (opts.burnDuration) {
      e.burnTimer = Math.max(e.burnTimer, opts.burnDuration);
      e.burnDmg = Math.max(e.burnDmg, opts.burnDps || 8);
    }

    this.addFloatingText(
      e.x + (Math.random() - 0.5) * 0.3,
      e.y + (Math.random() - 0.5) * 0.3,
      e.z + e.height + 0.4,
      isCrit ? `${amount}!` : `${amount}`,
      isCrit ? '#f5d0fe' : '#ffffff',
      isCrit ? 16 : 13
    );
    this._burstParticles(e.x, e.y, e.z + 0.7, isCrit ? '#e879f9' : '#c084fc', 6);

    if (e.hp <= 0) this._onEnemyKilled(e);
  }

  _damageEnemiesInRadius(x, y, radius, dmgObj, opts = {}) {
    for (const e of this.enemies) {
      if (Math.hypot(e.x - x, e.y - y) <= radius + e.radius) {
        this._applyDamageToEnemy(e, dmgObj, { ...opts, srcX: x, srcY: y });
      }
    }
  }

  _onEnemyKilled(e) {
    const p = this.player;
    p.kills += 1;
    if (p.lifeOnKill > 0) p.hp = Math.min(p.maxHp, p.hp + p.lifeOnKill);
    this._burstParticles(e.x, e.y, e.z + 0.6, '#c084fc', e.isBoss ? 42 : 14);
    this._spawnPickup(e.x + 0.25, e.y - 0.15, e.groundZ, 'gold', e.gold);
    if (e.isBoss || Math.random() < 0.16) {
      this._spawnPickup(e.x - 0.2, e.y + 0.2, e.groundZ, 'hp', e.isBoss ? 60 : 25);
    }

    const phys = tuning.getTuning().physics;
    if (e.isBoss) {
      this._shake(14);
      this.toast('🏆 领主 Boss 已被大肥鱼击败！爆出多道高阶光柱神装与黄金宝箱！');
      const bCount = Math.max(0, Math.round(phys.bossDropCount));
      for (let i = 0; i < bCount; i++) {
        const ang = (Math.PI * 2 * i) / Math.max(1, bCount);
        const loot = i === 0
          ? generateRandomLoot({ minRarity: 'orange', luckBoost: 1.0, forceKind: 'equip', dangerLevel: this.dangerLevel })
          : i === bCount - 1 && bCount >= 2
            ? generateConsumable(Math.random() < 0.45 ? 'red' : 'orange')
            : generateRandomLoot({ minRarity: 'purple', luckBoost: 0.85, dangerLevel: this.dangerLevel });
        this._spawnLootDrop(e.x + Math.cos(ang) * 0.5, e.y + Math.sin(ang) * 0.5, e.groundZ, loot);
      }
      const spawned = this.world.spawnChestNear(e.x, e.y);
      if (spawned) this._emit({ type: 'worldMutation', mutation: spawned.mutation });
    } else {
      const dropChance = e.type === 'enderman' || e.type === 'blaze' ? phys.eliteDropChance : phys.mobDropChance;
      if (Math.random() < dropChance) {
        const loot = generateRandomLoot({
          dangerLevel: this.dangerLevel,
          luckBoost: Math.min(1.5, (this.dangerLevel - 1) * 0.12)
        });
        this._spawnLootDrop(e.x, e.y, e.groundZ, loot);
      }

      if (p.kills >= this.nextBossKills && !this.enemies.some((m) => m.isBoss)) {
        const diff = this.getDifficulty();
        this.nextBossKills += diff.bossEveryKills;
        const pt = this.world.findSpawnPointAround(p.x, p.y, 10, 15);
        this.enemies.push(createEnemy('boss', pt.x, pt.y, this.dangerLevel, this.world.getGroundZ(pt.x, pt.y), null, diff));
        this.toast('👹 警告：大体型像素领主 Boss 在附近苏醒了！');
        this._shake(11);
      }
    }
  }

  // ============ LOOT DROPS, LIGHT BEAMS, AUTO-PICKUP & EQUIPMENT ============

  _spawnStarterLoot() {
    const p = this.player;
    const starterSpecs = [
      { ang: 0.4, dist: 3.4, item: generateEquipment('green', 1, 'weapon') },
      { ang: 1.7, dist: 4.0, item: generateEquipment('blue', 1, 'boots') },
      { ang: 3.0, dist: 4.4, item: generateEquipment('purple', 1, 'armor') },
      { ang: 4.3, dist: 3.8, item: generateConsumable('blue', 'hp_potion') },
      { ang: 5.5, dist: 4.8, item: generateConsumable('purple', 'fury_elixir') }
    ];
    for (const s of starterSpecs) {
      let wx = p.x + Math.cos(s.ang) * s.dist;
      let wy = p.y + Math.sin(s.ang) * s.dist;
      if (!this.world.isStandableSpot(wx, wy, 0.4)) {
        const pt = this.world.findSpawnPointAround(p.x, p.y, 3.0, 6.5);
        wx = pt.x;
        wy = pt.y;
      }
      const gz = this.world.getGroundZ(wx, wy);
      this._spawnLootDrop(wx, wy, gz, s.item, true);
    }
  }

  _spawnLootDrop(x, y, groundZ, item, gentle = false) {
    if (!item) return;
    const phys = tuning.getTuning().physics;
    const cap = Math.max(8, Math.round(phys.maxLootDrops || 64));
    if (this.lootDrops.length >= cap) {
      this.lootDrops.shift();
    }
    const ang = Math.random() * Math.PI * 2;
    const spd = gentle ? 0.6 : 1.6 + Math.random() * 1.9;
    this.lootDrops.push({
      id: item.uid,
      x,
      y,
      groundZ,
      z: groundZ + 0.55,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      vz: gentle ? 2.2 : 4.2 + Math.random() * 2.2,
      life: Math.max(10, phys.lootLifeSec || 90),
      age: 0,
      phase: Math.random() * Math.PI * 2,
      item
    });
  }

  _updateLootDrops(dt) {
    const p = this.player;
    const phys = tuning.getTuning().physics;
    const magnetRange = this.gm.fullMagnet ? 55 : Math.max(1, phys.lootMagnetRange || 4.2);

    for (let i = this.lootDrops.length - 1; i >= 0; i--) {
      const d = this.lootDrops[i];
      d.life -= dt;
      d.age += dt;
      if (d.life <= 0) {
        this.lootDrops.splice(i, 1);
        continue;
      }

      const floorZ = d.groundZ + 0.14;
      if (d.z > floorZ || d.vz > 0) {
        d.z += d.vz * dt;
        d.vz -= 12.5 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.groundZ = this.world.getGroundZ(d.x, d.y);
        const curFloor = d.groundZ + 0.14;
        if (d.z <= curFloor) {
          d.z = curFloor;
          d.vz = 0;
          d.vx = 0;
          d.vy = 0;
        }
      }

      // Brief 0.35s pop-up grace so player sees the beam before magnetizing immediately on kill
      if (d.age < 0.35) continue;

      const dx = p.x - d.x;
      const dy = p.y - d.y;
      const dist = Math.hypot(dx, dy);

      if (dist < magnetRange) {
        const pull = (this.gm.fullMagnet ? 20 : 10.5) * dt;
        d.x += (dx / (dist || 1)) * pull;
        d.y += (dy / (dist || 1)) * pull;
        d.z += (p.z + 0.4 - d.z) * Math.min(1, dt * 8);
      }

      if (dist < 0.92) {
        this._collectLootDrop(d);
        this.lootDrops.splice(i, 1);
      }
    }
  }

  _collectLootDrop(drop) {
    const p = this.player;
    const item = drop.item;
    const isHigh = item.rarity === 'orange' || item.rarity === 'red' || item.rarity === 'platinum';

    this._sfx(isHigh ? 'levelUp' : 'pickup');
    this._burstParticles(p.x, p.y, p.z + 0.7, item.color, isHigh ? 24 : 12);

    let action = 'bag_equip';
    let salvageGold = 0;
    if (item.kind === 'equip' && !p.equipment[item.slot]) {
      p.equipment[item.slot] = item;
      this._bumpInvVersion();
      this.recalcPlayerStats();
      action = 'auto_equip';
    } else if (item.kind === 'item') {
      const existing = p.inventory.find((x) => x.kind === 'item' && x.stackKey === item.stackKey);
      if (existing) {
        existing.count = (existing.count || 1) + (item.count || 1);
        this._bumpInvVersion();
        action = 'bag_item';
      } else if (p.inventory.length < p.maxInventory) {
        p.inventory.push(item);
        this._bumpInvVersion();
        action = 'bag_item';
      } else {
        salvageGold = 30;
        p.gold += salvageGold;
        action = 'auto_salvage';
      }
    } else {
      if (p.inventory.length < p.maxInventory) {
        p.inventory.push(item);
        this._bumpInvVersion();
        action = 'bag_equip';
      } else {
        salvageGold = item.salvageGold || 15;
        p.gold += salvageGold;
        action = 'auto_salvage';
      }
    }

    this._emit({
      type: 'lootPickup',
      item: {
        name: item.name,
        rarity: item.rarity,
        rarityName: item.rarityName,
        rarityShort: item.rarityShort,
        color: item.color,
        beamColor: item.beamColor,
        kind: item.kind,
        slot: item.slot || null,
        slotName: item.slotName || null,
        icon: item.icon || '',
        power: item.power || null,
        setName: item.setName || null,
        activeSkill: item.activeSkill
          ? { id: item.activeSkill.id, name: item.activeSkill.name, cd: item.activeSkill.cd, tier: item.activeSkill.tier }
          : null,
        action,
        salvageGold
      }
    });
  }

  recalcPlayerStats() {
    const p = this.player;
    if (!p) return;
    const prevMaxHp = p.maxHp || 150;

    let bonusAtk = 0;
    let bonusHp = 0;
    let bonusMove = 0;
    let bonusAspd = 0;
    let bonusCrit = 0;
    let bonusCdr = 0;
    let bonusDr = 0;
    let bonusLife = 0;
    let bonusJumps = 0;
    let bonusFan = 0;
    let bonusPierce = 0;
    let gearPower = 0;
    const setCounts = {};
    const nextSkills = [];

    for (const slot of EQUIP_SLOTS) {
      const eq = p.equipment[slot.id];
      if (!eq || !eq.stats) continue;
      const st = eq.stats;
      gearPower += eq.power || 0;
      if (st.atk) bonusAtk += st.atk;
      if (st.maxHp) bonusHp += st.maxHp;
      if (st.moveSpeed) bonusMove += st.moveSpeed;
      if (st.attackSpeed) bonusAspd += st.attackSpeed;
      if (st.critChance) bonusCrit += st.critChance;
      if (st.cdr) bonusCdr += st.cdr;
      if (st.damageReduce) bonusDr += st.damageReduce;
      if (st.lifeOnKill) bonusLife += st.lifeOnKill;
      if (st.maxJumps) bonusJumps += st.maxJumps;
      if (st.fanCount) bonusFan += st.fanCount;
      if (st.lotusPierce) bonusPierce += st.lotusPierce;

      if (eq.setId && PLATINUM_SETS[eq.setId]) {
        setCounts[eq.setId] = (setCounts[eq.setId] || 0) + 1;
      }
      if (eq.activeSkill && eq.activeSkill.id) {
        nextSkills.push({
          ...eq.activeSkill,
          tier: eq.rarity,
          slot: eq.slot,
          sourceName: eq.name
        });
      }
    }

    const activeSets = [];
    let setAtkMult = 1;
    let gearCdrMult = 1;
    for (const [setId, count] of Object.entries(setCounts)) {
      const def = PLATINUM_SETS[setId];
      if (!def) continue;
      activeSets.push({
        id: def.id,
        name: def.name,
        count,
        maxCount: 6,
        bonus2: def.bonus2,
        bonus4: def.bonus4,
        bonus6: def.bonus6
      });
      if (count >= 2) {
        if (setId === 'set_astral_sovereign') {
          setAtkMult *= 1.18;
          gearCdrMult *= 0.88;
        } else if (setId === 'set_primordial_lotus') {
          bonusAspd += 0.25;
          bonusCrit += 0.15;
          bonusFan += 2;
        }
      }
      if (count >= 4 && def.skill4) {
        nextSkills.push({ ...def.skill4, sourceName: `${def.name} (4件套)` });
      }
      if (count >= 6 && def.skill6) {
        nextSkills.push({ ...def.skill6, sourceName: `${def.name} (6件套)` });
      }
    }

    p.maxHp = Math.max(50, Math.round(p.rawMaxHp + bonusHp));
    if (p.maxHp > prevMaxHp) {
      p.hp = Math.min(p.maxHp, p.hp + (p.maxHp - prevMaxHp));
    } else {
      p.hp = Math.min(p.maxHp, p.hp);
    }
    p.baseDamage = Math.max(1, Math.round((p.rawDamage + bonusAtk) * setAtkMult));
    p.moveSpeedMult = Number((p.rawMoveSpeedMult + bonusMove).toFixed(3));
    p.attackSpeedMult = Number((p.rawAttackSpeedMult + bonusAspd).toFixed(3));
    p.cdrMult = Number(Math.max(0.25, p.rawCdrMult * Math.max(0.35, 1 - bonusCdr)).toFixed(3));
    p.gearCdrMult = Number(gearCdrMult.toFixed(3));
    p.critChance = Number(Math.min(0.95, p.rawCritChance + bonusCrit).toFixed(3));
    p.lifeOnKill = Math.round(p.rawLifeOnKill + bonusLife);
    p.damageReduce = Number(Math.min(0.75, bonusDr).toFixed(3));
    p.maxJumps = Math.max(1, p.rawMaxJumps + bonusJumps);
    p.fanCount = Math.max(1, p.rawFanCount + bonusFan);
    p.lotusPierce = Math.max(1, p.rawLotusPierce + bonusPierce);
    p.gearPower = gearPower;
    p.activeSets = activeSets;
    p.activeGearSkills = nextSkills;

    const validSkillIds = new Set(nextSkills.map((s) => s.id));
    if (!p.gearSkillCooldowns) p.gearSkillCooldowns = {};
    for (const k of Object.keys(p.gearSkillCooldowns)) {
      if (!validSkillIds.has(k)) delete p.gearSkillCooldowns[k];
    }
    for (const sk of nextSkills) {
      if (p.gearSkillCooldowns[sk.id] === undefined) p.gearSkillCooldowns[sk.id] = 0;
    }
  }

  setAutoCastGearSkills(enabled) {
    if (!this.player) return;
    this.player.autoCastGearSkills = !!enabled;
    this.toast(this.player.autoCastGearSkills ? '⚡ 装备/套装主动技：已开启自动释放' : '⏸️ 装备/套装主动技：已切换为手动释放');
  }

  _pickNearestEnemies(maxCount = 5, maxRange = 14.5) {
    const p = this.player;
    const list = [];
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.hp <= 0) continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d <= maxRange) list.push({ e, d });
    }
    list.sort((a, b) => a.d - b.d);
    return list.slice(0, maxCount).map((x) => x.e);
  }

  _spawnGearSlash(ang, range, arc, flip = false) {
    const p = this.player;
    const stars = [];
    for (let i = 0; i < 6; i++) {
      stars.push({ u: 0.08 + (i / 5) * 0.84, r: 0.8 + (i % 2 === 0 ? 0.14 : -0.14), size: 2.5 });
    }
    this.slashes.push({
      x: p.x,
      y: p.y,
      z: p.z + 0.75,
      angle: ang,
      range,
      arc,
      flip,
      seed: Math.floor(Math.random() * 10),
      stars,
      life: 0.28,
      maxLife: 0.28
    });
  }

  _spawnGearMeteors(count, radius, dmgMult, color) {
    const p = this.player;
    const targets = this._pickNearestEnemies(count, 13);
    const dmg = this._calcDamage(dmgMult);
    for (let i = 0; i < count; i++) {
      let tx;
      let ty;
      if (targets.length > 0) {
        const t = targets[i % targets.length];
        tx = t.x + (Math.random() - 0.5) * 1.1;
        ty = t.y + (Math.random() - 0.5) * 1.1;
      } else {
        const ang = (Math.PI * 2 * i) / Math.max(1, count);
        tx = p.x + Math.cos(ang) * 4.5;
        ty = p.y + Math.sin(ang) * 4.5;
      }
      const gz = this.world.getGroundZ(tx, ty);
      this.meteors.push({
        x: tx,
        y: ty,
        groundZ: gz,
        z: gz + 9.0 + i * 1.1,
        vz: 16.5,
        delay: i * 0.1,
        radius,
        damage: dmg,
        color
      });
    }
  }

  castGearSkill(skillId, isAuto = false) {
    if (this.state !== 'playing' || !this.player) return false;
    const p = this.player;
    const sk = (p.activeGearSkills || []).find((s) => s.id === skillId);
    if (!sk) return false;

    const curCd = p.gearSkillCooldowns[skillId] || 0;
    if (!this.gm.noCooldown && curCd > 0) return false;

    const hasteFactor = p.hasteTimer > 0 ? 0.85 : 1;
    const finalCd = Math.max(1.2, sk.cd * p.cdrMult * (p.gearCdrMult || 1) * hasteFactor);
    p.gearSkillCooldowns[skillId] = this.gm.noCooldown ? 0 : finalCd;

    const aimAng = Math.atan2(p.aimY, p.aimX);
    const canSpawnProj = () => this.projectiles.length < 100;

    switch (skillId) {
      case 'red_crimson_lotus': {
        const dmg = this._calcDamage(1.85);
        this._sfx('lotusFan');
        this._shake(5);
        this._spawnGearSlash(aimAng, p.slashRange * 1.3, 2.5, false);
        for (let i = 0; i < 8 && canSpawnProj(); i++) {
          const a = aimAng + (Math.PI * 2 * i) / 8;
          this._spawnLotusProjectile(a, dmg, 14.5, 0.95, Math.max(2, p.lotusPierce), true);
        }
        this._damageEnemiesInRadius(p.x, p.y, 4.2, dmg, { knockback: 3.2, burnDuration: 2.5, burnDps: Math.round(dmg.amount * 0.25) });
        this.addFloatingText(p.x, p.y, p.z + 1.7, '赤霄莲刃斩!', '#f87171', 15);
        break;
      }
      case 'red_abyss_gaze': {
        const dmg = this._calcDamage(2.4);
        const targets = this._pickNearestEnemies(3, 13);
        this._sfx('lance');
        for (const t of targets) {
          this.lightnings.push({ x1: t.x, y1: t.y, z1: t.z + 6.5, x2: t.x, y2: t.y, z2: t.z + 0.6, life: 0.28, maxLife: 0.28 });
          this._applyDamageToEnemy(t, dmg, { stun: 1.2, knockback: 2.2 });
          this._triggerChainLightning(t, dmg, 2);
        }
        this.addFloatingText(p.x, p.y, p.z + 1.7, '绯红裁决!', '#f87171', 15);
        break;
      }
      case 'red_blood_aegis': {
        const dmg = this._calcDamage(1.7);
        const heal = Math.round(p.maxHp * 0.12);
        p.hp = Math.min(p.maxHp, p.hp + heal);
        p.invulnTimer = Math.max(p.invulnTimer, 1.5);
        this._sfx('nova');
        this._shake(6);
        this.shockwaves.push({ x: p.x, y: p.y, z: p.groundZ, radius: 0.4, maxRadius: 5.2, life: 0.36, maxLife: 0.36, color: '#ef4444' });
        this._damageEnemiesInRadius(p.x, p.y, 5.2, dmg, { knockback: 4.5, burnDuration: 3.0, burnDps: Math.round(dmg.amount * 0.3) });
        this.addFloatingText(p.x, p.y, p.z + 1.7, `红莲护环 +${heal}HP`, '#fb7185', 15);
        break;
      }
      case 'red_phantom_step': {
        const dmg = this._calcDamage(1.9);
        p.hasteTimer = Math.max(p.hasteTimer, 3.2);
        this._sfx('haste');
        for (let k = -1; k <= 1 && canSpawnProj(); k++) {
          const a = aimAng + k * 0.22;
          this.projectiles.push({
            fromPlayer: true, kind: 'wave', x: p.x, y: p.y, z: p.z + 0.78,
            vx: Math.cos(a) * 16.5, vy: Math.sin(a) * 16.5, radius: 0.55,
            damage: dmg, pierce: 5, hitIds: new Set(), life: 1.1, maxLife: 1.1, color: '#ef4444'
          });
        }
        this.addFloatingText(p.x, p.y, p.z + 1.7, '赤虹突袭!', '#f87171', 15);
        break;
      }
      case 'red_star_meteor': {
        this._sfx('meteor');
        this._spawnGearMeteors(3, 2.4, 2.2, '#ef4444');
        this.addFloatingText(p.x, p.y, p.z + 1.7, '猩红星陨!', '#f87171', 15);
        break;
      }
      case 'red_soul_reaper': {
        const dmg = this._calcDamage(2.0);
        this._sfx('nova');
        this.shockwaves.push({ x: p.x, y: p.y, z: p.groundZ, radius: 0.3, maxRadius: 5.8, life: 0.36, maxLife: 0.36, color: '#fb7185' });
        let hits = 0;
        for (const e of [...this.enemies]) {
          if (e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) <= 5.8 + e.radius) {
            this._applyDamageToEnemy(e, dmg, { knockback: 2.8, srcX: p.x, srcY: p.y });
            hits++;
          }
        }
        const heal = Math.min(Math.round(p.maxHp * 0.25), hits * 6);
        if (heal > 0) p.hp = Math.min(p.maxHp, p.hp + heal);
        this.addFloatingText(p.x, p.y, p.z + 1.7, heal > 0 ? `血印收割 +${heal}HP` : '血印收割!', '#fb7185', 15);
        break;
      }
      case 'plat_celestial_arc': {
        const dmg = this._calcDamage(2.6);
        this._sfx('lotusFan');
        this._shake(6);
        this._spawnGearSlash(aimAng, p.slashRange * 1.5, 2.9, false);
        this._spawnGearSlash(aimAng + Math.PI, p.slashRange * 1.4, 2.4, true);
        for (let i = 0; i < 10 && canSpawnProj(); i++) {
          const a = aimAng + (Math.PI * 2 * i) / 10;
          this.projectiles.push({
            fromPlayer: true, kind: 'lance', x: p.x, y: p.y, z: p.z + 0.8,
            vx: Math.cos(a) * 18.5, vy: Math.sin(a) * 18.5, radius: 0.48,
            damage: dmg, pierce: 4, chainCount: 1, hitIds: new Set(), life: 1.0, maxLife: 1.0, color: '#fef3c7'
          });
        }
        this.addFloatingText(p.x, p.y, p.z + 1.8, '穹光天罚斩!', '#fef08a', 16);
        break;
      }
      case 'plat_aurora_storm': {
        const dmg = this._calcDamage(3.0);
        const targets = this._pickNearestEnemies(5, 14);
        this._sfx('lance');
        this._shake(5);
        for (const t of targets) {
          this.lightnings.push({ x1: t.x, y1: t.y, z1: t.z + 7.2, x2: t.x, y2: t.y, z2: t.z + 0.6, life: 0.3, maxLife: 0.3 });
          this._applyDamageToEnemy(t, dmg, { stun: 1.5, knockback: 2.5 });
          this._triggerChainLightning(t, dmg, 3);
        }
        this.addFloatingText(p.x, p.y, p.z + 1.8, '圣辉极光雷暴!', '#fef08a', 16);
        break;
      }
      case 'plat_immortal_sanctuary': {
        const dmg = this._calcDamage(2.4);
        const heal = Math.round(p.maxHp * 0.2);
        p.hp = Math.min(p.maxHp, p.hp + heal);
        p.invulnTimer = Math.max(p.invulnTimer, 2.2);
        this._sfx('nova');
        this._shake(7);
        this.shockwaves.push({ x: p.x, y: p.y, z: p.groundZ, radius: 0.4, maxRadius: 6.4, life: 0.42, maxLife: 0.42, color: '#fef08a' });
        this._damageEnemiesInRadius(p.x, p.y, 6.4, dmg, { knockback: 5.5, stun: 1.2 });
        this.addFloatingText(p.x, p.y, p.z + 1.8, `白金圣域 +${heal}HP`, '#fef08a', 16);
        break;
      }
      case 'plat_chrono_surge': {
        const dmg = this._calcDamage(2.2);
        p.hasteTimer = Math.max(p.hasteTimer, 4.2);
        p.furyTimer = Math.max(p.furyTimer, 4.2);
        p.furyAtkMult = Math.max(p.furyAtkMult, 1.45);
        this._sfx('haste');
        for (let i = 0; i < 4 && canSpawnProj(); i++) {
          const a = aimAng + (Math.PI * 2 * i) / 4;
          this.projectiles.push({
            fromPlayer: true, kind: 'wave', x: p.x, y: p.y, z: p.z + 0.8,
            vx: Math.cos(a) * 17.5, vy: Math.sin(a) * 17.5, radius: 0.62,
            damage: dmg, pierce: 6, hitIds: new Set(), life: 1.15, maxLife: 1.15, color: '#fef3c7'
          });
        }
        this.addFloatingText(p.x, p.y, p.z + 1.8, '辉光时空疾驰!', '#fef08a', 16);
        break;
      }
      case 'plat_supernova_rain': {
        this._sfx('meteor');
        this._spawnGearMeteors(5, 2.8, 2.9, '#fef08a');
        this.addFloatingText(p.x, p.y, p.z + 1.8, '白金超新星陨!', '#fef08a', 16);
        break;
      }
      case 'plat_astral_beam': {
        const dmg = this._calcDamage(2.8);
        const heal = Math.round(p.maxHp * 0.1);
        p.hp = Math.min(p.maxHp, p.hp + heal);
        const targets = this._pickNearestEnemies(3, 14);
        this._sfx('lance');
        for (let i = 0; i < 3 && canSpawnProj(); i++) {
          const t = targets[i];
          const a = t ? Math.atan2(t.y - p.y, t.x - p.x) : aimAng + (i - 1) * 0.25;
          this.projectiles.push({
            fromPlayer: true, kind: 'lance', x: p.x, y: p.y, z: p.z + 0.85,
            vx: Math.cos(a) * 20, vy: Math.sin(a) * 20, radius: 0.55,
            damage: dmg, pierce: 6, chainCount: 3, hitIds: new Set(), life: 1.1, maxLife: 1.1, color: '#fffbeb'
          });
        }
        this.addFloatingText(p.x, p.y, p.z + 1.8, '苍穹星芒贯射!', '#fffbeb', 16);
        break;
      }
      case 'set_sovereign_judgment': {
        const dmg = this._calcDamage(3.6);
        const targets = this._pickNearestEnemies(6, 14.5);
        this._sfx('lance');
        this._shake(8);
        for (const t of targets) {
          this.lightnings.push({ x1: t.x, y1: t.y, z1: t.z + 8.0, x2: t.x, y2: t.y, z2: t.z + 0.5, life: 0.34, maxLife: 0.34 });
          this._applyDamageToEnemy(t, dmg, { stun: 1.5, knockback: 3.0 });
          this._triggerChainLightning(t, dmg, 2);
        }
        this._spawnGearMeteors(4, 3.0, 3.6, '#fef08a');
        this.addFloatingText(p.x, p.y, p.z + 2.0, '【4件套】星穹天罚矩阵!', '#fef08a', 17);
        break;
      }
      case 'set_sovereign_fleet': {
        const dmg = this._calcDamage(4.5);
        p.furyTimer = Math.max(p.furyTimer, 5.0);
        p.furyAtkMult = Math.max(p.furyAtkMult, 1.65);
        p.invulnTimer = Math.max(p.invulnTimer, 3.0);
        this._skillBattleship((p.skillLevels.battleship || 1) + 2);
        this.shockwaves.push({ x: p.x, y: p.y, z: p.groundZ, radius: 0.5, maxRadius: 8.0, life: 0.48, maxLife: 0.48, color: '#fffbeb' });
        this._damageEnemiesInRadius(p.x, p.y, 8.0, dmg, { knockback: 6.5, stun: 1.6 });
        this.addFloatingText(p.x, p.y, p.z + 2.1, '【6件套】白金皇权舰队!', '#fffbeb', 18);
        break;
      }
      case 'set_lotus_tempest': {
        const dmg = this._calcDamage(3.4);
        this._sfx('lotusFan');
        this._shake(7);
        this._spawnGearSlash(aimAng, p.slashRange * 1.65, 3.14, false);
        this._spawnGearSlash(aimAng + Math.PI, p.slashRange * 1.65, 3.14, true);
        for (let i = 0; i < 16 && canSpawnProj(); i++) {
          const a = aimAng + (Math.PI * 2 * i) / 16;
          this._spawnLotusProjectile(a, dmg, 15.5, 1.08, Math.max(4, p.lotusPierce + 2), true);
        }
        this.addFloatingText(p.x, p.y, p.z + 2.0, '【4件套】太初万莲风暴!', '#fef08a', 17);
        break;
      }
      case 'set_lotus_ascension': {
        const dmg = this._calcDamage(5.0);
        const heal = Math.round(p.maxHp * 0.4);
        p.hp = Math.min(p.maxHp, p.hp + heal);
        p.hasteTimer = Math.max(p.hasteTimer, 6.0);
        p.furyTimer = Math.max(p.furyTimer, 6.0);
        p.furyAtkMult = Math.max(p.furyAtkMult, 1.8);
        p.invulnTimer = Math.max(p.invulnTimer, 2.5);
        this._sfx('nova');
        this._shake(10);
        this.shockwaves.push({ x: p.x, y: p.y, z: p.groundZ, radius: 0.5, maxRadius: 8.5, life: 0.5, maxLife: 0.5, color: '#fffbeb' });
        this._damageEnemiesInRadius(p.x, p.y, 8.5, dmg, { knockback: 7.0, stun: 1.8 });
        for (let i = 0; i < 24 && canSpawnProj(); i++) {
          const a = aimAng + (Math.PI * 2 * i) / 24;
          this._spawnLotusProjectile(a, this._calcDamage(2.6), 16.2, 1.05, Math.max(4, p.lotusPierce + 2), true);
        }
        this.addFloatingText(p.x, p.y, p.z + 2.1, `【6件套】白金莲华登神 +${heal}HP!`, '#fffbeb', 18);
        break;
      }
      default:
        return false;
    }

    this._emit({ type: 'gearSkillPulse', skillId, isAuto });
    return true;
  }

  equipItem(uid) {
    const p = this.player;
    const idx = p.inventory.findIndex((x) => x.uid === uid && x.kind === 'equip');
    if (idx < 0) return;
    const item = p.inventory.splice(idx, 1)[0];
    const prev = p.equipment[item.slot];
    if (prev) p.inventory.splice(idx, 0, prev);
    p.equipment[item.slot] = item;
    this._bumpInvVersion();
    this.recalcPlayerStats();
    this._sfx('pickup');
    this.toast(`⚔️ 已穿戴 [${item.rarityShort}] ${item.icon}${item.name}`);
  }

  unequipSlot(slotId) {
    const p = this.player;
    const eq = p.equipment[slotId];
    if (!eq) return;
    if (p.inventory.length >= p.maxInventory) {
      this.toast('🎒 背包已满，请先分解部分装备！');
      return;
    }
    p.equipment[slotId] = null;
    p.inventory.push(eq);
    this._bumpInvVersion();
    this.recalcPlayerStats();
    this._sfx('pickup');
    this.toast(`📦 已卸下 ${eq.icon}${eq.name}`);
  }

  useItem(uid) {
    const p = this.player;
    const idx = p.inventory.findIndex((x) => x.uid === uid && x.kind === 'item');
    if (idx < 0) return;
    const item = p.inventory[idx];
    const eff = item.effect || {};

    if (item.itemType === 'hp_potion') {
      const healAmt = Math.round(p.maxHp * (eff.healPct || 0.35));
      p.hp = Math.min(p.maxHp, p.hp + healAmt);
      if (item.rarity === 'orange') p.invulnTimer = Math.max(p.invulnTimer, 1.5);
      if (item.rarity === 'red') p.invulnTimer = Math.max(p.invulnTimer, 2.5);
      if (item.rarity === 'platinum') p.invulnTimer = Math.max(p.invulnTimer, 4.0);
      this._sfx('pickup');
      this._burstParticles(p.x, p.y, p.z + 0.8, '#34d399', 22);
      this.addFloatingText(p.x, p.y, p.z + 1.6, `+${healAmt} HP`, '#34d399', 16);
      this.toast(`🧪 使用 ${item.name}，恢复 ${healAmt} 生命！`);
    } else if (item.itemType === 'fury_elixir') {
      const dur = eff.duration || 7;
      p.furyTimer = Math.max(p.furyTimer, dur);
      p.furyAtkMult = Math.max(p.furyAtkMult, eff.atkMult || 1.4);
      p.hasteTimer = Math.max(p.hasteTimer, dur);
      this._sfx('haste');
      this._burstParticles(p.x, p.y, p.z + 0.8, '#f97316', 26);
      this.addFloatingText(p.x, p.y, p.z + 1.7, `🔥 狂暴激发!`, '#fb923c', 16);
      this.toast(`🔥 使用 ${item.name}！${dur}秒攻击暴涨 + 极速加速！`);
    } else if (item.itemType === 'enchant_tome') {
      const atkGain = eff.atk || 4;
      const hpGain = eff.maxHp || 12;
      p.rawDamage += atkGain;
      p.rawMaxHp += hpGain;
      this.recalcPlayerStats();
      if (eff.heal) p.hp = Math.min(p.maxHp, p.hp + eff.heal);
      const skillKeys = Object.keys(p.skillLevels);
      let skillMsg = '';
      if (eff.allSkillUp) {
        for (const k of skillKeys) p.skillLevels[k] = (p.skillLevels[k] || 1) + eff.allSkillUp;
        skillMsg = ' · 全技能+1级';
      } else if (eff.skillUp && skillKeys.length > 0) {
        const pick = skillKeys[Math.floor(Math.random() * skillKeys.length)];
        p.skillLevels[pick] = (p.skillLevels[pick] || 1) + eff.skillUp;
        skillMsg = ' · 随机技能+1级';
      }
      if (eff.resetCd) {
        for (const k of Object.keys(p.skillCooldowns)) p.skillCooldowns[k] = 0;
        skillMsg += ' · 全冷却刷新';
      }
      this._sfx('levelUp');
      this._burstParticles(p.x, p.y, p.z + 0.8, '#c084fc', 24);
      this.addFloatingText(p.x, p.y, p.z + 1.7, `✨ 攻击+${atkGain} 生命+${hpGain}`, '#e879f9', 15);
      this.toast(`📜 阅读 ${item.name}！永久 攻击+${atkGain} · 生命+${hpGain}${skillMsg}`);
    } else if (item.itemType === 'star_beacon') {
      for (const k of Object.keys(p.skillCooldowns)) p.skillCooldowns[k] = 0;
      const ships = eff.ships || 1;
      const lv = (p.skillLevels.battleship || 1) + (item.rarity === 'purple' || item.rarity === 'orange' || item.rarity === 'red' || item.rarity === 'platinum' ? 1 : 0);
      for (let s = 0; s < ships; s++) this._skillBattleship(lv);
      this.toast(`🚀 激活 ${item.name}！全技能刷新 + 召唤 ${ships} 艘星舰！`);
    } else if (item.itemType === 'gem_pouch') {
      const gold = eff.gold || 50;
      p.gold += gold;
      this._sfx('pickup');
      this._burstParticles(p.x, p.y, p.z + 0.8, '#4ade80', 18);
      this.addFloatingText(p.x, p.y, p.z + 1.6, `+${gold} 💎`, '#4ade80', 16);
      this.toast(`💎 打开 ${item.name}，获得 ${gold} 绿宝石！`);
    }

    item.count = (item.count || 1) - 1;
    if (item.count <= 0) {
      p.inventory.splice(idx, 1);
    }
    this._bumpInvVersion();
  }

  salvageItem(uid) {
    const p = this.player;
    const idx = p.inventory.findIndex((x) => x.uid === uid && x.kind === 'equip');
    if (idx < 0) return;
    const item = p.inventory.splice(idx, 1)[0];
    this._bumpInvVersion();
    const gold = item.salvageGold || 15;
    p.gold += gold;
    this._sfx('pickup');
    this.toast(`♻️ 分解 ${item.name}，获得 ${gold} 💎`);
  }

  autoEquipBest() {
    const p = this.player;
    let changed = 0;
    for (const slot of EQUIP_SLOTS) {
      const cur = p.equipment[slot.id];
      let bestIdx = -1;
      let bestPower = cur ? (cur.power || 0) : -1;
      for (let i = 0; i < p.inventory.length; i++) {
        const it = p.inventory[i];
        if (it.kind === 'equip' && it.slot === slot.id && (it.power || 0) > bestPower) {
          bestPower = it.power || 0;
          bestIdx = i;
        }
      }
      if (bestIdx >= 0) {
        const chosen = p.inventory.splice(bestIdx, 1)[0];
        if (cur) p.inventory.push(cur);
        p.equipment[slot.id] = chosen;
        changed++;
      }
    }
    if (changed > 0) {
      this._bumpInvVersion();
      this.recalcPlayerStats();
      this._sfx('levelUp');
      this.toast(`⚡ 一键换装完成！已更新 ${changed} 件最强装备（总战力 ${p.gearPower}）`);
    } else {
      this.toast('⚡ 当前已穿戴背包中最强装备！');
    }
  }

  salvageLowRarity() {
    const p = this.player;
    let count = 0;
    let totalGold = 0;
    for (let i = p.inventory.length - 1; i >= 0; i--) {
      const it = p.inventory[i];
      if (it.kind === 'equip' && (it.rarity === 'green' || it.rarity === 'blue')) {
        totalGold += it.salvageGold || 15;
        count++;
        p.inventory.splice(i, 1);
      }
    }
    if (count > 0) {
      this._bumpInvVersion();
      p.gold += totalGold;
      this._sfx('pickup');
      this.toast(`♻️ 已分解 ${count} 件绿/蓝装，获得 ${totalGold} 💎`);
    } else {
      this.toast('♻️ 背包中没有可分解的绿/蓝装备');
    }
  }

  applyLiveTuning(prevPlayer) {
    const pt = tuning.getTuning().player;
    const p = this.player;
    if (!p) return;
    if (prevPlayer) {
      p.rawMaxHp = Math.max(50, p.rawMaxHp + (pt.maxHp - prevPlayer.maxHp));
      p.rawDamage = Math.max(1, p.rawDamage + (pt.baseDamage - prevPlayer.baseDamage));
      p.rawAttackSpeedMult = Math.max(0.2, p.rawAttackSpeedMult + (pt.attackSpeedMult - prevPlayer.attackSpeedMult));
      p.rawCritChance = Math.max(0, p.rawCritChance + (pt.critChance - prevPlayer.critChance));
      p.rawCdrMult = Math.max(0.25, p.rawCdrMult + (pt.cdrMult - prevPlayer.cdrMult));
      p.rawLifeOnKill = Math.max(0, p.rawLifeOnKill + (pt.lifeOnKill - prevPlayer.lifeOnKill));
      p.rawMaxJumps = Math.max(1, p.rawMaxJumps + (pt.maxJumps - prevPlayer.maxJumps));
      p.rawFanCount = Math.max(1, p.rawFanCount + (pt.fanCount - prevPlayer.fanCount));
      p.rawLotusPierce = Math.max(1, p.rawLotusPierce + (pt.lotusPierce - prevPlayer.lotusPierce));
    }
    p.baseSpeed = pt.baseSpeed;
    p.fanBaseCd = pt.fanBaseCd;
    p.lotusBlastRadius = pt.lotusBlastRadius;
    p.maxInventory = Math.max(10, Math.round(pt.maxInventory));
    this.recalcPlayerStats();
    this.toast('⚙️ 后台数值参数已实时热更新！');
  }

  _spawnPickup(x, y, groundZ, type, value) {
    this.pickups.push({
      x,
      y,
      groundZ,
      z: groundZ + 0.45,
      vz: 2.3 + Math.random() * 1.4,
      vx: (Math.random() - 0.5) * 2.2,
      vy: (Math.random() - 0.5) * 2.2,
      type,
      value,
      life: 32
    });
  }

  xpNeededForLevel(level) {
    return Math.round(80 * Math.pow(1.42, level - 1) + (level - 1) * 45);
  }

  gainXp(amount) {
    const p = this.player;
    p.xp += amount;
    if (p.xp >= p.xpToNext) {
      p.xp -= p.xpToNext;
      p.level += 1;
      p.xpToNext = this.xpNeededForLevel(p.level);
      p.rawMaxHp += 14;
      p.rawDamage += 3;
      this.recalcPlayerStats();
      p.hp = Math.min(p.maxHp, p.hp + 30);
      this._sfx('levelUp');
      this._burstParticles(p.x, p.y, p.z + 0.8, '#e879f9', 20);
      this.toast(`⬆️ 升级至 Lv.${p.level}！（生命+14 · 攻击+3）`);
    }
  }

  _getMoveInputWorld() {
    let sx = 0;
    let sy = 0;
    if (this.input.up) sy -= 1;
    if (this.input.down) sy += 1;
    if (this.input.left) sx -= 1;
    if (this.input.right) sx += 1;
    if (sx === 0 && sy === 0) return { x: 0, y: 0, sx: 0 };

    const wx = sx + sy;
    const wy = sy - sx;
    const len = Math.hypot(wx, wy) || 1;
    return { x: wx / len, y: wy / len, sx };
  }

  step(rawDt) {
    if (this.state !== 'playing') return;

    const dt = Math.min(0.05, rawDt) * this.gm.timeScale;
    this.time += dt;

    const p = this.player;

    const phys = tuning.getTuning().physics;
    const distOrigin = Math.hypot(p.x, p.y);
    this.dangerLevel = Math.max(
      1,
      1 + Math.floor(this.time / Math.max(5, phys.dangerTimeStep) + distOrigin / Math.max(5, phys.dangerDistStep) + (p.level - 1) * 0.4)
    );

    for (const k of Object.keys(p.skillCooldowns)) {
      if (p.skillCooldowns[k] > 0) p.skillCooldowns[k] = Math.max(0, p.skillCooldowns[k] - dt);
    }
    if (p.gearSkillCooldowns) {
      for (const k of Object.keys(p.gearSkillCooldowns)) {
        if (p.gearSkillCooldowns[k] > 0) p.gearSkillCooldowns[k] = Math.max(0, p.gearSkillCooldowns[k] - dt);
      }
    }
    if (this._autoCastGap > 0) this._autoCastGap = Math.max(0, this._autoCastGap - dt);
    if (p.autoCastGearSkills !== false && this._autoCastGap <= 0 && p.activeGearSkills && p.activeGearSkills.length > 0 && this.enemies.length > 0) {
      let hasNearEnemy = false;
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) <= 13.5) {
          hasNearEnemy = true;
          break;
        }
      }
      if (hasNearEnemy) {
        const prio = { set6: 4, set4: 3, platinum: 2, red: 1 };
        let bestSk = null;
        let bestP = -1;
        for (let i = 0; i < p.activeGearSkills.length; i++) {
          const sk = p.activeGearSkills[i];
          const cd = (p.gearSkillCooldowns && p.gearSkillCooldowns[sk.id]) || 0;
          if (cd > 0 && !this.gm.noCooldown) continue;
          const pr = prio[sk.tier] || 0;
          if (pr > bestP) {
            bestP = pr;
            bestSk = sk;
          }
        }
        if (bestSk && this.castGearSkill(bestSk.id, true)) {
          this._autoCastGap = 0.24;
        }
      }
    }
    if (p.hasteTimer > 0) {
      p.hasteTimer = Math.max(0, p.hasteTimer - dt);
      if (Math.random() < dt * 16) {
        this.afterimages.push({
          x: p.x,
          y: p.y,
          z: p.z,
          facingLeft: p.facingLeft,
          life: 0.22,
          maxLife: 0.22,
          color: 'rgba(56, 232, 255, 0.55)'
        });
      }
    }
    if (p.furyTimer > 0) {
      p.furyTimer = Math.max(0, p.furyTimer - dt);
      if (p.furyTimer <= 0) p.furyAtkMult = 1;
    }
    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - dt);
    if (p.attackTimer > 0) p.attackTimer = Math.max(0, p.attackTimer - dt);
    if (p.fanTimer > 0) p.fanTimer = Math.max(0, p.fanTimer - dt);

    if (p.jumpBuffer > 0) {
      p.jumpBuffer = Math.max(0, p.jumpBuffer - dt);
      this._triggerPlayerJump();
    }

    const move = this._getMoveInputWorld();
    const hasteSpeed = p.hasteTimer > 0 ? 1.65 : 1;
    const speed = p.baseSpeed * p.moveSpeedMult * hasteSpeed * this.gm.speedMult;
    p.moving = Math.hypot(move.x, move.y) > 0.01;
    if (p.moving) {
      p.x += move.x * speed * dt;
      p.y += move.y * speed * dt;
      p.lastMoveX = move.x;
      p.lastMoveY = move.y;
      if (move.sx < 0) p.facingLeft = true;
      else if (move.sx > 0) p.facingLeft = false;
      this.world.resolveCollision3D(p);
    }

    this._stepVerticalPhysics(p, dt, true);

    // Auto-open adjacent chests
    const pxTile = Math.floor(p.x);
    const pyTile = Math.floor(p.y);
    for (let ox = -1; ox <= 1; ox++) {
      for (let oy = -1; oy <= 1; oy++) {
        const tile = this.world.getTile(pxTile + ox, pyTile + oy);
        if (tile.prop && tile.prop.type === 'chest') {
          if (Math.hypot(pxTile + ox + 0.5 - p.x, pyTile + oy + 0.5 - p.y) < 1.38) {
            const mut = this.world.openChestAt(pxTile + ox, pyTile + oy);
            if (mut) {
              this._emit({ type: 'worldMutation', mutation: mut });
              this._onChestOpened(pxTile + ox + 0.5, pyTile + oy + 0.5, tile.h);
            }
          }
        }
      }
    }

    // Aiming
    if (this.input.aimActive) {
      const len = Math.hypot(this.input.aimX, this.input.aimY);
      if (len > 0.01) {
        p.aimX = this.input.aimX / len;
        p.aimY = this.input.aimY / len;
      }
      if (!p.moving && this.input.facingLeftHint !== null) {
        p.facingLeft = !!this.input.facingLeftHint;
      }
    } else if (this.enemies.length > 0) {
      let nearest = this.enemies[0];
      let bestD = Infinity;
      for (const e of this.enemies) {
        const d = Math.hypot(e.x - p.x, e.y - p.y);
        if (d < bestD) {
          bestD = d;
          nearest = e;
        }
      }
      const adx = nearest.x - p.x;
      const ady = nearest.y - p.y;
      const alen = Math.hypot(adx, ady) || 1;
      p.aimX = adx / alen;
      p.aimY = ady / alen;
    }

    if (this.input.leftDown && p.attackTimer <= 0) {
      this.performLotusSingleShot();
    }
    if (this.input.rightDown && (this.gm.noCooldown || p.fanTimer <= 0)) {
      this.performLotusFanAttack();
    }

    const diff = this.getDifficulty();
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.enemies.length < diff.maxEnemies) {
      this._spawnSurroundWave(diff.packSize);
      this.spawnTimer = diff.spawnInterval;
    }

    this._updateEnemies(dt);
    this._updateProjectiles(dt);
    this._updateMeteors(dt);
    this._updateBattleships(dt);
    this._updateHazards(dt);
    this._updatePickups(dt);
    this._updateLootDrops(dt);
    this._updateEffects(dt);
  }

  _tryMobJump(e, moveX, moveY) {
    if (!e.onGround || e.jumpCd > 0) return;
    const aheadX = e.x + moveX * 0.78;
    const aheadY = e.y + moveY * 0.78;
    const aheadTile = this.world.getTile(Math.floor(aheadX), Math.floor(aheadY));
    const aheadTop = this.world.getTileTopZ(Math.floor(aheadX), Math.floor(aheadY));

    const needClimb = !aheadTile.liquid && aheadTop > e.z + 0.32 && aheadTop <= e.z + 2.45;
    const needHopWater = aheadTile.liquid;
    const playerHigher = this.player.z > e.z + 0.65 && Math.hypot(this.player.x - e.x, this.player.y - e.y) < 4.5;

    if (needClimb || needHopWater || playerHigher) {
      e.vz = tuning.getTuning().physics.mobJumpVz;
      e.onGround = false;
      e.jumpCd = 0.65;
      this._burstParticles(e.x, e.y, e.z + 0.1, '#cbd5e1', 5);
    }
  }

  _updateEnemies(dt) {
    const p = this.player;

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.hp <= 0) {
        this.enemies.splice(i, 1);
        continue;
      }

      const distPlayer = Math.hypot(p.x - e.x, p.y - e.y);
      if (!e.isBoss && distPlayer > 32) {
        this.enemies.splice(i, 1);
        continue;
      }

      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (e.jumpCd > 0) e.jumpCd = Math.max(0, e.jumpCd - dt);

      if (e.burnTimer > 0) {
        e.burnTimer -= dt;
        e.burnTick -= dt;
        if (e.burnTick <= 0) {
          e.burnTick = 0.5;
          this._applyDamageToEnemy(e, e.burnDmg);
          if (e.hp <= 0) {
            this.enemies.splice(i, 1);
            continue;
          }
        }
      }

      if (Math.hypot(e.vx, e.vy) > 0.05) {
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.vx *= Math.pow(0.05, dt);
        e.vy *= Math.pow(0.05, dt);
        this.world.resolveCollision3D(e);
      }

      this._stepVerticalPhysics(e, dt, false);

      if (this.gm.freezeEnemies) continue;
      if (e.stunTimer > 0) {
        e.stunTimer = Math.max(0, e.stunTimer - dt);
        continue;
      }

      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const dist = distPlayer || 0.001;
      const nx = dx / dist;
      const ny = dy / dist;

      const scrDx = nx - ny;
      if (Math.abs(scrDx) > 0.1) e.facingLeft = scrDx < 0;

      let wantMoveX = 0;
      let wantMoveY = 0;

      if (e.type === 'zombie') {
        wantMoveX = nx;
        wantMoveY = ny;
      } else if (e.type === 'creeper') {
        if (e.aiState === 'fuse') {
          e.fuseTimer -= dt;
          if (dist > 3.2) {
            e.aiState = 'chase';
          } else if (e.fuseTimer <= 0) {
            this._sfx('nova');
            this._shake(10);
            this.shockwaves.push({
              x: e.x,
              y: e.y,
              z: e.groundZ,
              radius: 0.3,
              maxRadius: 2.5,
              life: 0.32,
              maxLife: 0.32,
              color: '#f43f5e'
            });
            this._burstParticles(e.x, e.y, e.z + 0.5, '#fb7185', 24);
            if (dist < 2.45) this._damagePlayer(e.damage);
            this.enemies.splice(i, 1);
            continue;
          }
        } else {
          wantMoveX = nx;
          wantMoveY = ny;
          if (dist < 1.85 && Math.abs(e.z - p.z) < 1.2) {
            e.aiState = 'fuse';
            e.fuseTimer = 0.85;
            this.addFloatingText(e.x, e.y, e.z + 1.8, '⚠️ 蓄力爆破!', '#fda4af', 13);
          }
        }
      } else if (e.type === 'skeleton') {
        if (e.aiState === 'windup') {
          e.aiTimer -= dt;
          if (e.aiTimer <= 0) {
            const adx = e.tx - e.x;
            const ady = e.ty - e.y;
            const alen = Math.hypot(adx, ady) || 1;
            this.projectiles.push({
              fromPlayer: false,
              kind: 'arrow',
              x: e.x,
              y: e.y,
              z: e.z + 0.75,
              vx: (adx / alen) * 9.8,
              vy: (ady / alen) * 9.8,
              radius: 0.24,
              damage: e.damage,
              life: 2.2,
              color: '#fb7185'
            });
            e.aiState = 'chase';
            e.aiTimer = 1.65;
          }
        } else {
          if (dist > 6.8) {
            wantMoveX = nx;
            wantMoveY = ny;
          } else if (dist < 3.6) {
            wantMoveX = -nx * 0.8;
            wantMoveY = -ny * 0.8;
          }
          e.aiTimer -= dt;
          if (e.aiTimer <= 0 && dist < 10.5) {
            e.aiState = 'windup';
            e.aiTimer = 0.55;
            e.tx = p.x;
            e.ty = p.y;
          }
        }
      } else if (e.type === 'enderman') {
        wantMoveX = nx;
        wantMoveY = ny;
        e.aiTimer -= dt;
        if (e.aiTimer <= 0 && dist > 4.2 && dist < 12) {
          e.aiTimer = 3.2;
          const ang = Math.random() * Math.PI * 2;
          const tx = p.x + Math.cos(ang) * 2.8;
          const ty = p.y + Math.sin(ang) * 2.8;
          if (this.world.isStandableSpot(tx, ty, e.radius)) {
            this._burstParticles(e.x, e.y, e.z + 0.8, '#d946ef', 12);
            e.x = tx;
            e.y = ty;
            e.z = this.world.getGroundZ(tx, ty);
            this._burstParticles(e.x, e.y, e.z + 0.8, '#d946ef', 12);
          }
        }
      } else if (e.type === 'blaze') {
        if (dist > 6.5) {
          wantMoveX = nx;
          wantMoveY = ny;
        }
        e.aiTimer -= dt;
        if (e.aiTimer <= 0 && dist < 11) {
          e.aiTimer = 2.1;
          for (let k = -1; k <= 1; k++) {
            const a = Math.atan2(dy, dx) + k * 0.22;
            this.projectiles.push({
              fromPlayer: false,
              kind: 'orb',
              x: e.x,
              y: e.y,
              z: e.z + 0.9,
              vx: Math.cos(a) * 7.8,
              vy: Math.sin(a) * 7.8,
              radius: 0.28,
              damage: e.damage,
              life: 2.1,
              color: '#fb923c'
            });
          }
        }
      } else if (e.isBoss) {
        if (e.aiState === 'windup') {
          e.aiTimer -= dt;
          if (e.aiTimer <= 0) {
            e.aiState = 'dash';
            e.aiTimer = 0.42;
            const cdx = e.tx - e.x;
            const cdy = e.ty - e.y;
            const clen = Math.hypot(cdx, cdy) || 1;
            e.dashVx = (cdx / clen) * 12.2;
            e.dashVy = (cdy / clen) * 12.2;
            if (e.onGround) {
              e.vz = 7.2;
              e.onGround = false;
            }
          }
        } else if (e.aiState === 'dash') {
          e.x += e.dashVx * dt;
          e.y += e.dashVy * dt;
          e.aiTimer -= dt;
          if (e.aiTimer <= 0) {
            e.aiState = 'chase';
            e.aiTimer = 1.9;
            for (let k = 0; k < 12; k++) {
              const a = (Math.PI * 2 * k) / 12;
              this.projectiles.push({
                fromPlayer: false,
                kind: 'orb',
                x: e.x,
                y: e.y,
                z: e.z + 0.85,
                vx: Math.cos(a) * 7.4,
                vy: Math.sin(a) * 7.4,
                radius: 0.3,
                damage: Math.round(e.damage * 0.8),
                life: 2.3,
                color: '#d946ef'
              });
            }
          }
        } else {
          wantMoveX = nx;
          wantMoveY = ny;
          e.aiTimer -= dt;
          if (e.aiTimer <= 0) {
            if (Math.random() < 0.55) {
              e.aiState = 'windup';
              e.aiTimer = 0.72;
              e.tx = p.x + nx * 1.6;
              e.ty = p.y + ny * 1.6;
            } else {
              e.aiTimer = 2.2;
              for (let k = 0; k < 3; k++) {
                const hx = p.x + (Math.random() - 0.5) * 3.8;
                const hy = p.y + (Math.random() - 0.5) * 3.8;
                this.hazards.push({
                  x: hx,
                  y: hy,
                  z: this.world.getGroundZ(hx, hy),
                  radius: 1.75,
                  timer: 1.1,
                  maxTimer: 1.1,
                  damage: e.damage
                });
              }
            }
          }
        }
      }

      if (Math.hypot(wantMoveX, wantMoveY) > 0.01) {
        this._tryMobJump(e, wantMoveX, wantMoveY);
        e.x += wantMoveX * e.speed * dt;
        e.y += wantMoveY * e.speed * dt;
      }

      this.world.resolveCollision3D(e);

      if (e.type !== 'creeper' && Math.hypot(p.x - e.x, p.y - e.y) < p.radius + e.radius && Math.abs(p.z - e.z) < 1.1) {
        this._damagePlayer(e.damage);
      }
    }

    // O(N) spatial-hash enemy separation (stays fast even with 200+ enemies)
    const count = this.enemies.length;
    if (count > 1) {
      const invCell = 1 / 1.5;
      const grid = new Map();
      for (let i = 0; i < count; i++) {
        const e = this.enemies[i];
        const cx = Math.floor(e.x * invCell);
        const cy = Math.floor(e.y * invCell);
        const key = (cx << 16) ^ (cy & 0xffff);
        let bucket = grid.get(key);
        if (!bucket) {
          bucket = [];
          grid.set(key, bucket);
        }
        bucket.push(i);
      }

      for (let i = 0; i < count; i++) {
        const e = this.enemies[i];
        const cx = Math.floor(e.x * invCell);
        const cy = Math.floor(e.y * invCell);
        for (let ox = -1; ox <= 1; ox++) {
          for (let oy = -1; oy <= 1; oy++) {
            const bucket = grid.get(((cx + ox) << 16) ^ ((cy + oy) & 0xffff));
            if (!bucket) continue;
            for (let b = 0; b < bucket.length; b++) {
              const j = bucket[b];
              if (j <= i) continue;
              const o = this.enemies[j];
              const minSep = e.radius + o.radius;
              const sdx = e.x - o.x;
              if (sdx > minSep || sdx < -minSep) continue;
              const sdy = e.y - o.y;
              if (sdy > minSep || sdy < -minSep) continue;
              if (Math.abs(e.z - o.z) > 1.0) continue;
              const sd = Math.hypot(sdx, sdy);
              if (sd > 0.001 && sd < minSep) {
                const push = (minSep - sd) * 0.36;
                const px = (sdx / sd) * push;
                const py = (sdy / sd) * push;
                e.x += px;
                e.y += py;
                o.x -= px;
                o.y -= py;
              }
            }
          }
        }
      }
    }
  }

  _damagePlayer(amount) {
    const p = this.player;
    if (this.gm.godMode || p.invulnTimer > 0) return;
    const reduced = Math.max(1, Math.round(amount * (1 - Math.min(0.65, p.damageReduce || 0))));
    p.hp = Math.max(0, p.hp - reduced);
    p.invulnTimer = tuning.getTuning().player.invulnDuration;
    p.hitFlash = 0.2;
    this._shake(8);
    this._sfx('playerHit');
    this.addFloatingText(p.x, p.y, p.z + 1.6, `-${reduced}`, '#f43f5e', 15);
    if (p.hp <= 0 && !this._runRecorded) {
      this._runRecorded = true;
      this.state = 'gameover';
      const diff = this.getDifficulty();
      const planetInfo = BIOMES[this.planetId] || { name: '❄️ 冰雪星球' };
      const score = Math.round(p.kills * 25 + p.level * 120 + p.gold * 2 + this.time * 5);
      const summary = {
        playerName: this.playerName,
        planetId: this.planetId,
        planetName: planetInfo.name,
        difficultyId: diff.id,
        difficultyName: diff.name,
        level: p.level,
        kills: p.kills,
        gold: p.gold,
        survivalSec: Math.round(this.time),
        dangerLevel: this.dangerLevel,
        score
      };
      if (this.onGameOver) this.onGameOver(summary);
      this._emit({ type: 'gameover', summary });
    }
  }

  _updateProjectiles(dt) {
    const p = this.player;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.life -= dt;

      const tile = this.world.getTile(Math.floor(pr.x), Math.floor(pr.y));
      const hitTallObstacle = tile.prop && tile.prop.tallObstacle;
      const targetZ = (tile.liquid ? 1.0 : tile.h) + 0.78;
      pr.z += (targetZ - pr.z) * Math.min(1, dt * 14);

      if (pr.life <= 0 || hitTallObstacle) {
        this._burstParticles(pr.x, pr.y, pr.z, pr.color, 5);
        this.projectiles.splice(i, 1);
        continue;
      }

      if (pr.fromPlayer && pr.kind === 'lotus') {
        const tx = Math.floor(pr.x);
        const ty = Math.floor(pr.y);
        const tTile = this.world.getTile(tx, ty);
        if (tTile.prop && (tTile.prop.type === 'chest' || tTile.prop.destructible)) {
          this._interactPropsInRadius(pr.x, pr.y, 0.75, typeof pr.damage === 'object' ? pr.damage.amount : pr.damage);
        }
      }

      if (pr.fromPlayer) {
        for (const e of this.enemies) {
          if (pr.hitIds && pr.hitIds.has(e.id)) continue;
          if (Math.hypot(pr.x - e.x, pr.y - e.y) <= pr.radius + e.radius && Math.abs(pr.z - (e.z + 0.6)) < 1.8) {
            if (pr.hitIds) pr.hitIds.add(e.id);
            this._applyDamageToEnemy(e, pr.damage, {
              knockback: pr.kind === 'lance' ? 3.5 : 2.1,
              stun: pr.kind === 'lance' ? 0.55 : 0,
              srcX: pr.x - pr.vx * 0.1,
              srcY: pr.y - pr.vy * 0.1
            });
            if (pr.kind === 'lotus' && pr.blastRadius > 0.8) {
              this._burstParticles(pr.x, pr.y, pr.z, '#fde047', 6);
              this._burstParticles(pr.x, pr.y, pr.z, '#c084fc', 5);
              const splashAmt = Math.max(1, Math.round((typeof pr.damage === 'object' ? pr.damage.amount : pr.damage) * 0.45));
              for (const other of this.enemies) {
                if (other.id === e.id || other.hp <= 0) continue;
                if (Math.hypot(other.x - pr.x, other.y - pr.y) <= pr.blastRadius + other.radius) {
                  this._applyDamageToEnemy(other, splashAmt, { knockback: 1.2, srcX: pr.x, srcY: pr.y });
                }
              }
            }
            if (pr.kind === 'lance' && pr.chainCount > 0) {
              this._triggerChainLightning(e, pr.damage, pr.chainCount);
              pr.chainCount = 0;
            }
            pr.pierce = (pr.pierce || 1) - 1;
            if (pr.pierce <= 0) {
              this.projectiles.splice(i, 1);
              break;
            }
          }
        }
      } else {
        if (Math.hypot(pr.x - p.x, pr.y - p.y) <= pr.radius + p.radius && Math.abs(pr.z - (p.z + 0.6)) < 1.3) {
          this._damagePlayer(pr.damage);
          this.projectiles.splice(i, 1);
        }
      }
    }
  }

  _triggerChainLightning(originEnemy, baseDmg, jumps) {
    const hit = new Set([originEnemy.id]);
    let curr = originEnemy;
    const chainDmg = Math.round((typeof baseDmg === 'number' ? baseDmg : baseDmg.amount) * 0.62);
    for (let j = 0; j < jumps; j++) {
      let next = null;
      let bestDist = 5.2;
      for (const e of this.enemies) {
        if (hit.has(e.id) || e.hp <= 0) continue;
        const d = Math.hypot(e.x - curr.x, e.y - curr.y);
        if (d < bestDist) {
          bestDist = d;
          next = e;
        }
      }
      if (!next) break;
      hit.add(next.id);
      this.lightnings.push({
        x1: curr.x,
        y1: curr.y,
        z1: curr.z + 0.8,
        x2: next.x,
        y2: next.y,
        z2: next.z + 0.8,
        life: 0.22,
        maxLife: 0.22
      });
      this._applyDamageToEnemy(next, chainDmg, { stun: 0.4 });
      curr = next;
    }
  }

  _updateMeteors(dt) {
    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i];
      if (m.delay > 0) {
        m.delay -= dt;
        continue;
      }
      m.z -= m.vz * dt;
      if (Math.random() < 0.65) {
        this._burstParticles(m.x + (Math.random() - 0.5) * 0.3, m.y + (Math.random() - 0.5) * 0.3, m.z, '#c084fc', 1);
      }
      if (m.z <= m.groundZ) {
        this._sfx('meteor');
        this._shake(11);
        this.shockwaves.push({
          x: m.x,
          y: m.y,
          z: m.groundZ,
          radius: 0.3,
          maxRadius: m.radius,
          life: 0.4,
          maxLife: 0.4,
          color: '#f43f5e'
        });
        this._burstParticles(m.x, m.y, m.groundZ + 0.5, '#f43f5e', 28);
        this._burstParticles(m.x, m.y, m.groundZ + 0.8, '#fde047', 16);
        this._damageEnemiesInRadius(m.x, m.y, m.radius, m.damage, {
          knockback: 5.8,
          burnDuration: 3.5,
          burnDps: 14
        });
        this._interactPropsInRadius(m.x, m.y, m.radius, m.damage.amount);
        this.meteors.splice(i, 1);
      }
    }
  }

  _updateHazards(dt) {
    const p = this.player;
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      h.timer -= dt;
      if (h.timer <= 0) {
        this.shockwaves.push({
          x: h.x,
          y: h.y,
          z: h.z,
          radius: 0.2,
          maxRadius: h.radius,
          life: 0.25,
          maxLife: 0.25,
          color: '#d946ef'
        });
        this._burstParticles(h.x, h.y, h.z + 0.3, '#d946ef', 14);
        if (Math.hypot(p.x - h.x, p.y - h.y) <= h.radius && Math.abs(p.z - h.z) < 1.5) {
          this._damagePlayer(h.damage);
        }
        this.hazards.splice(i, 1);
      }
    }
  }

  _updatePickups(dt) {
    const p = this.player;
    const magnetRange = this.gm.fullMagnet ? 50 : Math.max(1, tuning.getTuning().physics.pickupMagnetRange || 3.6);
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.life -= dt;
      if (pk.life <= 0) {
        this.pickups.splice(i, 1);
        continue;
      }
      const floorZ = pk.groundZ + 0.15;
      if (pk.z > floorZ || pk.vz > 0) {
        pk.z += pk.vz * dt;
        pk.vz -= 9.5 * dt;
        pk.x += pk.vx * dt;
        pk.y += pk.vy * dt;
        if (pk.z <= floorZ) {
          pk.z = floorZ;
          pk.vz = 0;
          pk.vx = 0;
          pk.vy = 0;
        }
      }
      const dx = p.x - pk.x;
      const dy = p.y - pk.y;
      const dist = Math.hypot(dx, dy);
      if (dist < magnetRange) {
        const pull = (this.gm.fullMagnet ? 18 : 9.4) * dt;
        pk.x += (dx / (dist || 1)) * pull;
        pk.y += (dy / (dist || 1)) * pull;
      }
      if (dist < 0.75) {
        this._sfx('pickup');
        if (pk.type === 'gold') {
          p.gold += pk.value;
          this.addFloatingText(p.x, p.y, p.z + 1.5, `+${pk.value} 💎`, '#4ade80', 13);
        } else if (pk.type === 'hp') {
          p.hp = Math.min(p.maxHp, p.hp + pk.value);
          this.addFloatingText(p.x, p.y, p.z + 1.5, `+${pk.value} HP`, '#34d399', 13);
        }
        this.pickups.splice(i, 1);
      }
    }
  }

  _updateEffects(dt) {
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      const t = 1 - Math.max(0, sw.life / sw.maxLife);
      sw.radius = sw.maxRadius * (0.2 + 0.8 * t);
      if (sw.life <= 0) this.shockwaves.splice(i, 1);
    }
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      this.slashes[i].life -= dt;
      if (this.slashes[i].life <= 0) this.slashes.splice(i, 1);
    }
    for (let i = this.lightnings.length - 1; i >= 0; i--) {
      this.lightnings[i].life -= dt;
      if (this.lightnings[i].life <= 0) this.lightnings.splice(i, 1);
    }
    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      this.afterimages[i].life -= dt;
      if (this.afterimages[i].life <= 0) this.afterimages.splice(i, 1);
    }
  }

  gmAction(action) {
    const p = this.player;
    switch (action) {
      case 'heal':
        p.hp = p.maxHp;
        this._burstParticles(p.x, p.y, p.z + 0.8, '#34d399', 22);
        this.toast('❤️ 大肥鱼生命值已回满');
        break;
      case 'levelup':
        this.gainXp(p.xpToNext);
        break;
      case 'resetcd':
        for (const k of Object.keys(p.skillCooldowns)) p.skillCooldowns[k] = 0;
        if (p.gearSkillCooldowns) {
          for (const k of Object.keys(p.gearSkillCooldowns)) p.gearSkillCooldowns[k] = 0;
        }
        this.toast('⏱️ 所有技能与装备冷却已刷新');
        break;
      case 'maxskills':
        for (const k of Object.keys(p.skillLevels)) p.skillLevels[k] = 5;
        this.toast('✨ 全技能已提升至 Lv.5！');
        break;
      case 'gold':
        p.gold += 1000;
        this.toast('💎 已添加 1000 绿宝石');
        break;
      case 'spawn-pack':
        this._spawnSurroundWave(16);
        this.toast('🎭 已从四面八方召唤 16 只像素怪！');
        break;
      case 'spawn-creeper':
        this._gmSpawn('creeper', 3);
        break;
      case 'spawn-skeleton':
        this._gmSpawn('skeleton', 3);
        break;
      case 'spawn-enderman':
        this._gmSpawn('enderman', 2);
        break;
      case 'spawn-blaze':
        this._gmSpawn('blaze', 2);
        break;
      case 'spawn-boss':
        this._gmSpawn('boss', 1);
        this.toast('👹 GM 召唤了大体型像素 Boss！');
        break;
      case 'summon-ship':
        p.skillCooldowns.battleship = 0;
        this._skillBattleship(p.skillLevels.battleship || 1);
        break;
      case 'spawn-chest': {
        const res = this.world.spawnChestNear(p.x, p.y);
        if (res) {
          this._emit({ type: 'worldMutation', mutation: res.mutation });
          this._burstParticles(res.x, res.y, p.z + 1, '#facc15', 20);
          this.toast('📦 已在附近生成黄金宝箱！');
        }
        break;
      }
      case 'spawn-loot': {
        const tiers = ['green', 'blue', 'purple', 'orange', 'red', 'platinum'];
        for (let i = 0; i < tiers.length; i++) {
          const ang = (Math.PI * 2 * i) / tiers.length;
          const wx = p.x + Math.cos(ang) * 4.0;
          const wy = p.y + Math.sin(ang) * 4.0;
          const gz = this.world.getGroundZ(wx, wy);
          const item = i >= 4 || i % 2 === 0
            ? generateEquipment(tiers[i], this.dangerLevel)
            : generateConsumable(tiers[i]);
          this._spawnLootDrop(wx, wy, gz, item, true);
        }
        this.toast('🌈 已在周围刷出 绿/蓝/紫/橙/红/白金 六色光柱装备！');
        break;
      }
      case 'spawn-red-loot': {
        for (let i = 0; i < 3; i++) {
          const ang = (Math.PI * 2 * i) / 3;
          const wx = p.x + Math.cos(ang) * 3.4;
          const wy = p.y + Math.sin(ang) * 3.4;
          const gz = this.world.getGroundZ(wx, wy);
          this._spawnLootDrop(wx, wy, gz, generateEquipment('red', this.dangerLevel), true);
        }
        this.toast('🔴 已刷出 3 件特效神话红装（附带专属主动技）！');
        break;
      }
      case 'spawn-platinum-loot': {
        for (let i = 0; i < 3; i++) {
          const ang = (Math.PI * 2 * i) / 3;
          const wx = p.x + Math.cos(ang) * 3.6;
          const wy = p.y + Math.sin(ang) * 3.6;
          const gz = this.world.getGroundZ(wx, wy);
          this._spawnLootDrop(wx, wy, gz, generateEquipment('platinum', this.dangerLevel), true);
        }
        this.toast('🤍 已刷出 3 件白金色至尊特效装！');
        break;
      }
      case 'spawn-platinum-set': {
        const setIds = Object.keys(PLATINUM_SETS);
        const chosenId = setIds[this._gmSetToggle % setIds.length];
        this._gmSetToggle++;
        const pieces = generatePlatinumSet(chosenId, this.dangerLevel);
        for (let i = 0; i < pieces.length; i++) {
          const ang = (Math.PI * 2 * i) / pieces.length;
          const wx = p.x + Math.cos(ang) * 3.8;
          const wy = p.y + Math.sin(ang) * 3.8;
          const gz = this.world.getGroundZ(wx, wy);
          this._spawnLootDrop(wx, wy, gz, pieces[i], true);
        }
        this.toast(`👑 已刷出整套白金六件套【${PLATINUM_SETS[chosenId].name}】！`);
        break;
      }
      case 'killall':
        for (const e of [...this.enemies]) this._applyDamageToEnemy(e, 999999);
        this.enemies = [];
        this.toast('💥 全屏怪物已清除');
        break;
      case 'planet-ice':
      case 'planet-lava':
      case 'planet-jungle':
      case 'planet-desert':
      case 'planet-ocean': {
        const nextPlanet = action.replace('planet-', '');
        this.planetId = nextPlanet;
        this.world = new VoxelWorld(undefined, nextPlanet);
        p.x = 0.5;
        p.y = 0.5;
        p.groundZ = this.world.getGroundZ(p.x, p.y);
        p.z = p.groundZ;
        p.vz = 0;
        this._sfx('portal');
        this.enemies = [];
        this.projectiles = [];
        this.lootDrops = [];
        this.world.spawnChestNear(4.5, -3.5);
        this._spawnSurroundWave(this.getDifficulty().initialSpawn);
        this._spawnStarterLoot();
        this._emit({
          type: 'worldReset',
          seed: this.world.seed,
          planetId: this.planetId,
          mutations: this.world.mutations.slice()
        });
        this._emit({ type: 'snapCamera' });
        this.toast(`🪐 已跃迁至 ${(BIOMES[nextPlanet] || { name: nextPlanet }).name}`);
        break;
      }
      case 'restart':
        this.startNewRun();
        break;
      case 'reset-multipliers':
        this.gm.speedMult = 1;
        this.gm.damageMult = 1;
        this.gm.attackSpeedMult = 1;
        this.gm.timeScale = 1;
        this.toast('🔄 已重置所有倍率');
        break;
    }
  }

  _gmSpawn(type, count) {
    const p = this.player;
    const diff = this.getDifficulty();
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / Math.max(1, count) + Math.random() * 0.4;
      const dist = 5.5 + Math.random() * 4.5;
      let wx = p.x + Math.cos(ang) * dist;
      let wy = p.y + Math.sin(ang) * dist;
      if (!this.world.isStandableSpot(wx, wy, 0.45)) {
        const pt = this.world.findSpawnPointAround(p.x, p.y, 4.5, 9.5);
        wx = pt.x;
        wy = pt.y;
      }
      const gz = this.world.getGroundZ(wx, wy);
      this.enemies.push(createEnemy(type, wx, wy, this.dangerLevel, gz, null, diff));
      this._burstParticles(wx, wy, gz + 0.6, '#e879f9', 10);
    }
  }

  consumeEvents() {
    const evts = this.pendingEvents;
    this.pendingEvents = [];
    this._tickSfx.clear();
    this._tickParticles = 0;
    return evts;
  }

  getSnapshot(includeInventory = true) {
    const p = this.player;
    const playerSnap = {
      x: r2(p.x),
      y: r2(p.y),
      z: r2(p.z),
      vz: r2(p.vz),
      groundZ: r2(p.groundZ),
      onGround: p.onGround,
      squash: r2(p.squash),
      facingLeft: p.facingLeft,
      radius: p.radius,
      hp: Math.ceil(p.hp),
      maxHp: p.maxHp,
      level: p.level,
      gold: p.gold,
      kills: p.kills,
      baseSpeed: p.baseSpeed,
      moveSpeedMult: p.moveSpeedMult,
      baseDamage: p.baseDamage,
      attackSpeedMult: p.attackSpeedMult,
      cdrMult: p.cdrMult,
      critChance: p.critChance,
      lifeOnKill: p.lifeOnKill,
      damageReduce: p.damageReduce,
      gearPower: p.gearPower,
      furyTimer: r2(p.furyTimer),
      furyAtkMult: p.furyAtkMult,
      maxJumps: p.maxJumps,
      fanTimer: r2(p.fanTimer),
      fanBaseCd: p.fanBaseCd,
      fanCdMult: p.fanCdMult,
      fanCount: p.fanCount,
      lotusPierce: p.lotusPierce,
      maxInventory: p.maxInventory,
      invVersion: p.invVersion || 1,
      aimX: r2(p.aimX),
      aimY: r2(p.aimY),
      moving: p.moving,
      hasteTimer: r2(p.hasteTimer),
      invulnTimer: r2(p.invulnTimer),
      hitFlash: r2(p.hitFlash),
      skillCooldowns: {
        blink: r2(p.skillCooldowns.blink),
        haste: r2(p.skillCooldowns.haste),
        nova: r2(p.skillCooldowns.nova),
        lance: r2(p.skillCooldowns.lance),
        meteor: r2(p.skillCooldowns.meteor),
        battleship: r2(p.skillCooldowns.battleship)
      },
      skillLevels: { ...p.skillLevels },
      autoCastGearSkills: p.autoCastGearSkills !== false,
      gearSkillCooldowns: Object.fromEntries(
        Object.entries(p.gearSkillCooldowns || {}).map(([k, v]) => [k, r2(v)])
      )
    };
    if (includeInventory) {
      playerSnap.equipment = p.equipment;
      playerSnap.inventory = p.inventory;
      playerSnap.activeGearSkills = p.activeGearSkills || [];
      playerSnap.activeSets = p.activeSets || [];
    }
    return {
      seed: this.world.seed,
      planetId: this.planetId,
      state: this.state,
      time: r2(this.time),
      dangerLevel: this.dangerLevel,
      nextBossKills: this.nextBossKills,
      gm: { ...this.gm },
      player: playerSnap,
      enemies: this.enemies.map((e) => ({
        id: e.id,
        type: e.type,
        name: e.isBoss ? e.name : undefined,
        isBoss: e.isBoss,
        spriteId: e.spriteId,
        x: r2(e.x),
        y: r2(e.y),
        z: r2(e.z),
        groundZ: r2(e.groundZ),
        squash: r2(e.squash),
        facingLeft: e.facingLeft,
        hp: Math.ceil(e.hp),
        maxHp: e.maxHp,
        hitFlash: r2(e.hitFlash),
        stunTimer: r2(e.stunTimer),
        burnTimer: r2(e.burnTimer),
        aiState: e.aiState,
        fuseTimer: r2(e.fuseTimer),
        color: e.color,
        hopPhase: r2(e.hopPhase)
      })),
      projectiles: this.projectiles.map((pr) => ({
        fromPlayer: pr.fromPlayer,
        kind: pr.kind,
        x: r2(pr.x),
        y: r2(pr.y),
        z: r2(pr.z),
        vx: r2(pr.vx),
        vy: r2(pr.vy),
        scale: pr.scale,
        spin: r2(pr.spin || 0),
        color: pr.color
      })),
      meteors: this.meteors.map((m) => ({
        x: r2(m.x),
        y: r2(m.y),
        groundZ: r2(m.groundZ),
        z: r2(m.z),
        delay: r2(m.delay),
        radius: r2(m.radius)
      })),
      hazards: this.hazards.map((h) => ({
        x: r2(h.x),
        y: r2(h.y),
        z: r2(h.z),
        radius: r2(h.radius),
        timer: r2(h.timer),
        maxTimer: h.maxTimer
      })),
      shockwaves: this.shockwaves.map((sw) => ({
        x: r2(sw.x),
        y: r2(sw.y),
        z: r2(sw.z),
        radius: r2(sw.radius),
        life: r2(sw.life),
        maxLife: sw.maxLife,
        color: sw.color
      })),
      slashes: this.slashes,
      lightnings: this.lightnings,
      afterimages: this.afterimages.map((ai) => ({
        x: r2(ai.x),
        y: r2(ai.y),
        z: r2(ai.z),
        facingLeft: ai.facingLeft,
        life: r2(ai.life),
        maxLife: ai.maxLife,
        color: ai.color
      })),
      pickups: this.pickups.map((pk) => ({
        x: r2(pk.x),
        y: r2(pk.y),
        z: r2(pk.z),
        groundZ: r2(pk.groundZ),
        type: pk.type
      })),
      lootDrops: this.lootDrops.map((d) => ({
        id: d.id,
        x: r2(d.x),
        y: r2(d.y),
        z: r2(d.z),
        groundZ: r2(d.groundZ),
        phase: r2(d.phase),
        kind: d.item.kind,
        rarity: d.item.rarity,
        rarityShort: d.item.rarityShort,
        color: d.item.color,
        beamColor: d.item.beamColor,
        beamH: d.item.beamH,
        beamW: d.item.beamW,
        icon: d.item.icon,
        name: d.item.name
      })),
      battleships: this.battleships.map((s) => ({
        id: s.id,
        active: s.active,
        elapsed: r2(s.elapsed),
        remaining: r2(s.remaining),
        duration: s.duration,
        anchorRx: s.anchorRx,
        anchorRy: s.anchorRy,
        jitterX: r2(s.jitterX),
        jitterY: r2(s.jitterY),
        scale: s.scale,
        cruisePhase: r2(s.cruisePhase),
        beams: s.beams.map((b) => ({
          ox: b.ox,
          oy: b.oy,
          tx: r2(b.tx),
          ty: r2(b.ty),
          tz: r2(b.tz),
          charge: r2(b.charge),
          firing: b.firing,
          seed: r2(b.seed)
        }))
      }))
    };
  }
}

module.exports = { GameSession };
