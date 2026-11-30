import { FORMATIONS, STRATEGIES } from '../config/gameConfig.js';
import { calculateTeamMetrics } from './ratingEngine.js';

/**
 * Gerador Pseudo-Aleatório Determinístico (Mulberry32)
 * Permite reproduzir exatamente qualquer partida a partir da semente (seed).
 */
export function createSeededRng(seed) {
  let state = Number(seed) >>> 0;
  if (state === 0) state = 0x9e3779b9;
  return function next() {
    state |= 0;
    state = (state + 0x6D2B79F5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickWeighted(items, weightFn, rng) {
  const weights = items.map(item => Math.max(1, weightFn(item)));
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rng() * total;
  for (let i = 0; i < items.length; i++) {
    r -= weights[i];
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}

function getPlayersBySector(teamMetrics, sectors) {
  const list = teamMetrics.linePlayers.filter(p => sectors.includes(p.slot.sector));
  return list.length > 0 ? list : teamMetrics.linePlayers;
}

function getGoalkeeper(formationKey, slots, allPlayersMap) {
  const gkId = slots?.GK;
  return allPlayersMap.get(gkId) || {
    id: 'default-gk',
    shortName: 'Goleiro',
    position: 'Goleiro',
    attributes: { reflexos: 75, posicionamento: 75, jogoAereo: 75, saidaGol: 75, reposicao: 75, fisico: 75, inteligencia: 75 }
  };
}

/**
 * MOTOR OFICIAL DE SIMULAÇÃO DE PARTIDA (90 MINUTOS DIVIDIDOS EM 2 TEMPOS)
 * Pode rodar tanto na Edge Function do Supabase quanto localmente no modo treino.
 */
export function simulateMatch(payload, allPlayersMap) {
  const seed = payload.seed || Math.floor(Math.random() * 900000000) + 100000000;
  const rng = createSeededRng(seed);

  const homeTeam = payload.homeTeam;
  const awayTeam = payload.awayTeam;

  const homeMetrics = calculateTeamMetrics(
    homeTeam.formation,
    homeTeam.strategy,
    homeTeam.slots,
    allPlayersMap
  );
  const awayMetrics = calculateTeamMetrics(
    awayTeam.formation,
    awayTeam.strategy,
    awayTeam.slots,
    allPlayersMap
  );

  const homeGK = getGoalkeeper(homeTeam.formation, homeTeam.slots, allPlayersMap);
  const awayGK = getGoalkeeper(awayTeam.formation, awayTeam.slots, allPlayersMap);

  const stats = {
    home: { goals: 0, possessionTicks: 0, shots: 0, shotsOnTarget: 0, corners: 0, fouls: 0, saves: 0 },
    away: { goals: 0, possessionTicks: 0, shots: 0, shotsOnTarget: 0, corners: 0, fouls: 0, saves: 0 }
  };

  // Estatísticas individuais para cálculo de notas e MVP
  const playerPerf = {};
  const registerPlayer = (player, teamSide) => {
    if (!player) return;
    if (!playerPerf[player.id]) {
      playerPerf[player.id] = {
        id: player.id,
        name: player.shortName || player.name,
        position: player.position,
        team: teamSide,
        goals: 0,
        assists: 0,
        keyPasses: 0,
        tackles: 0,
        saves: 0,
        shots: 0,
        rating: 6.5
      };
    }
  };

  homeMetrics.linePlayers.forEach(lp => registerPlayer(lp.player, 'home'));
  awayMetrics.linePlayers.forEach(lp => registerPlayer(lp.player, 'away'));
  registerPlayer(homeGK, 'home');
  registerPlayer(awayGK, 'away');

  const events = [];

  // Fator diário de forma (-3% a +3%) para manter imprevisibilidade realista
  const homeForm = 0.97 + rng() * 0.06;
  const awayForm = 0.97 + rng() * 0.06;

  // Simulação minuto a minuto (1 a 90)
  for (let minute = 1; minute <= 90; minute++) {
    const half = minute <= 45 ? 1 : 2;
    const fatigueFactor = minute > 70 ? 0.94 : 1.0;

    // 1. Disputa de Posse no Meio-Campo
    const homeMidPower = (homeMetrics.midfield * 0.65 + homeMetrics.ovr * 0.35) * homeForm * fatigueFactor;
    const awayMidPower = (awayMetrics.midfield * 0.65 + awayMetrics.ovr * 0.35) * awayForm * fatigueFactor;
    const homePossChance = homeMidPower / (homeMidPower + awayMidPower);

    const isHomeAttacking = rng() < homePossChance;
    const side = isHomeAttacking ? 'home' : 'away';
    const oppSide = isHomeAttacking ? 'away' : 'home';

    stats[side].possessionTicks++;

    const attMetrics = isHomeAttacking ? homeMetrics : awayMetrics;
    const defMetrics = isHomeAttacking ? awayMetrics : homeMetrics;
    const defGK = isHomeAttacking ? awayGK : homeGK;
    const attName = isHomeAttacking ? homeTeam.name : awayTeam.name;
    const defName = isHomeAttacking ? awayTeam.name : homeTeam.name;

    // Nem todo minuto gera um lance de destaque (~36% de chance de evento narrável)
    const eventRoll = rng();
    if (eventRoll > 0.36) {
      continue;
    }

    // Seleciona construtor da jogada
    const midfielders = getPlayersBySector(attMetrics, ['MID', 'ATT']);
    const creatorEntry = pickWeighted(
      midfielders,
      item => item.player.attributes.passe * 0.6 + item.player.attributes.inteligencia * 0.4,
      rng
    );
    const creator = creatorEntry.player;

    // Seleciona defensor marcador
    const defenders = getPlayersBySector(defMetrics, ['DEF', 'MID']);
    const defenderEntry = pickWeighted(
      defenders,
      item => item.player.attributes.defesa * 0.65 + item.player.attributes.fisico * 0.35,
      rng
    );
    const defender = defenderEntry.player;

    // 2. Duelo de Construção / Desarme / Falta
    const buildSkill = (creator.attributes.passe * 0.5 + creator.attributes.drible * 0.3 + creator.attributes.inteligencia * 0.2) * attMetrics.chemFactor;
    const disruptSkill = (defender.attributes.defesa * 0.6 + defender.attributes.inteligencia * 0.25 + defender.attributes.fisico * 0.15) * defMetrics.chemFactor;

    const actionTypeRoll = rng();

    // Chance de Falta tática
    if (actionTypeRoll < 0.13 * defMetrics.strategy.foulRisk) {
      stats[oppSide].fouls++;
      const isDangerousFreeKick = rng() < 0.32;

      if (!isDangerousFreeKick) {
        events.push({
          minute,
          half,
          type: 'foul',
          team: oppSide,
          ballX: isHomeAttacking ? 62 : 38,
          ballY: 30 + Math.round(rng() * 40),
          text: `Falta de ${defender.shortName} (${defName}) interrompendo o avanço de ${creator.shortName}.`
        });
        continue;
      }

      // Cobrança de falta perigosa!
      const takers = getPlayersBySector(attMetrics, ['MID', 'ATT']);
      const taker = pickWeighted(
        takers,
        item => item.player.attributes.finalizacao * 0.55 + item.player.attributes.passe * 0.45,
        rng
      ).player;

      stats[side].shots++;
      playerPerf[taker.id].shots++;

      const fkQuality = (taker.attributes.finalizacao * 0.6 + taker.attributes.passe * 0.4) * (0.85 + rng() * 0.35);
      const gkSavePower = (defGK.attributes.reflexos * 0.5 + defGK.attributes.posicionamento * 0.5) * (0.85 + rng() * 0.3);

      if (fkQuality > gkSavePower + 12) {
        stats[side].shotsOnTarget++;
        stats[side].goals++;
        playerPerf[taker.id].goals++;
        playerPerf[taker.id].rating += 1.4;
        events.push({
          minute,
          half,
          type: 'goal',
          team: side,
          ballX: isHomeAttacking ? 97 : 3,
          ballY: 50,
          text: `GOL DE FALTA! ${taker.shortName} (${attName}) acerta uma cobrança magistral sem chances para ${defGK.shortName}!`
        });
      } else if (fkQuality > gkSavePower - 6) {
        stats[side].shotsOnTarget++;
        stats[oppSide].saves++;
        playerPerf[defGK.id].saves++;
        playerPerf[defGK.id].rating += 0.45;
        events.push({
          minute,
          half,
          type: 'save',
          team: oppSide,
          ballX: isHomeAttacking ? 93 : 7,
          ballY: 48,
          text: `DEFESAÇA! ${taker.shortName} bateu falta colocada, mas ${defGK.shortName} voou no ângulo para salvar!`
        });
      } else {
        events.push({
          minute,
          half,
          type: 'miss',
          team: side,
          ballX: isHomeAttacking ? 96 : 4,
          ballY: 35,
          text: `${taker.shortName} cobra falta com perigo, mas a bola passa por cima do travessão.`
        });
      }
      continue;
    }

    // Desarme limpo da defesa antes da área
    if (disruptSkill * (0.82 + rng() * 0.38) > buildSkill * (0.88 + rng() * 0.32)) {
      playerPerf[defender.id].tackles++;
      playerPerf[defender.id].rating += 0.22;

      // Chance de Contra-Ataque imediato!
      const counterTrigger = rng() < 0.32 * defMetrics.strategy.counterBonus;
      if (counterTrigger) {
        const fastForwards = getPlayersBySector(defMetrics, ['ATT', 'MID']);
        const runner = pickWeighted(
          fastForwards,
          item => item.player.attributes.velocidade * 0.65 + item.player.attributes.drible * 0.35,
          rng
        ).player;

        const oppGK = isHomeAttacking ? homeGK : awayGK;
        stats[oppSide].shots++;
        playerPerf[runner.id].shots++;

        const counterAttackScore = (runner.attributes.velocidade * 0.4 + runner.attributes.drible * 0.25 + runner.attributes.finalizacao * 0.35) * (0.82 + rng() * 0.36);
        const oppGkScore = (oppGK.attributes.reflexos * 0.55 + oppGK.attributes.saidaGol * 0.45) * (0.84 + rng() * 0.32);

        if (counterAttackScore > oppGkScore + 9) {
          stats[oppSide].shotsOnTarget++;
          stats[oppSide].goals++;
          playerPerf[runner.id].goals++;
          playerPerf[defender.id].assists++;
          playerPerf[runner.id].rating += 1.35;
          playerPerf[defender.id].rating += 0.6;

          events.push({
            minute,
            half,
            type: 'goal',
            team: oppSide,
            ballX: isHomeAttacking ? 3 : 97,
            ballY: 50,
            text: `GOL DE CONTRA-ATAQUE! ${defender.shortName} desarma e lança ${runner.shortName} (${defName}), que dispara em velocidade e fuzila as redes!`
          });
        } else {
          stats[oppSide].shotsOnTarget++;
          stats[side].saves++;
          playerPerf[oppGK.id].saves++;
          playerPerf[oppGK.id].rating += 0.4;
          events.push({
            minute,
            half,
            type: 'counter',
            team: oppSide,
            ballX: isHomeAttacking ? 8 : 92,
            ballY: 52,
            text: `Contra-ataque fulminante puxado por ${runner.shortName} (${defName}), mas ${oppGK.shortName} fecha o ângulo e salva!`
          });
        }
      } else {
        events.push({
          minute,
          half,
          type: 'tackle',
          team: oppSide,
          ballX: isHomeAttacking ? 68 : 32,
          ballY: 25 + Math.round(rng() * 50),
          text: `Desarme preciso de ${defender.shortName} (${defName}) cortando a progressão de ${creator.shortName}.`
        });
      }
      continue;
    }

    // 3. Jogada ofensiva penetra no terço final -> Finalização
    const attackers = getPlayersBySector(attMetrics, ['ATT', 'MID']);
    const finisherEntry = pickWeighted(
      attackers,
      item => item.player.attributes.finalizacao * 0.55 + item.player.attributes.velocidade * 0.2 + item.player.attributes.drible * 0.25,
      rng
    );
    const finisher = finisherEntry.player;
    const isAssisted = creator.id !== finisher.id;

    if (isAssisted) {
      playerPerf[creator.id].keyPasses++;
      playerPerf[creator.id].rating += 0.18;
    }

    stats[side].shots++;
    playerPerf[finisher.id].shots++;

    // Cálculo de qualidade da finalização vs bloqueio/goleiro
    const shotCreation = (
      finisher.attributes.finalizacao * 0.48 +
      finisher.attributes.drible * 0.20 +
      finisher.attributes.inteligencia * 0.18 +
      (isAssisted ? creator.attributes.passe * 0.14 : finisher.attributes.velocidade * 0.14)
    ) * attMetrics.chemFactor;

    const defensiveResistance = (
      defGK.attributes.reflexos * 0.44 +
      defGK.attributes.posicionamento * 0.34 +
      defMetrics.defense * 0.22
    );

    const shotRoll = shotCreation * (0.80 + rng() * 0.42);
    const saveRoll = defensiveResistance * (0.82 + rng() * 0.36);

    if (shotRoll > saveRoll + 8.5) {
      // GOOOOOL!
      stats[side].shotsOnTarget++;
      stats[side].goals++;
      playerPerf[finisher.id].goals++;
      playerPerf[finisher.id].rating += 1.35;

      if (isAssisted) {
        playerPerf[creator.id].assists++;
        playerPerf[creator.id].rating += 0.75;
      }

      const assistText = isAssisted ? ` após passe genial de ${creator.shortName}` : ` em jogada individual brilhante`;
      events.push({
        minute,
        half,
        type: 'goal',
        team: side,
        ballX: isHomeAttacking ? 97 : 3,
        ballY: 50,
        text: `GOOOOL DO ${attName.toUpperCase()}! ${finisher.shortName} finaliza com categoria${assistText}!`
      });
    } else if (shotRoll > saveRoll - 7.5) {
      // Defesa do goleiro -> pode gerar escanteio
      stats[side].shotsOnTarget++;
      stats[oppSide].saves++;
      playerPerf[defGK.id].saves++;
      playerPerf[defGK.id].rating += 0.38;

      const givesCorner = rng() < 0.48;
      if (givesCorner) {
        stats[side].corners++;
        events.push({
          minute,
          half,
          type: 'corner',
          team: side,
          ballX: isHomeAttacking ? 96 : 4,
          ballY: rng() < 0.5 ? 6 : 94,
          text: `${finisher.shortName} chuta firme, ${defGK.shortName} espalma para escanteio a favor do ${attName}!`
        });

        // Resolução imediata do escanteio
        const headers = getPlayersBySector(attMetrics, ['ATT', 'DEF']);
        const headerPlayer = pickWeighted(
          headers,
          item => item.player.attributes.fisico * 0.55 + item.player.attributes.finalizacao * 0.45,
          rng
        ).player;

        if (rng() < 0.14 && headerPlayer.attributes.fisico + rng() * 25 > defGK.attributes.jogoAereo + 12) {
          stats[side].shots++;
          stats[side].shotsOnTarget++;
          stats[side].goals++;
          playerPerf[headerPlayer.id].goals++;
          playerPerf[headerPlayer.id].rating += 1.3;
          events.push({
            minute,
            half,
            type: 'goal',
            team: side,
            ballX: isHomeAttacking ? 97 : 3,
            ballY: 50,
            text: `GOL DE CABEÇA! Na cobrança do escanteio, ${headerPlayer.shortName} (${attName}) sobe mais que toda a defesa e testa para o fundo do gol!`
          });
        }
      } else {
        events.push({
          minute,
          half,
          type: 'save',
          team: oppSide,
          ballX: isHomeAttacking ? 92 : 8,
          ballY: 50,
          text: `Grande defesa de ${defGK.shortName}! ${finisher.shortName} concluiu dentro da área e o goleiro segurou firme.`
        });
      }
    } else {
      // Chute para fora
      events.push({
        minute,
        half,
        type: 'miss',
        team: side,
        ballX: isHomeAttacking ? 96 : 4,
        ballY: rng() < 0.5 ? 28 : 72,
        text: `${finisher.shortName} (${attName}) arrisca a finalização, mas a bola sai raspando a trave!`
      });
    }
  }

  // Percentual de posse de bola
  const totalTicks = stats.home.possessionTicks + stats.away.possessionTicks || 1;
  const homePossession = Math.round((stats.home.possessionTicks / totalTicks) * 100);
  const awayPossession = 100 - homePossession;

  // Normaliza notas (6.0 a 10.0) e elege o MVP
  const allRatings = Object.values(playerPerf).map(p => {
    const cleanSheetBonus =
      (p.position === 'Goleiro' || p.position === 'Zagueiro') &&
      ((p.team === 'home' && stats.away.goals === 0) || (p.team === 'away' && stats.home.goals === 0))
        ? 0.5
        : 0;

    const finalRating = Math.min(10.0, Math.max(5.5, Number((p.rating + cleanSheetBonus).toFixed(1))));
    return { ...p, rating: finalRating };
  });

  allRatings.sort((a, b) => b.rating - a.rating || b.goals - a.goals || b.assists - a.assists);
  const mvp = allRatings[0];

  return {
    seed,
    homeTeam: {
      name: homeTeam.name,
      formation: homeTeam.formation,
      strategy: STRATEGIES[homeTeam.strategy]?.label || 'Equilibrada',
      metrics: {
        ovr: homeMetrics.ovr,
        attack: homeMetrics.attack,
        midfield: homeMetrics.midfield,
        defense: homeMetrics.defense,
        chemistry: homeMetrics.chemistry
      }
    },
    awayTeam: {
      name: awayTeam.name,
      formation: awayTeam.formation,
      strategy: STRATEGIES[awayTeam.strategy]?.label || 'Equilibrada',
      metrics: {
        ovr: awayMetrics.ovr,
        attack: awayMetrics.attack,
        midfield: awayMetrics.midfield,
        defense: awayMetrics.defense,
        chemistry: awayMetrics.chemistry
      }
    },
    score: {
      home: stats.home.goals,
      away: stats.away.goals
    },
    stats: {
      possession: { home: homePossession, away: awayPossession },
      shots: { home: stats.home.shots, away: stats.away.shots },
      shotsOnTarget: { home: stats.home.shotsOnTarget, away: stats.away.shotsOnTarget },
      corners: { home: stats.home.corners, away: stats.away.corners },
      fouls: { home: stats.home.fouls, away: stats.away.fouls },
      saves: { home: stats.home.saves, away: stats.away.saves }
    },
    events,
    playerRatings: allRatings,
    mvp
  };
}
