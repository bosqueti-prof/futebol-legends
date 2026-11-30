import {
  POSITION_WEIGHTS,
  POSITION_COMPATIBILITY,
  FORMATIONS,
  STRATEGIES
} from '../config/gameConfig.js';

/**
 * Calcula o Overall (0 a 100) de um jogador para uma posição alvo (padrão: posição natural)
 */
export function calculateOverall(player, targetPosition = player.position) {
  const weights = POSITION_WEIGHTS[targetPosition];
  if (!weights) return 50;

  // Caso especial: jogador de linha improvisado no gol ou goleiro na linha
  const isPlayerGK = player.position === 'Goleiro';
  const isTargetGK = targetPosition === 'Goleiro';

  if (isPlayerGK !== isTargetGK) {
    // Usa atributos genéricos disponíveis com forte penalidade
    const base = isPlayerGK
      ? (player.attributes.fisico * 0.5 + player.attributes.inteligencia * 0.5)
      : (player.attributes.fisico * 0.4 + player.attributes.inteligencia * 0.4 + player.attributes.velocidade * 0.2);
    return Math.max(25, Math.min(99, Math.round(base * 0.45)));
  }

  let weightedSum = 0;
  for (const [attr, weight] of Object.entries(weights)) {
    const val = player.attributes[attr] ?? 50;
    weightedSum += val * weight;
  }

  // Aplica compatibilidade posicional caso esteja fora da posição natural
  const compat = POSITION_COMPATIBILITY[player.position]?.[targetPosition] ?? 0.7;
  const finalOvr = weightedSum * compat;

  return Math.max(1, Math.min(99, Math.round(finalOvr)));
}

/**
 * Valida se uma escalação de 11 jogadores cumpre todas as regras do jogo
 */
export function validateLineup(formationKey, slotAssignments, allPlayersMap) {
  const formation = FORMATIONS[formationKey];
  if (!formation) {
    return { valid: false, errors: ['Formação tática inválida.'] };
  }

  const errors = [];
  const usedIds = new Set();
  let gkCount = 0;

  for (const slot of formation.slots) {
    const playerId = slotAssignments[slot.id];
    if (!playerId) {
      errors.push(`Vaga ${slot.label} (${slot.id}) está vazia.`);
      continue;
    }

    if (usedIds.has(playerId)) {
      errors.push(`Jogador repetido detectado na escalação.`);
    }
    usedIds.add(playerId);

    const player = allPlayersMap.get(playerId);
    if (!player) {
      errors.push(`Carta inválida na vaga ${slot.id}.`);
      continue;
    }

    if (slot.id === 'GK') {
      if (player.position !== 'Goleiro') {
        errors.push(`A vaga de Goleiro exige um jogador da posição Goleiro.`);
      } else {
        gkCount++;
      }
    } else if (player.position === 'Goleiro') {
      errors.push(`${player.shortName} é Goleiro e não pode atuar na linha (${slot.label}).`);
    }
  }

  if (usedIds.size !== 11 && errors.length === 0) {
    errors.push('A equipe precisa ter exatamente 11 titulares.');
  }
  if (gkCount !== 1 && errors.length === 0) {
    errors.push('É obrigatório escalar exatamente 1 goleiro.');
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

/**
 * Calcula os índices coletivos da equipe (OVR, Ataque, Meio, Defesa, Entrosamento)
 */
export function calculateTeamMetrics(formationKey, strategyKey, slotAssignments, allPlayersMap) {
  const formation = FORMATIONS[formationKey] || FORMATIONS['4-3-3'];
  const strategy = STRATEGIES[strategyKey] || STRATEGIES.balanced;

  let totalOvr = 0;
  let count = 0;

  let attSum = 0, attCount = 0;
  let midSum = 0, midCount = 0;
  let defSum = 0, defCount = 0;
  let gkRating = 60;

  let chemistryPoints = 0;
  const nationalities = {};
  const linePlayers = [];

  for (const slot of formation.slots) {
    const playerId = slotAssignments[slot.id];
    if (!playerId) continue;

    const player = allPlayersMap.get(playerId);
    if (!player) continue;

    // Determina a posição principal esperada do slot
    const primarySlotPos = slot.allowed[0];
    const effectiveOvr = calculateOverall(player, primarySlotPos);
    const isNatural = slot.allowed.includes(player.position);

    totalOvr += effectiveOvr;
    count++;

    // Entrosamento por adequação tática
    if (player.position === primarySlotPos) {
      chemistryPoints += 9.1;
    } else if (isNatural) {
      chemistryPoints += 7.8;
    } else {
      chemistryPoints += 4.2;
    }

    nationalities[player.nationality] = (nationalities[player.nationality] || 0) + 1;

    if (slot.id === 'GK') {
      gkRating = effectiveOvr;
    } else {
      linePlayers.push({ player, slot, effectiveOvr });
    }

    if (slot.sector === 'ATT') {
      attSum += effectiveOvr;
      attCount++;
    } else if (slot.sector === 'MID') {
      midSum += effectiveOvr;
      midCount++;
    } else {
      defSum += effectiveOvr;
      defCount++;
    }
  }

  // Bônus leve de entrosamento por conexões de mesma nacionalidade
  let nationBonus = 0;
  for (const qty of Object.values(nationalities)) {
    if (qty >= 2) nationBonus += (qty - 1) * 1.8;
  }

  const chemistry = count === 0
    ? 0
    : Math.min(100, Math.round(chemistryPoints + Math.min(12, nationBonus)));

  const chemFactor = 0.90 + (chemistry / 100) * 0.14; // Varia de 0.90 a 1.04

  const avgOvr = count > 0 ? Math.round(totalOvr / count) : 0;
  const attack = attCount > 0 ? Math.round((attSum / attCount) * strategy.attackMod * chemFactor) : 0;
  const midfield = midCount > 0 ? Math.round((midSum / midCount) * strategy.midfieldMod * chemFactor) : 0;
  const defense = defCount > 0 ? Math.round((defSum / defCount) * strategy.defenseMod * chemFactor) : 0;

  return {
    ovr: avgOvr,
    attack: Math.min(99, attack),
    midfield: Math.min(99, midfield),
    defense: Math.min(99, defense),
    gkRating,
    chemistry,
    chemFactor,
    strategy,
    linePlayers
  };
}
