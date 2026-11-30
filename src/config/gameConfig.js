/**
 * FUTEBOL LEGENDS — Parâmetros Matemáticos e Configurações Centralizadas
 * Todos os pesos somam exatamente 1.00 (100%) por posição.
 */

export const POSITIONS = [
  'Goleiro',
  'Zagueiro',
  'Lateral',
  'Volante',
  'Meio-campista',
  'Ponta',
  'Atacante'
];

export const POSITION_SHORT = {
  'Goleiro': 'GOL',
  'Zagueiro': 'ZAG',
  'Lateral': 'LAT',
  'Volante': 'VOL',
  'Meio-campista': 'MEI',
  'Ponta': 'PON',
  'Atacante': 'ATA'
};

export const RARITIES = ['Comum', 'Rara', 'Épica', 'Lendária', 'Mítica'];

export const RARITY_CLASS = {
  'Comum': 'rarity-comum',
  'Rara': 'rarity-rara',
  'Épica': 'rarity-epica',
  'Lendária': 'rarity-lendaria',
  'Mítica': 'rarity-mitica'
};

/**
 * Pesos de cálculo de Overall por posição.
 * Jogadores de linha usam os 7 atributos técnicos:
 * velocidade, finalizacao, drible, passe, fisico, defesa, inteligencia
 * Goleiros usam seus 5 atributos específicos + 2 atributos base (fisico, inteligencia):
 * reflexos, posicionamento, jogoAereo, saidaGol, reposicao, fisico, inteligencia
 */
export const POSITION_WEIGHTS = {
  'Goleiro': {
    reflexos: 0.28,
    posicionamento: 0.24,
    jogoAereo: 0.16,
    saidaGol: 0.12,
    reposicao: 0.08,
    fisico: 0.06,
    inteligencia: 0.06
  },
  'Zagueiro': {
    defesa: 0.36,
    fisico: 0.24,
    inteligencia: 0.18,
    velocidade: 0.10,
    passe: 0.08,
    drible: 0.02,
    finalizacao: 0.02
  },
  'Lateral': {
    velocidade: 0.22,
    defesa: 0.22,
    passe: 0.18,
    fisico: 0.15,
    drible: 0.11,
    inteligencia: 0.08,
    finalizacao: 0.04
  },
  'Volante': {
    defesa: 0.26,
    passe: 0.22,
    inteligencia: 0.20,
    fisico: 0.16,
    drible: 0.08,
    velocidade: 0.05,
    finalizacao: 0.03
  },
  'Meio-campista': {
    passe: 0.28,
    inteligencia: 0.25,
    drible: 0.18,
    finalizacao: 0.10,
    defesa: 0.08,
    velocidade: 0.06,
    fisico: 0.05
  },
  'Ponta': {
    velocidade: 0.26,
    drible: 0.25,
    finalizacao: 0.18,
    passe: 0.15,
    inteligencia: 0.09,
    fisico: 0.05,
    defesa: 0.02
  },
  'Atacante': {
    finalizacao: 0.32,
    velocidade: 0.18,
    drible: 0.17,
    inteligencia: 0.14,
    fisico: 0.12,
    passe: 0.05,
    defesa: 0.02
  }
};

/**
 * Penalidade de improvisação quando um jogador atua fora de sua posição natural.
 * Multiplicador aplicado sobre a eficiência do jogador naquele setor.
 */
export const POSITION_COMPATIBILITY = {
  'Goleiro':       { 'Goleiro': 1.00, 'Zagueiro': 0.35, 'Lateral': 0.30, 'Volante': 0.30, 'Meio-campista': 0.25, 'Ponta': 0.25, 'Atacante': 0.25 },
  'Zagueiro':      { 'Goleiro': 0.30, 'Zagueiro': 1.00, 'Lateral': 0.84, 'Volante': 0.82, 'Meio-campista': 0.62, 'Ponta': 0.48, 'Atacante': 0.52 },
  'Lateral':       { 'Goleiro': 0.25, 'Zagueiro': 0.80, 'Lateral': 1.00, 'Volante': 0.80, 'Meio-campista': 0.78, 'Ponta': 0.82, 'Atacante': 0.60 },
  'Volante':       { 'Goleiro': 0.25, 'Zagueiro': 0.84, 'Lateral': 0.78, 'Volante': 1.00, 'Meio-campista': 0.88, 'Ponta': 0.62, 'Atacante': 0.58 },
  'Meio-campista': { 'Goleiro': 0.25, 'Zagueiro': 0.60, 'Lateral': 0.75, 'Volante': 0.86, 'Meio-campista': 1.00, 'Ponta': 0.85, 'Atacante': 0.76 },
  'Ponta':         { 'Goleiro': 0.25, 'Zagueiro': 0.45, 'Lateral': 0.76, 'Volante': 0.58, 'Meio-campista': 0.84, 'Ponta': 1.00, 'Atacante': 0.88 },
  'Atacante':      { 'Goleiro': 0.25, 'Zagueiro': 0.48, 'Lateral': 0.55, 'Volante': 0.55, 'Meio-campista': 0.75, 'Ponta': 0.86, 'Atacante': 1.00 }
};

/**
 * Formações Táticas com 11 slots (coordenadas x, y em % no campo vertical)
 */
export const FORMATIONS = {
  '4-3-3': {
    name: '4-3-3',
    slots: [
      { id: 'GK',  label: 'GOL', allowed: ['Goleiro'], x: 50, y: 90, sector: 'DEF' },
      { id: 'LB',  label: 'LAT', allowed: ['Lateral', 'Zagueiro'], x: 16, y: 74, sector: 'DEF' },
      { id: 'LCB', label: 'ZAG', allowed: ['Zagueiro'], x: 38, y: 77, sector: 'DEF' },
      { id: 'RCB', label: 'ZAG', allowed: ['Zagueiro'], x: 62, y: 77, sector: 'DEF' },
      { id: 'RB',  label: 'LAT', allowed: ['Lateral', 'Zagueiro'], x: 84, y: 74, sector: 'DEF' },
      { id: 'CDM', label: 'VOL', allowed: ['Volante', 'Meio-campista'], x: 50, y: 58, sector: 'MID' },
      { id: 'LCM', label: 'MEI', allowed: ['Meio-campista', 'Volante'], x: 30, y: 47, sector: 'MID' },
      { id: 'RCM', label: 'MEI', allowed: ['Meio-campista', 'Volante'], x: 70, y: 47, sector: 'MID' },
      { id: 'LW',  label: 'PON', allowed: ['Ponta', 'Atacante', 'Meio-campista'], x: 18, y: 25, sector: 'ATT' },
      { id: 'ST',  label: 'ATA', allowed: ['Atacante', 'Ponta'], x: 50, y: 18, sector: 'ATT' },
      { id: 'RW',  label: 'PON', allowed: ['Ponta', 'Atacante', 'Meio-campista'], x: 82, y: 25, sector: 'ATT' }
    ]
  },
  '4-4-2': {
    name: '4-4-2',
    slots: [
      { id: 'GK',  label: 'GOL', allowed: ['Goleiro'], x: 50, y: 90, sector: 'DEF' },
      { id: 'LB',  label: 'LAT', allowed: ['Lateral', 'Zagueiro'], x: 16, y: 74, sector: 'DEF' },
      { id: 'LCB', label: 'ZAG', allowed: ['Zagueiro'], x: 38, y: 77, sector: 'DEF' },
      { id: 'RCB', label: 'ZAG', allowed: ['Zagueiro'], x: 62, y: 77, sector: 'DEF' },
      { id: 'RB',  label: 'LAT', allowed: ['Lateral', 'Zagueiro'], x: 84, y: 74, sector: 'DEF' },
      { id: 'LM',  label: 'MEI/PON', allowed: ['Ponta', 'Meio-campista', 'Lateral'], x: 18, y: 48, sector: 'MID' },
      { id: 'LCM', label: 'VOL', allowed: ['Volante', 'Meio-campista'], x: 39, y: 52, sector: 'MID' },
      { id: 'RCM', label: 'MEI', allowed: ['Meio-campista', 'Volante'], x: 61, y: 52, sector: 'MID' },
      { id: 'RM',  label: 'MEI/PON', allowed: ['Ponta', 'Meio-campista', 'Lateral'], x: 82, y: 48, sector: 'MID' },
      { id: 'LS',  label: 'ATA', allowed: ['Atacante', 'Ponta'], x: 37, y: 21, sector: 'ATT' },
      { id: 'RS',  label: 'ATA', allowed: ['Atacante', 'Ponta'], x: 63, y: 21, sector: 'ATT' }
    ]
  },
  '4-2-3-1': {
    name: '4-2-3-1',
    slots: [
      { id: 'GK',   label: 'GOL', allowed: ['Goleiro'], x: 50, y: 90, sector: 'DEF' },
      { id: 'LB',   label: 'LAT', allowed: ['Lateral', 'Zagueiro'], x: 16, y: 74, sector: 'DEF' },
      { id: 'LCB',  label: 'ZAG', allowed: ['Zagueiro'], x: 38, y: 77, sector: 'DEF' },
      { id: 'RCB',  label: 'ZAG', allowed: ['Zagueiro'], x: 62, y: 77, sector: 'DEF' },
      { id: 'RB',   label: 'LAT', allowed: ['Lateral', 'Zagueiro'], x: 84, y: 74, sector: 'DEF' },
      { id: 'LDM',  label: 'VOL', allowed: ['Volante', 'Meio-campista'], x: 36, y: 58, sector: 'MID' },
      { id: 'RDM',  label: 'VOL', allowed: ['Volante', 'Meio-campista'], x: 64, y: 58, sector: 'MID' },
      { id: 'LAM',  label: 'PON', allowed: ['Ponta', 'Meio-campista'], x: 20, y: 37, sector: 'MID' },
      { id: 'CAM',  label: 'MEI', allowed: ['Meio-campista', 'Atacante'], x: 50, y: 39, sector: 'MID' },
      { id: 'RAM',  label: 'PON', allowed: ['Ponta', 'Meio-campista'], x: 80, y: 37, sector: 'MID' },
      { id: 'ST',   label: 'ATA', allowed: ['Atacante'], x: 50, y: 17, sector: 'ATT' }
    ]
  },
  '3-5-2': {
    name: '3-5-2',
    slots: [
      { id: 'GK',  label: 'GOL', allowed: ['Goleiro'], x: 50, y: 90, sector: 'DEF' },
      { id: 'LCB', label: 'ZAG', allowed: ['Zagueiro', 'Lateral'], x: 26, y: 76, sector: 'DEF' },
      { id: 'CB',  label: 'ZAG', allowed: ['Zagueiro'], x: 50, y: 78, sector: 'DEF' },
      { id: 'RCB', label: 'ZAG', allowed: ['Zagueiro', 'Lateral'], x: 74, y: 76, sector: 'DEF' },
      { id: 'LWB', label: 'LAT/PON', allowed: ['Lateral', 'Ponta'], x: 13, y: 50, sector: 'MID' },
      { id: 'LDM', label: 'VOL', allowed: ['Volante', 'Meio-campista'], x: 35, y: 55, sector: 'MID' },
      { id: 'CAM', label: 'MEI', allowed: ['Meio-campista'], x: 50, y: 40, sector: 'MID' },
      { id: 'RDM', label: 'VOL', allowed: ['Volante', 'Meio-campista'], x: 65, y: 55, sector: 'MID' },
      { id: 'RWB', label: 'LAT/PON', allowed: ['Lateral', 'Ponta'], x: 87, y: 50, sector: 'MID' },
      { id: 'LS',  label: 'ATA', allowed: ['Atacante', 'Ponta'], x: 37, y: 20, sector: 'ATT' },
      { id: 'RS',  label: 'ATA', allowed: ['Atacante', 'Ponta'], x: 63, y: 20, sector: 'ATT' }
    ]
  }
};

/**
 * Modificadores táticos das estratégias de jogo
 */
export const STRATEGIES = {
  balanced: {
    label: 'Equilibrada',
    attackMod: 1.00,
    midfieldMod: 1.00,
    defenseMod: 1.00,
    counterBonus: 1.00,
    foulRisk: 1.00
  },
  possession: {
    label: 'Posse de Bola',
    attackMod: 1.02,
    midfieldMod: 1.08,
    defenseMod: 0.96,
    counterBonus: 0.88,
    foulRisk: 0.85
  },
  counter: {
    label: 'Contra-Ataque Veloz',
    attackMod: 1.05,
    midfieldMod: 0.93,
    defenseMod: 1.04,
    counterBonus: 1.24,
    foulRisk: 1.05
  },
  high_press: {
    label: 'Pressão Alta',
    attackMod: 1.07,
    midfieldMod: 1.05,
    defenseMod: 0.91,
    counterBonus: 1.08,
    foulRisk: 1.28
  },
  defensive: {
    label: 'Retranca & Bloco Baixo',
    attackMod: 0.88,
    midfieldMod: 0.96,
    defenseMod: 1.12,
    counterBonus: 1.12,
    foulRisk: 1.15
  }
};
