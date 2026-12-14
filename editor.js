import { blockSpace, snapGuidePosition, snapPosition, snapResizeSize } from './magnets.js';

const assets = './assets/';

const glyph = (code, size = '') =>
  `<span class="icon ${size}" aria-hidden="true">&#x${code};</span>`;

const artwork = (file) => `<img src="${assets}${file}" alt="" draggable="false">`;

function control(label, content, className = '', attributes = '') {
  return `<button type="button" class="control ${className}" aria-label="${label}" ${attributes}>${content}</button>`;
}

function visualControl(label, content, className = '', attributes = '') {
  return control(label, content, className, `aria-disabled="true" tabindex="-1" ${attributes}`);
}

document.querySelector('#viewport-tools').innerHTML = [
  visualControl('Компьютер', glyph('e730', 'tiny'), 'viewport-item', 'data-active'),
  visualControl('Телефон', glyph('e637', 'tiny'), 'viewport-item'),
  visualControl('Другие разрешения', glyph('eab4', 'tiny'), 'viewport-item'),
].join('');

const headerCommands = [
  ['Отменить', 'e6cf', 'undo'],
  ['Повторить', 'e6ca', 'redo'],
  ['Сброс', 'e629', 'readonly'],
  ['Шаблоны', 'ebba'],
  ['Предпросмотр', 'eab9'],
];

document.querySelector('#header-tools').innerHTML = `
  <div class="header-commands">
    ${headerCommands.map(([label, code, action]) => action && action !== 'readonly'
      ? control(label, glyph(code), 'head-command', `data-history="${action}" disabled`)
      : visualControl(label, glyph(code), 'head-command', action ? 'data-readonly disabled' : '')).join('')}
  </div>
  <span class="header-divider" aria-hidden="true"></span>
  <div class="zoom-tools">
    ${visualControl('Уменьшить масштаб', glyph('e6ea'), 'zoom-icon')}
    ${visualControl('Масштаб', '100%', 'zoom-value')}
    ${visualControl('Увеличить масштаб', glyph('e6e9'), 'zoom-icon')}
  </div>
  <span class="header-divider" aria-hidden="true"></span>
  <div class="revision">
    ${artwork('032e2912cf7cdfb2.png')}
    ${visualControl('Сегодня 16:37', 'Сегодня 16:37', 'revision-time')}
  </div>
  <div class="save-close">
    ${visualControl('Сохранить', `<span>Сохранить</span><span class="save-check">${glyph('e75e', 'small')}</span>`, 'save')}
    ${visualControl('Закрыть', `${artwork('43a11fb37883df3b.svg')}${artwork('ecae3f0124edd066.svg')}`, 'close')}
  </div>`;

const sidebarCommands = [
  ['Магазин', 'eadd'], ['Виджет', 'ebdf'], ['Данные', 'ebbc'],
  ['Структура', 'ebf9'], ['Стиль', 'ebbb'], ['Шрифт', 'eac9'], ['Настройки', 'eaa9'],
];

document.querySelector('#sidebar-tools').innerHTML = `
  <div class="sidebar-items">${sidebarCommands.map(([label, code]) => {
    const item = visualControl(label, glyph(code), 'sidebar-item', label === 'Структура' ? 'data-layers-trigger' : '');
    return label === 'Структура' ? `<div class="layers-anchor">${item}
      <section id="layers-panel" class="layers-panel" aria-labelledby="layers-title" hidden>
        <h2 id="layers-title">Слои</h2><ul class="layers-tree"></ul>
      </section></div>` : item;
  }).join('')}</div>
  ${visualControl('Три точки', glyph('e9d9'), 'sidebar-more')}`;

const scene = document.querySelector('.section');
const editor = document.querySelector('.editor');
const objects = new Map([...document.querySelectorAll('[data-object]')]
  .map(element => [element.dataset.object, element]));
const toolbar = document.querySelector('#selection-toolbar');
const block = objects.get('block');
let widgets = [...block.querySelectorAll(':scope > .widget')];
for (const widget of widgets) widget.dataset.widgetType = widget.dataset.object;

const layersTrigger = editor.querySelector('[data-layers-trigger]');
const layersAnchor = layersTrigger.parentElement;
const layersPanel = layersAnchor.querySelector('.layers-panel');
const layersTree = layersPanel.querySelector('.layers-tree');
const undoButton = editor.querySelector('[data-history="undo"]');
const redoButton = editor.querySelector('[data-history="redo"]');

for (const line of block.querySelectorAll('h1, li')) {
  const probe = document.createElement('span');
  probe.className = 'baseline-probe';
  probe.setAttribute('aria-hidden', 'true');
  line.prepend(probe);
}

const labels = {
  section: 'Секция', block: 'Блок', heading: 'Заголовок',
  text: 'Текст', button: 'Кнопка', image: 'Изображение',
};

const back = control('Назад', glyph('e9a9'), 'toolbar-icon', 'data-back');
const settings = visualControl('Настройки', glyph('e75d'), 'toolbar-icon');
const remove = visualControl('Удалить', glyph('eb72'), 'toolbar-icon delete');
const more = visualControl('Три точки', glyph('eab4'), 'toolbar-icon');
const clickAction = visualControl('По клику', glyph('eb7e'), 'toolbar-icon');
const position = visualControl('Положение', glyph('e63e'), 'toolbar-icon');

const toolbarIcon = (label, code) => visualControl(label, glyph(code), 'toolbar-icon');
const toolbarAsset = (label, file) => visualControl(label, artwork(file), 'toolbar-icon');
const swatch = (className) => visualControl('Выбрать цвет', `<span class="swatch ${className}"></span>`, 'toolbar-icon');

const textPresets = { heading: 'Заголовок 1', text: 'Основной текст' };

function textTools(style) {
  return [
    back, visualControl(style, `<span data-text-style>${style}</span>${glyph('e9aa', 'small')}`, 'toolbar-style'),
    toolbarIcon('Редактировать', 'eac9'), clickAction, swatch('ink'),
    toolbarAsset('Выравнивание', '090a264f52d3451c.svg'), settings, position, remove, more,
  ];
}

const toolbars = {
  section: [toolbarIcon('Фон', 'e664'), toolbarIcon('Закрепить секцию', 'e97c'),
    toolbarIcon('На всех страницах', 'ea39'), settings, remove, more],
  block: [back, visualControl('Настройки', glyph('e75d'), 'toolbar-icon', 'data-block-settings'), remove, more],
  heading: textTools(textPresets.heading),
  text: textTools(textPresets.text),
  button: [back, toolbarIcon('Оформление', 'ebbb'), swatch('blue'),
    toolbarIcon('Свойства текста', 'e764'), toolbarAsset('Размер', 'a6619ed43e857675.svg'),
    clickAction, settings, remove, more],
  image: [back, toolbarIcon('Заменить фото', 'e671'), toolbarIcon('Редактировать', 'e660'),
    toolbarIcon('На весь экран', 'e95f'), clickAction, settings, position, remove, more],
};

function parentOf(id) {
  if (id === 'block') return 'section';
  return objects.get(id)?.dataset.widgetType ? 'block' : null;
}

function spacingLine(edge, x, y, length, showLabel, percentOf = 0) {
  const gap = Math.max(0, length);
  const roundedLength = Math.round(percentOf ? gap / percentOf * 100 : gap);
  const unit = percentOf ? '%' : 'px';
  return `<span class="spacing ${edge}" style="left:${x}px;top:${y}px;--length:${gap}px">`
    + (showLabel && roundedLength > 0 ? `<span class="spacing-value">${roundedLength} ${unit}</span>` : '')
    + '</span>';
}

const blockIndicators = ['top', 'left', 'right', 'bottom']
  .map(side => `<span class="handle ${side}"></span>`).join('');

function alignmentOffsets(widget, rect, bounds) {
  const fromRight = widget.dataset.horizontalAnchor === 'right';
  return { fromRight, x: fromRight ? bounds.width - rect.x - rect.width : rect.x, y: rect.y };
}

function spacingLines(widget, rect, bounds, { showLabels = false, percentages = false } = {}) {
  const middleX = rect.x + rect.width / 2;
  const middleY = Math.max(0, Math.min(rect.y + rect.height / 2, bounds.height));
  const offset = alignmentOffsets(widget, rect, bounds);
  const fromRight = offset.fromRight;
  const horizontalExtent = percentages ? bounds.width : 0;
  const verticalExtent = percentages ? bounds.height : 0;
  const horizontal = fromRight
    ? spacingLine('from-right', bounds.width, middleY, offset.x, showLabels, horizontalExtent)
    : spacingLine('from-left', 0, middleY, offset.x, showLabels, horizontalExtent);
  return horizontal + spacingLine('from-top', Math.max(0, Math.min(middleX, bounds.width)), 0, offset.y, showLabels, verticalExtent);
}

const grid = document.createElement('div');
grid.className = 'drag-grid';
grid.setAttribute('aria-hidden', 'true');
grid.hidden = true;
block.append(grid);

const marks = document.createElement('div');
marks.className = 'marks';
marks.setAttribute('aria-hidden', 'true');
block.append(marks);

const widgetOutlines = document.createElement('div');
widgetOutlines.className = 'widget-outlines';
widgetOutlines.setAttribute('aria-hidden', 'true');
block.append(widgetOutlines);

const resizeDirections = {
  nw: [-1, -1], n: [0, -1], ne: [1, -1],
  w: [-1, 0], e: [1, 0],
  sw: [-1, 1], s: [0, 1], se: [1, 1],
};
const resizeHitArea = document.createElement('div');
resizeHitArea.className = 'resize-hit-area';
resizeHitArea.setAttribute('aria-hidden', 'true');
resizeHitArea.innerHTML = Object.keys(resizeDirections).map(side => `<span data-resize-handle="${side}"></span>`).join('');
const scaledText = new WeakSet();

const guideLayer = document.createElement('div');
guideLayer.className = 'guide-layer';
guideLayer.innerHTML = `
  <button type="button" class="guide-handle" data-guide-handle="x" aria-label="Вытянуть вертикальную направляющую" hidden>
    <span>${artwork('c6fbd100df2b16ae.svg')}</span>
  </button>
  <button type="button" class="guide-handle" data-guide-handle="y" aria-label="Вытянуть горизонтальную направляющую" hidden>
    <span>${artwork('c6fbd100df2b16ae.svg')}</span>
  </button>`;
const guideHandles = guideLayer.querySelectorAll('.guide-handle');
let guides = [];
let guidesEnabled = false;

function createGuide(axis) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'guide-line';
  button.dataset.guide = axis;
  button.setAttribute('aria-label', axis === 'x' ? 'Вертикальная направляющая' : 'Горизонтальная направляющая');
  return { axis, button, position: null };
}

function guideExtent(axis, bounds) {
  return axis === 'x' ? bounds.width : bounds.height;
}

function paintGuide(guide, position, { unit = 'px', snapped = false } = {}) {
  guide.button.hidden = position === null;
  guide.button.style.setProperty('--guide-position', `${position ?? 0}${unit}`);
  guide.button.toggleAttribute('data-snapped', snapped);
}

function hideLabelsThatDoNotFit() {
  const labelClearance = 4;
  const overflowingLabels = [...marks.querySelectorAll('.spacing-value')].filter((label) => {
    const line = label.parentElement;
    const length = parseFloat(line.style.getPropertyValue('--length'));
    const size = line.classList.contains('from-top') ? label.offsetHeight : label.offsetWidth;
    return length < size + labelClearance;
  });
  for (const label of overflowingLabels) label.hidden = true;
}

let selected = null;
let hovered = null;
let gesture = null;
let ignoreDragClick = false;
let scenario = null;
let alignmentUnit = 'px';
let unitsPositions;
let nextWidgetId = 1;
const scenes = new Map();

const scenarioFeatures = {
  magnets: [], guides: ['guides'], arrows: ['guides', 'arrows'], units: ['guides', 'units'],
  scale: ['guides', 'scale'], copy: ['guides', 'copy'], summary: ['guides', 'arrows', 'units', 'scale', 'copy'],
};

function hasFeature(feature) {
  return scenarioFeatures[scenario]?.includes(feature) ?? false;
}

function usesPercentageAlignment() {
  return hasFeature('units') && alignmentUnit === '%';
}

function guidePositionInPixels(guide, bounds) {
  return usesPercentageAlignment() ? guide.position * guideExtent(guide.axis, bounds) / 100 : guide.position;
}

function paintSavedGuide(guide) {
  paintGuide(guide, guide.position, { unit: usesPercentageAlignment() ? '%' : 'px' });
}

const settingsPanel = document.createElement('section');
settingsPanel.id = 'block-settings';
settingsPanel.className = 'block-settings';
settingsPanel.setAttribute('role', 'dialog');
settingsPanel.setAttribute('aria-labelledby', 'block-settings-title');
settingsPanel.hidden = true;
const panelNumber = (value, lineAsset, adornment) => `<span class="panel-number">${adornment}${value}${artwork(lineAsset)}</span>`;
const panelUnit = '<span class="panel-fixed-unit">px</span>';
settingsPanel.innerHTML = `
  <header class="block-settings-header">
    <h2 id="block-settings-title">Блок</h2>
    <div class="block-settings-actions">
      ${visualControl('Сбросить настройки', glyph('e629'), 'panel-reset')}
      ${control('Готово', glyph('e75e', 'small'), 'panel-done', 'data-settings-close')}
      ${control('Закрыть', glyph('e66c'), 'panel-close', 'data-settings-close')}
    </div>
  </header>
  <div class="block-settings-body">
    <div class="block-settings-group">
      <div class="block-settings-row"><span class="panel-grid-label">Сетка</span>
        ${visualControl('Сетка включена', artwork('78cd7d8ec8d596f9.svg') + artwork('040a3ab8c29db0f8.svg'), 'panel-grid-switch')}
      </div>
      <div class="block-settings-row"><span>Размер</span>
        ${panelNumber('4' + panelUnit, 'c5459e0108015f5f.svg', '')}
        <div class="panel-stepper">
          ${visualControl('Уменьшить размер сетки', glyph('eae5'), 'panel-step')}
          ${visualControl('Увеличить размер сетки', glyph('eae9'), 'panel-step')}
        </div>
      </div>
    </div>
    <div class="block-settings-group block-settings-row">
      <span id="alignment-units-label">Выравнивания в блоке</span>
      <div class="panel-units" role="radiogroup" aria-labelledby="alignment-units-label">
        <label><input type="radio" name="alignment-unit" value="px" checked>px</label>
        <label><input type="radio" name="alignment-unit" value="%">%</label>
      </div>
    </div>
    <div class="block-settings-group panel-offsets">
      <strong>Отступы</strong>
      <div class="block-settings-row"><span>Внешние</span>
        ${panelNumber('0', '1621bf1a01a5a77c.svg', '<i class="panel-offset-symbol" aria-hidden="true"></i>')}
        ${panelNumber('0', '1621bf1a01a5a77c.svg', '<i class="panel-offset-symbol vertical" aria-hidden="true"></i>')}
        ${visualControl('Настройки отступов', glyph('ebce'), 'panel-offsets-button')}
      </div>
    </div>
    <div class="block-settings-group block-settings-row"><span class="panel-height-label">Высота</span>
      ${panelNumber('<span data-block-height>650</span>' + panelUnit, '8863f43aef74075e.svg', '')}
    </div>
    <div class="block-settings-chips">
      ${['Скругление', 'Границы', 'Фон', 'Тень', 'Действие', 'Обрезать'].map(label => visualControl(label, label, 'panel-chip')).join('')}
    </div>
  </div>`;
block.append(settingsPanel);

function syncBlockSettingsTrigger() {
  const trigger = toolbar.querySelector('[data-block-settings]');
  if (!trigger) return;
  if (hasFeature('units')) {
    trigger.removeAttribute('aria-disabled');
    trigger.removeAttribute('tabindex');
    trigger.setAttribute('aria-controls', settingsPanel.id);
    trigger.setAttribute('aria-expanded', String(!settingsPanel.hidden));
  } else {
    trigger.setAttribute('aria-disabled', 'true');
    trigger.tabIndex = -1;
    trigger.removeAttribute('aria-controls');
    trigger.removeAttribute('aria-expanded');
  }
}

function setBlockSettingsOpen(open) {
  settingsPanel.hidden = !open;
  if (open) {
    settingsPanel.querySelector('[data-block-height]').textContent = block.clientHeight;
    settingsPanel.querySelector(`[name="alignment-unit"][value="${alignmentUnit}"]`).checked = true;
  }
  syncBlockSettingsTrigger();
}

function recordUnitPosition(widget, rect, bounds) {
  const offset = alignmentOffsets(widget, rect, bounds);
  offset.overflowsX = rect.x < -.01 || rect.x + rect.width > bounds.width + .01;
  offset.overflowsY = rect.y < -.01 || rect.y + rect.height > bounds.height + .01;
  convertUnitOffset(offset, bounds, 'px', alignmentUnit);
  return offset;
}

function convertUnitOffset(offset, bounds, from, to) {
  if (from === to) return;
  offset.x = to === '%' ? offset.x / bounds.width * 100 : offset.x * bounds.width / 100;
  offset.y = to === '%' ? offset.y / bounds.height * 100 : offset.y * bounds.height / 100;
}

function applyUnitPosition(widget) {
  const { x, y, fromRight, overflowsX, overflowsY } = unitsPositions.get(widget);
  const { width, height } = getComputedStyle(widget);
  const left = fromRight ? `calc(100% - ${width} - ${x}${alignmentUnit})` : `${x}${alignmentUnit}`;
  const top = `${y}${alignmentUnit}`;
  widget.style.left = overflowsX ? left : `clamp(0px, ${left}, calc(100% - ${width}))`;
  widget.style.top = overflowsY ? top : `clamp(0px, ${top}, calc(100% - ${height}))`;
}

function saveUnitPosition(widget, rect, space, axis) {
  const offset = recordUnitPosition(widget, rect, space);
  const previous = unitsPositions.get(widget);
  if (axis === 'x') {
    offset.y = previous.y;
    offset.overflowsY = previous.overflowsY;
  }
  if (axis === 'y') {
    offset.x = previous.x;
    offset.fromRight = previous.fromRight;
    offset.overflowsX = previous.overflowsX;
  }
  unitsPositions.set(widget, offset);
  applyUnitPosition(widget);
}

function activateUnitPositions() {
  const space = blockSpace(block);
  unitsPositions ??= new Map(widgets.map(widget => [widget, recordUnitPosition(widget, space.rect(widget), space)]));
  for (const widget of widgets) applyUnitPosition(widget);
}

function syncWidgetLayers() {
  block.style.setProperty('--widget-count', widgets.length);
  let next = grid;
  for (let index = widgets.length - 1; index >= 0; index--) {
    const widget = widgets[index];
    widget.style.setProperty('--widget-depth', widgets.length - index);
    if (widget.nextElementSibling !== next) block.insertBefore(widget, next);
    next = widget;
  }
}

function captureScene() {
  const entries = widgets.map(widget => ({
    widget,
    style: widget.style.cssText,
    resized: widget.hasAttribute('data-resized'),
    positioned: widget.hasAttribute('data-scale-position'),
    scaled: scaledText.has(widget),
  }));
  const unitPositions = unitsPositions && [...unitsPositions].map(([widget, offset]) => [widget, { ...offset }]);
  const savedGuides = guides.map(guide => ({ guide, position: guide.position }));
  const key = JSON.stringify([
    entries.map(({ widget, ...state }) => [widget.dataset.object, state]),
    savedGuides.map(({ guide, position }) => [guide.axis, position]),
    alignmentUnit,
    unitPositions?.map(([, offset]) => offset),
  ]);
  return { entries, unitPositions, savedGuides, alignmentUnit, selected, key };
}

function restoreScene(saved, preferred = saved.selected) {
  const nextWidgets = saved.entries.map(({ widget }) => widget);
  for (const widget of widgets) {
    if (!nextWidgets.includes(widget)) {
      widget.querySelector(':scope > .widget-target').setAttribute('aria-pressed', 'false');
      objects.delete(widget.dataset.object);
      widget.remove();
    }
  }
  widgets = nextWidgets;
  for (const { widget, style, resized, positioned, scaled } of saved.entries) {
    objects.set(widget.dataset.object, widget);
    widget.style.cssText = style;
    widget.toggleAttribute('data-resized', resized);
    widget.toggleAttribute('data-scale-position', positioned);
    if (scaled) scaledText.add(widget);
    else scaledText.delete(widget);
  }
  syncWidgetLayers();

  alignmentUnit = saved.alignmentUnit;
  unitsPositions = saved.unitPositions && new Map(saved.unitPositions.map(([widget, offset]) => [widget, { ...offset }]));
  if (hasFeature('units')) activateUnitPositions();
  settingsPanel.querySelector(`[name="alignment-unit"][value="${alignmentUnit}"]`).checked = true;

  guides = saved.savedGuides.map(({ guide, position }) => {
    guide.position = position;
    paintSavedGuide(guide);
    return guide;
  });
  guideLayer.replaceChildren(...guideHandles, ...guides.map(guide => guide.button));
  hovered = null;
  const next = preferred === null || objects.has(preferred) ? preferred : objects.has(saved.selected) ? saved.selected : null;
  select(next);
  renderLayers();
  renderSelection();
}

function syncHistoryButtons() {
  const history = scenes.get(scenario);
  undoButton.disabled = !history?.undo.length;
  redoButton.disabled = !history?.redo.length;
}

function recordChange(before) {
  const after = captureScene();
  if (before.key === after.key) return;
  const { undo, redo } = scenes.get(scenario);
  undo.push({ before, after });
  redo.length = 0;
  syncHistoryButtons();
}

function runHistory(action) {
  const history = scenes.get(scenario);
  if (!history?.[action].length) return;
  finishDrag();
  const undoing = action === 'undo';
  const change = history[action].pop();
  history[undoing ? 'redo' : 'undo'].push(change);
  const restoringPaste = !undoing && change.after.entries.length > change.before.entries.length;
  const saved = undoing ? change.before : change.after;
  restoreScene(saved, restoringPaste ? saved.selected : selected);
  if (hasFeature('arrows') && parentOf(selected) === 'block') {
    renderSelection(exactWidgetGuides(objects.get(selected), blockSpace(block)));
  }
  syncHistoryButtons();
}

settingsPanel.addEventListener('change', (event) => {
  if (event.target.name !== 'alignment-unit' || event.target.value === alignmentUnit) return;
  const before = captureScene();
  const space = blockSpace(block);
  const nextUnit = event.target.value;
  const scale = extent => nextUnit === '%' ? 100 / extent : extent / 100;
  for (const offset of unitsPositions.values()) {
    convertUnitOffset(offset, space, alignmentUnit, nextUnit);
  }
  for (const guide of guides) guide.position *= scale(guideExtent(guide.axis, space));
  alignmentUnit = nextUnit;
  for (const widget of widgets) applyUnitPosition(widget);
  for (const guide of guides) paintSavedGuide(guide);
  renderSelection();
  recordChange(before);
});

const layerIcons = { section: 'ebdf', block: 'ea80', heading: 'eac9', text: 'eac9', button: 'eb7e', image: 'e9a3' };

function renderLayers() {
  if (!hasFeature('copy') || layersPanel.hidden) return;
  const { collapsedLayers } = scenes.get(scenario);
  const { layerToggle, layerSelect } = document.activeElement?.dataset ?? {};
  function row(id, children) {
    const element = objects.get(id);
    const type = element.dataset.widgetType ?? id;
    const text = type === 'heading' ? element.querySelector('h1') : type === 'text' ? element.querySelector('li') : null;
    const label = text?.textContent.trim() || labels[type];
    const item = document.createElement('li');
    const expanded = !collapsedLayers.has(id);
    item.innerHTML = `<div class="layer-row" data-layer-id="${id}">
      ${children ? control(expanded ? `Свернуть ${labels[type]}` : `Развернуть ${labels[type]}`,
        glyph(expanded ? 'eb8a' : 'eb89', 'tiny'), 'layer-toggle', `data-layer-toggle="${id}" aria-expanded="${expanded}" aria-controls="layers-${id}"`) : ''}
      <button type="button" class="layer-name" data-layer-select="${id}" aria-pressed="${selected === id}">
        ${glyph(layerIcons[type], 'small')}<span class="layer-label"></span>
      </button>
      <span class="layer-actions" aria-hidden="true">${glyph('e651')}${glyph('eb72', 'small')}</span>
    </div>`;
    item.querySelector('.layer-label').textContent = label;
    if (children) {
      const branch = document.createElement('ul');
      branch.id = `layers-${id}`;
      branch.hidden = !expanded;
      branch.append(...children);
      item.append(branch);
    }
    return item;
  }
  layersTree.replaceChildren(row('section', [row('block', widgets.map(widget => row(widget.dataset.object)))]));
  const focus = layerToggle ? `[data-layer-toggle="${layerToggle}"]` : layerSelect ? `[data-layer-select="${layerSelect}"]` : null;
  if (focus) layersTree.querySelector(focus)?.focus({ preventScroll: true });
}

function setLayersOpen(open) {
  const visible = hasFeature('copy') && open;
  layersPanel.hidden = !visible;
  layersTrigger.toggleAttribute('data-active', visible);
  if (hasFeature('copy')) layersTrigger.setAttribute('aria-expanded', String(visible));
  if (visible) renderLayers();
}

layersAnchor.addEventListener('pointerenter', () => setLayersOpen(true));
layersAnchor.addEventListener('pointerleave', () => setLayersOpen(false));
layersTrigger.addEventListener('focus', () => {
  if (layersTrigger.matches(':focus-visible')) setLayersOpen(true);
});
layersAnchor.addEventListener('focusout', (event) => {
  if (event.relatedTarget && !layersAnchor.matches(':hover') && !layersAnchor.contains(event.relatedTarget)) setLayersOpen(false);
});

function toggleLayer(id) {
  const { collapsedLayers } = scenes.get(scenario);
  if (collapsedLayers.delete(id)) {
    renderLayers();
    return;
  }
  collapsedLayers.add(id);
  for (let ancestor = parentOf(selected); ancestor; ancestor = parentOf(ancestor)) {
    if (ancestor === id) {
      select(id);
      return;
    }
  }
  renderLayers();
}

function copySelectedWidget() {
  const source = objects.get(selected);
  if (!source?.dataset.widgetType) return false;
  const template = source.cloneNode(true);
  template.removeAttribute('data-outline');
  template.querySelector(':scope > .widget-target').setAttribute('aria-pressed', 'false');
  const offset = unitsPositions?.get(source);
  scenes.get(scenario).copiedWidget = { source, template, offset: offset && { ...offset }, unit: alignmentUnit, scaled: scaledText.has(source) };
  return true;
}

function pasteWidget() {
  const { copiedWidget } = scenes.get(scenario);
  if (!copiedWidget || !widgets.includes(copiedWidget.source)) return false;
  const before = captureScene();
  const widget = copiedWidget.template.cloneNode(true);
  const id = `widget-${nextWidgetId++}`;
  widget.dataset.object = id;
  widgets.unshift(widget);
  objects.set(id, widget);
  syncWidgetLayers();
  if (copiedWidget.scaled) scaledText.add(widget);
  if (hasFeature('units')) {
    const space = blockSpace(block);
    const offset = { ...copiedWidget.offset };
    convertUnitOffset(offset, space, copiedWidget.unit, alignmentUnit);
    unitsPositions.set(widget, offset);
    applyUnitPosition(widget);
  }
  select(id);
  recordChange(before);
  return true;
}

function paintWidgetOutlines(outlines) {
  widgetOutlines.innerHTML = outlines.map(({ rect, outline }) =>
    `<span class="scene-object" data-outline="${outline}" style="left:${rect.x}px;top:${rect.y}px;width:${rect.width}px;height:${rect.height}px"></span>`).join('');
}

function updateOutlines() {
  if (gesture?.started) {
    for (const [name, element] of objects) {
      const container = name === 'section' || name === 'block';
      const resizing = gesture.resize && name === selected;
      element.dataset.outline = container ? 'ancestor' : resizing ? 'resize' : '';
    }
    widgetOutlines.replaceChildren();
    return;
  }

  const childSelected = parentOf(selected) === 'block';
  const childHovered = parentOf(hovered) === 'block';
  const edge = {
    section: selected === 'block' || childSelected ? 'ancestor' : '',
    block: childSelected || (selected === 'section' && childHovered) ? 'ancestor' : '',
  };

  if (!selected && hovered) {
    edge[hovered] = 'hover';
    for (let ancestor = parentOf(hovered); ancestor; ancestor = parentOf(ancestor)) {
      edge[ancestor] = 'ancestor';
    }
  }
  if (childHovered || (selected === 'section' && hovered === 'block')) edge[hovered] = 'hover';
  if ((selected === 'block' || childSelected) && hovered === 'section') edge.section = 'hover';
  if (childSelected && hovered === 'block') edge.block = 'hover';
  if (selected) edge[selected] = 'selected';

  for (const [name, element] of objects) element.dataset.outline = edge[name] || '';
  const space = blockSpace(block);
  paintWidgetOutlines(widgets.filter(widget => edge[widget.dataset.object]).map(widget => ({
    rect: space.rect(widget), outline: edge[widget.dataset.object],
  })));
}

function syncTextStyleLabel(widget) {
  const label = toolbar.querySelector('[data-text-style]');
  if (!label) return;
  let style = textPresets[widget.dataset.widgetType];
  if (hasFeature('scale') && scaledText.has(widget)) {
    const { fontSize, fontFamily } = getComputedStyle(widget.querySelector('h1, ul'));
    const family = fontFamily.split(',')[0].replace(/^['"]|['"]$/g, '');
    style = `${family} · ${Math.round(parseFloat(fontSize))}`;
  }
  label.textContent = style;
  label.parentElement.setAttribute('aria-label', style);
}

function renderSelection(magneticLines = '') {
  const dragging = Boolean(gesture?.started);
  const widget = parentOf(selected) === 'block' ? objects.get(selected) : null;
  toolbar.hidden = !selected || dragging;
  if (!toolbar.hidden) {
    const surface = editor.getBoundingClientRect();
    const target = objects.get(selected).getBoundingClientRect();
    const scale = surface.width / editor.clientWidth;
    toolbar.style.left = `${(target.left - surface.left) / scale}px`;
    toolbar.style.top = `${(target.top - surface.top) / scale - 6}px`;
  }
  const canResize = hasFeature('scale') && widget && !dragging;
  if (!canResize) resizeHitArea.remove();
  for (const handle of guideHandles) handle.hidden = !guidesEnabled || selected !== 'block' || dragging;
  if (dragging) {
    marks.replaceChildren();
  } else if (widget) {
    const space = blockSpace(block);
    const rect = space.rect(widget);
    if (canResize) {
      for (const [key, value] of Object.entries(rect)) resizeHitArea.style.setProperty(`--resize-hit-${key}`, `${value}px`);
      if (!resizeHitArea.isConnected) block.append(resizeHitArea);
    }
    marks.innerHTML = spacingLines(widget, rect, space) + magneticLines;
    syncTextStyleLabel(widget);
  } else {
    marks.innerHTML = selected === 'block' ? blockIndicators : '';
  }
  syncBlockSettingsTrigger();
  updateOutlines();
}

function select(next) {
  if (selected === next) return;
  setBlockSettingsOpen(false);
  if (selected) objects.get(selected)?.querySelector(':scope > .widget-target').setAttribute('aria-pressed', 'false');
  selected = next;
  if (next) {
    const element = objects.get(next);
    const type = element.dataset.widgetType ?? next;
    element.querySelector(':scope > .widget-target').setAttribute('aria-pressed', 'true');
    toolbar.dataset.owner = next;
    toolbar.setAttribute('aria-label', `Тулбар — ${labels[type]}`);
    toolbar.innerHTML = toolbars[type].join('');
    if (hasFeature('copy')) {
      const { collapsedLayers } = scenes.get(scenario);
      for (let ancestor = parentOf(next); ancestor; ancestor = parentOf(ancestor)) collapsedLayers.delete(ancestor);
    }
  } else {
    hovered = null;
    delete toolbar.dataset.owner;
    toolbar.removeAttribute('aria-label');
    toolbar.replaceChildren();
  }
  renderSelection();
  renderLayers();
}

function hover(next) {
  if (hovered === next) return;
  hovered = next;
  updateOutlines();
}

scene.addEventListener('pointermove', (event) => {
  if (event.pointerType === 'touch' || gesture?.started) return;
  const target = event.target.closest('.widget-target');
  hover(target?.parentElement.dataset.object || null);
});

scene.addEventListener('pointerleave', () => hover(null));
scene.addEventListener('pointercancel', () => hover(null));

editor.addEventListener('pointerdown', () => { ignoreDragClick = false; });

editor.addEventListener('click', (event) => {
  if (ignoreDragClick && event.detail > 0) {
    ignoreDragClick = false;
    event.preventDefault();
    return;
  }

  const historyCommand = event.target.closest('[data-history]')?.dataset.history;
  if (historyCommand) {
    runHistory(historyCommand);
    return;
  }
  if (hasFeature('copy') && layersAnchor.contains(event.target)) {
    const toggle = event.target.closest('[data-layer-toggle]')?.dataset.layerToggle;
    const row = event.target.closest('[data-layer-id]')?.dataset.layerId;
    if (toggle) toggleLayer(toggle);
    else if (row && !event.target.closest('.layer-actions')) select(row);
    return;
  }

  if (hasFeature('units') && selected === 'block' && event.target.closest('[data-block-settings]')) {
    setBlockSettingsOpen(settingsPanel.hidden);
    return;
  }
  if (event.target.closest('[data-settings-close]')) {
    setBlockSettingsOpen(false);
    toolbar.querySelector('[data-block-settings]')?.focus();
    return;
  }

  if (event.target.closest('[data-back]')) {
    const triggeredByKeyboard = event.detail === 0;
    select(parentOf(selected));
    if (triggeredByKeyboard) objects.get(selected).querySelector(':scope > .widget-target').focus();
    return;
  }

  if (!scene.contains(event.target) && !toolbar.contains(event.target)) {
    if (selected === 'section') select(null);
    return;
  }
  const target = event.target.closest('.widget-target');
  if (target) select(target.parentElement.dataset.object);
});

const DRAG_START_DISTANCE = 4;

function resizeStart(widget, direction, space, point) {
  const content = widget.querySelector('h1, ul');
  const frame = getComputedStyle(widget.querySelector('.slide-button') ?? widget);
  const number = value => parseFloat(value) || 0;
  let text;
  if (content) {
    const font = getComputedStyle(content);
    text = {
      content,
      metrics: {
        'font-size': number(font.fontSize),
        'line-height': number(font.lineHeight),
        'letter-spacing': number(font.letterSpacing),
        indent: number(font.paddingInlineStart),
        'padding-x': number(frame.paddingLeft),
        'padding-y': number(frame.paddingTop),
      },
    };
  }
  return {
    direction,
    point,
    text,
    origin: space.rect(widget),
    style: widget.style.cssText,
    resized: widget.hasAttribute('data-resized'),
    minWidth: number(frame.paddingLeft) + number(frame.paddingRight) + number(frame.borderLeftWidth) + number(frame.borderRightWidth),
    minHeight: number(frame.paddingTop) + number(frame.paddingBottom) + number(frame.borderTopWidth) + number(frame.borderBottomWidth),
  };
}

block.addEventListener('pointerdown', (event) => {
  if (gesture || !event.isPrimary || event.button !== 0) return;
  const space = blockSpace(block);
  const point = space.point(event.clientX, event.clientY);
  const pointer = { id: event.pointerId, clientX: event.clientX, clientY: event.clientY };
  const direction = hasFeature('scale') ? event.target.closest('[data-resize-handle]')?.dataset.resizeHandle : null;
  if (direction) {
    event.preventDefault();
    const widget = objects.get(selected);
    gesture = { ...pointer, widget, resize: resizeStart(widget, direction, space, point) };
    return;
  }
  const handle = event.target.closest('[data-guide-handle]');
  const existing = guidesEnabled && guides.find(guide => guide.button === event.target.closest('[data-guide]'));
  if (guidesEnabled && (handle || existing)) {
    const guide = existing || createGuide(handle.dataset.guideHandle);
    const position = existing ? guidePositionInPixels(guide, space) : null;
    const grab = existing ? point[guide.axis] - position : 0;
    gesture = { ...pointer, guide, grab, guidePosition: position };
    return;
  }

  const target = event.target.closest('.widget-target');
  const widget = target?.parentElement;
  if (!widgets.includes(widget) || !space.contains(point)) return;

  const origin = space.rect(widget);
  gesture = {
    ...pointer, widget, origin,
    grab: { x: point.x - origin.x, y: point.y - origin.y },
  };
});

function startDrag() {
  const { resize, guide, widget, origin } = gesture;
  gesture.before = captureScene();
  gesture.started = true;
  if (!settingsPanel.hidden) setBlockSettingsOpen(false);
  if (resize) {
    editor.dataset.resizing = resize.direction;
    renderSelection();
    return;
  }
  if (guide) {
    editor.dataset.guideDrag = guide.axis;
    if (guide.position === null) guideLayer.append(guide.button);
    renderSelection();
    return;
  }

  const preview = widget.cloneNode(true);
  preview.removeAttribute('data-object');
  preview.removeAttribute('data-outline');
  preview.inert = true;
  preview.classList.add('drag-preview');
  preview.style.left = `${origin.x}px`;
  preview.style.top = `${origin.y}px`;
  widget.classList.add('drag-origin');
  block.append(preview);
  gesture.preview = preview;
  editor.classList.add('is-dragging');
  grid.hidden = false;
  renderSelection();
}

function magnetGuide(axis, match, rect) {
  if (!match) return '';
  const vertical = axis === 'x';
  const across = vertical ? 'y' : 'x';
  const length = vertical ? 'height' : 'width';
  const movingStart = rect[across];
  const movingEnd = movingStart + rect[length];
  const ranges = match.targets.flatMap((target) => {
    if (target.guide) return [];
    const targetStart = target[across];
    const targetEnd = targetStart + target[length];
    if (target.isBlock) return [[targetStart, movingStart], [movingEnd, targetEnd]];
    if (targetEnd <= movingStart) return [[targetStart, movingStart]];
    if (targetEnd > movingEnd) return [[movingEnd, targetEnd]];
    return [[targetStart, targetEnd]];
  }).filter(([start, end]) => end > start).sort(([a], [b]) => a - b);

  const merged = [];
  for (const [start, end] of ranges) {
    const last = merged.at(-1);
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }

  return merged.map(([start, end]) =>
    `<span class="magnet-guide ${vertical ? 'vertical' : 'horizontal'}" style="--position:${match.coordinate}px;--start:${start}px;--length:${end - start}px"></span>`
  ).join('');
}

function describeWidget(element, space) {
  return { ...space.rect(element), isBlock: false, baselines: space.baselines(element) };
}

function guideTargetsInPixels(space) {
  return guidesEnabled ? guides.map(guide => ({ ...guide, position: guidePositionInPixels(guide, space) })) : [];
}

function highlightSnappedGuides(...matches) {
  const aligned = new Set(matches.flatMap(match => match?.targets.map(target => target.guide?.button) ?? []));
  for (const guide of guides) guide.button.toggleAttribute('data-snapped', aligned.has(guide.button));
}

function exactWidgetGuides(widget, space, rect = describeWidget(widget, space)) {
  const targets = widgets.filter(other => other !== widget).map(other => describeWidget(other, space));
  const grab = { x: Math.max(0, -rect.x), y: Math.max(0, -rect.y) };
  const exact = snapPosition(rect, rect, targets, space, grab, { distance: 0 });
  return magnetGuide('x', exact.x, rect) + magnetGuide('y', exact.y, rect);
}

const arrowMoves = { ArrowLeft: ['x', -1], ArrowRight: ['x', 1], ArrowUp: ['y', -1], ArrowDown: ['y', 1] };
const shortcutKeys = { KeyC: 'c', KeyV: 'v', KeyZ: 'z' };

document.addEventListener('keydown', (event) => {
  if (!scenario || event.defaultPrevented || event.isComposing || event.shiftKey || event.altKey) return;
  if (event.ctrlKey || event.metaKey) {
    const target = event.target;
    if (target !== document.body && !editor.contains(target) && !target.closest?.('.system-panel')) return;
    if (target.isContentEditable || target.closest?.('input:not([type="radio"]):not([type="checkbox"]), textarea, select, [role="textbox"]')) return;
    const character = event.key.toLowerCase();
    const key = ['c', 'v', 'z'].includes(character) ? character : shortcutKeys[event.code];
    if (key === 'z') {
      event.preventDefault();
      runHistory('undo');
    } else if (hasFeature('copy') && !gesture) {
      if ((key === 'c' && copySelectedWidget()) || (key === 'v' && pasteWidget())) event.preventDefault();
    }
    return;
  }
  if (!hasFeature('arrows') || gesture || parentOf(selected) !== 'block' || !Object.hasOwn(arrowMoves, event.key)) return;
  const widget = objects.get(selected);
  if (event.target !== document.body && event.target !== widget.querySelector(':scope > .widget-target')) return;

  event.preventDefault();
  const space = blockSpace(block);
  const moving = describeWidget(widget, space);
  const [axis, direction] = arrowMoves[event.key];
  const size = axis === 'x' ? 'width' : 'height';
  const max = Math.max(0, space[size] - moving[size]);
  const value = Math.max(Math.min(0, moving[axis]), Math.min(moving[axis] + direction, Math.max(max, moving[axis])));
  if (value === moving[axis]) return;
  const before = captureScene();
  const rect = { ...moving, [axis]: value };
  if (hasFeature('units')) saveUnitPosition(widget, rect, space, axis);
  else widget.style[axis === 'x' ? 'left' : 'top'] = `${value}px`;
  renderSelection(exactWidgetGuides(widget, space, rect));
  recordChange(before);
});

function moveGuide(space, point) {
  const { guide, grab } = gesture;
  const { axis } = guide;
  const result = space.contains(point)
    ? snapGuidePosition(axis, point[axis] - grab, widgets.map(widget => describeWidget(widget, space)), space)
    : null;
  gesture.guidePosition = result?.position ?? null;
  paintGuide(guide, gesture.guidePosition, { snapped: Boolean(result?.match) });
  const percentOf = usesPercentageAlignment() ? guideExtent(axis, space) : 0;
  marks.innerHTML = axis === 'x'
    ? spacingLine('from-left', 0, space.height / 2, gesture.guidePosition ?? 0, true, percentOf)
    : spacingLine('from-top', space.width / 2, 0, gesture.guidePosition ?? 0, true, percentOf);
  hideLabelsThatDoNotFit();
}

function moveDrag(space, point) {
  const { widget, preview, grab } = gesture;
  const targets = widgets.filter(other => other !== widget).map(other => describeWidget(other, space));
  const result = snapPosition({ x: point.x - grab.x, y: point.y - grab.y }, describeWidget(widget, space), targets, space, grab, {
    guides: guideTargetsInPixels(space),
  });
  const { rect } = result;
  highlightSnappedGuides(result.x, result.y);

  // The committed widget stays in place until pointerup.
  preview.style.transform = `translate(${rect.x - gesture.origin.x}px, ${rect.y - gesture.origin.y}px)`;
  paintWidgetOutlines([{ rect, outline: 'selected' }]);
  marks.innerHTML = spacingLines(widget, rect, space, { showLabels: true, percentages: usesPercentageAlignment() })
    + magnetGuide('x', result.x, rect) + magnetGuide('y', result.y, rect);
  hideLabelsThatDoNotFit();
  gesture.result = result;
}

function restoreResize(widget, resize) {
  widget.style.cssText = resize.style;
  widget.toggleAttribute('data-resized', resize.resized);
}

function resizeAnchor(start, size, direction, limit) {
  const fraction = (1 - direction) / 2;
  const position = start + size * fraction;
  const before = position - Math.min(0, start);
  const after = Math.max(limit, start + size) - position;
  const maxSize = direction < 0 ? before : direction > 0 ? after : 2 * Math.min(before, after);
  return { position, fraction, maxSize };
}

function renderedResizeMatch(axis, rect, limits, targets, space, guideTargets) {
  if (!limits.direction) return null;
  const { direction, fixed } = limits;
  const size = axis === 'x' ? rect.width : rect.height;
  const edge = rect[axis] + (direction > 0 ? size : 0);
  // CSS layout can quantize fractional pixel coordinates.
  const tolerance = .04;
  const actual = snapResizeSize(axis, (edge - fixed) * direction, limits, targets, space, guideTargets, tolerance);
  return actual.distance <= tolerance ? actual.match : null;
}

function moveResize(space, cursor) {
  const { widget, resize } = gesture;
  const { direction, origin, point, text, minWidth, minHeight } = resize;
  const [horizontal, vertical] = resizeDirections[direction];
  const dx = (cursor.x - point.x) * horizontal;
  const dy = (cursor.y - point.y) * vertical;
  const x = resizeAnchor(origin.x, origin.width, horizontal, space.width);
  const y = resizeAnchor(origin.y, origin.height, vertical, space.height);
  const proportional = widget.dataset.widgetType === 'image' || (text && horizontal && vertical);
  const maxFactor = Math.min(x.maxSize / origin.width, y.maxSize / origin.height);
  const initialFont = text?.metrics['font-size'];
  let fontSize = initialFont;
  let factor = 1;
  let width = horizontal ? Math.min(x.maxSize, Math.max(minWidth, origin.width + dx)) : origin.width;
  let height = vertical ? Math.min(y.maxSize, Math.max(minHeight, origin.height + dy)) : origin.height;
  let visibleRect;
  if (proportional) {
    // At a corner, project onto the original diagonal. At an edge, use only its axis.
    const growth = (dx * origin.width + dy * origin.height) / ((horizontal * origin.width) ** 2 + (vertical * origin.height) ** 2);
    factor = Math.min(1 + growth, maxFactor);
    width = origin.width * factor;
    height = origin.height * factor;
  }
  const targets = widgets.filter(other => other !== widget).map(other => describeWidget(other, space));
  const guideTargets = guideTargetsInPixels(space);
  const minFactor = proportional && text ? 1 / initialFont : 0;
  const horizontalLimits = { fixed: x.position, direction: horizontal, min: proportional ? origin.width * minFactor : minWidth, max: proportional ? origin.width * maxFactor : x.maxSize };
  const verticalLimits = { fixed: y.position, direction: vertical, min: proportional ? origin.height * minFactor : minHeight, max: proportional ? origin.height * maxFactor : y.maxSize };
  const snapX = horizontal && width > 0 && snapResizeSize('x', width, horizontalLimits, targets, space, guideTargets);
  const snapY = vertical && height > 0 && snapResizeSize('y', height, verticalLimits, targets, space, guideTargets);
  if (proportional) {
    const alignX = snapX?.match && (!snapY?.match || snapX.distance <= snapY.distance);
    const snappedFactor = alignX ? snapX.size / origin.width : snapY?.match ? snapY.size / origin.height : null;
    if (snappedFactor !== null) factor = snappedFactor;
    if (text) {
      fontSize = Math.max(1, Math.round(initialFont * factor));
      if (snappedFactor === null) {
        fontSize = Math.min(fontSize, Math.floor(initialFont * maxFactor));
        factor = fontSize / initialFont;
      }
    }
    width = origin.width * factor;
    height = origin.height * factor;
  } else {
    if (snapX?.match) width = snapX.size;
    if (snapY?.match) height = snapY.size;
  }
  if (width > 0 && height > 0) {
    if (Math.abs(width - origin.width) < .01 && Math.abs(height - origin.height) < .01) {
      restoreResize(widget, resize);
    } else {
      const previous = { style: widget.style.cssText, resized: widget.hasAttribute('data-resized') };
      const properties = {
        x: `${x.position - width * x.fraction}px`,
        y: `${y.position - height * y.fraction}px`,
        width: `${width}px`,
        height: text && horizontal && !vertical ? 'auto' : `${height}px`,
        'bottom-limit': `${Math.max(space.height, origin.y + origin.height)}px`,
      };
      for (const [key, value] of Object.entries(text?.metrics ?? {})) properties[key] = `${value * (fontSize / initialFont)}px`;
      if (text) properties['font-size'] = `${fontSize}px`;
      for (const [key, value] of Object.entries(properties)) widget.style.setProperty(`--resize-${key}`, value);
      widget.setAttribute('data-resized', '');
      if (hasFeature('units')) {
        widget.style.left = properties.x;
        widget.style.top = properties.y;
      }
      const rendered = space.rect(widget);
      if (rendered.width && rendered.height) visibleRect = rendered;
      else restoreResize(widget, previous);
    }
  }
  const rect = visibleRect ?? space.rect(widget);
  const xMatch = renderedResizeMatch('x', rect, horizontalLimits, targets, space, guideTargets);
  const yMatch = renderedResizeMatch('y', rect, verticalLimits, targets, space, guideTargets);
  highlightSnappedGuides(xMatch, yMatch);
  paintWidgetOutlines([{ rect, outline: 'resize' }]);
  const unitLabels = hasFeature('units');
  marks.innerHTML = spacingLines(widget, rect, space, { showLabels: unitLabels, percentages: usesPercentageAlignment() })
    + magnetGuide('x', xMatch, rect) + magnetGuide('y', yMatch, rect);
  if (unitLabels) hideLabelsThatDoNotFit();
}

document.addEventListener('pointermove', (event) => {
  if (gesture?.id !== event.pointerId) return;
  if (event.buttons === 0) {
    finishDrag();
    return;
  }
  const space = blockSpace(block);
  const point = space.point(event.clientX, event.clientY);
  if (!gesture.guide && !gesture.resize && !space.contains(point)) {
    ignoreDragClick = true;
    finishDrag();
    return;
  }
  if (!gesture.started) {
    const dx = event.clientX - gesture.clientX;
    const dy = event.clientY - gesture.clientY;
    const guide = gesture.guide;
    const [horizontal, vertical] = gesture.resize ? resizeDirections[gesture.resize.direction] : [1, 1];
    const axisMove = guide?.axis === 'x' ? dx : dy;
    const distance = guide ? (guide.position === null ? axisMove : Math.abs(axisMove)) : Math.hypot(dx * horizontal, dy * vertical);
    if (distance < DRAG_START_DISTANCE) return;
    startDrag();
  }
  if (!block.hasPointerCapture(event.pointerId)) block.setPointerCapture(event.pointerId);
  if (gesture.resize) moveResize(space, point);
  else if (gesture.guide) moveGuide(space, point);
  else moveDrag(space, point);
});

function finishGuide(guide, position, commit) {
  delete editor.dataset.guideDrag;
  const isNew = guide.position === null;
  if (commit && position !== null) {
    const space = blockSpace(block);
    if (isNew || Math.abs(position - guidePositionInPixels(guide, space)) >= .01) {
      guide.position = usesPercentageAlignment() ? position / guideExtent(guide.axis, space) * 100 : position;
    }
    if (isNew) guides.push(guide);
    paintSavedGuide(guide);
  } else if (isNew || commit) {
    guide.button.remove();
    if (!isNew) {
      guides.splice(guides.indexOf(guide), 1);
      if (selected !== 'block') {
        select('block');
        return;
      }
    }
  } else {
    paintSavedGuide(guide);
  }
  renderSelection();
}

function finishDrag(commit = false) {
  if (!gesture) return;
  const { id, widget, preview, result, resize, guide, guidePosition, started, before, origin } = gesture;
  gesture = null;
  if (block.hasPointerCapture(id)) block.releasePointerCapture(id);
  if (!started) return;

  hovered = null;
  ignoreDragClick = true;
  if (resize) {
    if (!commit) {
      restoreResize(widget, resize);
    } else {
      if (widget.style.cssText !== resize.style) {
        const space = blockSpace(block);
        const rect = space.rect(widget);
        if (widget.style.getPropertyValue('--resize-height') === 'auto') {
          widget.style.setProperty('--resize-height', `${rect.height}px`);
        }
        if (hasFeature('units')) saveUnitPosition(widget, rect, space);
      }
      if (resize.text && parseFloat(getComputedStyle(resize.text.content).fontSize) !== resize.text.metrics['font-size']) {
        scaledText.add(widget);
      }
    }
    delete editor.dataset.resizing;
    highlightSnappedGuides();
    renderSelection();
    if (commit) recordChange(before);
    return;
  }
  if (guide) {
    finishGuide(guide, guidePosition, commit);
    if (commit) recordChange(before);
    return;
  }

  preview.remove();
  widget.classList.remove('drag-origin');
  editor.classList.remove('is-dragging');
  grid.hidden = true;
  for (const line of guides) line.button.removeAttribute('data-snapped');

  if (commit) {
    const { x, y } = result.rect;
    if (Math.abs(x - origin.x) >= .01 || Math.abs(y - origin.y) >= .01) {
      if (hasFeature('units')) {
        saveUnitPosition(widget, result.rect, blockSpace(block));
      } else if (hasFeature('scale')) {
        widget.style.setProperty('--resize-x', `${x}px`);
        widget.style.setProperty('--resize-y', `${y}px`);
        widget.setAttribute('data-scale-position', '');
      } else {
        widget.style.left = `${x}px`;
        widget.style.top = `${y}px`;
      }
    }
    select(widget.dataset.object);
    recordChange(before);
  }
  renderSelection();
}

document.addEventListener('pointerup', (event) => {
  if (gesture?.id !== event.pointerId) return;
  if (!gesture.started) {
    finishDrag();
    return;
  }
  const space = blockSpace(block);
  const point = space.point(event.clientX, event.clientY);
  if (gesture.resize) {
    moveResize(space, point);
    finishDrag(true);
    return;
  }
  if (gesture.guide) {
    moveGuide(space, point);
    finishDrag(true);
    return;
  }
  const inside = space.contains(point);
  if (inside) moveDrag(space, point);
  finishDrag(inside);
});

document.addEventListener('pointercancel', (event) => {
  if (gesture?.id === event.pointerId) finishDrag();
});

block.addEventListener('lostpointercapture', (event) => {
  if (event.target === block && gesture?.id === event.pointerId && (gesture.resize || event.buttons === 0)) finishDrag();
});

window.addEventListener('blur', () => finishDrag());

const viewport = document.querySelector('.demo-viewport');
const stage = document.querySelector('.demo-stage');

function fitStage() {
  const scale = Math.min(1, viewport.clientWidth / stage.offsetWidth);
  const height = Math.max(900 * scale, window.innerHeight);
  viewport.style.height = `${height}px`;
  stage.style.height = `${height / scale}px`;
  stage.style.transform = `scale(${scale})`;
}

window.addEventListener('resize', fitStage);
fitStage();

const recording = document.querySelector('.recording');
const video = recording.querySelector('video');
const missingRecording = recording.querySelector('.recording-notes');
const currentOption = document.querySelector('[name="demo-mode"][value="current"]');
const proposedOption = document.querySelector('[name="demo-mode"][value="proposed"]');
let comparisonMode = document.querySelector('[name="demo-mode"]:checked').value;
const CURRENT_RECORDING = null;
const currentNotes = {
  magnets: 'Магнитных точек нет, при наслоении виджетов создаётся стек',
  guides: 'Функционал не реализован',
  arrows: 'Перемещение по виджетам на панели слоёв',
  units: 'Задать единицы по-умолчанию на этапе Блока нельзя',
  scale: 'Увеличивается контейнер текста',
  copy: 'Первый виджет вставляется корректно, следующие ошибочно располагаются в левом верхнем углу блока',
};

video.addEventListener('loadedmetadata', () => {
  video.hidden = false;
  missingRecording.hidden = true;
});
video.addEventListener('error', () => {
  video.hidden = true;
  missingRecording.hidden = false;
});
if (CURRENT_RECORDING) video.src = CURRENT_RECORDING;

function showCurrentNotes(activeTab) {
  const note = document.createElement('p');
  note.textContent = currentNotes[activeTab];
  missingRecording.replaceChildren(note);
}

function updateDemoMode() {
  const activeTab = document.querySelector('[name="demo-scenario"]:checked').value;
  const summary = activeTab === 'summary';
  const current = !summary && comparisonMode === 'current';
  currentOption.disabled = summary;
  currentOption.labels[0].hidden = summary;
  currentOption.checked = current;
  proposedOption.checked = !current;
  const nextScenario = current ? null : activeTab;
  finishDrag();
  setBlockSettingsOpen(false);
  const switching = scenario !== nextScenario;
  if (switching && scenario) scenes.get(scenario).saved = captureScene();
  scenario = nextScenario;
  if (!hasFeature('scale')) resizeHitArea.remove();
  setLayersOpen(false);
  if (hasFeature('copy')) {
    layersTrigger.setAttribute('aria-label', 'Слои');
    layersTrigger.removeAttribute('aria-disabled');
    layersTrigger.removeAttribute('tabindex');
    layersTrigger.setAttribute('aria-controls', layersPanel.id);
  } else {
    layersTrigger.setAttribute('aria-label', 'Структура');
    layersTrigger.setAttribute('aria-disabled', 'true');
    layersTrigger.tabIndex = -1;
    layersTrigger.removeAttribute('aria-expanded');
    layersTrigger.removeAttribute('aria-controls');
  }
  guidesEnabled = hasFeature('guides');
  if (guidesEnabled) block.append(guideLayer);
  else guideLayer.remove();
  if (!current && !video.hidden) video.pause();
  editor.hidden = current;
  recording.hidden = !current;
  editor.dataset.scenario = scenario ?? '';
  editor.toggleAttribute('data-resize-enabled', hasFeature('scale'));
  if (current) {
    showCurrentNotes(activeTab);
  } else {
    if (switching) {
      if (!scenes.has(scenario)) scenes.set(scenario, { saved: initialScene, undo: [], redo: [], collapsedLayers: new Set() });
      const saved = scenes.get(scenario).saved;
      const preferred = hasFeature('copy') && saved !== initialScene ? saved.selected : selected;
      restoreScene(saved, preferred);
    } else {
      renderSelection();
    }
  }
  syncHistoryButtons();
}

syncWidgetLayers();
const initialScene = captureScene();
document.querySelector('.system-panel').addEventListener('change', (event) => {
  if (event.target.name === 'demo-mode' && !currentOption.disabled) comparisonMode = event.target.value;
  updateDemoMode();
});
new ResizeObserver(() => {
  if (!scenario || gesture) return;
  if (!settingsPanel.hidden) settingsPanel.querySelector('[data-block-height]').textContent = block.clientHeight;
  if (selected) renderSelection();
}).observe(block);
updateDemoMode();
