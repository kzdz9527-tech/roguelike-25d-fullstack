(function (global) {
  const isLocalBackend =
    window.location.protocol === 'http:' || window.location.protocol === 'https:';

  const defaultHttpBase =
    isLocalBackend && window.location.port === '3001'
      ? window.location.origin
      : 'http://localhost:3001';

  const httpBase = global.ROGUELIKE_API_BASE || defaultHttpBase;
  const wsBase = httpBase.replace(/^http/, 'ws') + '/ws';

  global.APP_CONFIG = {
    API_BASE: httpBase,
    WS_URL: wsBase
  };

  const DEFAULT_PLANETS = [
    {
      id: 'ice',
      name: '❄️ 冰雪星球',
      shortName: '冰雪星球',
      subtitle: '冰川雪峰 · 极光冻湖',
      desc: '万里冰封的极光冰原与高耸雪峰，冻结冰湖可自由滑跃探索。',
      themeColor: '#7dd3fc',
      ringColor: '#bae6fd',
      bgColor: '#102030',
      skyTint: 'rgba(186, 230, 253, 0.07)'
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
      skyTint: 'rgba(249, 115, 22, 0.09)'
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
      skyTint: 'rgba(120, 210, 140, 0.05)'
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
      skyTint: 'rgba(250, 204, 21, 0.06)'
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
      skyTint: 'rgba(56, 189, 248, 0.07)'
    }
  ];

  global.GAME_DATA = {
    DIFFICULTIES: [],
    PLANETS: DEFAULT_PLANETS,
    BIOMES: DEFAULT_PLANETS.reduce((acc, p) => {
      acc[p.id] = p;
      return acc;
    }, {}),
    SKILLS: [],
    ENEMY_TYPES: {},
    UPGRADE_POOL: []
  };
})(window);
