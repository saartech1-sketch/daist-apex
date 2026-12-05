'use strict';

//const apex = window.parent.apex;
const status = document.getElementById('saga-status');
const map = document.getElementById('saga-map');
const levelCount = document.getElementById('level-count');
const sheepImageUrl = new URL('./assets/sheep.png', document.currentScript.src).href;
const PREVIOUS_MAX_LEVEL_KEY = 'saga.previousMaxLevel';
let currentMaxLevel = null;

function showError(message) {
  status.textContent = message;
  status.classList.add('error');
}

function renderLevels(levels, maxLevel, previousMaxLevel) {
  levelCount.textContent = `${levels.length} ${levels.length === 1 ? 'level' : 'levels'}`;
  if (levels.length === 0) {
    status.textContent = '';
    const empty = document.createElement('li');
    empty.className = 'empty-state';
    empty.textContent = 'No levels have been added yet.';
    map.replaceChildren(empty);
    return;
  }

  status.textContent = 'Select a level to begin.';
  const rowsByStage = new Map();
  const items = levels.map((level, index) => {
    const item = document.createElement('li');
    item.className = 'level-item';
    rowsByStage.set(level.stageNumber, item);

    const button = document.createElement('button');
    button.className = 'level-button';
    button.type = 'button';
    button.disabled = level.locked;
    const isMaxLevel = level.stageNumber === maxLevel;
    button.setAttribute(
      'aria-label',
      `${level.locked ? 'Locked' : 'Play'} level ${level.stageNumber}: ${level.name}${isMaxLevel ? ', current highest unlocked level' : ''}`,
    );
    if (level.locked) item.classList.add('is-locked');

    const number = document.createElement('span');
    number.className = 'level-number';
    number.setAttribute('aria-hidden', 'true');
    number.textContent = String(index + 1);

    const copy = document.createElement('span');
    copy.className = 'level-copy';
    const title = document.createElement('span');
    title.className = 'level-title';
    title.textContent = level.name;
    copy.append(title);
    if (level.description) {
      const description = document.createElement('span');
      description.className = 'level-description';
      description.textContent = level.description;
      copy.append(description);
    }
    if (level.finished) {
      const score = level.score == null ? 0 : Number(level.score);
      const stars = document.createElement('span');
      stars.className = 'level-stars';
      stars.textContent = `${'★'.repeat(score)}${'☆'.repeat(3 - score)}`;
      stars.setAttribute('aria-label', `${score} of 3 stars`);
      copy.append(stars);
    }

    const play = document.createElement('span');
    play.className = 'level-play';
    play.textContent = level.locked ? 'Locked' : '›';
    play.setAttribute('aria-hidden', 'true');

    button.append(number, copy, play);
    if (!level.locked) button.addEventListener('click', () => openLevel(level.url));
    item.append(button);
    return item;
  });
  map.replaceChildren(...items);

  const previousLevel = levels.some(
    (level) => level.stageNumber === previousMaxLevel && !level.locked,
  ) ? previousMaxLevel : maxLevel;
  const marker = document.createElement('li');
  marker.className = 'level-marker';
  marker.setAttribute('aria-hidden', 'true');
  const sheep = document.createElement('img');
  sheep.className = 'level-sheep';
  sheep.src = sheepImageUrl;
  sheep.alt = '';
  marker.append(sheep);
  map.append(marker);

  const markerPosition = (stageNumber) => {
    const button = rowsByStage.get(stageNumber).querySelector('.level-button');
    const mapTop = map.getBoundingClientRect().top;
    return button.getBoundingClientRect().top - mapTop + button.offsetHeight / 2;
  };
  marker.style.top = `${markerPosition(previousLevel)}px`;
  if (previousLevel !== maxLevel) {
    const destinationTop = markerPosition(maxLevel);
    marker.getBoundingClientRect();
    requestAnimationFrame(() => {
      marker.classList.add('is-animating');
      marker.style.top = `${destinationTop}px`;
    });
  }
}

function openLevel(url) {
  const destination = new URL(url, window.location.href);
  if (!['http:', 'https:'].includes(destination.protocol)) {
    showError('The level query returned an invalid URL.');
    return;
  }
  if (currentMaxLevel !== null) {
    try {
      sessionStorage.setItem(PREVIOUS_MAX_LEVEL_KEY, String(currentMaxLevel));
    } catch (error) {
      console.warn('Could not retain the previous max level for the sheep animation.', error);
    }
  }
  apex.navigation.redirect(destination.href);
}

function consumePreviousMaxLevel() {
  try {
    const value = sessionStorage.getItem(PREVIOUS_MAX_LEVEL_KEY);
    sessionStorage.removeItem(PREVIOUS_MAX_LEVEL_KEY);
    if (value === null) return null;
    const previousMaxLevel = Number(value);
    return Number.isInteger(previousMaxLevel) && previousMaxLevel > 0
      ? previousMaxLevel
      : null;
  } catch (error) {
    console.warn('Could not read the previous max level for the sheep animation.', error);
    return null;
  }
}

async function loadLevels() {
  try {
    const response = await apex.server.process('LOAD_STAGES', {}, { dataType: 'text' });
    const result = JSON.parse(response);
    if (!result
      || !Number.isInteger(Number(result.maxLevel))
      || Number(result.maxLevel) < 1
      || !Array.isArray(result.stages)
      || result.stages.some((level) => (
        !level
        || !Number.isInteger(Number(level.stageNumber))
        || typeof level.name !== 'string'
        || typeof level.url !== 'string'
        || !level.url.trim()
        || (level.description != null && typeof level.description !== 'string')
        || typeof level.finished !== 'boolean'
        || !['Y', 'N'].includes(level.locked)
        || (level.score != null && (!Number.isInteger(Number(level.score)) || Number(level.score) < 0 || Number(level.score) > 3))
      ))) {
      throw new Error('The server returned an invalid level list.');
    }
    const maxLevel = Number(result.maxLevel);
    const levels = result.stages.map((level) => ({
      ...level,
      stageNumber: Number(level.stageNumber),
      description: level.description || '',
      score: level.score == null ? null : Number(level.score),
      locked: level.locked === 'Y',
    }));
    if (levels.length > 0 && !levels.some((level) => level.stageNumber === maxLevel && !level.locked)) {
      throw new Error('The server returned a max level that is not unlocked.');
    }
    currentMaxLevel = maxLevel;
    const previousMaxLevel = consumePreviousMaxLevel();
    renderLevels(
      levels,
      maxLevel,
      previousMaxLevel !== null && previousMaxLevel < maxLevel ? previousMaxLevel : maxLevel,
    );
  } catch (error) {
    showError(`Could not load levels: ${error.message}`);
  }
}

loadLevels();
