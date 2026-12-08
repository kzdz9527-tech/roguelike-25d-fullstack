const { DIFFICULTIES, BIOMES, SKILLS, UPGRADE_POOL } = require('../config/gameData');
const { VoxelWorld } = require('./world');
const { createPlayer, createEnemy } = require('./entities');

const GRAVITY = 25;
const PLAYER_JUMP_VZ = 11.4;
const MOB_JUMP_VZ = 10.6;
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
    this.xpBlocks = [];
    this.xpBlockSpawnTimer = 0;
    this.draftOptions = [];
    this.battleships = [];

    this.pendingEvents = [];
    this._runRecorded = false;

    this._initRun(true);
  }

  _emit(evt) {
    this.pendingEvents.push(evt);
  }

  _sfx(name) {
    this._emit({ type: 'sfx', name });
  }

  _burstParticles(x, y, z, color, count = 10) {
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
    this.xpBlocks = [];
    this.xpBlockSpawnTimer = 0.5;
    this.draftOptions = [];
    this.battleships = [];

    this.world.spawnChestNear(4.5, -3.5);
    this._spawnXpBlocksAround(28, 3.0, 20.0);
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
    this.toast(`🪐 已降落 ${pInfo.name}！击杀怪物无经验，拾取发光「经验方块」升级！`);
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
    ent.vz -= GRAVITY * dt;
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
      ent.vz = isPlayer ? PLAYER_JUMP_VZ * 0.92 : MOB_JUMP_VZ * 0.9;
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

    p.vz = PLAYER_JUMP_VZ;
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
    const dmg = this._calcDamage(1.05);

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
    const dmg = this._calcDamage(0.92);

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
    this.toast('📦 开启黄金宝箱！获得附魔赐福三选一！');
    this.openUpgradeDraft();
  }

  _calcDamage(mult = 1) {
    if (this.gm.oneHitKill) return { amount: 99999, isCrit: true };
    const p = this.player;
    const isCrit = Math.random() < p.critChance;
    const raw = p.baseDamage * mult * this.gm.damageMult * (isCrit ? 1.8 : 1);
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

    if (e.isBoss) {
      this._shake(14);
      this.toast('🏆 领主 Boss 已被大肥鱼击败！掉落黄金宝箱！');
      const spawned = this.world.spawnChestNear(e.x, e.y);
      if (spawned) this._emit({ type: 'worldMutation', mutation: spawned.mutation });
    } else if (p.kills >= this.nextBossKills && !this.enemies.some((m) => m.isBoss)) {
      const diff = this.getDifficulty();
      this.nextBossKills += diff.bossEveryKills;
      const pt = this.world.findSpawnPointAround(p.x, p.y, 10, 15);
      this.enemies.push(createEnemy('boss', pt.x, pt.y, this.dangerLevel, this.world.getGroundZ(pt.x, pt.y), null, diff));
      this.toast('👹 警告：大体型像素领主 Boss 在附近苏醒了！');
      this._shake(11);
    }
  }

  _spawnXpBlocksAround(count = 6, minDist = 5.0, maxDist = 21.0) {
    const p = this.player;
    for (let i = 0; i < count; i++) {
      if (this.xpBlocks.length >= 42) break;
      let placed = null;
      for (let attempt = 0; attempt < 24; attempt++) {
        const ang = Math.random() * Math.PI * 2;
        const d = minDist + Math.random() * (maxDist - minDist);
        const ix = Math.floor(p.x + Math.cos(ang) * d);
        const iy = Math.floor(p.y + Math.sin(ang) * d);
        const tile = this.world.getTile(ix, iy);
        if (tile.liquid || (tile.prop && tile.prop.tallObstacle)) continue;
        const wx = ix + 0.5;
        const wy = iy + 0.5;
        if (this.xpBlocks.some((b) => Math.hypot(b.x - wx, b.y - wy) < 1.8)) continue;

        const gz = this.world.getGroundZ(wx, wy);
        let tier = 'small';
        let spriteId = 'xp_block_s';
        let value = 25;
        let color = '#4ade80';
        let scale = 0.46;

        const roll = Math.random();
        if (gz >= 5 || (gz >= 4 && roll < 0.45)) {
          tier = 'epic';
          spriteId = 'xp_block_l';
          value = 140;
          color = '#e879f9';
          scale = 0.62;
        } else if (gz >= 3 || (gz >= 2 && roll < 0.35)) {
          tier = 'rare';
          spriteId = 'xp_block_m';
          value = 65;
          color = '#38e8ff';
          scale = 0.54;
        }

        placed = {
          x: wx,
          y: wy,
          z: gz,
          groundZ: gz,
          tier,
          spriteId,
          value,
          color,
          scale,
          phase: Math.random() * Math.PI * 2
        };
        break;
      }
      if (placed) this.xpBlocks.push(placed);
    }
  }

  _updateXpBlocks(dt) {
    const p = this.player;

    this.xpBlockSpawnTimer -= dt;
    if (this.xpBlockSpawnTimer <= 0) {
      this.xpBlockSpawnTimer = 1.6;
      if (this.xpBlocks.length < 32) {
        this._spawnXpBlocksAround(Math.min(6, 32 - this.xpBlocks.length), 6.5, 22.0);
      }
    }

    const magnetRange = this.gm.fullMagnet ? 55 : 2.15;
    for (let i = this.xpBlocks.length - 1; i >= 0; i--) {
      const xb = this.xpBlocks[i];
      const dx = p.x - xb.x;
      const dy = p.y - xb.y;
      const dist = Math.hypot(dx, dy);

      if (dist > 28) {
        this.xpBlocks.splice(i, 1);
        continue;
      }

      const heightDiff = Math.abs(p.z - xb.z);
      const canReach = this.gm.fullMagnet || heightDiff < 1.25;

      if (canReach && dist < magnetRange) {
        const pull = (this.gm.fullMagnet ? 18 : 7.8) * dt;
        xb.x += (dx / (dist || 1)) * pull;
        xb.y += (dy / (dist || 1)) * pull;
        xb.z += (p.z - xb.z) * Math.min(1, dt * 8);
      }

      if (dist < 0.85 && (this.gm.fullMagnet || Math.abs(p.z - xb.z) < 1.35)) {
        this._sfx('pickup');
        this._burstParticles(xb.x, xb.y, xb.z + 0.5, xb.color, xb.tier === 'epic' ? 18 : 10);
        const label = xb.tier === 'epic' ? `+${xb.value} XP! ✨` : `+${xb.value} XP`;
        this.addFloatingText(p.x, p.y, p.z + 1.55, label, xb.color, xb.tier === 'epic' ? 16 : 13);
        this.xpBlocks.splice(i, 1);
        this.gainXp(xb.value);
      }
    }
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
      p.maxHp += 14;
      p.hp = Math.min(p.maxHp, p.hp + 30);
      this._sfx('levelUp');
      this.openUpgradeDraft();
    }
  }

  openUpgradeDraft() {
    this.input.leftDown = false;
    this.input.rightDown = false;
    const pool = [...UPGRADE_POOL];
    const picks = [];
    for (let i = 0; i < 3 && pool.length > 0; i++) {
      const idx = Math.floor(Math.random() * pool.length);
      picks.push(pool.splice(idx, 1)[0]);
    }
    this.draftOptions = picks;
    this.state = 'draft';
  }

  selectDraftOption(index) {
    if (this.state !== 'draft') return;
    const opt = this.draftOptions[index];
    if (!opt) return;
    opt.apply(this);
    this.draftOptions = [];
    this.state = 'playing';
    this.toast(`✨ 附魔强化：${opt.name}`);
    this._burstParticles(this.player.x, this.player.y, this.player.z + 0.8, '#e879f9', 24);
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

    const distOrigin = Math.hypot(p.x, p.y);
    this.dangerLevel = Math.max(1, 1 + Math.floor(this.time / 40 + distOrigin / 45 + (p.level - 1) * 0.4));

    for (const k of Object.keys(p.skillCooldowns)) {
      if (p.skillCooldowns[k] > 0) p.skillCooldowns[k] = Math.max(0, p.skillCooldowns[k] - dt);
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
    this._updateXpBlocks(dt);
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
      e.vz = MOB_JUMP_VZ;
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
    p.hp = Math.max(0, p.hp - amount);
    p.invulnTimer = 0.65;
    p.hitFlash = 0.2;
    this._shake(8);
    this._sfx('playerHit');
    this.addFloatingText(p.x, p.y, p.z + 1.6, `-${amount}`, '#f43f5e', 15);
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

      if (pr.kind === 'lotus' && Math.random() < 0.35) {
        this._burstParticles(pr.x, pr.y, pr.z, Math.random() < 0.6 ? '#fde047' : '#e879f9', 1);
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
    const magnetRange = this.gm.fullMagnet ? 50 : 3.6;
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
        if (pk.type === 'xp') this.gainXp(pk.value);
        else if (pk.type === 'gold') {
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
      case 'draft':
        this.openUpgradeDraft();
        break;
      case 'resetcd':
        for (const k of Object.keys(p.skillCooldowns)) p.skillCooldowns[k] = 0;
        this.toast('⏱️ 所有技能冷却已刷新');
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
      case 'spawn-xpblocks':
        this._spawnXpBlocksAround(10, 2.2, 7.5);
        this.toast('🟩 已在附近山丘刷出 10 个经验方块！');
        break;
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
        this.xpBlocks = [];
        this.world.spawnChestNear(4.5, -3.5);
        this._spawnSurroundWave(this.getDifficulty().initialSpawn);
        this._spawnXpBlocksAround(28, 3.0, 20.0);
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
    return evts;
  }

  getSnapshot() {
    const p = this.player;
    return {
      seed: this.world.seed,
      planetId: this.planetId,
      state: this.state,
      time: r2(this.time),
      dangerLevel: this.dangerLevel,
      nextBossKills: this.nextBossKills,
      gm: { ...this.gm },
      player: {
        ...p,
        x: r2(p.x),
        y: r2(p.y),
        z: r2(p.z),
        vz: r2(p.vz),
        groundZ: r2(p.groundZ),
        squash: r2(p.squash),
        aimX: r2(p.aimX),
        aimY: r2(p.aimY),
        hasteTimer: r2(p.hasteTimer),
        invulnTimer: r2(p.invulnTimer),
        hitFlash: r2(p.hitFlash),
        fanTimer: r2(p.fanTimer),
        skillCooldowns: {
          blink: r2(p.skillCooldowns.blink),
          haste: r2(p.skillCooldowns.haste),
          nova: r2(p.skillCooldowns.nova),
          lance: r2(p.skillCooldowns.lance),
          meteor: r2(p.skillCooldowns.meteor),
          battleship: r2(p.skillCooldowns.battleship)
        },
        skillLevels: { ...p.skillLevels }
      },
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
      xpBlocks: this.xpBlocks.map((xb) => ({
        x: r2(xb.x),
        y: r2(xb.y),
        z: r2(xb.z),
        groundZ: r2(xb.groundZ),
        tier: xb.tier,
        spriteId: xb.spriteId,
        color: xb.color,
        scale: xb.scale,
        phase: r2(xb.phase)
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
      })),
      draftOptions: this.draftOptions.map(({ apply, ...meta }) => meta)
    };
  }
}

module.exports = { GameSession };
