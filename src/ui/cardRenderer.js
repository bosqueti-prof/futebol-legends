import { POSITION_SHORT, RARITY_CLASS } from '../config/gameConfig.js';
import { calculateOverall } from '../engine/ratingEngine.js';

const ATTR_LABELS = {
  velocidade: 'VEL',
  finalizacao: 'FIN',
  drible: 'DRI',
  passe: 'PAS',
  fisico: 'FIS',
  defesa: 'DEF',
  inteligencia: 'INT',
  reflexos: 'REF',
  posicionamento: 'POS',
  jogoAereo: 'AER',
  saidaGol: 'SAI',
  reposicao: 'REP'
};

const ATTR_FULL_NAMES = {
  velocidade: 'Velocidade',
  finalizacao: 'Finalização',
  drible: 'Drible',
  passe: 'Passe',
  fisico: 'Físico',
  defesa: 'Defesa',
  inteligencia: 'Inteligência',
  reflexos: 'Reflexos',
  posicionamento: 'Posicionamento',
  jogoAereo: 'Jogo Aéreo',
  saidaGol: 'Saída de Gol',
  reposicao: 'Reposição'
};

function getInitials(name) {
  return name
    .split(' ')
    .map(part => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

export function renderLegendCard(player, onClick) {
  const ovr = calculateOverall(player);
  const posShort = POSITION_SHORT[player.position] || 'JOG';
  const rarityCls = RARITY_CLASS[player.rarity] || 'rarity-comum';

  const card = document.createElement('article');
  card.className = `legend-card ${rarityCls}`;

  // Seleciona os 6 principais atributos para exibir na face frontal
  const attrKeys = Object.keys(player.attributes).slice(0, 6);
  const attrsHtml = attrKeys
    .map(
      key => `
      <div class="attr-cell">
        <span>${ATTR_LABELS[key] || key.slice(0, 3).toUpperCase()}</span>
        <strong>${player.attributes[key]}</strong>
      </div>`
    )
    .join('');

  card.innerHTML = `
    <div>
      <div class="card-top-row">
        <div class="card-ovr-box">
          <span class="card-ovr">${ovr}</span>
          <span class="card-pos-tag">${posShort}</span>
        </div>
        <div class="card-meta-badges">
          <span class="card-rarity-pill">${player.rarity}</span>
          <span class="card-nation">${player.nationality}</span>
        </div>
      </div>

      <div class="card-avatar">
        <span>${getInitials(player.shortName || player.name)}</span>
        <span class="jersey-num">#${player.jersey}</span>
      </div>

      <h3 class="card-name">${player.shortName || player.name}</h3>
      <p class="card-peak">Auge: ${player.era}</p>
    </div>

    <div class="card-attrs-mini">
      ${attrsHtml}
    </div>
  `;

  if (onClick) {
    card.addEventListener('click', () => onClick(player));
  }
  return card;
}

export function renderCardModalContent(player, onClose) {
  const ovr = calculateOverall(player);
  const container = document.createElement('div');
  container.className = 'modal-detail-grid';

  const cardPreview = renderLegendCard(player, null);
  cardPreview.style.cursor = 'default';

  const barsHtml = Object.entries(player.attributes)
    .map(
      ([key, val]) => `
      <div class="attr-bar-item">
        <span>${ATTR_FULL_NAMES[key] || key}</span>
        <div class="attr-track"><div class="attr-fill" style="width:${val}%"></div></div>
        <strong>${val}</strong>
      </div>`
    )
    .join('');

  const traitsHtml = (player.traits || [])
    .map(t => `<span class="trait-badge">★ ${t}</span>`)
    .join('');

  container.innerHTML = `
    <div id="modal-card-left"></div>
    <div class="detail-info">
      <div style="display:flex; justify-content:space-between; align-items:start; gap:0.5rem;">
        <h3>${player.name}</h3>
        <button class="btn-xs" id="modal-close-btn">✕ Fechar</button>
      </div>
      <div class="detail-sub">${player.position} • ${player.nationality} • Auge (${player.era}) • OVR ${ovr}</div>
      <p class="detail-desc">${player.description}</p>
      <div class="detail-traits">${traitsHtml}</div>
      <div class="attr-bars-list">${barsHtml}</div>
    </div>
  `;

  container.querySelector('#modal-card-left').appendChild(cardPreview);
  container.querySelector('#modal-close-btn').addEventListener('click', onClose);
  return container;
}
