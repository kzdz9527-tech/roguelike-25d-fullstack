(function (global) {
  function drawEnemyModel(ctx, e, cam, cw, ch, time) {
    const airHeight = Math.max(0, e.z - (e.groundZ || 1));
    const shadowScale = Math.max(0.45, 1 - airHeight * 0.22);
    const shadowAlpha = Math.max(0.16, 0.45 - airHeight * 0.1);
    const radius = e.isBoss ? 0.72 : 0.36;
    ISO.drawShadow(ctx, e.x, e.y, e.groundZ || 1, radius * 1.2 * shadowScale, cam, cw, ch, shadowAlpha);

    if (e.isBoss) {
      ISO.drawGroundRing(
        ctx,
        e.x,
        e.y,
        e.groundZ || 1,
        0.95 + Math.sin(time * 5) * 0.08,
        cam,
        cw,
        ch,
        'rgba(244, 63, 94, 0.85)',
        2.6,
        'rgba(168, 85, 247, 0.18)'
      );
    }

    if (e.type === 'creeper' && e.aiState === 'fuse') {
      const progress = 1 - Math.max(0, e.fuseTimer / 0.85);
      ISO.drawGroundRing(
        ctx,
        e.x,
        e.y,
        e.groundZ || 1,
        2.3,
        cam,
        cw,
        ch,
        'rgba(244, 63, 94, 0.9)',
        2.2,
        `rgba(244, 63, 94, ${0.12 + progress * 0.25})`
      );
    }

    const onGround = Math.abs(e.z - (e.groundZ || 1)) < 0.08;
    const runBob = onGround ? Math.abs(Math.sin(time * 9 + (e.hopPhase || 0))) * 0.09 : 0;
    const pos = ISO.project(e.x, e.y, e.z + runBob, cam, cw, ch);
    const flash = e.hitFlash > 0 || (e.type === 'creeper' && e.aiState === 'fuse' && Math.floor(time * 18) % 2 === 0);

    let sx = 1;
    let sy = 1;
    if (e.squash > 0) {
      sx = 1 + e.squash * 0.24;
      sy = 1 - e.squash * 0.2;
    }
    if (e.type === 'creeper' && e.aiState === 'fuse') {
      const swell = 1 + (1 - e.fuseTimer / 0.85) * 0.26;
      sx *= swell;
      sy *= swell;
    }

    ctx.save();
    ctx.translate(Math.round(pos.x), Math.round(pos.y));
    ctx.scale(e.facingLeft ? -sx : sx, sy);

    let barOffsetY = 58;
    const sp = global.ASSETS ? global.ASSETS.getMobById(e.spriteId) : null;
    if (sp && sp.ready) {
      const img = flash ? global.ASSETS.getWhiteFlashCanvas(sp.id, sp.img) : sp.img;
      const scale = e.isBoss ? 1.25 : 0.96;
      const drawW = Math.round(sp.w * scale);
      const drawH = Math.round(sp.h * scale);
      barOffsetY = drawH + 8;

      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, -drawW * 0.5, -drawH + 6, drawW, drawH);
    } else {
      ctx.fillStyle = flash ? '#ffffff' : (e.color || '#4d9b3b');
      ctx.fillRect(-14, -40, 28, 40);
    }

    if (e.burnTimer > 0) {
      ctx.fillStyle = 'rgba(251, 146, 60, 0.92)';
      ctx.fillRect(Math.sin(time * 22) * 6 - 3, -barOffsetY + 12, 6, 8);
    }
    if (e.stunTimer > 0) {
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, -barOffsetY + 8, 12, 4, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();

    if (!e.isBoss && e.hp < e.maxHp) {
      ISO.drawHealthBar(ctx, pos.x, pos.y - barOffsetY, 38, e.hp / e.maxHp, '#f43f5e');
    }
  }

  global.Entities = {
    drawEnemyModel
  };
})(window);
