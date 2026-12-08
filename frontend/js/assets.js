(function (global) {
  class AssetManager {
    constructor() {
      this.heroImg = null;
      this.heroReady = false;
      this.lotusImg = null;
      this.lotusReady = false;
      this.battleshipImg = null;
      this.battleshipReady = false;
      this.mobs = []; // { id, img, ready, w, h, isBoss, flashCanvas }
      this.mobById = new Map();
      this.normalMobs = [];
      this.bossMobs = [];
      this._flashCache = new Map();
    }

    loadAll() {
      const manifest = global.ASSET_MANIFEST;
      if (!manifest) return;

      // Load Hero (大肥鱼)
      const hImg = new Image();
      hImg.onload = () => {
        this.heroImg = hImg;
        this.heroReady = true;
      };
      hImg.src = manifest.hero;

      // Load Golden Lotus projectile
      const lImg = new Image();
      lImg.onload = () => {
        this.lotusImg = lImg;
        this.lotusReady = true;
      };
      lImg.src = 'assets/lotus.png';

      // Load Interstellar Battleship Ultimate
      const bImg = new Image();
      bImg.onload = () => {
        this.battleshipImg = bImg;
        this.battleshipReady = true;
      };
      bImg.src = 'assets/battleship.png';

      // Load all 47 monster sprites
      this.mobs = manifest.mobs.map((m) => {
        const entry = {
          id: m.id,
          src: m.src,
          w: m.w,
          h: m.h,
          isBoss: !!m.isBoss,
          img: new Image(),
          ready: false
        };
        entry.img.onload = () => {
          entry.ready = true;
        };
        entry.img.src = m.src;
        return entry;
      });

      this.mobById.clear();
      for (const m of this.mobs) {
        this.mobById.set(m.id, m);
      }

      this.normalMobs = this.mobs.filter((m) => !m.isBoss);
      this.bossMobs = this.mobs.filter((m) => m.isBoss);
      if (this.normalMobs.length === 0) this.normalMobs = this.mobs;
      if (this.bossMobs.length === 0) this.bossMobs = this.mobs;
    }

    getMobById(id) {
      return this.mobById.get(id) || null;
    }

    pickMobSprite(isBoss = false) {
      const pool = isBoss ? this.bossMobs : this.mobs;
      if (!pool || pool.length === 0) return null;
      return pool[Math.floor(Math.random() * pool.length)];
    }

    getWhiteFlashCanvas(key, img) {
      if (this._flashCache.has(key)) return this._flashCache.get(key);
      const c = document.createElement('canvas');
      c.width = img.naturalWidth || img.width;
      c.height = img.naturalHeight || img.height;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0);
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.fillRect(0, 0, c.width, c.height);
      this._flashCache.set(key, c);
      return c;
    }

    getTintedCanvas(key, img, color) {
      const ck = `${key}_${color}`;
      if (this._flashCache.has(ck)) return this._flashCache.get(ck);
      const c = document.createElement('canvas');
      c.width = img.naturalWidth || img.width;
      c.height = img.naturalHeight || img.height;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0);
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, c.width, c.height);
      this._flashCache.set(ck, c);
      return c;
    }
  }

  global.ASSETS = new AssetManager();
})(window);
