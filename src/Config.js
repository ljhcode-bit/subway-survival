export const PHASES = {
  DRIVE: 'DRIVE',
  BRAKE: 'BRAKE',
  STOP: 'STOP',
  DEPART: 'DEPART',
};

export const PHASE_TIMES = {
  DRIVE: 20.0,
  BRAKE: 5.5,
  STOP: 9.0,
  DEPART: 3.0,
};

export const SCENERY_ZONES = {
  HAN_RIVER: 'HAN_RIVER',
  TUNNEL: 'TUNNEL',
  CITY_NIGHT: 'CITY_NIGHT',
};

export const STATIONS = [
  { name: '신도림', zone: 'HAN_RIVER' },
  { name: '당산', zone: 'HAN_RIVER' },
  { name: '합정', zone: 'TUNNEL' },
  { name: '홍대입구', zone: 'TUNNEL' },
  { name: '성수', zone: 'CITY_NIGHT' },
  { name: '건대입구', zone: 'CITY_NIGHT' },
  { name: '강변', zone: 'HAN_RIVER' },
  { name: '잠실', zone: 'CITY_NIGHT' },
];

export const ZONE_LIGHTING = {
  HAN_RIVER: {
    ambient: 0xffe4c4,
    ambientInt: 1.15,
    dirColor: 0xff9e5e,
    dirInt: 2.35,
    dirPos: [-8, 11, 9],
    interiorPt: 0xfff3e0,
    interiorInt: 0.78,
    bg: 0x261829,
  },
  TUNNEL: {
    ambient: 0xe2e8f0,
    ambientInt: 1.05,
    dirColor: 0xf8fafc,
    dirInt: 1.45,
    dirPos: [-6, 12, 10],
    interiorPt: 0xfef9c3,
    interiorInt: 0.95,
    bg: 0x121620,
  },
  CITY_NIGHT: {
    ambient: 0xdbeafe,
    ambientInt: 1.02,
    dirColor: 0xf0abfc,
    dirInt: 1.65,
    dirPos: [-7, 10, 9],
    interiorPt: 0xfef3c7,
    interiorInt: 0.88,
    bg: 0x101326,
  },
};

export const TRAIT_TYPES = {
  OFFICE: 'OFFICE',
  GYMBRO: 'GYMBRO',
  ELDER: 'ELDER',
  DRUNK: 'DRUNK',
  IDOL: 'IDOL',
};

export const TRAIT_SPECS = [
  {
    id: 'OFFICE',
    index: 1,
    name: '평범한 직장인',
    width: 1.0,
    height: 1.0,
    mass: 1.0,
    speed: 3.45,
    staminaDrainMult: 1.0,
    brakeResist: 1.0,
    bodyColor: 0x334155,
    subColor: 0x38bdf8,
    headColor: 0xf6c7a8,
    skillName: '내릴 척 페이크',
    skillCooldown: 8.0,
  },
  {
    id: 'GYMBRO',
    index: 2,
    name: '초거구 헬창남',
    width: 1.38,
    height: 1.1,
    mass: 1.85,
    speed: 3.0,
    staminaDrainMult: 1.32,
    brakeResist: 0.42,
    bodyColor: 0xdc2626,
    subColor: 0xfacc15,
    headColor: 0xe3a87c,
    skillName: '어깨 박스아웃',
    skillCooldown: 7.0,
  },
  {
    id: 'ELDER',
    index: 3,
    name: '등산복 어르신',
    width: 0.94,
    height: 0.94,
    mass: 0.78,
    speed: 2.85,
    staminaDrainMult: 0.92,
    brakeResist: 1.12,
    bodyColor: 0x65a30d,
    subColor: 0xf97316,
    headColor: 0xf4c5a3,
    skillName: '에헴! 헛기침',
    skillCooldown: 7.5,
  },
  {
    id: 'DRUNK',
    index: 4,
    name: '만취한 직장인',
    width: 1.02,
    height: 1.0,
    mass: 1.08,
    speed: 2.95,
    staminaDrainMult: 1.0,
    brakeResist: 1.25,
    bodyColor: 0xe2e8f0,
    subColor: 0xef4444,
    headColor: 0xf29f96,
    skillName: '트림 독가스',
    skillCooldown: 8.5,
  },
  {
    id: 'IDOL',
    index: 5,
    name: '선남선녀 아이돌',
    width: 0.94,
    height: 1.02,
    mass: 0.88,
    speed: 3.35,
    staminaDrainMult: 1.0,
    brakeResist: 1.0,
    bodyColor: 0xf472b6,
    subColor: 0xfef08a,
    headColor: 0xf9dcc8,
    skillName: '심쿵 윙크',
    skillCooldown: 8.0,
  },
];

export const BALANCE = {
  STAMINA_DRAIN: 2.8,
  REGEN_NORMAL: 7.5,
  REGEN_IDOL: 18.0,
  REGEN_DRUNK: 2.8,
  REGEN_PLATFORM_BENCH: 25.0,
  NUMBNESS_GAIN: 2.8,
  NUMBNESS_RECOVER: 13.0,
  STRESS_PRIORITY: 12.0,
  STRESS_GYMBRO: 8.0,
  STRESS_DRUNK: 10.0,
  STRESS_RECOVER: 6.0,
  CRUSH_ELDER_STRESS: 45.0,
  CRUSH_MASH_POWER: 8.8,
  DOUBLE_TAP_MS: 360,
};

export const getRandomTrait = () => TRAIT_SPECS[Math.floor(Math.random() * TRAIT_SPECS.length)];
export const getTraitByIndex = (idx) => TRAIT_SPECS[(idx - 1 + TRAIT_SPECS.length) % TRAIT_SPECS.length];
