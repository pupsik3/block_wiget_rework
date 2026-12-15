import { blockSpace, snapGuidePosition, snapPosition, snapResizeSize } from './magnets.js?v=scale-variants-1';
import { anchoredResize, appliedAngle, bearingDelta, pointerBearing, rectCenter, resizeFraction, rotationBounds, turnVector } from './rotation.js?v=rotation-1';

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
  ['Сброс', 'e629', 'reset'],
  ['Шаблоны', 'ebba'],
  ['Предпросмотр', 'eab9'],
];

document.querySelector('#header-tools').innerHTML = `
  <div class="header-commands">
    ${headerCommands.map(([label, code, action]) => {
      if (!action) return visualControl(label, glyph(code), 'head-command');
      const command = action === 'reset' ? 'data-reset-scene' : `data-history="${action}"`;
      return control(label, glyph(code), 'head-command', `${command} disabled`);
    }).join('')}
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
  ['Слои', 'ebf9'], ['Стиль', 'ebbb'], ['Шрифт', 'eac9'], ['Настройки', 'eaa9'],
];

document.querySelector('#sidebar-tools').innerHTML = `
  <div class="sidebar-items">${sidebarCommands.map(([label, code]) => {
    if (label !== 'Слои') return visualControl(label, glyph(code), 'sidebar-item');
    const item = control(label, glyph(code), 'sidebar-item', 'data-layers-trigger aria-expanded="false" aria-controls="layers-panel"');
    return `<div class="layers-anchor">${item}
      <section id="layers-panel" class="layers-panel" aria-labelledby="layers-title" hidden>
        <h2 id="layers-title">Слои</h2><ul class="layers-tree"></ul>
      </section></div>`;
  }).join('')}</div>
  ${visualControl('Три точки', glyph('e9d9'), 'sidebar-more')}`;

const scene = document.querySelector('.section');
const editor = document.querySelector('.editor');
const canvasPage = editor.querySelector('.page');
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
const resetButton = editor.querySelector('[data-reset-scene]');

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
const remove = control('Удалить', glyph('eb72'), 'toolbar-icon delete', 'data-delete-widget disabled');
const more = visualControl('Три точки', glyph('eab4'), 'toolbar-icon');
const clickAction = visualControl('По клику', glyph('eb7e'), 'toolbar-icon');
const position = visualControl('Положение', glyph('e63e'), 'toolbar-icon');

const toolbarIcon = (label, code) => visualControl(label, glyph(code), 'toolbar-icon');
const toolbarAsset = (label, file) => visualControl(label, artwork(file), 'toolbar-icon');
const swatch = (className) => visualControl('Выбрать цвет', `<span class="swatch ${className}"></span>`, 'toolbar-icon');

function textFontSize(widget) {
  return parseFloat(getComputedStyle(widget.querySelector('h1, ul')).fontSize);
}

const textPresets = {
  heading: { label: 'Заголовок 1', size: textFontSize(objects.get('heading')) },
  text: { label: 'Основной текст', size: textFontSize(objects.get('text')) },
};

const styleChanges = document.createElement('section');
styleChanges.id = 'text-style-changes';
styleChanges.className = 'text-style-changes';
styleChanges.setAttribute('role', 'dialog');
styleChanges.setAttribute('aria-labelledby', 'text-style-changes-title');
styleChanges.hidden = true;
styleChanges.innerHTML = `
  <span class="text-style-changes-nose">${artwork('62f4f29371b3ac36.svg')}${artwork('26f9dfe6f8c94184.svg')}</span>
  <p id="text-style-changes-title">Изменены:</p>
  <p class="text-style-changes-size">Размер текста - <span data-text-style-size></span></p>
  <div class="text-style-changes-actions">
    ${[
      ['Обновить текущий стиль', 'e62c'],
      ['Сохранить как новый', 'e628'],
      ['Сбросить изменения', 'e629'],
    ].map(([label, icon]) => visualControl(label, `${glyph(icon, 'small')}${label}`, 'style-change-action')).join('')}
  </div>
  ${control('Закрыть изменения текстового стиля', '', 'text-style-changes-close')}`;
editor.append(styleChanges);
const styleChangesSize = styleChanges.querySelector('[data-text-style-size]');
let informerCloseTimer;

function textTools({ label }) {
  const style = visualControl(label, `<span data-text-style>${label}</span>${glyph('e9aa', 'small')}`, 'toolbar-style');
  const informer = control('Изменения текстового стиля', artwork('d4ac06b8b1de06e7.svg'), 'text-style-informer',
    'data-text-style-informer aria-controls="text-style-changes" aria-expanded="false" hidden');
  return [
    back, `<div class="toolbar-style-anchor">${style}${informer}</div>`,
    toolbarIcon('Редактировать', 'eac9'), clickAction, swatch('ink'),
    toolbarAsset('Выравнивание', '090a264f52d3451c.svg'), settings, position, remove, more,
  ];
}

const toolbars = {
  section: [toolbarIcon('Фон', 'e664'), toolbarIcon('Закрепить секцию', 'e97c'),
    toolbarIcon('На всех страницах', 'ea39'), settings, remove, more],
  block: [back, control('Настройки', glyph('e75d'), 'toolbar-icon', 'data-block-settings aria-controls="block-settings" aria-expanded="false"'), remove, more],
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
const resizeSurface = document.createElement('div');
resizeSurface.className = 'resize-surface';
resizeSurface.append(resizeHitArea);

const rotationControl = document.createElement('button');
rotationControl.type = 'button';
rotationControl.className = 'rotation-control';
rotationControl.tabIndex = -1;
rotationControl.setAttribute('aria-label', 'Повернуть виджет');
rotationControl.innerHTML = glyph('e609', 'tiny');
rotationControl.hidden = true;
block.append(rotationControl);

const angleBadge = document.createElement('span');
angleBadge.className = 'angle-badge';
angleBadge.hidden = true;
editor.append(angleBadge);

const angles = new WeakMap();

function widgetAngle(widget) {
  return angles.get(widget) ?? 0;
}

function setWidgetAngle(widget, angle) {
  angles.set(widget, angle);
  widget.style.rotate = angle ? `${angle}deg` : '';
}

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
block.append(guideLayer);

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
let alignmentUnit = 'px';
const unitsPositions = new Map();
let nextWidgetId = 1;
let copiedWidget;
const sceneHistory = { undo: [], redo: [] };
const collapsedLayers = new Set();

function usesPercentageAlignment() {
  return alignmentUnit === '%';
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
      <span id="alignment-units-label">Отступы в блоке</span>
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
  toolbar.querySelector('[data-block-settings]')?.setAttribute('aria-expanded', String(!settingsPanel.hidden));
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
    angle: widgetAngle(widget),
  }));
  const unitPositions = [...unitsPositions].map(([widget, offset]) => [widget, { ...offset }]);
  const savedGuides = guides.map(guide => ({ guide, position: guide.position }));
  const key = JSON.stringify([
    entries.map(({ widget, ...state }) => [widget.dataset.object, state]),
    savedGuides.map(({ guide, position }) => [guide.axis, position]),
    alignmentUnit,
    unitPositions.map(([, offset]) => offset),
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
  for (const { widget, style, resized, angle } of saved.entries) {
    objects.set(widget.dataset.object, widget);
    widget.style.cssText = style;
    setWidgetAngle(widget, angle);
    widget.toggleAttribute('data-resized', resized);
  }
  syncWidgetLayers();

  alignmentUnit = saved.alignmentUnit;
  unitsPositions.clear();
  for (const [widget, offset] of saved.unitPositions) {
    unitsPositions.set(widget, { ...offset });
    applyUnitPosition(widget);
  }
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

function syncHistoryButtons(currentKey) {
  undoButton.disabled = !sceneHistory.undo.length;
  redoButton.disabled = !sceneHistory.redo.length;
  resetButton.disabled = undoButton.disabled || (currentKey ?? captureScene().key) === initialScene.key;
}

function recordChange(before) {
  const after = captureScene();
  if (before.key === after.key) return;
  sceneHistory.undo.push({ before, after });
  sceneHistory.redo.length = 0;
  syncHistoryButtons(after.key);
}

function runHistory(action) {
  if (!sceneHistory[action].length) return;
  finishDrag();
  const undoing = action === 'undo';
  const change = sceneHistory[action].pop();
  sceneHistory[undoing ? 'redo' : 'undo'].push(change);
  const saved = undoing ? change.before : change.after;
  const previous = undoing ? change.after : change.before;
  const restoringWidget = saved.entries.length > previous.entries.length;
  restoreScene(saved, restoringWidget ? saved.selected : selected);
  if (parentOf(selected) === 'block') {
    renderSelection(exactWidgetGuides(objects.get(selected), blockSpace(block)));
  }
  syncHistoryButtons();
}

function resetScene() {
  if (resetButton.disabled) return;
  finishDrag();
  sceneHistory.undo.length = 0;
  sceneHistory.redo.length = 0;
  collapsedLayers.clear();
  copiedWidget = null;
  restoreScene(initialScene);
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
  if (layersPanel.hidden) return;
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
  layersPanel.hidden = !open;
  layersTrigger.toggleAttribute('data-active', open);
  layersTrigger.setAttribute('aria-expanded', String(open));
  if (open) renderLayers();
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
  copiedWidget = { source, template, offset: { ...unitsPositions.get(source) }, unit: alignmentUnit, angle: widgetAngle(source) };
  return true;
}

function pasteWidget() {
  if (!copiedWidget || !widgets.includes(copiedWidget.source)) return false;
  const before = captureScene();
  const widget = copiedWidget.template.cloneNode(true);
  const id = `widget-${nextWidgetId++}`;
  widget.dataset.object = id;
  widget.setAttribute('data-widget-copy', '');
  const layer = copiedWidget.angle ? widgets.indexOf(copiedWidget.source) : 0;
  widgets.splice(layer, 0, widget);
  objects.set(id, widget);
  syncWidgetLayers();
  setWidgetAngle(widget, copiedWidget.angle);
  const space = blockSpace(block);
  const offset = { ...copiedWidget.offset };
  convertUnitOffset(offset, space, copiedWidget.unit, alignmentUnit);
  unitsPositions.set(widget, offset);
  applyUnitPosition(widget);
  select(id);
  recordChange(before);
  return true;
}

function canDeleteWidget(widget) {
  return Boolean(widget?.hasAttribute('data-widget-copy'));
}

function deleteSelectedWidget() {
  const widget = objects.get(selected);
  if (!canDeleteWidget(widget)) return;
  const before = captureScene();
  widget.querySelector(':scope > .widget-target').setAttribute('aria-pressed', 'false');
  widgets.splice(widgets.indexOf(widget), 1);
  objects.delete(widget.dataset.object);
  unitsPositions.delete(widget);
  widget.remove();
  syncWidgetLayers();
  select('block');
  recordChange(before);
}

function paintWidgetOutlines(outlines) {
  const frame = ({ x, y, width, height }, outline, angle = 0) =>
    `<span class="scene-object" data-outline="${outline}" style="left:${x}px;top:${y}px;width:${width}px;height:${height}px;rotate:${angle}deg"></span>`;
  widgetOutlines.innerHTML = outlines.map(({ rect, outline, angle }) =>
    (angle && outline !== 'hover' ? frame(rotationBounds(rect, angle), 'ancestor') : '') + frame(rect, outline, angle)).join('');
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
    rect: space.rect(widget), outline: edge[widget.dataset.object], angle: widgetAngle(widget),
  })));
}

function resizeBounds(space) {
  const page = canvasPage.getBoundingClientRect();
  const topLeft = space.point(page.left, page.top);
  // The canvas also includes the empty workspace below the page.
  const bottomRight = space.point(page.right, editor.getBoundingClientRect().bottom);
  return { left: topLeft.x, top: topLeft.y, right: bottomRight.x, bottom: bottomRight.y };
}

function closeStyleChanges() {
  clearTimeout(informerCloseTimer);
  styleChanges.hidden = true;
  toolbar.querySelector('[data-text-style-informer]')?.setAttribute('aria-expanded', 'false');
}

function placeStyleChanges(marker) {
  const surface = editor.getBoundingClientRect();
  const canvas = canvasPage.getBoundingClientRect();
  const anchor = marker.getBoundingClientRect();
  const scale = surface.width / editor.clientWidth;
  const gap = parseFloat(getComputedStyle(styleChanges).getPropertyValue('--informer-gap'));
  const height = styleChanges.offsetHeight;
  const above = (anchor.top - canvas.top) / scale - gap;
  const below = (surface.bottom - anchor.bottom) / scale - gap;
  const opensAbove = above >= height || (below < height && above > below);
  styleChanges.toggleAttribute('data-above', opensAbove);
  const center = (anchor.left + anchor.width / 2 - surface.left) / scale;
  const leftLimit = (canvas.left - surface.left) / scale;
  const rightLimit = (canvas.right - surface.left) / scale - styleChanges.offsetWidth;
  const left = Math.max(leftLimit, Math.min(center - 20, rightLimit));
  const top = opensAbove ? (anchor.top - surface.top) / scale - gap - height : (anchor.bottom - surface.top) / scale + gap;
  styleChanges.style.left = `${left}px`;
  styleChanges.style.top = `${top}px`;
  styleChanges.style.setProperty('--informer-anchor', `${center - left}px`);
}

function openStyleChanges(marker) {
  clearTimeout(informerCloseTimer);
  if (marker.hidden || toolbar.hidden || gesture) return;
  styleChanges.hidden = false;
  marker.setAttribute('aria-expanded', 'true');
  placeStyleChanges(marker);
}

function syncStyleInformer(widget) {
  const marker = toolbar.querySelector('[data-text-style-informer]');
  if (!marker) return;
  const size = textFontSize(widget);
  marker.hidden = size === textPresets[widget.dataset.widgetType].size;
  if (marker.hidden) closeStyleChanges();
  else {
    styleChangesSize.textContent = String(size);
    if (!styleChanges.hidden) placeStyleChanges(marker);
  }
}

function scheduleStyleChangesClose(nextTarget) {
  if (nextTarget && (styleChanges.contains(nextTarget) || nextTarget.closest?.('[data-text-style-informer]'))) return;
  clearTimeout(informerCloseTimer);
  informerCloseTimer = setTimeout(closeStyleChanges, 110);
}

toolbar.addEventListener('pointerover', (event) => {
  const marker = event.target.closest('[data-text-style-informer]');
  if (marker && !marker.contains(event.relatedTarget)) openStyleChanges(marker);
});
toolbar.addEventListener('pointerout', (event) => {
  const marker = event.target.closest('[data-text-style-informer]');
  if (marker && !marker.contains(event.relatedTarget)) scheduleStyleChangesClose(event.relatedTarget);
});
toolbar.addEventListener('click', (event) => {
  const marker = event.target.closest('[data-text-style-informer]');
  if (marker) openStyleChanges(marker);
});
styleChanges.addEventListener('pointerenter', () => clearTimeout(informerCloseTimer));
styleChanges.addEventListener('pointerleave', (event) => scheduleStyleChangesClose(event.relatedTarget));
styleChanges.querySelector('.text-style-changes-close').addEventListener('click', closeStyleChanges);

function placeRotationControl(rect, angle) {
  const center = rectCenter(rect);
  const corner = turnVector(-rect.width / 2 - 18, rect.height / 2 + 2, angle);
  Object.assign(rotationControl.style, {
    left: `${center.x + corner.x}px`, top: `${center.y + corner.y}px`, rotate: `${angle}deg`,
  });
}

function resizeCursor(direction, angle) {
  const [x, y] = resizeDirections[direction];
  const bearing = Math.atan2(y, x) * 180 / Math.PI + angle;
  const index = ((Math.round(bearing / 45) % 4) + 4) % 4;
  return ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'][index];
}

function renderSelection(magneticLines = '') {
  const dragging = Boolean(gesture?.started);
  const widget = parentOf(selected) === 'block' ? objects.get(selected) : null;
  if (dragging || !widget) closeStyleChanges();
  toolbar.hidden = !selected || dragging;
  if (!toolbar.hidden) {
    const surface = editor.getBoundingClientRect();
    const target = objects.get(selected).getBoundingClientRect();
    const scale = surface.width / editor.clientWidth;
    const toolbarGap = 6;
    const spaceAbove = (target.top - canvasPage.getBoundingClientRect().top) / scale;
    const below = spaceAbove < toolbar.offsetHeight + toolbarGap;
    toolbar.toggleAttribute('data-below-edge', below);
    toolbar.style.left = `${(target.left - surface.left) / scale}px`;
    toolbar.style.top = `${(target.top - surface.top) / scale + (below ? toolbarGap : -toolbarGap)}px`;
  }
  if (!widget || dragging) {
    resizeSurface.remove();
    resizeHitArea.remove();
  }
  rotationControl.hidden = !widget || (dragging && !gesture.rotation);
  for (const handle of guideHandles) handle.hidden = selected !== 'block' || dragging;
  if (dragging) {
    marks.replaceChildren();
  } else if (widget) {
    const space = blockSpace(block);
    const rect = space.rect(widget);
    const angle = widgetAngle(widget);
    const bounds = resizeBounds(space);
    Object.assign(resizeSurface.style, { left: `${bounds.left}px`, top: `${bounds.top}px`, width: `${bounds.right - bounds.left}px`, height: `${bounds.bottom - bounds.top}px` });
    const hitRect = { ...rect, x: rect.x - bounds.left, y: rect.y - bounds.top };
    for (const [key, value] of Object.entries(hitRect)) resizeHitArea.style.setProperty(`--resize-hit-${key}`, `${value}px`);
    resizeHitArea.style.rotate = `${angle}deg`;
    for (const handle of resizeHitArea.children) handle.style.cursor = angle ? resizeCursor(handle.dataset.resizeHandle, angle) : '';
    if (!resizeHitArea.isConnected) {
      resizeSurface.append(resizeHitArea);
      block.append(resizeSurface);
    }
    placeRotationControl(rect, angle);
    marks.innerHTML = spacingLines(widget, rotationBounds(rect, angle), space) + magneticLines;
    syncStyleInformer(widget);
  } else {
    marks.innerHTML = selected === 'block' ? blockIndicators : '';
  }
  syncBlockSettingsTrigger();
  const deleteButton = toolbar.querySelector('[data-delete-widget]');
  if (deleteButton) deleteButton.disabled = !canDeleteWidget(widget);
  updateOutlines();
}

function select(next) {
  if (selected === next) return;
  if (gesture?.rotation) finishDrag();
  closeStyleChanges();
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
    for (let ancestor = parentOf(next); ancestor; ancestor = parentOf(ancestor)) collapsedLayers.delete(ancestor);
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

editor.addEventListener('pointerdown', (event) => {
  ignoreDragClick = false;
  if (!styleChanges.contains(event.target) && !event.target.closest('[data-text-style-informer]')) closeStyleChanges();
});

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
  if (event.target.closest('[data-reset-scene]')) {
    resetScene();
    return;
  }
  if (event.target.closest('[data-delete-widget]')) {
    deleteSelectedWidget();
    return;
  }
  if (layersAnchor.contains(event.target)) {
    const toggle = event.target.closest('[data-layer-toggle]')?.dataset.layerToggle;
    const row = event.target.closest('[data-layer-id]')?.dataset.layerId;
    if (toggle) toggleLayer(toggle);
    else if (row && !event.target.closest('.layer-actions')) select(row);
    return;
  }

  if (selected === 'block' && event.target.closest('[data-block-settings]')) {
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

function showRotationAngle(rotation, angle) {
  const surface = editor.getBoundingClientRect();
  const scale = surface.width / editor.clientWidth;
  angleBadge.textContent = `${angle}°`;
  angleBadge.style.left = `${(rotation.clientX - surface.left) / scale + 11}px`;
  angleBadge.style.top = `${(rotation.clientY - surface.top) / scale + 11}px`;
  angleBadge.hidden = false;
}

function paintRotation(space) {
  const { widget, rotation } = gesture;
  const angle = appliedAngle(rotation.raw, rotation.shift);
  if (angle !== widgetAngle(widget)) {
    gesture.started = true;
    setWidgetAngle(widget, angle);
    const rect = space.rect(widget);
    renderSelection();
    placeRotationControl(rect, angle);
    paintWidgetOutlines([{ rect, outline: 'selected', angle }]);
    marks.innerHTML = spacingLines(widget, rotationBounds(rect, angle), space);
  }
  showRotationAngle(rotation, angle);
}

function trackRotation(space, point, event) {
  const { rotation } = gesture;
  const bearing = pointerBearing(rotation.center, point);
  if (bearing !== null) {
    if (rotation.bearing !== null) {
      const step = bearingDelta(rotation.bearing, bearing);
      rotation.raw += step;
      rotation.moved ||= Math.abs(step) > 1e-8;
    }
    rotation.bearing = bearing;
  }
  const shiftChanged = rotation.shift !== event.shiftKey;
  rotation.clientX = event.clientX;
  rotation.clientY = event.clientY;
  rotation.shift = event.shiftKey;
  if (rotation.moved || shiftChanged) paintRotation(space);
  else showRotationAngle(rotation, widgetAngle(gesture.widget));
}

function resizeStart(widget, direction, space, point) {
  const content = widget.querySelector('h1, ul');
  const frame = getComputedStyle(widget.querySelector('.slide-button') ?? widget);
  const number = value => parseFloat(value) || 0;
  let text;
  if (content) {
    const font = getComputedStyle(content);
    text = {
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
    angle: widgetAngle(widget),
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
  if (rotationControl.contains(event.target) && parentOf(selected) === 'block') {
    event.preventDefault();
    const widget = objects.get(selected);
    const angle = widgetAngle(widget);
    const center = rectCenter(space.rect(widget));
    const rotation = { ...pointer, center, angle, raw: angle, bearing: pointerBearing(center, point), shift: event.shiftKey };
    gesture = { ...pointer, widget, rotation, before: captureScene() };
    block.setPointerCapture(event.pointerId);
    editor.setAttribute('data-rotating', '');
    showRotationAngle(rotation, angle);
    return;
  }
  const direction = event.target.closest('[data-resize-handle]')?.dataset.resizeHandle;
  if (direction) {
    event.preventDefault();
    const widget = objects.get(selected);
    gesture = { ...pointer, widget, resize: resizeStart(widget, direction, space, point) };
    return;
  }
  const handle = event.target.closest('[data-guide-handle]');
  const line = event.target.closest('[data-guide]');
  const existing = line && guides.find(guide => guide.button === line);
  if (handle || existing) {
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
  const footprint = rotationBounds(origin, widgetAngle(widget));
  gesture = {
    ...pointer, widget, origin, footprint,
    grab: { x: point.x - footprint.x, y: point.y - footprint.y },
  };
});

function startDrag() {
  const { resize, guide, widget, origin } = gesture;
  gesture.before = captureScene();
  gesture.started = true;
  if (!settingsPanel.hidden) setBlockSettingsOpen(false);
  if (resize) {
    editor.dataset.resizing = resize.direction;
    if (resize.angle) editor.style.setProperty('--resize-cursor', resizeCursor(resize.direction, resize.angle));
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
    const targetBaseline = !vertical && target.baselines.some(offset => Math.abs(target.y + offset - match.coordinate) < .001);
    if (match.movingBaseline || targetBaseline) return [[Math.min(targetStart, movingStart), Math.max(targetEnd, movingEnd)]];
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
  const angle = widgetAngle(element);
  return { ...rotationBounds(space.rect(element), angle), isBlock: false, baselines: angle ? [] : space.baselines(element) };
}

function guideTargetsInPixels(space) {
  return guides.map(guide => ({ ...guide, position: guidePositionInPixels(guide, space) }));
}

function highlightSnappedGuides(...matches) {
  const aligned = new Set(matches.flatMap(match => match?.targets.map(target => target.guide?.button) ?? []));
  for (const guide of guides) guide.button.toggleAttribute('data-snapped', aligned.has(guide.button));
}

function exactSpatialMatches(rect, targets, space, guides = [], distance = 0) {
  const grab = {
    x: Math.min(Math.max(0, -rect.x), space.width - rect.x),
    y: Math.min(Math.max(0, -rect.y), space.height - rect.y),
  };
  return snapPosition(rect, rect, targets, space, grab, { distance, guides });
}

function exactWidgetGuides(widget, space, rect = describeWidget(widget, space)) {
  const targets = widgets.filter(other => other !== widget).map(other => describeWidget(other, space));
  const exact = exactSpatialMatches(rect, targets, space);
  return magnetGuide('x', exact.x, rect) + magnetGuide('y', exact.y, rect);
}

const arrowMoves = { ArrowLeft: ['x', -1], ArrowRight: ['x', 1], ArrowUp: ['y', -1], ArrowDown: ['y', 1] };
const shortcutKeys = { KeyC: 'c', KeyV: 'v', KeyZ: 'z' };

document.addEventListener('keydown', (event) => {
  if (gesture?.rotation) {
    if (event.key === 'Shift' && !gesture.rotation.shift) {
      gesture.rotation.shift = true;
      paintRotation(blockSpace(block));
    }
    return;
  }
  if (event.defaultPrevented || event.isComposing || event.shiftKey || event.altKey) return;
  if (event.ctrlKey || event.metaKey) {
    const target = event.target;
    if (target !== document.body && !editor.contains(target)) return;
    if (target.isContentEditable || target.closest?.('input:not([type="radio"]):not([type="checkbox"]), textarea, select, [role="textbox"]')) return;
    const character = event.key.toLowerCase();
    const key = ['c', 'v', 'z'].includes(character) ? character : shortcutKeys[event.code];
    if (key === 'z') {
      event.preventDefault();
      runHistory('undo');
    } else if (!gesture) {
      if ((key === 'c' && copySelectedWidget()) || (key === 'v' && pasteWidget())) event.preventDefault();
    }
    return;
  }
  if (gesture || parentOf(selected) !== 'block' || !Object.hasOwn(arrowMoves, event.key)) return;
  const widget = objects.get(selected);
  if (event.target !== document.body && event.target !== widget.querySelector(':scope > .widget-target')) return;

  event.preventDefault();
  const space = blockSpace(block);
  const moving = describeWidget(widget, space);
  const modelRect = space.rect(widget);
  const [axis, direction] = arrowMoves[event.key];
  const size = axis === 'x' ? 'width' : 'height';
  const max = Math.max(0, space[size] - moving[size]);
  const value = Math.max(Math.min(0, moving[axis]), Math.min(moving[axis] + direction, Math.max(max, moving[axis])));
  if (value === moving[axis]) return;
  const before = captureScene();
  const rect = { ...moving, [axis]: value };
  saveUnitPosition(widget, { ...modelRect, [axis]: modelRect[axis] + value - moving[axis] }, space, axis);
  renderSelection(exactWidgetGuides(widget, space, rect));
  recordChange(before);
});

document.addEventListener('keyup', (event) => {
  if (event.key !== 'Shift' || !gesture?.rotation || event.shiftKey) return;
  gesture.rotation.shift = false;
  paintRotation(blockSpace(block));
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
  const { widget, preview, grab, origin, footprint } = gesture;
  const targets = widgets.filter(other => other !== widget).map(other => describeWidget(other, space));
  const result = snapPosition({ x: point.x - grab.x, y: point.y - grab.y }, describeWidget(widget, space), targets, space, grab, {
    guides: guideTargetsInPixels(space),
  });
  const { rect } = result;
  const delta = { x: rect.x - footprint.x, y: rect.y - footprint.y };
  const previewRect = { ...origin, x: origin.x + delta.x, y: origin.y + delta.y };
  highlightSnappedGuides(result.x, result.y);

  // The committed widget stays in place until pointerup.
  preview.style.translate = `${delta.x}px ${delta.y}px`;
  paintWidgetOutlines([{ rect: previewRect, outline: 'selected', angle: widgetAngle(widget) }]);
  marks.innerHTML = spacingLines(widget, rect, space, { showLabels: true, percentages: usesPercentageAlignment() })
    + magnetGuide('x', result.x, rect) + magnetGuide('y', result.y, rect);
  hideLabelsThatDoNotFit();
  gesture.result = previewRect;
}

function restoreResize(widget, resize) {
  widget.style.cssText = resize.style;
  widget.toggleAttribute('data-resized', resize.resized);
}

function resizeAnchor(start, size, direction, min, max) {
  const fraction = (1 - direction) / 2;
  const position = start + size * fraction;
  const before = position - Math.min(min, start);
  const after = Math.max(max, start + size) - position;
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

function applyResizeFrame(widget, rect, text, fontSize, height, bottomLimit) {
  const properties = {
    width: `${rect.width}px`, height,
    'max-height': bottomLimit === undefined ? 'none' : `${bottomLimit - rect.y}px`,
  };
  for (const [key, value] of Object.entries(text?.metrics ?? {})) {
    properties[key] = `${value * (fontSize / text.metrics['font-size'])}px`;
  }
  if (text) properties['font-size'] = `${fontSize}px`;
  for (const [key, value] of Object.entries(properties)) widget.style.setProperty(`--resize-${key}`, value);
  widget.setAttribute('data-resized', '');
  widget.style.left = `${rect.x}px`;
  widget.style.top = `${rect.y}px`;
}

function snapRotatedFrame(rect, resize, axes, targets, space, guideTargets, bounds, minSize) {
  const { origin, angle } = resize;
  const widthDelta = rect.width - origin.width;
  const heightDelta = rect.height - origin.height;
  const travel = Math.max(Math.abs(widthDelta), Math.abs(heightDelta));
  if (travel < .01) return rect;
  const step = { width: widthDelta / travel, height: heightDelta / travel };
  const footprint = rotationBounds(rect, angle);
  const initial = rotationBounds(origin, angle);
  const frameAt = (offset) => anchoredResize(origin, rect.width + step.width * offset, rect.height + step.height * offset, ...axes, angle);
  const probe = rotationBounds(frameAt(1), angle);
  let best;
  for (const [axis, extent] of [['x', 'width'], ['y', 'height']]) {
    for (const portion of [0, .5, 1]) {
      const coordinate = footprint[axis] + footprint[extent] * portion;
      const speed = probe[axis] + probe[extent] * portion - coordinate;
      if (Math.abs(speed) < .001) continue;
      const limits = { fixed: 0, direction: 1, min: -Infinity, max: Infinity };
      const snap = snapResizeSize(axis, coordinate, limits, targets, space, guideTargets);
      if (!snap.match || (best && snap.distance >= best.distance)) continue;
      const candidate = frameAt((snap.size - coordinate) / speed);
      if (candidate.width < minSize.width || candidate.height < minSize.height) continue;
      if (resizeFraction(initial, rotationBounds(candidate, angle), bounds) < 1 - 1e-8) continue;
      best = { rect: candidate, distance: snap.distance };
    }
  }
  return best?.rect ?? rect;
}

function moveRotatedResize(space, cursor, event) {
  const { widget, resize } = gesture;
  const { angle, direction, origin, point, text, minWidth, minHeight } = resize;
  const axes = resizeDirections[direction];
  const [horizontal, vertical] = axes;
  const move = turnVector(cursor.x - point.x, cursor.y - point.y, -angle);
  const dx = move.x * horizontal;
  const dy = move.y * vertical;
  const scalingText = text && horizontal && vertical && (event.ctrlKey || event.metaKey);
  const proportional = widget.dataset.widgetType === 'image' || scalingText;
  const initialFont = text?.metrics['font-size'];
  const minFactor = scalingText ? 1 / initialFont : 0;
  const minSize = proportional
    ? { width: Math.max(.02, origin.width * minFactor), height: Math.max(.02, origin.height * minFactor) }
    : { width: Math.max(.02, minWidth), height: Math.max(.02, minHeight) };
  let width = horizontal ? Math.max(minSize.width, origin.width + dx) : origin.width;
  let height = vertical ? Math.max(minSize.height, origin.height + dy) : origin.height;
  if (proportional) {
    const growth = (dx * origin.width + dy * origin.height) / ((horizontal * origin.width) ** 2 + (vertical * origin.height) ** 2);
    const factor = Math.max(1 + growth, minSize.width / origin.width, minSize.height / origin.height);
    width = origin.width * factor;
    height = origin.height * factor;
  }
  const bounds = resizeBounds(space);
  const initialFootprint = rotationBounds(origin, angle);
  const frame = (w, h) => anchoredResize(origin, w, h, ...axes, angle);
  const constrain = (w, h) => {
    const fraction = resizeFraction(initialFootprint, rotationBounds(frame(w, h), angle), bounds);
    return frame(origin.width + (w - origin.width) * fraction, origin.height + (h - origin.height) * fraction);
  };
  const autoHeight = text && horizontal && !vertical && Math.abs(width - origin.width) >= .01;
  const measureHeight = (rect) => {
    applyResizeFrame(widget, rect, text, initialFont, 'auto');
    return space.rect(widget).height;
  };
  if (autoHeight) height = measureHeight(frame(width, height));
  const targets = widgets.filter(other => other !== widget).map(other => describeWidget(other, space));
  const guideTargets = guideTargetsInPixels(space);
  const free = constrain(width, height);
  let next = snapRotatedFrame(free, resize, axes, targets, space, guideTargets, bounds, minSize);
  if (autoHeight) next = constrain(next.width, measureHeight(next));
  let fontSize = initialFont;
  if (scalingText) {
    const scaledFont = initialFont * next.width / origin.width;
    fontSize = Math.max(1, Math.round(scaledFont));
    if (next === free) {
      const byFont = (size) => frame(origin.width * size / initialFont, origin.height * size / initialFont);
      next = byFont(fontSize);
      if (resizeFraction(initialFootprint, rotationBounds(next, angle), bounds) < 1 - 1e-8) {
        fontSize = Math.max(1, Math.floor(scaledFont));
        next = byFont(fontSize);
      }
    }
  }
  const changed = Math.abs(next.width - origin.width) >= .01 || Math.abs(next.height - origin.height) >= .01;
  if (!changed) {
    restoreResize(widget, resize);
  } else {
    applyResizeFrame(widget, next, text, fontSize, `${next.height}px`);
  }
  const rect = space.rect(widget);
  const footprint = { ...rotationBounds(rect, angle), baselines: [] };
  const matches = exactSpatialMatches(footprint, targets, space, guideTargets, .04);
  paintResizeFeedback(widget, rect, footprint, space, matches.x, matches.y);
}

function paintResizeFeedback(widget, rect, footprint, space, xMatch, yMatch) {
  highlightSnappedGuides(xMatch, yMatch);
  paintWidgetOutlines([{ rect, outline: 'resize', angle: widgetAngle(widget) }]);
  marks.innerHTML = spacingLines(widget, footprint, space, { showLabels: true, percentages: usesPercentageAlignment() })
    + magnetGuide('x', xMatch, footprint) + magnetGuide('y', yMatch, footprint);
  hideLabelsThatDoNotFit();
}

function moveResize(space, cursor, event) {
  const { widget, resize } = gesture;
  if (resize.angle) {
    moveRotatedResize(space, cursor, event);
    return;
  }
  const { direction, origin, point, text, minWidth, minHeight } = resize;
  const [horizontal, vertical] = resizeDirections[direction];
  const dx = (cursor.x - point.x) * horizontal;
  const dy = (cursor.y - point.y) * vertical;
  const bounds = resizeBounds(space);
  const x = resizeAnchor(origin.x, origin.width, horizontal, bounds.left, bounds.right);
  const y = resizeAnchor(origin.y, origin.height, vertical, bounds.top, bounds.bottom);
  const scalingText = Boolean(text && (event.ctrlKey || event.metaKey));
  const proportional = widget.dataset.widgetType === 'image' || scalingText;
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
  const minFactor = scalingText ? 1 / initialFont : 0;
  const horizontalLimits = { fixed: x.position, direction: horizontal, min: proportional ? origin.width * minFactor : minWidth, max: proportional ? origin.width * maxFactor : x.maxSize };
  const verticalLimits = { fixed: y.position, direction: vertical, min: proportional ? origin.height * minFactor : minHeight, max: proportional ? origin.height * maxFactor : y.maxSize };
  const snapX = horizontal && width > 0 && snapResizeSize('x', width, horizontalLimits, targets, space, guideTargets);
  const snapY = vertical && height > 0 && snapResizeSize('y', height, verticalLimits, targets, space, guideTargets);
  if (proportional) {
    const alignX = snapX?.match && (!snapY?.match || snapX.distance <= snapY.distance);
    const snappedFactor = alignX ? snapX.size / origin.width : snapY?.match ? snapY.size / origin.height : null;
    if (snappedFactor !== null) factor = snappedFactor;
    if (scalingText) {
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
      const next = { x: x.position - width * x.fraction, y: y.position - height * y.fraction, width };
      const renderedHeight = text && !scalingText && horizontal && !vertical ? 'auto' : `${height}px`;
      applyResizeFrame(widget, next, text, fontSize, renderedHeight, Math.max(bounds.bottom, origin.y + origin.height));
      const rendered = space.rect(widget);
      if (rendered.width && rendered.height) visibleRect = rendered;
      else restoreResize(widget, previous);
    }
  }
  const rect = visibleRect ?? space.rect(widget);
  const xMatch = renderedResizeMatch('x', rect, horizontalLimits, targets, space, guideTargets);
  const yMatch = renderedResizeMatch('y', rect, verticalLimits, targets, space, guideTargets);
  paintResizeFeedback(widget, rect, rect, space, xMatch, yMatch);
}

document.addEventListener('pointermove', (event) => {
  if (gesture?.id !== event.pointerId) return;
  if (event.buttons === 0) {
    finishDrag();
    return;
  }
  const space = blockSpace(block);
  const point = space.point(event.clientX, event.clientY);
  if (gesture.rotation) {
    trackRotation(space, point, event);
    return;
  }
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
  if (gesture.resize) moveResize(space, point, event);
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
  const { id, widget, preview, result, rotation, resize, guide, guidePosition, started, before, origin } = gesture;
  gesture = null;
  if (block.hasPointerCapture(id)) block.releasePointerCapture(id);
  if (rotation) {
    angleBadge.hidden = true;
    editor.removeAttribute('data-rotating');
    ignoreDragClick = true;
    hovered = null;
    if (!commit) setWidgetAngle(widget, rotation.angle);
    renderSelection();
    if (commit && started) recordChange(before);
    return;
  }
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
        saveUnitPosition(widget, rect, space);
      }
    }
    delete editor.dataset.resizing;
    editor.style.removeProperty('--resize-cursor');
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
    const { x, y } = result;
    if (Math.abs(x - origin.x) >= .01 || Math.abs(y - origin.y) >= .01) {
      saveUnitPosition(widget, result, blockSpace(block));
    }
    select(widget.dataset.object);
    recordChange(before);
  }
  renderSelection();
}

document.addEventListener('pointerup', (event) => {
  if (gesture?.id !== event.pointerId) return;
  if (gesture.rotation) {
    const space = blockSpace(block);
    trackRotation(space, space.point(event.clientX, event.clientY), event);
    finishDrag(true);
    return;
  }
  if (!gesture.started) {
    finishDrag();
    return;
  }
  const space = blockSpace(block);
  const point = space.point(event.clientX, event.clientY);
  if (gesture.resize) {
    moveResize(space, point, event);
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
  if (event.target === block && gesture?.id === event.pointerId && (gesture.rotation || gesture.resize || event.buttons === 0)) finishDrag();
});

window.addEventListener('blur', () => {
  closeStyleChanges();
  finishDrag();
});

const viewport = document.querySelector('.demo-viewport');
const stage = document.querySelector('.demo-stage');

function fitStage() {
  const scale = Math.min(1, viewport.clientWidth / stage.offsetWidth);
  const height = Math.max(900 * scale, window.innerHeight);
  viewport.style.height = `${height}px`;
  stage.style.height = `${height / scale}px`;
  stage.style.transform = `scale(${scale})`;
  if (selected && !gesture) renderSelection();
}

window.addEventListener('resize', fitStage);
fitStage();

syncWidgetLayers();
const initialSpace = blockSpace(block);
for (const widget of widgets) saveUnitPosition(widget, initialSpace.rect(widget), initialSpace);
const initialScene = captureScene();
renderSelection();
new ResizeObserver(() => {
  if (gesture) return;
  if (!settingsPanel.hidden) settingsPanel.querySelector('[data-block-height]').textContent = block.clientHeight;
  if (selected) renderSelection();
}).observe(block);
