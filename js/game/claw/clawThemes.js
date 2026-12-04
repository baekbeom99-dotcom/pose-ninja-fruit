/**
 * Stage Themes, Themed Plush Character Rosters, and Level 2+ Flying Disruptor Definitions
 * for Claw Machine Mode ("🧸 인형뽑기").
 *
 * Concepts include:
 *   1. FUGGLER  - 괴짜 퍼글러 몬스터관
 *   2. ANIMAL   - 큐티 애니멀 동물원
 *   3. GHOST    - 으스스 유령 저택관
 *   4. ONEPIECE - 해적왕 모험 항해관 (등장인물 특징 일부 차용)
 *   5. SPONGE   - 보글보글 바닷속 스펀지관 (일부 특징 차용)
 *   6. POKEMON  - 몬스터볼 포켓 배틀관 (일부 특징 차용)
 *   7. SWEET    - 파스텔 디저트 마카롱관
 *   8. SPACE    - 사이버 우주 외계인관
 */

export const ANIMAL_DOLL_TYPES = [
  {
    id: 'MINI_CHICK',
    name: '꼬마 병아리',
    kind: 'CHICK',
    radiusX: 22,
    radiusY: 23,
    points: 120,
    bodyColor: '#fde047',
    accentColor: '#f97316',
    cheekColor: '#fb7185'
  },
  {
    id: 'MINI_BEAR',
    name: '꼬마 곰돌이',
    kind: 'BEAR',
    radiusX: 25,
    radiusY: 27,
    points: 110,
    bodyColor: '#d97706',
    accentColor: '#fef3c7',
    cheekColor: '#fb7185'
  },
  {
    id: 'CHEESE_CAT',
    name: '치즈 냥이',
    kind: 'CAT',
    radiusX: 27,
    radiusY: 28,
    points: 130,
    bodyColor: '#fb923c',
    accentColor: '#fffbeb',
    cheekColor: '#f43f5e'
  },
  {
    id: 'BABY_PENGUIN',
    name: '아기 펭귄',
    kind: 'PENGUIN',
    radiusX: 28,
    radiusY: 31,
    points: 140,
    bodyColor: '#38bdf8',
    accentColor: '#f8fafc',
    cheekColor: '#f472b6'
  },
  {
    id: 'FLUFFY_BUNNY',
    name: '토실 토끼',
    kind: 'BUNNY',
    radiusX: 30,
    radiusY: 39,
    points: 160,
    bodyColor: '#fbcfe8',
    accentColor: '#fdf2f8',
    cheekColor: '#f43f5e'
  },
  {
    id: 'FENNEC_FOX',
    name: '사막 여우',
    kind: 'FOX',
    radiusX: 32,
    radiusY: 33,
    points: 180,
    bodyColor: '#f59e0b',
    accentColor: '#fef9c3',
    cheekColor: '#fb7185'
  },
  {
    id: 'SQUISHY_OCTO',
    name: '말랑 문어',
    kind: 'OCTO',
    radiusX: 34,
    radiusY: 31,
    points: 190,
    bodyColor: '#c084fc',
    accentColor: '#f5d0fe',
    cheekColor: '#fb7185'
  },
  {
    id: 'BIGEYE_FROG',
    name: '왕눈 개구리',
    kind: 'FROG',
    radiusX: 36,
    radiusY: 29,
    points: 200,
    bodyColor: '#4ade80',
    accentColor: '#dcfce7',
    cheekColor: '#fb7185'
  },
  {
    id: 'CHUBBY_DINO',
    name: '통통 공룡',
    kind: 'DINO',
    radiusX: 41,
    radiusY: 40,
    points: 280,
    bodyColor: '#10b981',
    accentColor: '#a7f3d0',
    cheekColor: '#f472b6'
  },
  {
    id: 'GIANT_PANDA',
    name: '대왕 판다',
    kind: 'PANDA',
    radiusX: 44,
    radiusY: 44,
    points: 320,
    bodyColor: '#f8fafc',
    accentColor: '#1e293b',
    cheekColor: '#fb7185'
  },
  {
    id: 'RAINBOW_UNICORN',
    name: '무지개 유니콘',
    kind: 'UNICORN',
    radiusX: 42,
    radiusY: 45,
    points: 400,
    bodyColor: '#e879f9',
    accentColor: '#fde047',
    cheekColor: '#f43f5e'
  },
  {
    id: 'FUGGLER_MONSTER',
    name: '퍼글러 몬스터',
    kind: 'FUGGLER',
    radiusX: 38,
    radiusY: 38,
    points: 350,
    bodyColor: '#7c3aed',
    accentColor: '#ddd6fe',
    cheekColor: '#f472b6'
  },
  {
    id: 'MONCHHICHI',
    name: '복실 몬치치',
    kind: 'MONCHHICHI',
    radiusX: 31,
    radiusY: 37,
    points: 260,
    bodyColor: '#92400e',
    accentColor: '#fed7aa',
    cheekColor: '#fb7185'
  },
  {
    id: 'USAHANA',
    name: '알록 우사하나',
    kind: 'USAHANA',
    radiusX: 30,
    radiusY: 42,
    points: 310,
    bodyColor: '#ffffff',
    accentColor: '#fef08a',
    cheekColor: '#f472b6'
  }
];

export const FUGGLER_DOLL_TYPES = [
  {
    id: 'FUGGLER_MONSTER',
    name: '퍼글러 보라몬',
    kind: 'FUGGLER',
    radiusX: 38,
    radiusY: 38,
    points: 350,
    bodyColor: '#7c3aed',
    accentColor: '#ddd6fe',
    cheekColor: '#f472b6'
  },
  {
    id: 'FUGGLER_SLIME',
    name: '라임 3눈 퍼글러',
    kind: 'FUGGLER_TRICLOPS',
    radiusX: 34,
    radiusY: 36,
    points: 330,
    bodyColor: '#84cc16',
    accentColor: '#ecfccb',
    cheekColor: '#fb7185'
  },
  {
    id: 'FUGGLER_RABBIT',
    name: '토끼귀 퍼글러',
    kind: 'FUGGLER_BUNNY',
    radiusX: 30,
    radiusY: 41,
    points: 340,
    bodyColor: '#f43f5e',
    accentColor: '#ffe4e6',
    cheekColor: '#fda4af'
  },
  {
    id: 'FUGGLER_CYCLOPS',
    name: '외눈박이 퍼글러',
    kind: 'FUGGLER_CYCLOPS',
    radiusX: 36,
    radiusY: 36,
    points: 370,
    bodyColor: '#06b6d4',
    accentColor: '#cffafe',
    cheekColor: '#f472b6'
  },
  {
    id: 'FUGGLER_MUMMY',
    name: '붕대 미라 퍼글러',
    kind: 'FUGGLER_MUMMY',
    radiusX: 32,
    radiusY: 35,
    points: 320,
    bodyColor: '#e2e8f0',
    accentColor: '#94a3b8',
    cheekColor: '#fbbf24'
  }
];

export const GHOST_DOLL_TYPES = [
  {
    id: 'GHOST_BEDSHEET',
    name: '꼬마 하얀유령',
    kind: 'GHOST_SHEET',
    radiusX: 32,
    radiusY: 38,
    points: 240,
    bodyColor: '#f8fafc',
    accentColor: '#e2e8f0',
    cheekColor: '#f472b6'
  },
  {
    id: 'GHOST_PUMPKIN',
    name: '마녀모자 호박령',
    kind: 'GHOST_PUMPKIN',
    radiusX: 36,
    radiusY: 35,
    points: 290,
    bodyColor: '#f97316',
    accentColor: '#7e22ce',
    cheekColor: '#fde047'
  },
  {
    id: 'GHOST_JIANGSHI',
    name: '부적 꼬마강시',
    kind: 'GHOST_JIANGSHI',
    radiusX: 31,
    radiusY: 39,
    points: 310,
    bodyColor: '#334155',
    accentColor: '#fde047',
    cheekColor: '#fb7185'
  },
  {
    id: 'GHOST_VAMPBAT',
    name: '보라 뱀파이어박쥐',
    kind: 'GHOST_BAT',
    radiusX: 34,
    radiusY: 33,
    points: 270,
    bodyColor: '#7e22ce',
    accentColor: '#f3e8ff',
    cheekColor: '#f43f5e'
  },
  {
    id: 'GHOST_SKULL',
    name: '네온 해골 도깨비',
    kind: 'GHOST_SKULL',
    radiusX: 30,
    radiusY: 35,
    points: 340,
    bodyColor: '#99f6e4',
    accentColor: '#0f172a',
    cheekColor: '#2dd4bf'
  }
];

export const ONEPIECE_DOLL_TYPES = [
  {
    id: 'OP_STRAWHAT',
    name: '밀짚모자 모험가',
    kind: 'OP_STRAWHAT',
    radiusX: 32,
    radiusY: 37,
    points: 360,
    bodyColor: '#ef4444',
    accentColor: '#fde047',
    cheekColor: '#fb7185'
  },
  {
    id: 'OP_REINDEER',
    name: '분홍모자 순록의사',
    kind: 'OP_REINDEER',
    radiusX: 30,
    radiusY: 39,
    points: 340,
    bodyColor: '#b45309',
    accentColor: '#f472b6',
    cheekColor: '#fb7185'
  },
  {
    id: 'OP_SWORDSMAN',
    name: '초록두건 삼도검사',
    kind: 'OP_SWORDSMAN',
    radiusX: 34,
    radiusY: 36,
    points: 330,
    bodyColor: '#16a34a',
    accentColor: '#1e293b',
    cheekColor: '#f472b6'
  },
  {
    id: 'OP_CHEF',
    name: '뱅글눈썹 셰프',
    kind: 'OP_CHEF',
    radiusX: 31,
    radiusY: 36,
    points: 310,
    bodyColor: '#1e293b',
    accentColor: '#fde047',
    cheekColor: '#fb7185'
  },
  {
    id: 'OP_DEVILFRUIT',
    name: '소용돌이 악마열매',
    kind: 'OP_DEVILFRUIT',
    radiusX: 35,
    radiusY: 35,
    points: 420,
    bodyColor: '#9333ea',
    accentColor: '#e9d5ff',
    cheekColor: '#4ade80'
  }
];

export const SPONGE_DOLL_TYPES = [
  {
    id: 'SB_SPONGE',
    name: '네모 구멍 스펀지',
    kind: 'SB_SPONGE',
    radiusX: 32,
    radiusY: 36,
    points: 350,
    bodyColor: '#fde047',
    accentColor: '#78350f',
    cheekColor: '#fb7185'
  },
  {
    id: 'SB_STARFISH',
    name: '꽃바지 분홍별',
    kind: 'SB_STARFISH',
    radiusX: 36,
    radiusY: 37,
    points: 320,
    bodyColor: '#fb7185',
    accentColor: '#a3e635',
    cheekColor: '#f43f5e'
  },
  {
    id: 'SB_SQUID',
    name: '투덜 코왕 문어',
    kind: 'SB_SQUID',
    radiusX: 29,
    radiusY: 38,
    points: 290,
    bodyColor: '#5eead4',
    accentColor: '#99f6e4',
    cheekColor: '#14b8a6'
  },
  {
    id: 'SB_CRAB',
    name: '집게 황금사장',
    kind: 'SB_CRAB',
    radiusX: 36,
    radiusY: 33,
    points: 360,
    bodyColor: '#ef4444',
    accentColor: '#38bdf8',
    cheekColor: '#fde047'
  },
  {
    id: 'SB_SNAIL',
    name: '야옹 분홍달팽이',
    kind: 'SB_SNAIL',
    radiusX: 32,
    radiusY: 32,
    points: 280,
    bodyColor: '#60a5fa',
    accentColor: '#f472b6',
    cheekColor: '#fb7185'
  }
];

export const POKEMON_DOLL_TYPES = [
  {
    id: 'PK_ELECTRIC',
    name: '찌릿 번개쥐',
    kind: 'PK_ELECTRIC',
    radiusX: 31,
    radiusY: 37,
    points: 380,
    bodyColor: '#facc15',
    accentColor: '#fef08a',
    cheekColor: '#ef4444'
  },
  {
    id: 'PK_PUFF',
    name: '동글 멜로디 요정',
    kind: 'PK_PUFF',
    radiusX: 34,
    radiusY: 34,
    points: 300,
    bodyColor: '#fbcfe8',
    accentColor: '#2dd4bf',
    cheekColor: '#f472b6'
  },
  {
    id: 'PK_TURTLE',
    name: '선글라스 물거북',
    kind: 'PK_TURTLE',
    radiusX: 32,
    radiusY: 34,
    points: 330,
    bodyColor: '#38bdf8',
    accentColor: '#b45309',
    cheekColor: '#fb7185'
  },
  {
    id: 'PK_FLAME',
    name: '불꽃꼬리 아기용',
    kind: 'PK_FLAME',
    radiusX: 31,
    radiusY: 36,
    points: 350,
    bodyColor: '#fb923c',
    accentColor: '#fef3c7',
    cheekColor: '#ef4444'
  },
  {
    id: 'PK_SLEEPY',
    name: '꾸벅꾸벅 큰곰',
    kind: 'PK_SLEEPY',
    radiusX: 41,
    radiusY: 42,
    points: 410,
    bodyColor: '#0f766e',
    accentColor: '#fef3c7',
    cheekColor: '#f472b6'
  }
];

export const SWEET_DOLL_TYPES = [
  {
    id: 'USAHANA',
    name: '알록 우사하나',
    kind: 'USAHANA',
    radiusX: 30,
    radiusY: 42,
    points: 310,
    bodyColor: '#ffffff',
    accentColor: '#fef08a',
    cheekColor: '#f472b6'
  },
  {
    id: 'SWEET_PUDDING',
    name: '베레모 푸딩강아지',
    kind: 'SWEET_PUDDING',
    radiusX: 35,
    radiusY: 34,
    points: 340,
    bodyColor: '#fef08a',
    accentColor: '#78350f',
    cheekColor: '#fb7185'
  },
  {
    id: 'SWEET_HOOD',
    name: '빨간두건 토끼',
    kind: 'SWEET_HOOD',
    radiusX: 30,
    radiusY: 39,
    points: 330,
    bodyColor: '#f43f5e',
    accentColor: '#fff1f2',
    cheekColor: '#fb7185'
  },
  {
    id: 'SWEET_MACARON',
    name: '딸기 마카롱곰',
    kind: 'SWEET_MACARON',
    radiusX: 34,
    radiusY: 32,
    points: 280,
    bodyColor: '#f9a8d4',
    accentColor: '#fffbeb',
    cheekColor: '#f43f5e'
  },
  {
    id: 'SWEET_CREAM',
    name: '민트초코 체리냥',
    kind: 'SWEET_CREAM',
    radiusX: 29,
    radiusY: 32,
    points: 270,
    bodyColor: '#6ee7b7',
    accentColor: '#78350f',
    cheekColor: '#f43f5e'
  }
];

export const SPACE_DOLL_TYPES = [
  {
    id: 'SPACE_ALIEN3',
    name: '세눈 초록 외계인',
    kind: 'SPACE_ALIEN3',
    radiusX: 31,
    radiusY: 36,
    points: 350,
    bodyColor: '#4ade80',
    accentColor: '#3b82f6',
    cheekColor: '#22d3ee'
  },
  {
    id: 'SPACE_ASTRO',
    name: '헬멧 우주강아지',
    kind: 'SPACE_ASTRO',
    radiusX: 34,
    radiusY: 36,
    points: 370,
    bodyColor: '#f8fafc',
    accentColor: '#38bdf8',
    cheekColor: '#fb7185'
  },
  {
    id: 'SPACE_ROBOT',
    name: '네모 레트로봇',
    kind: 'SPACE_ROBOT',
    radiusX: 32,
    radiusY: 34,
    points: 320,
    bodyColor: '#94a3b8',
    accentColor: '#22d3ee',
    cheekColor: '#f43f5e'
  },
  {
    id: 'SPACE_SLIME',
    name: '은하 별 슬라임',
    kind: 'SPACE_SLIME',
    radiusX: 35,
    radiusY: 31,
    points: 290,
    bodyColor: '#818cf8',
    accentColor: '#fde047',
    cheekColor: '#e879f9'
  },
  {
    id: 'MONCHHICHI',
    name: '우주 몬치치',
    kind: 'MONCHHICHI',
    radiusX: 31,
    radiusY: 37,
    points: 300,
    bodyColor: '#92400e',
    accentColor: '#fed7aa',
    cheekColor: '#fb7185'
  }
];

// Combined catalog preserving every doll spec (for uniform indexing & sprite render tests)
export const ALL_THEMED_DOLL_TYPES = (() => {
  const seen = new Set();
  const list = [];
  for (const group of [
    ANIMAL_DOLL_TYPES,
    FUGGLER_DOLL_TYPES,
    GHOST_DOLL_TYPES,
    ONEPIECE_DOLL_TYPES,
    SPONGE_DOLL_TYPES,
    POKEMON_DOLL_TYPES,
    SWEET_DOLL_TYPES,
    SPACE_DOLL_TYPES
  ]) {
    for (const d of group) {
      if (!seen.has(d.id)) {
        seen.add(d.id);
        list.push(d);
      }
    }
  }
  return list;
})();

export const CLAW_THEMES = [
  {
    id: 'FUGGLER',
    name: '🤪 퍼글러 괴짜 몬스터관',
    shortLabel: '퍼글러 몬스터',
    motif: 'STITCH',
    dolls: FUGGLER_DOLL_TYPES,
    hazard: {
      id: 'FLY_FUGGLER_BAT',
      name: '🦷 날개 틀니박쥐',
      kind: 'FLY_BAT_TOOTH',
      radiusX: 26,
      radiusY: 24,
      points: 380,
      bodyColor: '#9333ea',
      accentColor: '#fef08a',
      cheekColor: '#a3e635'
    },
    palette: {
      outerWash: 'rgba(126, 34, 206, 0.14)',
      bgTop: 'rgba(46, 16, 101, 0.80)',
      bgMid: 'rgba(88, 28, 135, 0.68)',
      bgBottom: 'rgba(15, 23, 42, 0.90)',
      borderColor: '#a855f7',
      borderGlow: '#a3e635',
      ledA: '#a3e635',
      ledB: '#f43f5e',
      chuteColor: '#a3e635',
      floorColor: 'rgba(163, 230, 53, 0.30)',
      shelfBg: 'rgba(29, 14, 58, 0.56)',
      shelfBorder: 'rgba(163, 230, 53, 0.50)',
      shelfLedge: 'rgba(168, 85, 247, 0.35)',
      shelfTitleColor: '#bef264'
    }
  },
  {
    id: 'ANIMAL',
    name: '🐾 큐티 애니멀 동물원',
    shortLabel: '큐티 애니멀',
    motif: 'PAWS',
    dolls: ANIMAL_DOLL_TYPES,
    hazard: {
      id: 'FLY_HONEY_BEE',
      name: '🐝 장난꿀벌',
      kind: 'FLY_BEE',
      radiusX: 25,
      radiusY: 24,
      points: 340,
      bodyColor: '#facc15',
      accentColor: '#1e293b',
      cheekColor: '#fb7185'
    },
    palette: {
      outerWash: 'rgba(244, 114, 182, 0.10)',
      bgTop: 'rgba(30, 27, 75, 0.72)',
      bgMid: 'rgba(49, 46, 129, 0.62)',
      bgBottom: 'rgba(15, 23, 42, 0.85)',
      borderColor: '#f472b6',
      borderGlow: '#fde047',
      ledA: '#fde047',
      ledB: '#f472b6',
      chuteColor: '#38bdf8',
      floorColor: 'rgba(236, 72, 153, 0.25)',
      shelfBg: 'rgba(15, 23, 42, 0.50)',
      shelfBorder: 'rgba(244, 114, 182, 0.42)',
      shelfLedge: 'rgba(244, 114, 182, 0.28)',
      shelfTitleColor: '#fde047'
    }
  },
  {
    id: 'GHOST',
    name: '👻 으스스 유령 저택관',
    shortLabel: '유령 저택',
    motif: 'SPOOKY',
    dolls: GHOST_DOLL_TYPES,
    hazard: {
      id: 'FLY_WISP',
      name: '🔥 푸른 도깨비불',
      kind: 'FLY_WISP',
      radiusX: 25,
      radiusY: 27,
      points: 360,
      bodyColor: '#2dd4bf',
      accentColor: '#f0fdfa',
      cheekColor: '#a855f7'
    },
    palette: {
      outerWash: 'rgba(15, 23, 42, 0.20)',
      bgTop: 'rgba(15, 23, 42, 0.88)',
      bgMid: 'rgba(30, 41, 59, 0.78)',
      bgBottom: 'rgba(9, 9, 24, 0.94)',
      borderColor: '#2dd4bf',
      borderGlow: '#c084fc',
      ledA: '#c084fc',
      ledB: '#2dd4bf',
      chuteColor: '#c084fc',
      floorColor: 'rgba(45, 212, 191, 0.24)',
      shelfBg: 'rgba(10, 15, 32, 0.62)',
      shelfBorder: 'rgba(45, 212, 191, 0.48)',
      shelfLedge: 'rgba(192, 132, 252, 0.30)',
      shelfTitleColor: '#5eead4'
    }
  },
  {
    id: 'ONEPIECE',
    name: '🏴‍☠️ 해적왕 모험 항해관',
    shortLabel: '해적 항해',
    motif: 'WAVES',
    dolls: ONEPIECE_DOLL_TYPES,
    hazard: {
      id: 'FLY_SEAGULL',
      name: '📰 소식 갈매기',
      kind: 'FLY_SEAGULL',
      radiusX: 26,
      radiusY: 24,
      points: 370,
      bodyColor: '#f8fafc',
      accentColor: '#38bdf8',
      cheekColor: '#f59e0b'
    },
    palette: {
      outerWash: 'rgba(245, 158, 11, 0.12)',
      bgTop: 'rgba(12, 74, 110, 0.78)',
      bgMid: 'rgba(3, 105, 161, 0.65)',
      bgBottom: 'rgba(15, 23, 42, 0.90)',
      borderColor: '#f59e0b',
      borderGlow: '#ef4444',
      ledA: '#ef4444',
      ledB: '#fde047',
      chuteColor: '#facc15',
      floorColor: 'rgba(56, 189, 248, 0.30)',
      shelfBg: 'rgba(12, 42, 68, 0.56)',
      shelfBorder: 'rgba(245, 158, 11, 0.50)',
      shelfLedge: 'rgba(56, 189, 248, 0.32)',
      shelfTitleColor: '#fcd34d'
    }
  },
  {
    id: 'SPONGE',
    name: '🍍 보글보글 바닷속 스펀지관',
    shortLabel: '바닷속 스펀지',
    motif: 'BUBBLES',
    dolls: SPONGE_DOLL_TYPES,
    hazard: {
      id: 'FLY_JELLY',
      name: '🪼 찌릿 해파리',
      kind: 'FLY_JELLY',
      radiusX: 25,
      radiusY: 26,
      points: 350,
      bodyColor: '#f472b6',
      accentColor: '#fbcfe8',
      cheekColor: '#fde047'
    },
    palette: {
      outerWash: 'rgba(6, 182, 212, 0.14)',
      bgTop: 'rgba(8, 145, 178, 0.74)',
      bgMid: 'rgba(14, 116, 144, 0.68)',
      bgBottom: 'rgba(13, 148, 136, 0.86)',
      borderColor: '#fde047',
      borderGlow: '#38bdf8',
      ledA: '#38bdf8',
      ledB: '#fde047',
      chuteColor: '#fde047',
      floorColor: 'rgba(253, 224, 71, 0.30)',
      shelfBg: 'rgba(8, 72, 92, 0.54)',
      shelfBorder: 'rgba(253, 224, 71, 0.52)',
      shelfLedge: 'rgba(56, 189, 248, 0.36)',
      shelfTitleColor: '#fef08a'
    }
  },
  {
    id: 'POKEMON',
    name: '⚡ 몬스터볼 포켓 배틀관',
    shortLabel: '포켓 배틀',
    motif: 'POKEBALL',
    dolls: POKEMON_DOLL_TYPES,
    hazard: {
      id: 'FLY_VOLTBALL',
      name: '⚡ 폭주 일렉볼',
      kind: 'FLY_VOLTBALL',
      radiusX: 25,
      radiusY: 25,
      points: 390,
      bodyColor: '#ef4444',
      accentColor: '#ffffff',
      cheekColor: '#facc15'
    },
    palette: {
      outerWash: 'rgba(239, 68, 68, 0.12)',
      bgTop: 'rgba(127, 29, 29, 0.74)',
      bgMid: 'rgba(30, 41, 59, 0.75)',
      bgBottom: 'rgba(15, 23, 42, 0.92)',
      borderColor: '#ef4444',
      borderGlow: '#facc15',
      ledA: '#ffffff',
      ledB: '#ef4444',
      chuteColor: '#fde047',
      floorColor: 'rgba(239, 68, 68, 0.28)',
      shelfBg: 'rgba(30, 20, 26, 0.58)',
      shelfBorder: 'rgba(239, 68, 68, 0.52)',
      shelfLedge: 'rgba(250, 204, 21, 0.30)',
      shelfTitleColor: '#fca5a5'
    }
  },
  {
    id: 'SWEET',
    name: '🍰 파스텔 디저트 마카롱관',
    shortLabel: '디저트 마카롱',
    motif: 'SWEETS',
    dolls: SWEET_DOLL_TYPES,
    hazard: {
      id: 'FLY_CUPCAKE',
      name: '🧁 날개 컵케이크',
      kind: 'FLY_CUPCAKE',
      radiusX: 25,
      radiusY: 25,
      points: 360,
      bodyColor: '#f472b6',
      accentColor: '#fef08a',
      cheekColor: '#fb7185'
    },
    palette: {
      outerWash: 'rgba(251, 113, 133, 0.13)',
      bgTop: 'rgba(131, 24, 67, 0.70)',
      bgMid: 'rgba(157, 23, 77, 0.62)',
      bgBottom: 'rgba(76, 29, 149, 0.82)',
      borderColor: '#fb7185',
      borderGlow: '#fef08a',
      ledA: '#fbcfe8',
      ledB: '#fef08a',
      chuteColor: '#f9a8d4',
      floorColor: 'rgba(251, 207, 232, 0.28)',
      shelfBg: 'rgba(80, 20, 48, 0.52)',
      shelfBorder: 'rgba(251, 113, 133, 0.52)',
      shelfLedge: 'rgba(254, 240, 138, 0.30)',
      shelfTitleColor: '#fbcfe8'
    }
  },
  {
    id: 'SPACE',
    name: '🚀 사이버 우주 외계인관',
    shortLabel: '사이버 우주',
    motif: 'STARS',
    dolls: SPACE_DOLL_TYPES,
    hazard: {
      id: 'FLY_UFO',
      name: '🛸 장난 미니UFO',
      kind: 'FLY_UFO',
      radiusX: 27,
      radiusY: 22,
      points: 400,
      bodyColor: '#22d3ee',
      accentColor: '#e879f9',
      cheekColor: '#4ade80'
    },
    palette: {
      outerWash: 'rgba(34, 211, 238, 0.12)',
      bgTop: 'rgba(15, 23, 42, 0.84)',
      bgMid: 'rgba(49, 46, 129, 0.72)',
      bgBottom: 'rgba(2, 6, 23, 0.94)',
      borderColor: '#22d3ee',
      borderGlow: '#e879f9',
      ledA: '#e879f9',
      ledB: '#22d3ee',
      chuteColor: '#22d3ee',
      floorColor: 'rgba(34, 211, 238, 0.24)',
      shelfBg: 'rgba(12, 24, 52, 0.58)',
      shelfBorder: 'rgba(34, 211, 238, 0.50)',
      shelfLedge: 'rgba(232, 121, 249, 0.30)',
      shelfTitleColor: '#67e8f9'
    }
  }
];
