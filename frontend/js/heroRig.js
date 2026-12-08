(function (global) {
  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function easeOutCubic(t) {
    const u = 1 - clamp(t, 0, 1);
    return 1 - u * u * u;
  }

  const HeroRig = {
    _partsReady: false,
    _headCanvas: null,
    _headFlash: null,
    _torsoCanvas: null,
    _torsoFlash: null,

    // 60fps continuous animation state
    state: {
      hasPrev: false,
      prevX: 0,
      prevY: 0,
      scrVx: 0,
      scrVy: 0,
      speedNorm: 0,
      strideAmp: 0,
      walkPhase: 0,
      prevStepHalf: 0,
      prevFacingLeft: false,
      turnSquash: 0,
      prevOnGround: true,
      prevVz: 0,
      airSpin: 0,
      attackRecoil: 0,
      fanSlash: 0,
      slashDir: 1,
      castPulse: 0,
      hurtRecoil: 0,
      headLagY: 0,
      headLagVel: 0,
      tailPhase: 0
    },

    reset() {
      const s = this.state;
      s.hasPrev = false;
      s.prevX = 0;
      s.prevY = 0;
      s.scrVx = 0;
      s.scrVy = 0;
      s.speedNorm = 0;
      s.strideAmp = 0;
      s.walkPhase = 0;
      s.prevStepHalf = 0;
      s.turnSquash = 0;
      s.prevOnGround = true;
      s.prevVz = 0;
      s.airSpin = 0;
      s.attackRecoil = 0;
      s.fanSlash = 0;
      s.castPulse = 0;
      s.hurtRecoil = 0;
      s.headLagY = 0;
      s.headLagVel = 0;
    },

    onAction(name, p) {
      const s = this.state;
      switch (name) {
        case 'lotusShot':
          s.attackRecoil = 1.0;
          break;
        case 'lotusFan':
        case 'slash':
          s.fanSlash = 1.0;
          s.slashDir = -s.slashDir;
          break;
        case 'blink':
        case 'haste':
        case 'nova':
        case 'lance':
        case 'meteor':
        case 'battleshipWarp':
          s.castPulse = 1.0;
          break;
        case 'playerHit':
          s.hurtRecoil = 1.0;
          break;
        case 'jump':
          // Trigger playful 360 mid-air tuck spin if jumping while already airborne
          if (p && (!p.onGround || !s.prevOnGround)) {
            s.airSpin = 1.0;
          }
          break;
        default:
          break;
      }
    },

    update(p, dt, time, spawnDustFn) {
      if (!p || dt <= 0) return;
      const s = this.state;
      const clampedDt = Math.min(0.05, dt);

      // 1. Compute smoothed screen-space velocity from actual player displacement
      if (!s.hasPrev) {
        s.prevX = p.x;
        s.prevY = p.y;
        s.prevFacingLeft = !!p.facingLeft;
        s.prevOnGround = !!p.onGround;
        s.prevVz = p.vz || 0;
        s.hasPrev = true;
      } else {
        const dx = p.x - s.prevX;
        const dy = p.y - s.prevY;
        const dist = Math.hypot(dx, dy);
        // Ignore large teleports (blink / world reset)
        if (dist < 2.2) {
          const rawScrVx = ((dx - dy) * 32) / clampedDt;
          const rawScrVy = ((dx + dy) * 16) / clampedDt;
          const smooth = 1 - Math.exp(-14 * clampedDt);
          s.scrVx += (rawScrVx - s.scrVx) * smooth;
          s.scrVy += (rawScrVy - s.scrVy) * smooth;
        } else {
          s.scrVx *= 0.4;
          s.scrVy *= 0.4;
        }
        s.prevX = p.x;
        s.prevY = p.y;
      }

      const scrSpeed = Math.hypot(s.scrVx, s.scrVy);
      const isHaste = p.hasteTimer > 0;
      // Normal run speed in isometric screen space is ~160..240 px/s
      let targetSpeedNorm = clamp(scrSpeed / 175, 0, 1.75);
      if (p.moving && targetSpeedNorm < 0.45) {
        targetSpeedNorm = Math.max(targetSpeedNorm, isHaste ? 1.15 : 0.72);
      } else if (!p.moving && scrSpeed < 18) {
        targetSpeedNorm = 0;
      }
      const spdLerp = 1 - Math.exp(-15 * clampedDt);
      s.speedNorm += (targetSpeedNorm - s.speedNorm) * spdLerp;

      // 2. Facing-flip turn squash
      const curFacing = !!p.facingLeft;
      if (curFacing !== s.prevFacingLeft) {
        s.turnSquash = 1.0;
        s.prevFacingLeft = curFacing;
      }
      if (s.turnSquash > 0) {
        s.turnSquash = Math.max(0, s.turnSquash - clampedDt * 6.2);
      }

      // 3. Detect double/air jump fallback via sudden upward vz impulse while airborne
      const curVz = p.vz || 0;
      if (!p.onGround && !s.prevOnGround && curVz - s.prevVz > 4.0 && curVz > 3.5 && s.airSpin <= 0.05) {
        s.airSpin = 1.0;
      }
      s.prevOnGround = !!p.onGround;
      s.prevVz = curVz;

      // 4. Continuous walkPhase & smooth stride amplitude + footstep dust puffs
      const onGroundMoving = p.onGround && s.speedNorm > 0.08;
      const targetStride = onGroundMoving ? clamp(s.speedNorm, 0, 1.45) : 0;
      s.strideAmp += (targetStride - s.strideAmp) * Math.min(1, clampedDt * 14);

      if (onGroundMoving) {
        const cadence = (10.5 + s.speedNorm * 4.2) * (isHaste ? 1.24 : 1.0);
        s.walkPhase += clampedDt * cadence;
        const stepHalf = Math.floor(s.walkPhase / Math.PI);
        if (stepHalf !== s.prevStepHalf) {
          s.prevStepHalf = stepHalf;
          if (typeof spawnDustFn === 'function' && s.speedNorm > 0.22) {
            const dustCol = isHaste ? '#67e8f9' : '#e2e8f0';
            spawnDustFn(p.x, p.y, p.groundZ || p.z, dustCol, 2);
          }
        }
      } else {
        // Settle walkPhase gently toward nearest neutral multiple of PI
        const nearest = Math.round(s.walkPhase / Math.PI) * Math.PI;
        s.walkPhase += (nearest - s.walkPhase) * Math.min(1, clampedDt * 10);
        s.prevStepHalf = Math.floor(s.walkPhase / Math.PI);
      }

      // 5. Tail wag phase
      const tailRate = p.onGround
        ? (s.speedNorm > 0.12 ? (isHaste ? 15.5 : 11.2) : 4.2)
        : 9.0;
      s.tailPhase += clampedDt * tailRate;

      // 6. Action timers decay
      if (s.airSpin > 0) s.airSpin = Math.max(0, s.airSpin - clampedDt * 2.9);
      if (s.attackRecoil > 0) s.attackRecoil = Math.max(0, s.attackRecoil - clampedDt * 6.5);
      if (s.fanSlash > 0) s.fanSlash = Math.max(0, s.fanSlash - clampedDt * 3.8);
      if (s.castPulse > 0) s.castPulse = Math.max(0, s.castPulse - clampedDt * 3.2);
      if (s.hurtRecoil > 0) s.hurtRecoil = Math.max(0, s.hurtRecoil - clampedDt * 4.5);

      // 7. Spring-damped head vertical follow-through
      const targetHeadY = !p.onGround
        ? clamp(-curVz * 0.28, -2.5, 2.5)
        : (p.squash > 0 ? p.squash * 4.0 : 0);
      const springK = 140;
      const damp = 14;
      const accel = (targetHeadY - s.headLagY) * springK - s.headLagVel * damp;
      s.headLagVel += accel * clampedDt;
      s.headLagY += s.headLagVel * clampedDt;
      s.headLagY = clamp(s.headLagY, -4.5, 5.0);
    },

    _makeFlashCanvas(srcCanvas) {
      const c = document.createElement('canvas');
      c.width = srcCanvas.width;
      c.height = srcCanvas.height;
      const cx = c.getContext('2d');
      cx.drawImage(srcCanvas, 0, 0);
      cx.globalCompositeOperation = 'source-atop';
      cx.fillStyle = 'rgba(255, 255, 255, 0.86)';
      cx.fillRect(0, 0, c.width, c.height);
      return c;
    },

    _ensureParts() {
      if (this._partsReady) return true;
      if (!global.ASSETS || !global.ASSETS.heroReady || !global.ASSETS.heroImg) return false;

      const img = global.ASSETS.heroImg;

      // --- 1. Head + Blue Hair + Maid Headdress + Whale Ear Fins (135x90) ---
      const headC = document.createElement('canvas');
      headC.width = 135;
      headC.height = 90;
      const hCtx = headC.getContext('2d');
      hCtx.drawImage(img, 0, 0);

      // Clean soft lower edge below chin/collar while keeping full side hair locks & ear fins crisp
      hCtx.globalCompositeOperation = 'destination-out';
      // Center chin/collar trim (y: 80..87 in x: 42..93)
      const chinGrad = hCtx.createLinearGradient(0, 80, 0, 87);
      chinGrad.addColorStop(0, 'rgba(0,0,0,0)');
      chinGrad.addColorStop(1, 'rgba(0,0,0,1)');
      hCtx.fillStyle = chinGrad;
      hCtx.fillRect(42, 80, 51, 10);

      // Soft bottom edge across full width (y: 84..90)
      const edgeGrad = hCtx.createLinearGradient(0, 84, 0, 90);
      edgeGrad.addColorStop(0, 'rgba(0,0,0,0)');
      edgeGrad.addColorStop(1, 'rgba(0,0,0,1)');
      hCtx.fillStyle = edgeGrad;
      hCtx.fillRect(0, 84, 135, 6);
      hCtx.globalCompositeOperation = 'source-over';

      // --- 2. Torso / Navy Maid Dress + White Whale-Emblem Apron (135x60, source y: 72..132) ---
      const torsoC = document.createElement('canvas');
      torsoC.width = 135;
      torsoC.height = 60;
      const tCtx = torsoC.getContext('2d');
      tCtx.drawImage(img, 0, -72);

      // Erase static shoes (source y > 123 -> local y > 51)
      tCtx.clearRect(0, 51, 135, 9);

      // Erase static whale tail on right (source x > 97, y > 84 -> local x > 97, y > 12)
      tCtx.clearRect(97, 12, 38, 48);

      // Trim any tail base curving under bottom-right hem & outer hair curls outside dress silhouette
      tCtx.clearRect(0, 0, 24, 60);
      tCtx.clearRect(97, 0, 38, 12);
      tCtx.globalCompositeOperation = 'destination-out';
      tCtx.beginPath();
      tCtx.moveTo(89, 51);
      tCtx.lineTo(98, 40);
      tCtx.lineTo(98, 52);
      tCtx.closePath();
      tCtx.fill();

      // Neatly cover static peach hand circles (~(41,94) -> local (41,22) and ~(94,94) -> local (94,22))
      // Using source-atop keeps the dress outer alpha edge 100% crisp!
      tCtx.globalCompositeOperation = 'source-atop';
      tCtx.fillStyle = '#232b49';
      tCtx.beginPath();
      tCtx.ellipse(41, 22, 9.2, 9.0, 0, 0, Math.PI * 2);
      tCtx.ellipse(94, 22, 9.2, 9.0, 0, 0, Math.PI * 2);
      tCtx.fill();

      // Subtle darker dress crease shade under covered shoulder sleeve
      tCtx.fillStyle = '#1b223d';
      tCtx.beginPath();
      tCtx.ellipse(41, 25, 7.5, 4.2, 0, 0, Math.PI * 2);
      tCtx.ellipse(94, 25, 7.5, 4.2, 0, 0, Math.PI * 2);
      tCtx.fill();
      tCtx.globalCompositeOperation = 'source-over';

      this._headCanvas = headC;
      this._headFlash = this._makeFlashCanvas(headC);
      this._torsoCanvas = torsoC;
      this._torsoFlash = this._makeFlashCanvas(torsoC);
      this._partsReady = true;
      return true;
    },

    _drawWhaleTail(ctx, wag, stretch, isFlash) {
      ctx.save();
      ctx.translate(-10, -16);
      ctx.rotate(-0.18 + wag * 0.24 - stretch * 0.14);

      const midX = -12;
      const midY = -3 + wag * 4.5;
      const tipX = -24;
      const tipY = -10 + wag * 8.0;

      // Upper tapered navy tail body
      ctx.fillStyle = isFlash ? '#f8fafc' : '#3b4673';
      ctx.strokeStyle = isFlash ? '#ffffff' : '#1e2440';
      ctx.lineWidth = 1.6;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(2, -4);
      ctx.quadraticCurveTo(midX, midY - 4.5, tipX, tipY - 1.5);
      // Forked whale fluke (upper & lower lobes)
      ctx.quadraticCurveTo(tipX - 6, tipY - 9, tipX - 10, tipY - 5);
      ctx.quadraticCurveTo(tipX - 5, tipY - 0.5, tipX - 3, tipY + 1);
      ctx.quadraticCurveTo(tipX - 6, tipY + 5, tipX - 9, tipY + 8);
      ctx.quadraticCurveTo(tipX - 2, tipY + 6, tipX + 1, tipY + 2.5);
      ctx.quadraticCurveTo(midX + 1, midY + 4.5, 2, 4.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Pale underside highlight ribbon
      if (!isFlash) {
        ctx.fillStyle = '#9bb0d4';
        ctx.beginPath();
        ctx.moveTo(1, 3.2);
        ctx.quadraticCurveTo(midX + 1, midY + 3.0, tipX + 1, tipY + 1.8);
        ctx.quadraticCurveTo(midX + 0.5, midY + 0.6, 1, 0.5);
        ctx.closePath();
        ctx.fill();
      }

      ctx.restore();
    },

    _drawLeg(ctx, hipX, hipY, footX, footY, footAng, isBack, isFlash) {
      const dx = footX - hipX;
      const dy = footY - hipY;
      // Slight forward knee bend
      const kneeX = hipX + dx * 0.52 + (footY < -2 ? 3.2 : 1.4);
      const kneeY = hipY + dy * 0.48 - (footY < -2 ? 1.5 : 0);

      const outline = isFlash ? '#ffffff' : '#14192e';
      const sockCol = isFlash ? '#ffffff' : (isBack ? '#d8e1ef' : '#f8fafc');
      const shoeCol = isFlash ? '#f1f5f9' : (isBack ? '#161c36' : '#1f2747');
      const strapCol = isFlash ? '#ffffff' : '#e2b66d';

      // Sock leg segment (outline + white fill)
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 7.0;
      ctx.beginPath();
      ctx.moveTo(hipX, hipY);
      ctx.lineTo(kneeX, kneeY);
      ctx.lineTo(footX, footY - 2.5);
      ctx.stroke();

      ctx.strokeStyle = sockCol;
      ctx.lineWidth = 4.4;
      ctx.beginPath();
      ctx.moveTo(hipX, hipY);
      ctx.lineTo(kneeX, kneeY);
      ctx.lineTo(footX, footY - 2.5);
      ctx.stroke();

      // Mary-Jane shoe with gold strap
      ctx.save();
      ctx.translate(footX + 1.2, footY - 1.5);
      ctx.rotate(footAng);
      ctx.fillStyle = shoeCol;
      ctx.strokeStyle = outline;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(0.6, 0, 5.4, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Gold strap across instep
      ctx.strokeStyle = strapCol;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-1.2, -2.5);
      ctx.lineTo(1.8, -1.6);
      ctx.stroke();
      ctx.restore();
    },

    _drawArm(ctx, shX, shY, angle, length, isBack, isFlash) {
      ctx.save();
      ctx.translate(shX, shY);
      ctx.rotate(angle);

      const outline = isFlash ? '#ffffff' : '#14192e';
      const sleeveCol = isFlash ? '#f8fafc' : (isBack ? '#202847' : '#283154');
      const cuffCol = isFlash ? '#ffffff' : (isBack ? '#dce4f0' : '#f1f5f9');
      const handCol = isFlash ? '#ffffff' : (isBack ? '#ebc9b9' : '#fde0d2');
      const handOutline = isFlash ? '#ffffff' : '#5c3f3f';

      // Puff sleeve
      ctx.fillStyle = sleeveCol;
      ctx.strokeStyle = outline;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(length * 0.42, 0, length * 0.56, 4.3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // White frill cuff
      ctx.fillStyle = cuffCol;
      ctx.strokeStyle = outline;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(length * 0.84, 0, 2.5, 4.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Round peach chibi hand
      ctx.fillStyle = handCol;
      ctx.strokeStyle = handOutline;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(length + 1.8, 0, 3.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    },

    _drawKatana(ctx, handX, handY, bladeAng, isFlash, castGlow) {
      ctx.save();
      ctx.translate(handX, handY);
      ctx.rotate(bladeAng);

      // Hilt
      ctx.fillStyle = isFlash ? '#ffffff' : '#3b0764';
      ctx.fillRect(-2, 4, 4, 8);
      // Tsuba guard
      ctx.fillStyle = isFlash ? '#ffffff' : '#e879f9';
      ctx.fillRect(-6, 2, 12, 2.5);
      // Purple blade
      ctx.fillStyle = isFlash ? '#ffffff' : '#c084fc';
      ctx.beginPath();
      ctx.moveTo(-2.2, 2);
      ctx.lineTo(2.2, 2);
      ctx.lineTo(1.5, -22);
      ctx.lineTo(0, -27);
      ctx.lineTo(-2.0, -20);
      ctx.closePath();
      ctx.fill();
      // Razor white edge highlight
      ctx.fillStyle = '#fdf4ff';
      ctx.fillRect(-0.8, -22, 1.6, 22);

      // Subtle casting aura ring at hand (fast crisp stroke)
      if (castGlow > 0.05) {
        ctx.strokeStyle = `rgba(216, 180, 254, ${(castGlow * 0.85).toFixed(2)})`;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(0, 0, 6 + (1 - castGlow) * 9, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.restore();
    },

    draw(ctx, p, cam, cw, ch, time) {
      if (!this._ensureParts()) {
        // Fallback while hero_fish.png is still loading
        const pos = global.ISO.project(p.x, p.y, p.z, cam, cw, ch);
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(pos.x, pos.y - 28, 20, 0, Math.PI * 2);
        ctx.fill();
        return;
      }

      const s = this.state;
      const ISO = global.ISO;
      const isHaste = p.hasteTimer > 0;
      const isFlash = p.hitFlash > 0;
      const facingLeft = !!p.facingLeft;
      const flipX = facingLeft ? -1 : 1;

      // 1. Dynamic 2.5D ground shadow & haste/invuln ground ring
      const airHeight = Math.max(0, p.z - (p.groundZ || 1));
      const shadowScale = Math.max(0.45, 1 - airHeight * 0.22);
      const shadowAlpha = Math.max(0.16, 0.48 - airHeight * 0.1);
      const strideShift = p.onGround ? Math.sin(s.walkPhase) * s.strideAmp * 0.04 : 0;
      ISO.drawShadow(ctx, p.x + strideShift, p.y - strideShift, p.groundZ || 1, 0.48 * shadowScale, cam, cw, ch, shadowAlpha);

      if (isHaste || p.invulnTimer > 0) {
        ISO.drawGroundRing(
          ctx,
          p.x,
          p.y,
          p.groundZ || 1,
          0.68 + Math.sin(time * 14) * 0.05,
          cam,
          cw,
          ch,
          isHaste ? 'rgba(56, 232, 255, 0.92)' : 'rgba(216, 180, 254, 0.92)',
          2.4,
          isHaste ? 'rgba(56, 232, 255, 0.16)' : 'rgba(168, 85, 247, 0.16)'
        );
      }

      const pos = ISO.project(p.x, p.y, p.z, cam, cw, ch);
      const aimPos = ISO.project(p.x + p.aimX, p.y + p.aimY, p.z, cam, cw, ch);
      const aimAng = Math.atan2(aimPos.y - pos.y, aimPos.x - pos.x);
      // Aim angle converted into character-local space (+X = character forward)
      const localAimAng = Math.atan2(Math.sin(aimAng), Math.cos(aimAng) * flipX);

      // Compute pose parameters
      const breath = Math.sin(time * 3.4);
      const stride = s.strideAmp;
      const phase = s.walkPhase;
      const dirY = clamp(s.scrVy / 140, -1, 1);
      const isDashing = isHaste && p.onGround && s.speedNorm > 0.25;

      // Global squash & stretch (jump / land / turn)
      let sx = 1;
      let sy = 1;
      let jumpStretch = 0;
      if (!p.onGround) {
        jumpStretch = Math.min(0.18, Math.abs(p.vz || 0) * 0.018);
        sx = 1 - jumpStretch * 0.45;
        sy = 1 + jumpStretch;
      } else if (p.squash > 0) {
        sx = 1 + p.squash * 0.24;
        sy = 1 - p.squash * 0.20;
      }
      if (s.turnSquash > 0) {
        const ts = Math.sin(s.turnSquash * Math.PI) * 0.22;
        sx *= 1 - ts;
        sy *= 1 + ts * 0.45;
      }

      // Vertical run bounce & landing crouch
      const runBounceY = p.onGround
        ? -Math.abs(Math.sin(phase)) * 4.2 * Math.min(1.2, stride) + (p.squash > 0 ? p.squash * 5.0 : 0)
        : 0;

      // Torso lean & attack twist
      let torsoLean = 0;
      if (p.onGround) {
        torsoLean = isDashing
          ? 0.22
          : (0.09 * Math.min(1, stride) + Math.sin(phase) * 0.035 * Math.min(1, stride));
      } else {
        torsoLean = (p.vz || 0) > 1.5 ? 0.12 : -0.06;
      }
      if (s.fanSlash > 0) {
        torsoLean += (1 - s.fanSlash * 2) * 0.12 * s.slashDir;
      } else if (s.attackRecoil > 0) {
        torsoLean += Math.sin(s.attackRecoil * Math.PI) * 0.08;
      } else if (s.hurtRecoil > 0) {
        torsoLean -= Math.sin(s.hurtRecoil * Math.PI) * 0.22;
      }

      // Compute leg foot targets (local space, y=0 is ground)
      const hipY = -17 + runBounceY * 0.45;
      const backHipX = 3.2;
      const frontHipX = -3.2;
      let backFootX = 4.8;
      let backFootY = 0;
      let backFootAng = 0;
      let frontFootX = -4.8;
      let frontFootY = 0;
      let frontFootAng = 0;

      if (!p.onGround) {
        const vz = p.vz || 0;
        if (s.airSpin > 0.05 || Math.abs(vz) <= 1.5) {
          // Mid-air apex / double-jump playful tuck
          backFootX = -4.0;
          backFootY = -6.5;
          backFootAng = 0.45;
          frontFootX = 5.5;
          frontFootY = -8.0;
          frontFootAng = 0.35;
        } else if (vz > 1.5) {
          // Jump ascent: dynamic bent-knee jump pose
          frontFootX = 6.5;
          frontFootY = -8.5;
          frontFootAng = 0.3;
          backFootX = -6.5;
          backFootY = 2.0;
          backFootAng = 0.55;
        } else {
          // Falling: dangling legs reaching downward
          const dangle = Math.sin(time * 16) * 1.4;
          frontFootX = 4.2 + dangle;
          frontFootY = 3.2;
          frontFootAng = 0.42;
          backFootX = -4.2 - dangle;
          backFootY = 2.8;
          backFootAng = 0.32;
        }
      } else if (p.squash > 0.05 && stride < 0.2) {
        // Landing crouch: wide planted feet
        const spread = p.squash * 3.5;
        frontFootX = -5.5 - spread;
        frontFootY = 0;
        backFootX = 5.5 + spread;
        backFootY = 0;
      } else if (stride > 0.04) {
        // 8-Directional Walk / Run / Haste Dash stride cycle
        const strideRange = isDashing ? 13.5 : 10.5;
        const liftHeight = isDashing ? 9.5 : 7.2;

        const fSin = Math.sin(phase);
        const fCos = Math.cos(phase);
        const bSin = Math.sin(phase + Math.PI);
        const bCos = Math.cos(phase + Math.PI);

        frontFootX = -2.0 + fSin * strideRange * Math.min(1.25, stride);
        frontFootY = -Math.max(0, fCos) * liftHeight * Math.min(1.2, stride) + fSin * dirY * 1.8;
        frontFootAng = fCos > 0 ? 0.28 * fCos : -0.18 * Math.abs(fSin);

        backFootX = 2.0 + bSin * strideRange * Math.min(1.25, stride);
        backFootY = -Math.max(0, bCos) * liftHeight * Math.min(1.2, stride) + bSin * dirY * 1.8 - (dirY < -0.2 ? 1.2 : 0);
        backFootAng = bCos > 0 ? 0.28 * bCos : -0.18 * Math.abs(bSin);
      } else {
        // Idle: planted feet with soft breathing knee flex
        frontFootX = -5.0;
        frontFootY = 0;
        backFootX = 5.0;
        backFootY = 0;
      }

      // Compute Back Arm angle (radians in local space, 0 = +X forward, PI/2 = down, PI = back)
      let backArmAng = Math.PI * 0.62 + breath * 0.05;
      if (s.hurtRecoil > 0) {
        backArmAng = Math.PI * 0.35;
      } else if (s.castPulse > 0) {
        backArmAng = -Math.PI * 0.72;
      } else if (!p.onGround) {
        backArmAng = (p.vz || 0) > 1.5 ? -Math.PI * 0.78 : Math.PI * 0.92;
      } else if (isDashing) {
        // Anime haste-dash pose: back arm swept trailing behind
        backArmAng = Math.PI * 0.88 + Math.sin(phase) * 0.12;
      } else if (stride > 0.06) {
        // Swings in opposite phase to near/front leg
        backArmAng = Math.PI * 0.58 - Math.sin(phase) * 0.78 * Math.min(1.15, stride);
      }

      // Compute Front Arm angle & katana pose (Upper-body / Lower-body split!)
      const isActionUpper = s.attackRecoil > 0.02 || s.fanSlash > 0.02 || s.castPulse > 0.02 || s.hurtRecoil > 0.02;
      let frontArmAng = Math.PI * 0.38 - breath * 0.05;
      let frontArmLen = 10.5;
      let katanaAng = localAimAng + Math.PI * 0.28;

      if (s.hurtRecoil > 0.02) {
        frontArmAng = Math.PI * 0.72;
        katanaAng = -0.35;
      } else if (s.fanSlash > 0.02) {
        const sweep = (1 - easeOutCubic(1 - s.fanSlash) * 2) * 1.45 * s.slashDir;
        frontArmAng = localAimAng + sweep * 0.7;
        frontArmLen = 12.2;
        katanaAng = localAimAng + Math.PI * 0.5 + sweep * 1.1;
      } else if (s.attackRecoil > 0.02) {
        const punch = Math.sin(s.attackRecoil * Math.PI);
        frontArmAng = localAimAng;
        frontArmLen = 10.5 + punch * 4.5;
        katanaAng = localAimAng + Math.PI * 0.45 - punch * 0.25;
      } else if (s.castPulse > 0.02) {
        frontArmAng = -Math.PI * 0.35 - Math.sin(s.castPulse * Math.PI) * 0.4;
        frontArmLen = 11.8;
        katanaAng = -Math.PI * 0.12;
      } else if (!p.onGround) {
        frontArmAng = (p.vz || 0) > 1.5 ? -Math.PI * 0.22 : Math.PI * 0.14;
        katanaAng = localAimAng + Math.PI * 0.28;
      } else if (stride > 0.08 && !isActionUpper) {
        // Pumps naturally with run cycle when not attacking
        frontArmAng = Math.PI * 0.42 + Math.sin(phase) * 0.72 * Math.min(1.15, stride);
        katanaAng = frontArmAng + 0.55;
      } else {
        // Idle: gently aims katana toward aimAng while resting comfortably
        frontArmAng = lerp(Math.PI * 0.36, clamp(localAimAng, -0.75, 1.1), 0.35);
        katanaAng = localAimAng + Math.PI * 0.28;
      }

      // Begin rendering Hero Rig
      ctx.save();
      ctx.translate(Math.round(pos.x), Math.round(pos.y));
      ctx.scale(flipX * sx, sy);

      // Subtle cyan wind streaks behind feet during Haste Dash
      if (isDashing) {
        ctx.strokeStyle = 'rgba(56, 232, 255, 0.72)';
        ctx.lineWidth = 2.0;
        ctx.lineCap = 'round';
        const wOff = (time * 90) % 14;
        ctx.beginPath();
        ctx.moveTo(-14 - wOff * 0.4, -4);
        ctx.lineTo(-28 - wOff * 0.6, -4);
        ctx.moveTo(-10 - wOff * 0.5, -10);
        ctx.lineTo(-23 - wOff * 0.7, -10);
        ctx.stroke();
      }

      // Smooth 360 mid-air tuck spin on double/air jump
      if (s.airSpin > 0.01) {
        const spinAngle = easeOutCubic(1 - s.airSpin) * Math.PI * 2;
        ctx.translate(0, -28);
        ctx.rotate(spinAngle);
        ctx.translate(0, 28);
      }

      // Painter's Order:
      // 2. Articulated Whale Tail behind torso
      const tailWag = Math.sin(s.tailPhase) * (isDashing ? 1.35 : (stride > 0.1 ? 1.05 : 0.55));
      ctx.save();
      ctx.translate(0, runBounceY * 0.75);
      ctx.rotate(torsoLean * 0.65);
      this._drawWhaleTail(ctx, tailWag, jumpStretch + (isDashing ? 0.5 : 0), isFlash);
      ctx.restore();

      // 3. Back Arm (behind torso)
      ctx.save();
      ctx.translate(0, runBounceY);
      ctx.rotate(torsoLean);
      this._drawArm(ctx, -11.5, -26.5, backArmAng, 10.2, true, isFlash);
      ctx.restore();

      // 4. Articulated Back Leg & Front Leg + Feet (clearly visible beneath dress hem)
      this._drawLeg(ctx, backHipX, hipY, backFootX, backFootY, backFootAng, true, isFlash);
      this._drawLeg(ctx, frontHipX, hipY, frontFootX, frontFootY, frontFootAng, false, isFlash);

      // 5. Torso / Maid Dress + 6. Head + Hair + Headdress + 7. Front Arm + Katana
      const S = 0.48;
      const torsoImg = isFlash ? this._torsoFlash : this._torsoCanvas;
      const headImg = isFlash ? this._headFlash : this._headCanvas;

      ctx.save();
      ctx.translate(0, runBounceY + breath * 0.55);
      ctx.rotate(torsoLean);

      // Torso cutout (135x60 scaled by 0.48 -> 64.8x28.8; hem sits at y = -11)
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(torsoImg, -67.5 * S, -35.5, 135 * S, 60 * S);

      // Head cutout mounted on neck pivot (0, -33) with delayed bounce & directional tilt
      const headTilt = -torsoLean * 0.32 + Math.sin(phase) * 0.03 * Math.min(1, stride) + (s.hurtRecoil > 0 ? -0.18 * s.hurtRecoil : 0);
      ctx.save();
      ctx.translate(0, -33 + s.headLagY + breath * 0.35);
      ctx.rotate(headTilt);
      ctx.drawImage(headImg, -67.5 * S, -81 * S, 135 * S, 90 * S);
      ctx.restore();

      // 7. Front Arm + Purple Katana
      const fShX = 11.5;
      const fShY = -26.5;
      const handX = fShX + Math.cos(frontArmAng) * (frontArmLen + 1.8);
      const handY = fShY + Math.sin(frontArmAng) * (frontArmLen + 1.8);

      // Draw purple katana gripped in front hand
      this._drawKatana(ctx, handX, handY, katanaAng, isFlash, s.castPulse);
      // Draw front arm puff sleeve + cuff + hand on top of hilt grip
      this._drawArm(ctx, fShX, fShY, frontArmAng, frontArmLen, false, isFlash);

      ctx.restore();
      ctx.restore();
    }
  };

  global.HeroRig = HeroRig;
})(window);
