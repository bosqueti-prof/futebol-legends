import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { POSITION_WEIGHTS, FORMATIONS } from '../src/config/gameConfig.js';
import { calculateOverall, validateLineup, calculateTeamMetrics } from '../src/engine/ratingEngine.js';
import { simulateMatch } from '../src/engine/simulationEngine.js';

const playersData = JSON.parse(fs.readFileSync(new URL('../src/data/players.json', import.meta.url), 'utf8'));
const playersMap = new Map(playersData.map(p => [p.id, p]));

test('1. Pesos de posição devem somar exatamente 100% (1.00)', () => {
  for (const [pos, weights] of Object.entries(POSITION_WEIGHTS)) {
    const sum = Object.values(weights).reduce((acc, w) => acc + w, 0);
    assert.ok(Math.abs(sum - 1.0) < 0.0001, `Soma dos pesos de ${pos} deu ${sum}, esperado 1.0`);
  }
});

test('2. Cálculo de Overall respeita posição e penaliza improvisação extrema', () => {
  const ronaldo = playersMap.get('ronaldo-fenomeno');
  const yashin = playersMap.get('lev-yashin');

  assert.ok(ronaldo, 'Ronaldo Fenômeno deve existir no banco');
  const ronaldoAsST = calculateOverall(ronaldo, 'Atacante');
  const ronaldoAsCB = calculateOverall(ronaldo, 'Zagueiro');
  const ronaldoAsGK = calculateOverall(ronaldo, 'Goleiro');

  assert.ok(ronaldoAsST >= 94, `Ronaldo como Atacante deveria ser >= 94, obteve ${ronaldoAsST}`);
  assert.ok(ronaldoAsCB < 55, `Ronaldo como Zagueiro deveria cair drasticamente, obteve ${ronaldoAsCB}`);
  assert.ok(ronaldoAsGK < 45, `Ronaldo como Goleiro deveria cair drasticamente, obteve ${ronaldoAsGK}`);

  const yashinAsGK = calculateOverall(yashin, 'Goleiro');
  assert.ok(yashinAsGK >= 93, `Yashin como Goleiro deveria ser >= 93, obteve ${yashinAsGK}`);
});

test('3. Validação de escalação bloqueia times incompletos, repetidos ou sem goleiro', () => {
  const validSlots = {
    GK: 'lev-yashin',
    LB: 'roberto-carlos',
    LCB: 'paolo-maldini',
    RCB: 'franz-beckenbauer',
    RB: 'cafu',
    CDM: 'claude-makelele',
    LCM: 'zinedine-zidane',
    RCM: 'xavi-hernandez',
    LW: 'ronaldinho-gaucho',
    ST: 'ronaldo-fenomeno',
    RW: 'lionel-messi'
  };

  assert.equal(validateLineup('4-3-3', validSlots, playersMap).valid, true);

  // Jogador repetido
  const dupSlots = { ...validSlots, RW: 'ronaldo-fenomeno' };
  assert.equal(validateLineup('4-3-3', dupSlots, playersMap).valid, false);

  // Sem goleiro
  const noGkSlots = { ...validSlots, GK: 'pele' };
  assert.equal(validateLineup('4-3-3', noGkSlots, playersMap).valid, false);

  // Incompleto
  const incompleteSlots = { ...validSlots };
  delete incompleteSlots.ST;
  assert.equal(validateLineup('4-3-3', incompleteSlots, playersMap).valid, false);
});

test('4. Motor de simulação é 100% determinístico para a mesma semente (seed)', () => {
  const teamA = {
    name: 'Esquadrão A',
    formation: '4-3-3',
    strategy: 'possession',
    slots: {
      GK: 'lev-yashin',
      LB: 'roberto-carlos',
      LCB: 'paolo-maldini',
      RCB: 'franz-beckenbauer',
      RB: 'cafu',
      CDM: 'claude-makelele',
      LCM: 'zinedine-zidane',
      RCM: 'xavi-hernandez',
      LW: 'ronaldinho-gaucho',
      ST: 'ronaldo-fenomeno',
      RW: 'lionel-messi'
    }
  };

  const teamB = {
    name: 'Esquadrão B',
    formation: '4-4-2',
    strategy: 'counter',
    slots: {
      GK: 'gianluigi-buffon',
      LB: 'philipp-lahm',
      LCB: 'franko-baresi',
      RCB: 'sergio-ramos',
      RB: 'cafu',
      LM: 'garrincha',
      LCM: 'lothar-matthaus',
      RCM: 'andres-iniesta',
      RM: 'johan-cruyff',
      LS: 'pele',
      RS: 'romario'
    }
  };

  const sim1 = simulateMatch({ seed: 123456789, homeTeam: teamA, awayTeam: teamB }, playersMap);
  const sim2 = simulateMatch({ seed: 123456789, homeTeam: teamA, awayTeam: teamB }, playersMap);

  assert.deepEqual(sim1.score, sim2.score);
  assert.deepEqual(sim1.stats, sim2.stats);
  assert.equal(sim1.events.length, sim2.events.length);
  assert.equal(sim1.mvp.id, sim2.mvp.id);
});

test('5. Equilíbrio probabilístico: time superior vence mais, mas inferior consegue surpreender', () => {
  const strongTeam = {
    name: 'Míticos FC',
    formation: '4-3-3',
    strategy: 'balanced',
    slots: {
      GK: 'lev-yashin',
      LB: 'roberto-carlos',
      LCB: 'paolo-maldini',
      RCB: 'franz-beckenbauer',
      RB: 'cafu',
      CDM: 'lothar-matthaus',
      LCM: 'zinedine-zidane',
      RCM: 'diego-maradona',
      LW: 'lionel-messi',
      ST: 'ronaldo-fenomeno',
      RW: 'pele'
    }
  };

  const modestTeam = {
    name: 'Desafiantes FC',
    formation: '4-4-2',
    strategy: 'counter',
    slots: {
      GK: 'dida',
      LB: 'philipp-lahm',
      LCB: 'sergio-ramos',
      RCB: 'franko-baresi',
      RB: 'cafu',
      LM: 'juninho-pernambucano',
      LCM: 'claude-makelele',
      RCM: 'andrea-pirlo',
      RM: 'andres-iniesta',
      LS: 'thierry-henry',
      RS: 'romario'
    }
  };

  let strongWins = 0;
  let modestWins = 0;
  let draws = 0;

  for (let i = 1; i <= 120; i++) {
    const res = simulateMatch({ seed: i * 9973, homeTeam: strongTeam, awayTeam: modestTeam }, playersMap);
    if (res.score.home > res.score.away) strongWins++;
    else if (res.score.away > res.score.home) modestWins++;
    else draws++;
  }

  assert.ok(strongWins > modestWins, `Time superior (${strongWins}) deve vencer mais que o inferior (${modestWins})`);
  assert.ok(modestWins >= 5, `Time inferior deve ter chance real de zebra (obteve ${modestWins} vitórias em 120 jogos)`);
});
