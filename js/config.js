/**
 * Pose Ninja Fruit - Global Configuration
 */
export const CONFIG = {
  // Canvas & Video display configuration
  CANVAS: {
    WIDTH: 1280,
    HEIGHT: 720,
    MIRROR: true
  },

  // Blade Tracking & Sensitivity
  BLADE: {
    MIN_VELOCITY_TO_SLICE: 0,    // Instant touch slicing (0 velocity threshold: any touch slices!)
    SWING_SOUND_VELOCITY: 160,   // Velocity required to play whoosh sound
    TOUCH_RADIUS: 28,            // Generous touch hitbox radius for hands/fingers
    TRAIL_LENGTH: 16,
    SMOOTHING_ALPHA: 0.65,
    COLORS: {
      P1_LEFT: { CORE: '#ffffff', GLOW: '#00e5ff', SPARK: '#38bdf8' },   // Cyan
      P1_RIGHT: { CORE: '#ffffff', GLOW: '#3b82f6', SPARK: '#60a5fa' },  // Blue
      P2_LEFT: { CORE: '#ffffff', GLOW: '#ff007f', SPARK: '#f43f5e' },   // Magenta / Pink
      P2_RIGHT: { CORE: '#ffffff', GLOW: '#f59e0b', SPARK: '#fcd34d' },  // Gold / Amber
      DOCTOR_STRANGE: {
        CORE: '#ffffff',
        INNER: '#fef08a',
        GLOW: '#f59e0b',
        SPARK: '#ea580c',
        MANDALA: '#f97316'
      }
    }
  },

  // Game Physics (High arcing, floaty 75% projectile speed)
  PHYSICS: {
    GRAVITY: 560,               // Softened gravity for floaty hangtime and soaring apex
    AIR_RESISTANCE: 0.9995,
    HALF_SEPARATION_SPEED: 260, // Sliced half separation speed
    HALF_ANGULAR_VELOCITY: 4.0  // Fruit rotation speed
  },

  // Gameplay Settings
  GAME: {
    START_LIVES: 5,
    MAX_LIVES: 5,
    COMBO_WINDOW_MS: 380,        // Generous combo window for larger fruits
    SPAWN_INTERVAL_MIN: 1.2,
    SPAWN_INTERVAL_MAX: 2.2,
    BOMB_PROBABILITY: 0.15,
    HEART_BONUS_PROBABILITY: 0.12,
    ULTIMATE_THRESHOLD: 12,      // 12 fruits to charge up ultimate
    GESTURE_HOLD_TIME: 0.50      // 500ms deliberate martial pose hold
  },

  // Fruit Types matching Reference Illustration ('Vector Fruits & Vegetable' Kawaii Art)
  FRUITS: {
    WATERMELON: {
      type: 'WATERMELON',
      radius: 96,
      points: 1,
      color: '#52b759',
      fleshColor: '#e83a45',
      juiceColor: '#d62839',
      rindColor: '#d8f0bc'
    },
    ORANGE: {
      type: 'ORANGE',
      radius: 80,
      points: 1,
      color: '#ff8b26',
      fleshColor: '#ffa726',
      juiceColor: '#f57c00',
      rindColor: '#ffe0b2'
    },
    APPLE: {
      type: 'APPLE',
      radius: 80,
      points: 1,
      color: '#f04351',
      fleshColor: '#ffebee',
      juiceColor: '#e53935',
      rindColor: '#ffcdd2'
    },
    BANANA: {
      type: 'BANANA',
      radius: 96,
      points: 2,
      color: '#ffdd40',
      fleshColor: '#fffa85',
      juiceColor: '#fbc02d',
      rindColor: '#fff9c4'
    },
    PINEAPPLE: {
      type: 'PINEAPPLE',
      radius: 98,
      points: 3,
      color: '#ffd147',
      fleshColor: '#fffa85',
      juiceColor: '#ffa526',
      rindColor: '#52b759'
    },
    STRAWBERRY: {
      type: 'STRAWBERRY',
      radius: 82,
      points: 2,
      color: '#f23c4a',
      fleshColor: '#ffe5e8',
      juiceColor: '#e53935',
      rindColor: '#52b759'
    },
    PEACH: {
      type: 'PEACH',
      radius: 84,
      points: 2,
      color: '#ff9f96',
      fleshColor: '#ffe0dc',
      juiceColor: '#ff6b7d',
      rindColor: '#52b759'
    },
    AVOCADO: {
      type: 'AVOCADO',
      radius: 86,
      points: 3,
      color: '#52a338',
      fleshColor: '#fcf395',
      juiceColor: '#855333',
      rindColor: '#52a338'
    },
    HEART_BONUS: {
      type: 'HEART_BONUS',
      radius: 44, // 1/2 size
      points: 5,
      color: '#f43f5e',
      fleshColor: '#fda4af',
      juiceColor: '#fb7185',
      rindColor: '#facc15'
    },
    BOMB: {
      type: 'BOMB',
      radius: 54, // 2/3 size
      points: 0,
      color: '#2c3437',
      fleshColor: '#ef4444',
      juiceColor: '#ffa526',
      rindColor: '#94a3b8'
    }
  },

  // Space Fishes for UFO Flying Fish Mode (Zero-G Swimming Entities)
  FISHES: {
    NEON_GOLDFISH: {
      type: 'NEON_GOLDFISH',
      radius: 80,
      points: 1,
      color: '#06b6d4',
      fleshColor: '#38bdf8',
      juiceColor: '#00f2fe',
      rindColor: '#facc15',
      name: '네온 금붕어'
    },
    CYBER_CLOWNFISH: {
      type: 'CYBER_CLOWNFISH',
      radius: 76,
      points: 1,
      color: '#f97316',
      fleshColor: '#ffffff',
      juiceColor: '#fb923c',
      rindColor: '#38bdf8',
      name: '사이버 광대어'
    },
    COSMIC_JELLYFISH: {
      type: 'COSMIC_JELLYFISH',
      radius: 84,
      points: 2,
      color: '#a855f7',
      fleshColor: '#ec4899',
      juiceColor: '#d946ef',
      rindColor: '#f472b6',
      name: '우주 해파리'
    },
    ALAMO_FLYING_FISH: {
      type: 'ALAMO_FLYING_FISH',
      radius: 88,
      points: 2,
      color: '#3b82f6',
      fleshColor: '#60a5fa',
      juiceColor: '#93c5fd',
      rindColor: '#e0f2fe',
      name: '은하 날치'
    },
    MECHA_PUFFERFISH: {
      type: 'MECHA_PUFFERFISH',
      radius: 92,
      points: 3,
      color: '#10b981',
      fleshColor: '#34d399',
      juiceColor: '#6ee7b7',
      rindColor: '#facc15',
      name: '메카 복어'
    },
    COSMIC_STAR: {
      type: 'COSMIC_STAR',
      radius: 84,
      points: 5,
      color: '#facc15',
      fleshColor: '#fbbf24',
      juiceColor: '#fde047',
      rindColor: '#ec4899',
      name: '스타피쉬 하트'
    },
    ALIEN_BOMB: {
      type: 'ALIEN_BOMB',
      radius: 80,
      points: 0,
      color: '#475569',
      fleshColor: '#ef4444',
      juiceColor: '#f97316',
      rindColor: '#0f172a',
      name: '우주 기뢰'
    }
  },

  // Game Modes
  MODES: {
    CLASSIC: 'CLASSIC',
    DOCTOR_STRANGE: 'DOCTOR_STRANGE',
    UFO_FISH: 'UFO_FISH',
    GALAGA: 'GALAGA',
    CROSSY: 'CROSSY',
    POOP_DODGE: 'POOP_DODGE',
    RED_LIGHT: 'RED_LIGHT',
    UMBRELLA: 'UMBRELLA',
    BREAKOUT: 'BREAKOUT',
    MOUTH_CATCH: 'MOUTH_CATCH',
    CLAW_MACHINE: 'CLAW_MACHINE',
    WHACK_A_MOLE: 'WHACK_A_MOLE',
    HOLE_IN_WALL: 'HOLE_IN_WALL'
  }
};
