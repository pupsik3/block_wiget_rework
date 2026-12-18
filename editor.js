import { blockSpace, snapPosition, snapResizeSize } from './magnets.js?v=presentation-6';
import { anchoredResize, appliedAngle, bearingDelta, pointerBearing, rectCenter, rotationBounds, turnVector } from './rotation.js?v=presentation-6';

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

const headerCommands = [
  ['Отменить', 'e6cf', 'undo'],
  ['Повторить', 'e6ca', 'redo'],
  ['Сброс', 'e629', 'reset'],
  ['Шаблоны', 'ebba'],
];

document.querySelector('#header-tools').innerHTML = `
  <div class="header-commands">
    ${headerCommands.map(([label, code, action]) => {
      if (!action) return visualControl(label, glyph(code), 'head-command');
      const command = action === 'reset' ? 'data-reset-scene' : `data-history="${action}"`;
      return control(label, glyph(code), 'head-command', `${command} disabled`);
    }).join('')}
    ${visualControl('Предпросмотр', glyph('eab3'), 'head-command preview')}
  </div>
  <span class="header-divider" aria-hidden="true"></span>
  <div class="zoom-tools">
    ${visualControl('Уменьшить масштаб', glyph('e6ea'), 'zoom-icon')}
    ${visualControl('Масштаб', '100%', 'zoom-value')}
    ${visualControl('Увеличить масштаб', glyph('e6e9'), 'zoom-icon')}
  </div>
  <span class="header-divider" aria-hidden="true"></span>
  <div class="revision">
    ${artwork('428f4ee222a24c96.png')}
    ${visualControl('Сегодня 16:37', 'Сегодня 16:37', 'revision-time')}
  </div>
  <div class="save-close">
    ${visualControl('Сохранить', `<span>Сохранить</span><span class="save-check">${glyph('e75e', 'small')}</span>`, 'save')}
    ${visualControl('Закрыть', `${artwork('43a11fb37883df3b.svg')}${artwork('ecae3f0124edd066.svg')}`, 'close')}
  </div>`;

const sidebarCommands = [
  ['Магазин', 'eadd'],
  ['Структура', 'ebf9'], ['Стиль', 'ebbb'], ['Шрифт', 'eac9'], ['Настройки', 'eaa9'],
];

document.querySelector('#sidebar-tools').innerHTML = `
  <div class="sidebar-items">${sidebarCommands.map(([label, code]) => {
    if (label !== 'Структура') return visualControl(label, glyph(code), 'sidebar-item');
    const item = control(label, glyph(code), 'sidebar-item', 'data-layers-trigger aria-expanded="false" aria-controls="layers-panel"');
    return `<div class="layers-anchor">${item}
      <section id="layers-panel" class="layers-panel" aria-labelledby="layers-title" hidden>
        <h2 id="layers-title">Слои</h2><ul class="layers-tree"></ul>
      </section></div>`;
  }).join('')}</div>
  ${visualControl('Три точки', glyph('e9d9'), 'sidebar-more')}`;

const editor = document.querySelector('.editor');
const objects = new Map([...document.querySelectorAll('[data-object]')]
  .map(element => [element.dataset.object, element]));
const toolbar = document.querySelector('#selection-toolbar');
const block = objects.get('block');
const widgetContent = block.querySelector('.canvas-widgets');
let widgets = [...widgetContent.children];
for (const widget of widgets) widget.dataset.widgetType ||= widget.dataset.object;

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
  block: 'Блок', heading: 'Заголовок',
  text: 'Текст', button: 'Кнопка', image: 'Изображение', navigation: 'Навигация',
};

const back = control('Назад', glyph('e9a9'), 'toolbar-icon', 'data-back');
const settings = visualControl('Настройки', glyph('e75d'), 'toolbar-icon');
const remove = control('Удалить', glyph('eb72'), 'toolbar-icon delete', 'data-delete-widget disabled');
const more = control('Три точки', glyph('eab4'), 'toolbar-icon',
  'data-widget-menu aria-controls="widget-menu" aria-expanded="false"');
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

const imageTools = [back, toolbarIcon('Заменить фото', 'e671'), toolbarIcon('Редактировать', 'e660'),
  toolbarIcon('На весь экран', 'e95f'), clickAction, settings, position, remove, more];

const toolbars = {
  block: [settings, visualControl('Три точки', glyph('eab4'), 'toolbar-icon')],
  heading: textTools(textPresets.heading),
  text: textTools(textPresets.text),
  button: [back, toolbarIcon('Оформление', 'ebbb'), swatch('blue'),
    toolbarIcon('Свойства текста', 'e764'), toolbarAsset('Размер', 'a6619ed43e857675.svg'),
    clickAction, settings, remove, more],
  image: imageTools,
  navigation: imageTools,
};

const widgetMenuTypes = {
  image: [
    ['Загрузить', 'e671'], ['Редактировать', 'e660'], ['Открыть на весь экран', 'e95f'],
    ['Команда по клику', 'eb7e'],
  ],
  button: [['Стиль', 'ebbb'], ['Цвет', 'ec21'], ['Шрифт', 'e764'], ['Размер', 'ebbb'], ['Команда', 'eb7e']],
};
const widgetMenuStandard = [
  ['Скопировать ссылку', 'e6a7'], ['Условие видимости', 'e6eb'], ['Вырезать', 'e969'],
  ['Скопировать', 'e6fd', 'copy'], ['Вставить', 'e9a1', 'paste'], ['Дублировать', 'e669'],
  ['Скрыть', 'e651'], ['Удалить', 'eb72', 'delete'],
];
const widgetMenu = document.createElement('section');
widgetMenu.id = 'widget-menu';
widgetMenu.className = 'widget-menu';
widgetMenu.setAttribute('role', 'group');
widgetMenu.setAttribute('aria-label', 'Команды виджета');
widgetMenu.hidden = true;
widgetMenu.innerHTML = `
  <div class="widget-menu-rows"></div>
  ${control('Другие команды', artwork('d17d170f028d2d68.svg') + artwork('b59d32838e398018.svg')
    + artwork('e7fd8b15bd73a1a2.svg') + artwork('28a2ff5c514e1f01.svg'),
    'widget-menu-expander', 'data-widget-command="expand" aria-expanded="false"')}
  ${control('Закрыть меню виджета', artwork('bcc75d32161c2d9f.svg'), 'widget-menu-close', 'data-widget-command="close"')}`;
editor.append(widgetMenu);
const widgetMenuRows = widgetMenu.querySelector('.widget-menu-rows');
const widgetMenuExpander = widgetMenu.querySelector('.widget-menu-expander');

function closeWidgetMenu(restoreFocus = false) {
  if (widgetMenu.hidden) return;
  widgetMenu.hidden = true;
  const trigger = toolbar.querySelector('[data-widget-menu]');
  trigger?.setAttribute('aria-expanded', 'false');
  if (restoreFocus) trigger?.focus();
}

function positionWidgetMenu() {
  if (widgetMenu.hidden) return;
  const trigger = toolbar.querySelector('[data-widget-menu]');
  const anchor = trigger.getBoundingClientRect();
  const surface = editor.getBoundingClientRect();
  const gap = 4;
  const viewportTop = Math.max(0, surface.top);
  const viewportBottom = Math.min(window.innerHeight, surface.bottom);
  const barBounds = toolbar.getBoundingClientRect();
  const belowEdge = Math.max(viewportTop, barBounds.bottom + gap);
  const aboveEdge = Math.min(viewportBottom, barBounds.top - gap);
  const below = viewportBottom - belowEdge;
  const above = aboveEdge - viewportTop;
  widgetMenuRows.style.maxHeight = '';
  const flip = widgetMenu.offsetHeight > below && above > below;
  const footer = widgetMenu.offsetHeight - widgetMenuRows.offsetHeight;
  widgetMenuRows.style.maxHeight = `${Math.max(0, (flip ? above : below) - footer)}px`;
  const x = anchor.left + anchor.width / 2 - surface.left - 32;
  widgetMenu.style.left = `${Math.max(8, Math.min(x, editor.clientWidth - widgetMenu.offsetWidth - 22))}px`;
  widgetMenu.style.top = `${(flip ? aboveEdge - widgetMenu.offsetHeight : belowEdge) - surface.top}px`;
}

function renderWidgetMenu() {
  const widget = objects.get(selected);
  const type = widget.dataset.widgetType;
  const shared = widgetLinks.has(widget);
  const expanded = widgetMenuExpander.getAttribute('aria-expanded') === 'true';
  const rows = [
    ...(widgetMenuTypes[type] ?? []),
    ['Настроить', type === 'button' ? 'e75d' : 'e61b'],
    [shared ? 'Разместить на текущей странице' : 'Разместить на всех страницах', shared ? 'e732' : 'ea39', 'placement'],
    ['Переместить', 'e61a', null, true], ['Выровнять', 'e63e', null, true], ['Слои', 'ebf9', null, true],
    ...(expanded ? widgetMenuStandard : []),
  ];
  widgetMenu.toggleAttribute('data-shared', shared);
  widgetMenuRows.innerHTML = rows.map(([label, icon, command, submenu]) => {
    const enabled = command && (command !== 'paste' || pasteAnchor()) && (command !== 'delete' || canDeleteWidget(widget));
    return control(label, `${glyph(icon)}<span>${label}</span>${submenu ? glyph('e9ab', 'small') : ''}`,
      'widget-menu-item', `${command ? `data-widget-command="${command}"` : ''} ${enabled ? '' : 'disabled'}`);
  }).join('');
  positionWidgetMenu();
}

function toggleWidgetMenu(trigger, keyboard) {
  if (!widgetMenu.hidden) {
    closeWidgetMenu(keyboard);
    return;
  }
  closeStyleChanges();
  trigger.setAttribute('aria-expanded', 'true');
  widgetMenuExpander.setAttribute('aria-expanded', 'false');
  widgetMenu.hidden = false;
  widgetMenuRows.scrollTop = 0;
  renderWidgetMenu();
  if (keyboard) widgetMenuRows.querySelector('[data-widget-command="placement"]').focus();
}

widgetMenu.addEventListener('click', event => {
  const action = event.target.closest('[data-widget-command]')?.dataset.widgetCommand;
  if (!action) return;
  if (action === 'expand') {
    const expanded = widgetMenuExpander.getAttribute('aria-expanded') === 'true';
    widgetMenuExpander.setAttribute('aria-expanded', String(!expanded));
    renderWidgetMenu();
  } else if (action === 'placement') {
    toggleWidgetPlacement(objects.get(selected));
    renderWidgetMenu();
    if (event.detail === 0) widgetMenuRows.querySelector('[data-widget-command="placement"]').focus();
  } else {
    closeWidgetMenu(action === 'close');
    if (action === 'copy') copySelectedWidget();
    else if (action === 'paste') pasteWidget();
    else if (action === 'delete') deleteSelectedWidget();
  }
});

function parentOf(id) {
  return objects.get(id)?.dataset.widgetType ? 'block' : null;
}

function spacingLine(edge, x, y, length, showLabel) {
  const gap = Math.max(0, length);
  const roundedLength = Math.round(gap);
  return `<span class="spacing ${edge}" style="left:${x}px;top:${y}px;--length:${gap}px">`
    + (showLabel && roundedLength > 0 ? `<span class="spacing-value">${roundedLength} px</span>` : '')
    + '</span>';
}

function spacingLines(widget, rect, bounds, { showLabels = false } = {}) {
  const middleX = Math.max(0, Math.min(rect.x + rect.width / 2, bounds.width));
  const middleY = Math.max(0, Math.min(rect.y + rect.height / 2, bounds.height));
  const horizontal = widget.dataset.horizontalAnchor === 'right'
    ? spacingLine('from-right', bounds.width, middleY, bounds.width - rect.x - rect.width, showLabels)
    : spacingLine('from-left', 0, middleY, rect.x, showLabels);
  const vertical = widget.dataset.verticalAnchor === 'bottom'
    ? spacingLine('from-bottom', middleX, bounds.height, bounds.height - rect.y - rect.height, showLabels)
    : spacingLine('from-top', middleX, 0, rect.y, showLabels);
  return horizontal + vertical;
}

const grid = document.createElement('div');
grid.className = 'drag-grid';
grid.setAttribute('aria-hidden', 'true');
grid.hidden = true;
widgetContent.append(grid);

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

function hideLabelsThatDoNotFit() {
  const labelClearance = 4;
  const overflowingLabels = [...marks.querySelectorAll('.spacing-value')].filter((label) => {
    const line = label.parentElement;
    const length = parseFloat(line.style.getPropertyValue('--length'));
    const size = line.matches('.from-top, .from-bottom') ? label.offsetHeight : label.offsetWidth;
    return length < size + labelClearance;
  });
  for (const label of overflowingLabels) label.hidden = true;
}

let selected = null;
let hovered = null;
let gesture = null;
let ignoreDragClick = false;
let nextWidgetId = 1;
let copiedWidget;
const collapsedLayers = new Set();
const widgetLinks = new WeakMap();
const removedSharedWidgets = new WeakSet();
const geometryStyle = document.createElement('span').style;
let nextLinkId = 1;

function syncWidgetLayers() {
  block.style.setProperty('--widget-count', widgets.length);
  let next = grid;
  for (let index = widgets.length - 1; index >= 0; index--) {
    const widget = widgets[index];
    widget.style.setProperty('--widget-depth', widgets.length - index);
    if (widget.nextElementSibling !== next) widgetContent.insertBefore(widget, next);
    next = widget;
  }
}

function sceneSnapshot(entries, selection) {
  const key = JSON.stringify(entries.map(({ widget, ...state }) => [widget.dataset.object, state]));
  return { entries, selected: selection, key };
}

function captureWidget(widget) {
  geometryStyle.cssText = widget.style.cssText;
  geometryStyle.removeProperty('--widget-depth');
  return { widget, style: geometryStyle.cssText, resized: widget.hasAttribute('data-resized'), angle: widgetAngle(widget) };
}

function captureScene(elements = widgets, selection = selected) {
  return sceneSnapshot(elements.map(captureWidget), selection);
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
    const link = widgetLinks.get(widget);
    if (link) applyLinkedGeometry(widget, link.geometry);
  }
  syncWidgetLayers();
  renderNavigation();

  hovered = null;
  const next = preferred === null || objects.has(preferred) ? preferred : objects.has(saved.selected) ? saved.selected : null;
  select(next);
  renderLayers();
  renderSelection();
}

function syncHistoryButtons(currentKey) {
  const { history, initial } = activeSlide().block;
  undoButton.disabled = !history.undo.length;
  redoButton.disabled = !history.redo.length;
  resetButton.disabled = undoButton.disabled || (currentKey ?? captureScene().key) === initial.key;
}

function recordChange(before) {
  const after = captureScene();
  if (before.key === after.key) return;
  addHistoryChange({ before, after }, after.key);
}

function addHistoryChange(change, currentKey) {
  const { history } = activeSlide().block;
  history.undo.push(change);
  history.redo.length = 0;
  syncHistoryButtons(currentKey);
}

function insertSceneEntry(entries, entry, order, index) {
  const following = order.slice(index + 1).find(({ widget }) => entries.some(other => other.widget === widget));
  if (following) {
    entries.splice(entries.findIndex(({ widget }) => widget === following.widget), 0, entry);
    return;
  }
  const preceding = order.slice(0, index).reverse().find(({ widget }) => entries.some(other => other.widget === widget));
  entries.splice(preceding ? entries.findIndex(({ widget }) => widget === preceding.widget) + 1 : 0, 0, entry);
}

function restoreLocalChange(saved, previous) {
  const desired = new Map(saved.entries.map(entry => [entry.widget, entry]));
  const prior = new Map(previous.entries.map(entry => [entry.widget, entry]));
  const entries = captureScene().entries.flatMap(current => {
    if (widgetLinks.has(current.widget)) return [current];
    const from = prior.get(current.widget);
    const to = desired.get(current.widget);
    if (from && !to) return [];
    if (from && (from.style !== to.style || from.angle !== to.angle || from.resized !== to.resized)) {
      geometryStyle.cssText = current.style;
      const beforeStyle = document.createElement('span').style;
      const afterStyle = document.createElement('span').style;
      beforeStyle.cssText = from.style;
      afterStyle.cssText = to.style;
      for (const property of new Set([...beforeStyle, ...afterStyle])) {
        const value = afterStyle.getPropertyValue(property);
        if (value !== beforeStyle.getPropertyValue(property)) geometryStyle.setProperty(property, value);
      }
      return [{ widget: current.widget, style: geometryStyle.cssText,
        angle: from.angle === to.angle ? current.angle : to.angle,
        resized: from.resized === to.resized ? current.resized : to.resized }];
    }
    return [current];
  });
  saved.entries.forEach((entry, index) => {
    if (!prior.has(entry.widget) && !removedSharedWidgets.has(entry.widget)
        && !entries.some(other => other.widget === entry.widget)) {
      insertSceneEntry(entries, entry, saved.entries, index);
    }
  });
  const restoringWidget = saved.entries.length > previous.entries.length;
  restoreScene(sceneSnapshot(entries, saved.selected), restoringWidget ? saved.selected : selected);
}

function runHistory(action) {
  const { history } = activeSlide().block;
  if (!history[action].length) return;
  finishDrag();
  const undoing = action === 'undo';
  const change = history[action].pop();
  history[undoing ? 'redo' : 'undo'].push(change);
  closeWidgetMenu();
  if (change.applyShared) change.applyShared(undoing);
  else restoreLocalChange(undoing ? change.before : change.after, undoing ? change.after : change.before);
  if (parentOf(selected) === 'block') {
    renderSelection(exactWidgetGuides(objects.get(selected), blockSpace(block)));
  }
  syncHistoryButtons();
}

function resetScene() {
  if (resetButton.disabled) return;
  finishDrag();
  closeWidgetMenu();
  const { history, initial } = activeSlide().block;
  history.undo.length = 0;
  history.redo.length = 0;
  collapsedLayers.clear();
  copiedWidget = null;
  const current = captureScene().entries;
  const entries = initial.entries.slice();
  current.forEach((entry, index) => {
    if (widgetLinks.has(entry.widget) && !entries.some(other => other.widget === entry.widget)) {
      insertSceneEntry(entries, entry, current, index);
    }
  });
  restoreScene(sceneSnapshot(entries, initial.selected));
  syncHistoryButtons();
}

function linkedGeometry(widget) {
  const { x, y } = blockSpace(block).rect(widget);
  const style = Object.fromEntries([...widget.style].filter(name => name.startsWith('--resize-'))
    .map(name => [name, widget.style.getPropertyValue(name)]));
  return { position: { x, y }, size: { resized: widget.hasAttribute('data-resized'), style }, angle: widgetAngle(widget) };
}

function setWidgetPosition(style, { x, y }) {
  style.left = `${x}px`;
  style.top = `${y}px`;
}

function writeLinkedGeometry(style, geometry) {
  setWidgetPosition(style, geometry.position);
  for (const name of [...style]) {
    if (name.startsWith('--resize-')) style.removeProperty(name);
  }
  for (const [name, value] of Object.entries(geometry.size.style)) style.setProperty(name, value);
}

function applyLinkedGeometry(widget, geometry) {
  writeLinkedGeometry(widget.style, geometry);
  widget.toggleAttribute('data-resized', geometry.size.resized);
  setWidgetAngle(widget, geometry.angle);
}

function entryWithLinkedGeometry(entry, geometry) {
  geometryStyle.cssText = entry.style;
  writeLinkedGeometry(geometryStyle, geometry);
  geometryStyle.rotate = geometry.angle ? `${geometry.angle}deg` : '';
  return { widget: entry.widget, style: geometryStyle.cssText, resized: geometry.size.resized, angle: geometry.angle };
}

function updateLinkGeometry(link) {
  link.geometry = Object.assign({}, link.initialGeometry,
    ...link.geometryChanges.filter(change => change.applied).map(change => change.patch));
  if (link.placement.state !== 'linked') return;
  const member = link.members.get(presentation.activeId);
  if (member) applyLinkedGeometry(member.widget, link.geometry);
}

function recordWidgetChange(widget, before) {
  const link = widgetLinks.get(widget);
  if (!link) {
    recordChange(before);
    return;
  }
  const geometry = linkedGeometry(widget);
  const patch = Object.fromEntries(Object.entries(geometry)
    .filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(link.geometry[key])));
  if (!Object.keys(patch).length) return;

  const change = { patch, applied: true };
  link.geometryChanges.push(change);
  updateLinkGeometry(link);
  addHistoryChange({ applyShared(undoing) {
    change.applied = !undoing;
    updateLinkGeometry(link);
    renderSelection();
  } });
}

function newLinkedMember(link, widget = cloneWidget(link.template, link.geometry.angle)) {
  applyLinkedGeometry(widget, link.geometry);
  return { widget, layer: 0, saved: captureWidget(widget) };
}

function setMemberBinding(member, link) {
  const { widget } = member;
  if (link) {
    removedSharedWidgets.delete(widget);
    widgetLinks.set(widget, link);
    widget.dataset.sharedWidget = link.id;
  } else {
    widgetLinks.delete(widget);
    delete widget.dataset.sharedWidget;
  }
}

function changePlacementInScene(scene, member, show, geometry) {
  const entries = scene.entries.slice();
  const index = entries.findIndex(entry => entry.widget === member.widget);
  if (show) {
    const saved = index >= 0 ? entries[index] : member.saved;
    entries.splice(index >= 0 ? index : member.layer, index >= 0 ? 1 : 0, entryWithLinkedGeometry(saved, geometry));
  } else if (index >= 0) {
    entries.splice(index, 1);
  }
  const selection = !show && scene.selected === member.widget.dataset.object ? 'block' : scene.selected;
  return sceneSnapshot(entries, selection);
}

function applyWidgetPlacement(link, placement) {
  link.placement = placement;
  const isLinked = placement.state === 'linked';
  let visibleScene;
  for (const slide of presentation.slides) {
    let member = link.members.get(slide.id);
    if (!member && isLinked) {
      member = newLinkedMember(link);
      link.members.set(slide.id, member);
    }
    if (!member) continue;

    const current = slide.id === presentation.activeId ? captureScene() : slide.block.scene;
    const index = current.entries.findIndex(entry => entry.widget === member.widget);
    if (index >= 0) {
      member.layer = index;
      member.saved = current.entries[index];
    }
    const show = isLinked || placement.state === 'local' || (placement.state === 'original' && slide.id === link.sourceId);
    setMemberBinding(member, isLinked ? link : null);
    if (show) removedSharedWidgets.delete(member.widget);
    else removedSharedWidgets.add(member.widget);
    slide.block.scene = changePlacementInScene(current, member, show, link.geometry);
    if (slide.id !== link.sourceId || link.sourceInitiallyPresent) {
      slide.block.initial = changePlacementInScene(slide.block.initial, member, show, link.geometry);
    }
    if (slide.id === presentation.activeId) visibleScene = slide.block.scene;
  }
  if (visibleScene) {
    restoreScene(visibleScene);
  }
}

function recordWidgetPlacement(link, state) {
  const previous = link.placement;
  const next = { state };
  const selectedAtStart = selected;
  applyWidgetPlacement(link, next);
  addHistoryChange({ applyShared(undoing) {
    if (link.placement !== (undoing ? next : previous)) return;
    if ([...link.members.values()].some(({ widget }) => widgetLinks.has(widget) && widgetLinks.get(widget) !== link)) return;
    applyWidgetPlacement(link, undoing ? previous : next);
    if (undoing && state === 'deleted' && objects.has(selectedAtStart)) select(selectedAtStart);
  } });
}

function toggleWidgetPlacement(widget) {
  const existing = widgetLinks.get(widget);
  if (existing) {
    recordWidgetPlacement(existing, 'local');
    return;
  }
  const geometry = linkedGeometry(widget);
  const link = {
    id: `placement-${nextLinkId++}`,
    sourceId: presentation.activeId,
    sourceInitiallyPresent: activeSlide().block.initial.entries.some(entry => entry.widget === widget),
    template: widget.cloneNode(true),
    initialGeometry: geometry,
    geometry,
    geometryChanges: [],
    placement: { state: 'original' },
    members: new Map([[presentation.activeId, { widget, layer: widgets.indexOf(widget), saved: captureWidget(widget) }]]),
  };
  presentation.links.add(link);
  recordWidgetPlacement(link, 'linked');
}

const layerIcons = { block: 'ea80', heading: 'eac9', text: 'eac9', button: 'eb7e', image: 'e9a3', navigation: 'e9ab' };

function renderLayers() {
  if (layersPanel.hidden) return;
  const { layerToggle, layerSelect } = document.activeElement?.dataset ?? {};
  function row(id, children) {
    const element = objects.get(id);
    const type = element.dataset.widgetType ?? id;
    const text = type === 'heading' ? element.querySelector('h1') : type === 'text' ? element.querySelector('li') : null;
    const label = text?.textContent.trim() || element.dataset.label || labels[type];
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
  layersTree.replaceChildren(row('block', widgets.map(widget => row(widget.dataset.object))));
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
  delete template.dataset.sharedWidget;
  template.querySelector(':scope > .widget-target').setAttribute('aria-pressed', 'false');
  copiedWidget = { source, template, angle: widgetAngle(source), link: widgetLinks.get(source) };
  if (!widgetMenu.hidden) renderWidgetMenu();
  return true;
}

function cloneWidget(source, angle) {
  const widget = source.cloneNode(true);
  widget.dataset.object = `widget-${nextWidgetId++}`;
  widget.removeAttribute('data-outline');
  delete widget.dataset.sharedWidget;
  widget.querySelector(':scope > .widget-target').setAttribute('aria-pressed', 'false');
  setWidgetAngle(widget, angle);
  return widget;
}

function pasteAnchor() {
  if (!copiedWidget) return null;
  if (widgets.includes(copiedWidget.source)) return copiedWidget.source;
  const member = copiedWidget.link?.members.get(presentation.activeId)?.widget;
  return widgetLinks.get(member) === copiedWidget.link && widgets.includes(member) ? member : null;
}

function pasteWidget() {
  const anchor = pasteAnchor();
  if (!anchor) return false;
  const before = captureScene();
  const widget = cloneWidget(copiedWidget.template, copiedWidget.angle);
  const id = widget.dataset.object;
  widget.setAttribute('data-widget-copy', '');
  const layer = widgets.indexOf(anchor);
  widgets.splice(layer, 0, widget);
  objects.set(id, widget);
  syncWidgetLayers();
  select(id);
  recordChange(before);
  return true;
}

function canDeleteWidget(widget) {
  return widgetLinks.has(widget) || Boolean(widget?.hasAttribute('data-widget-copy'));
}

function deleteSelectedWidget() {
  const widget = objects.get(selected);
  if (!canDeleteWidget(widget)) return;
  const link = widgetLinks.get(widget);
  if (link) {
    recordWidgetPlacement(link, 'deleted');
    return;
  }
  const before = captureScene();
  widget.querySelector(':scope > .widget-target').setAttribute('aria-pressed', 'false');
  widgets.splice(widgets.indexOf(widget), 1);
  objects.delete(widget.dataset.object);
  widget.remove();
  syncWidgetLayers();
  select('block');
  recordChange(before);
}

function paintWidgetOutlines(outlines) {
  const frame = ({ x, y, width, height }, outline, angle, shared) =>
    `<span class="scene-object" data-outline="${outline}" ${shared ? 'data-shared' : ''} style="left:${x}px;top:${y}px;width:${width}px;height:${height}px;rotate:${angle}deg"></span>`;
  widgetOutlines.innerHTML = outlines.map(({ rect, outline, angle, shared }) =>
    (angle && outline !== 'hover' ? frame(rotationBounds(rect, angle), 'ancestor', 0, shared) : '') +
    frame(rect, outline, angle, shared)).join('');
}

function updateOutlines() {
  if (gesture?.started) {
    for (const widget of widgets) {
      widget.dataset.outline = gesture.resize && widget.dataset.object === selected ? 'resize' : '';
    }
    widgetOutlines.replaceChildren();
    return;
  }
  const space = blockSpace(block);
  const outlines = [];
  for (const widget of widgets) {
    const id = widget.dataset.object;
    const outline = id === selected ? 'selected' : id === hovered ? 'hover' : '';
    widget.dataset.outline = outline;
    if (outline) outlines.push({ rect: space.rect(widget), outline, angle: widgetAngle(widget),
      shared: outline === 'selected' && widgetLinks.has(widget) });
  }
  paintWidgetOutlines(outlines);
}

function closeStyleChanges() {
  clearTimeout(informerCloseTimer);
  styleChanges.hidden = true;
  toolbar.querySelector('[data-text-style-informer]')?.setAttribute('aria-expanded', 'false');
}

function placeStyleChanges(marker) {
  const surface = editor.getBoundingClientRect();
  const canvas = block.getBoundingClientRect();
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
  const placeholderSize = parseFloat(getComputedStyle(widget).getPropertyValue('--placeholder-font-size'));
  marker.hidden = size === (placeholderSize || textPresets[widget.dataset.widgetType].size);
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
  const shared = widgetLinks.has(gesture?.widget ?? widget);
  toolbar.toggleAttribute('data-shared', shared);
  marks.toggleAttribute('data-shared', shared);
  rotationControl.toggleAttribute('data-shared', shared);
  angleBadge.toggleAttribute('data-shared', shared);
  if (dragging || !widget) {
    closeStyleChanges();
    closeWidgetMenu();
  }
  toolbar.hidden = !selected || dragging;
  if (!toolbar.hidden) {
    const surface = editor.getBoundingClientRect();
    const target = objects.get(selected).getBoundingClientRect();
    const canvas = block.getBoundingClientRect();
    const scale = surface.width / editor.clientWidth;
    const toolbarGap = 6;
    const anchorX = widget ? Math.min(target.left, canvas.right - toolbar.getBoundingClientRect().width) : target.left;
    toolbar.style.left = `${(anchorX - surface.left) / scale}px`;
    toolbar.style.top = selected === 'block' ? '0px' : `${(target.top - surface.top) / scale - toolbarGap}px`;
  }
  if (!widget || dragging) resizeHitArea.remove();
  rotationControl.hidden = !widget || (dragging && !gesture.rotation);
  if (dragging) {
    marks.replaceChildren();
  } else if (widget) {
    const space = blockSpace(block);
    const rect = space.rect(widget);
    const angle = widgetAngle(widget);
    for (const [key, value] of Object.entries(rect)) resizeHitArea.style.setProperty(`--resize-hit-${key}`, `${value}px`);
    resizeHitArea.style.rotate = `${angle}deg`;
    for (const handle of resizeHitArea.children) handle.style.cursor = angle ? resizeCursor(handle.dataset.resizeHandle, angle) : '';
    if (!resizeHitArea.isConnected) block.append(resizeHitArea);
    placeRotationControl(rect, angle);
    marks.innerHTML = spacingLines(widget, rotationBounds(rect, angle), space) + magneticLines;
    syncStyleInformer(widget);
  } else {
    marks.replaceChildren();
  }
  const deleteButton = toolbar.querySelector('[data-delete-widget]');
  if (deleteButton) deleteButton.disabled = !canDeleteWidget(widget);
  updateOutlines();
  positionWidgetMenu();
}

function select(next) {
  if (selected === next) return;
  if (gesture?.rotation) finishDrag();
  closeStyleChanges();
  closeWidgetMenu();
  if (selected) objects.get(selected)?.querySelector(':scope > .widget-target').setAttribute('aria-pressed', 'false');
  selected = next;
  if (next) {
    const element = objects.get(next);
    const type = element.dataset.widgetType ?? next;
    element.querySelector(':scope > .widget-target').setAttribute('aria-pressed', 'true');
    toolbar.dataset.owner = next;
    toolbar.dataset.widgetType = type;
    toolbar.setAttribute('aria-label', `Тулбар — ${labels[type]}`);
    toolbar.innerHTML = toolbars[type].join('');
    for (let ancestor = parentOf(next); ancestor; ancestor = parentOf(ancestor)) collapsedLayers.delete(ancestor);
  } else {
    hovered = null;
    delete toolbar.dataset.owner;
    delete toolbar.dataset.widgetType;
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

block.addEventListener('pointermove', (event) => {
  if (event.pointerType === 'touch' || gesture?.started) return;
  const target = event.target.closest('.widget-target');
  hover(target?.parentElement.dataset.object || null);
});

block.addEventListener('pointerleave', () => hover(null));
block.addEventListener('pointercancel', () => hover(null));

editor.addEventListener('pointerdown', (event) => {
  ignoreDragClick = false;
  if (!styleChanges.contains(event.target) && !event.target.closest('[data-text-style-informer]')) closeStyleChanges();
  if (!widgetMenu.contains(event.target) && !event.target.closest('[data-widget-menu]')) closeWidgetMenu();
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
  const menuTrigger = event.target.closest('[data-widget-menu]');
  if (menuTrigger) {
    toggleWidgetMenu(menuTrigger, event.detail === 0);
    return;
  }
  if (layersAnchor.contains(event.target)) {
    const toggle = event.target.closest('[data-layer-toggle]')?.dataset.layerToggle;
    const row = event.target.closest('[data-layer-id]')?.dataset.layerId;
    if (toggle) toggleLayer(toggle);
    else if (row && !event.target.closest('.layer-actions')) select(row);
    return;
  }

  if (event.target.closest('[data-back]')) {
    const triggeredByKeyboard = event.detail === 0;
    select(parentOf(selected));
    if (triggeredByKeyboard) objects.get(selected).querySelector(':scope > .widget-target').focus();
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
    paintWidgetOutlines([{ rect, outline: 'selected', angle, shared: widgetLinks.has(widget) }]);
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
  const target = event.target.closest('.widget-target');
  const widget = target?.parentElement;
  if (!widgets.includes(widget)) return;

  const origin = space.rect(widget);
  const footprint = rotationBounds(origin, widgetAngle(widget));
  gesture = {
    ...pointer, widget, origin, footprint,
    grab: { x: point.x - footprint.x, y: point.y - footprint.y },
  };
});

function startDrag() {
  const { resize, widget, origin } = gesture;
  gesture.before = captureScene();
  gesture.started = true;
  if (resize) {
    editor.dataset.resizing = resize.direction;
    if (resize.angle) editor.style.setProperty('--resize-cursor', resizeCursor(resize.direction, resize.angle));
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
  widgetContent.append(preview);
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

function exactSpatialMatches(rect, targets, space, distance = 0) {
  return snapPosition(rect, rect, targets, space, { distance });
}

function exactWidgetGuides(widget, space, rect = describeWidget(widget, space)) {
  const targets = widgets.filter(other => other !== widget).map(other => describeWidget(other, space));
  const exact = exactSpatialMatches(rect, targets, space);
  return magnetGuide('x', exact.x, rect) + magnetGuide('y', exact.y, rect);
}

const arrowMoves = { ArrowLeft: ['x', -1], ArrowRight: ['x', 1], ArrowUp: ['y', -1], ArrowDown: ['y', 1] };
const shortcutKeys = { KeyC: 'c', KeyV: 'v', KeyZ: 'z' };

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !widgetMenu.hidden) {
    closeWidgetMenu(true);
    return;
  }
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
  const before = captureScene();
  const rect = { ...moving, [axis]: moving[axis] + direction };
  modelRect[axis] += direction;
  setWidgetPosition(widget.style, modelRect);
  recordWidgetChange(widget, before);
  renderSelection(exactWidgetGuides(widget, space, rect));
});

document.addEventListener('keyup', (event) => {
  if (event.key !== 'Shift' || !gesture?.rotation || event.shiftKey) return;
  gesture.rotation.shift = false;
  paintRotation(blockSpace(block));
});

function moveDrag(space, point) {
  const { widget, preview, grab, origin, footprint } = gesture;
  const targets = widgets.filter(other => other !== widget).map(other => describeWidget(other, space));
  const result = snapPosition({ x: point.x - grab.x, y: point.y - grab.y }, describeWidget(widget, space), targets, space);
  const { rect } = result;
  const delta = { x: rect.x - footprint.x, y: rect.y - footprint.y };
  const previewRect = { ...origin, x: origin.x + delta.x, y: origin.y + delta.y };

  // The committed widget stays in place until pointerup.
  preview.style.translate = `${delta.x}px ${delta.y}px`;
  paintWidgetOutlines([{ rect: previewRect, outline: 'selected', angle: widgetAngle(widget), shared: widgetLinks.has(widget) }]);
  marks.innerHTML = spacingLines(widget, rect, space, { showLabels: true })
    + magnetGuide('x', result.x, rect) + magnetGuide('y', result.y, rect);
  hideLabelsThatDoNotFit();
  gesture.result = previewRect;
}

function restoreResize(widget, resize) {
  widget.style.cssText = resize.style;
  widget.toggleAttribute('data-resized', resize.resized);
}

function resizeAnchor(start, size, direction) {
  const fraction = (1 - direction) / 2;
  return { position: start + size * fraction, fraction };
}

function renderedResizeMatch(axis, rect, limits, targets, space) {
  if (!limits.direction) return null;
  const { direction, fixed } = limits;
  const size = axis === 'x' ? rect.width : rect.height;
  const edge = rect[axis] + (direction > 0 ? size : 0);
  // CSS layout can quantize fractional pixel coordinates.
  const tolerance = .04;
  const actual = snapResizeSize(axis, (edge - fixed) * direction, limits, targets, space, tolerance);
  return actual.distance <= tolerance ? actual.match : null;
}

function applyResizeFrame(widget, rect, text, fontSize, height) {
  const properties = { width: `${rect.width}px`, height };
  for (const [key, value] of Object.entries(text?.metrics ?? {})) {
    properties[key] = `${value * (fontSize / text.metrics['font-size'])}px`;
  }
  if (text) properties['font-size'] = `${fontSize}px`;
  for (const [key, value] of Object.entries(properties)) widget.style.setProperty(`--resize-${key}`, value);
  widget.setAttribute('data-resized', '');
  widget.style.left = `${rect.x}px`;
  widget.style.top = `${rect.y}px`;
}

function snapRotatedFrame(rect, resize, axes, targets, space, minSize) {
  const { origin, angle } = resize;
  const widthDelta = rect.width - origin.width;
  const heightDelta = rect.height - origin.height;
  const travel = Math.max(Math.abs(widthDelta), Math.abs(heightDelta));
  if (travel < .01) return rect;
  const step = { width: widthDelta / travel, height: heightDelta / travel };
  const footprint = rotationBounds(rect, angle);
  const frameAt = (offset) => anchoredResize(origin, rect.width + step.width * offset, rect.height + step.height * offset, ...axes, angle);
  const probe = rotationBounds(frameAt(1), angle);
  let best;
  for (const [axis, extent] of [['x', 'width'], ['y', 'height']]) {
    for (const portion of [0, .5, 1]) {
      const coordinate = footprint[axis] + footprint[extent] * portion;
      const speed = probe[axis] + probe[extent] * portion - coordinate;
      if (Math.abs(speed) < .001) continue;
      const limits = { fixed: 0, direction: 1, min: -Infinity };
      const snap = snapResizeSize(axis, coordinate, limits, targets, space);
      if (!snap.match || (best && snap.distance >= best.distance)) continue;
      const candidate = frameAt((snap.size - coordinate) / speed);
      if (candidate.width < minSize.width || candidate.height < minSize.height) continue;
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
  const frame = (w, h) => anchoredResize(origin, w, h, ...axes, angle);
  const autoHeight = text && horizontal && !vertical && Math.abs(width - origin.width) >= .01;
  const measureHeight = (rect) => {
    applyResizeFrame(widget, rect, text, initialFont, 'auto');
    return space.rect(widget).height;
  };
  if (autoHeight) height = measureHeight(frame(width, height));
  const targets = widgets.filter(other => other !== widget).map(other => describeWidget(other, space));
  const free = frame(width, height);
  let next = snapRotatedFrame(free, resize, axes, targets, space, minSize);
  if (autoHeight) next = frame(next.width, measureHeight(next));
  let fontSize = initialFont;
  if (scalingText) {
    const scaledFont = initialFont * next.width / origin.width;
    fontSize = Math.max(1, Math.round(scaledFont));
    if (next === free) {
      next = frame(origin.width * fontSize / initialFont, origin.height * fontSize / initialFont);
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
  const matches = exactSpatialMatches(footprint, targets, space, .04);
  paintResizeFeedback(widget, rect, footprint, space, matches.x, matches.y);
}

function paintResizeFeedback(widget, rect, footprint, space, xMatch, yMatch) {
  paintWidgetOutlines([{ rect, outline: 'resize', angle: widgetAngle(widget), shared: widgetLinks.has(widget) }]);
  marks.innerHTML = spacingLines(widget, footprint, space, { showLabels: true })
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
  const x = resizeAnchor(origin.x, origin.width, horizontal);
  const y = resizeAnchor(origin.y, origin.height, vertical);
  const scalingText = Boolean(text && horizontal && vertical && (event.ctrlKey || event.metaKey));
  const proportional = widget.dataset.widgetType === 'image' || scalingText;
  const initialFont = text?.metrics['font-size'];
  const minFactor = scalingText ? 1 / initialFont : 0;
  let fontSize = initialFont;
  let factor = 1;
  let width = horizontal ? Math.max(minWidth, origin.width + dx) : origin.width;
  let height = vertical ? Math.max(minHeight, origin.height + dy) : origin.height;
  let visibleRect;
  if (proportional) {
    // At a corner, project onto the original diagonal. At an edge, use only its axis.
    const growth = (dx * origin.width + dy * origin.height) / ((horizontal * origin.width) ** 2 + (vertical * origin.height) ** 2);
    factor = Math.max(1 + growth, minFactor);
    width = origin.width * factor;
    height = origin.height * factor;
  }
  const targets = widgets.filter(other => other !== widget).map(other => describeWidget(other, space));
  const horizontalLimits = { fixed: x.position, direction: horizontal, min: proportional ? origin.width * minFactor : minWidth };
  const verticalLimits = { fixed: y.position, direction: vertical, min: proportional ? origin.height * minFactor : minHeight };
  const snapX = horizontal && width > 0 && snapResizeSize('x', width, horizontalLimits, targets, space);
  const snapY = vertical && height > 0 && snapResizeSize('y', height, verticalLimits, targets, space);
  if (proportional) {
    const alignX = snapX?.match && (!snapY?.match || snapX.distance <= snapY.distance);
    const snappedFactor = alignX ? snapX.size / origin.width : snapY?.match ? snapY.size / origin.height : null;
    if (snappedFactor !== null) factor = snappedFactor;
    if (scalingText) {
      fontSize = Math.max(1, Math.round(initialFont * factor));
      if (snappedFactor === null) {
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
      applyResizeFrame(widget, next, text, fontSize, renderedHeight);
      const rendered = space.rect(widget);
      if (rendered.width && rendered.height) visibleRect = rendered;
      else restoreResize(widget, previous);
    }
  }
  const rect = visibleRect ?? space.rect(widget);
  const xMatch = renderedResizeMatch('x', rect, horizontalLimits, targets, space);
  const yMatch = renderedResizeMatch('y', rect, verticalLimits, targets, space);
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
  if (!gesture.started) {
    const dx = event.clientX - gesture.clientX;
    const dy = event.clientY - gesture.clientY;
    const [horizontal, vertical] = gesture.resize ? resizeDirections[gesture.resize.direction] : [1, 1];
    const distance = Math.hypot(dx * horizontal, dy * vertical);
    if (distance < DRAG_START_DISTANCE) return;
    startDrag();
  }
  if (!block.hasPointerCapture(event.pointerId)) block.setPointerCapture(event.pointerId);
  if (gesture.resize) moveResize(space, point, event);
  else moveDrag(space, point);
});

function finishDrag(commit = false) {
  if (!gesture) return;
  const { id, widget, preview, result, rotation, resize, started, before, origin } = gesture;
  gesture = null;
  if (block.hasPointerCapture(id)) block.releasePointerCapture(id);
  if (rotation) {
    angleBadge.hidden = true;
    editor.removeAttribute('data-rotating');
    ignoreDragClick = true;
    hovered = null;
    if (!commit) setWidgetAngle(widget, rotation.angle);
    if (commit && started) recordWidgetChange(widget, before);
    renderSelection();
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
      }
    }
    delete editor.dataset.resizing;
    editor.style.removeProperty('--resize-cursor');
    if (commit) recordWidgetChange(widget, before);
    renderSelection();
    return;
  }
  preview.remove();
  widget.classList.remove('drag-origin');
  editor.classList.remove('is-dragging');
  grid.hidden = true;

  if (commit) {
    const { x, y } = result;
    if (Math.abs(x - origin.x) >= .01 || Math.abs(y - origin.y) >= .01) {
      setWidgetPosition(widget.style, { x, y });
    }
    select(widget.dataset.object);
    recordWidgetChange(widget, before);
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
  moveDrag(space, point);
  finishDrag(true);
});

document.addEventListener('pointercancel', (event) => {
  if (gesture?.id === event.pointerId) finishDrag();
});

block.addEventListener('lostpointercapture', (event) => {
  if (event.target === block && gesture?.id === event.pointerId) finishDrag();
});

window.addEventListener('blur', () => {
  closeStyleChanges();
  finishDrag();
});
window.addEventListener('scroll', positionWidgetMenu, { passive: true });
window.addEventListener('resize', positionWidgetMenu);

const canvasArea = block.parentElement;
const referenceCanvasWidth = 1478;

function fitCanvas() {
  const style = getComputedStyle(editor);
  const width = editor.clientWidth - parseFloat(style.getPropertyValue('--canvas-closed-inset'))
    - parseFloat(style.getPropertyValue('--canvas-right-inset'));
  const scale = Math.min(1, width / referenceCanvasWidth);
  if (scale <= 0) return;
  editor.style.setProperty('--canvas-scale', scale);
  if (selected && !gesture) renderSelection();
}

const pagesSidebar = editor.querySelector('.left-sidebar');
const pagesRail = pagesSidebar.querySelector('.pages-rail');
const pagesPanel = pagesSidebar.querySelector('.pages-panel');
const pagesList = pagesSidebar.querySelector('.pages-list');
const slideIndicators = pagesSidebar.querySelector('.slide-indicators');
const slideMenu = pagesSidebar.querySelector('.slide-menu');
const pagesHeading = pagesSidebar.querySelector('.pages-heading');
pagesHeading.insertAdjacentHTML('beforeend', `
  ${control('Добавить слайд', glyph('eadd', 'small'), 'pages-add', 'data-slide-action="add"')}
  ${control('Закрепить страницы', glyph('ebfb'), 'pages-pin', 'data-slide-action="pin" aria-pressed="false"')}`);
const pagesAdd = pagesHeading.querySelector('.pages-add');
const pagesPin = pagesHeading.querySelector('.pages-pin');
slideMenu.innerHTML = [
  ['rename', 'Переименовать', 'e698'],
  ['duplicate', 'Дублировать', 'e669'],
  ['hide', 'Скрыть', 'e651'],
  ['delete', 'Удалить', 'eb72'],
].map(([action, label, icon]) =>
  control(label, `${glyph(icon)}<span>${label}</span>`, 'slide-menu-item',
    `data-slide-action="${action}" ${action === 'hide' ? 'disabled' : ''}`)
).join('') + control('Закрыть меню слайда', artwork('bcc75d32161c2d9f.svg'), 'slide-menu-close', 'data-slide-action="close-menu"');

syncWidgetLayers();
let nextSlideId = 1;
const firstSlide = createSlide('Слайд 1', widgets);
const presentation = { slides: [firstSlide], activeId: firstSlide.id, links: new Set() };
const pages = { draft: null, menuId: null, pinned: false, pointer: false, keyboard: false, railOpen: false, dismissed: false };

function createSlide(name, elements, inherited = []) {
  const id = `slide-${nextSlideId++}`;
  for (const { link, widget } of inherited) {
    const member = newLinkedMember(link, widget);
    link.members.set(id, member);
    setMemberBinding(member, link);
  }
  elements.forEach((widget, index) => widget.style.setProperty('--widget-depth', elements.length - index));
  const initial = captureScene(elements, null);
  return { id, name, block: { id: `${id}-block`, scene: initial, initial, history: { undo: [], redo: [] } } };
}

function activeSlide() {
  return presentation.slides.find(slide => slide.id === presentation.activeId);
}

function openSlide(slide) {
  if (!slide || slide.id === presentation.activeId) return;
  finishDrag();
  select(null);
  const previous = activeSlide();
  if (previous) previous.block.scene = captureScene();
  collapsedLayers.clear();
  if (!copiedWidget?.link) copiedWidget = null;
  ignoreDragClick = false;
  presentation.activeId = slide.id;
  block.dataset.slideBlock = slide.block.id;
  restoreScene(slide.block.scene, null);
  syncHistoryButtons();
}

function renderNavigation() {
  const current = presentation.slides.findIndex(slide => slide.id === presentation.activeId);
  const numbers = presentation.slides.map((slide, index) =>
    `<span class="slide-navigation-page"${slide.id === presentation.activeId ? ' aria-current="page"' : ''}>${index + 1}</span>`
  ).join('');
  const arrow = (icon, available) =>
    `<span class="slide-navigation-arrow${available ? ' is-available' : ''}" aria-hidden="true">${glyph(icon)}</span>`;
  for (const widget of widgets) {
    const navigation = widget.querySelector('.slide-navigation');
    if (navigation) navigation.innerHTML = arrow('e9a9', current > 0) + numbers
      + arrow('e9ab', current < presentation.slides.length - 1);
  }
}

function renderPages() {
  slideIndicators.innerHTML = presentation.slides.map(slide =>
    `<span${slide.id === presentation.activeId ? ' data-current' : ''}></span>`
  ).join('');
  pagesList.replaceChildren(...presentation.slides.map(slide => {
    if (pages.draft?.id === slide.id) return nameEditor();
    const row = document.createElement('li');
    row.className = 'slide-row';
    const current = slide.id === presentation.activeId;
    row.toggleAttribute('data-current', current);
    row.innerHTML = `
      <button type="button" class="slide-name" data-slide-action="open" ${current ? 'aria-current="page"' : ''}></button>
      ${control('Команды слайда', glyph('e9d9', 'small'), 'slide-more',
        `data-slide-action="menu" aria-controls="slide-menu" aria-expanded="${pages.menuId === slide.id}"`)}`;
    row.dataset.slide = slide.id;
    row.querySelector('.slide-name').textContent = slide.name;
    row.querySelector('.slide-more').setAttribute('aria-label', `Команды слайда «${slide.name}»`);
    return row;
  }));
  if (pages.draft && !pages.draft.id) pagesList.append(nameEditor());
  slideMenu.querySelector('[data-slide-action="delete"]').disabled = presentation.slides.length === 1;
  syncPagesPanel();
  renderNavigation();
  if (selected && !gesture) renderSelection();
}

function nameEditor() {
  const row = document.createElement('li');
  row.className = 'slide-row slide-name-editor';
  if (pages.draft.id === presentation.activeId) row.setAttribute('aria-current', 'page');
  row.innerHTML = `
    <form class="slide-name-form">
      <input type="text" aria-label="Имя слайда" autocomplete="off" required>
      <button type="submit" class="control slide-name-save" aria-label="Сохранить имя слайда">${glyph('e75e', 'small')}</button>
      ${control('Отменить ввод имени', glyph('e66c'), 'slide-name-cancel', 'data-slide-action="cancel"')}
    </form>`;
  row.querySelector('input').value = pages.draft.name;
  return row;
}

function syncPagesPanel() {
  const open = pages.pinned || (!pages.dismissed && (pages.pointer || pages.keyboard || pages.railOpen)) || !!pages.draft || !!pages.menuId;
  pagesSidebar.toggleAttribute('data-expanded', open);
  pagesRail.setAttribute('aria-expanded', String(open));
  pagesPanel.inert = !open;
}

function showSlideMenu(id, focus = false) {
  pagesList.querySelector('[aria-expanded="true"]')?.setAttribute('aria-expanded', 'false');
  pages.menuId = id;
  slideMenu.hidden = !id;
  if (id) {
    const trigger = pagesList.querySelector(`[data-slide="${id}"] .slide-more`);
    trigger.setAttribute('aria-expanded', 'true');
    positionSlideMenu();
    if (focus) slideMenu.querySelector('.slide-menu-item').focus();
  }
  syncPagesPanel();
}

function positionSlideMenu() {
  if (!pages.menuId) return;
  const trigger = pagesList.querySelector(`[data-slide="${pages.menuId}"] .slide-more`);
  const panelRect = pagesPanel.getBoundingClientRect();
  const top = trigger.getBoundingClientRect().top - panelRect.top - 10;
  slideMenu.style.top = `${Math.max(0, Math.min(top, pagesPanel.clientHeight - slideMenu.offsetHeight))}px`;
}

function nameTaken(name, exceptId) {
  return presentation.slides.some(slide => slide.id !== exceptId
    && slide.name.toLocaleLowerCase('ru') === name.toLocaleLowerCase('ru'));
}

function startSlideName(slide) {
  if (pages.draft) {
    showSlideMenu(null);
    pagesList.querySelector('input').focus();
    return;
  }
  let number = presentation.slides.length + 1;
  while (!slide && nameTaken(`Слайд ${number}`)) number++;
  pages.draft = { id: slide?.id, name: slide?.name ?? `Слайд ${number}` };
  showSlideMenu(null);
  renderPages();
  const input = pagesList.querySelector('input');
  input.focus();
  input.setSelectionRange(input.value.length, input.value.length);
}

function blankSlideWidgets() {
  return ['heading', 'text'].map(type => {
    const widget = document.createElement('div');
    widget.className = `widget ${type} scene-object empty-slide-widget`;
    widget.dataset.object = `widget-${nextWidgetId++}`;
    widget.dataset.widgetType = type;
    const content = document.createElement(type === 'heading' ? 'h1' : 'ul');
    content.dataset.placeholder = type === 'heading' ? 'Заголовок 1' : 'Введите текст';
    widget.append(content);
    widget.insertAdjacentHTML('beforeend', `<button type="button" class="widget-target" aria-label="Выбрать ${labels[type]}" aria-pressed="false"></button>`);
    return widget;
  });
}

function addBlankSlide(name) {
  const inherited = [...presentation.links].reverse().filter(link => link.placement.state === 'linked')
    .map(link => ({ link, widget: cloneWidget(link.template, link.geometry.angle) }));
  const slide = createSlide(name, [...inherited.map(({ widget }) => widget), ...blankSlideWidgets()], inherited);
  presentation.slides.push(slide);
  openSlide(slide);
}

function duplicateSlide(slide) {
  finishDrag();
  const scene = slide === activeSlide() ? captureScene() : slide.block.scene;
  const inherited = [];
  const local = [];
  for (const entry of scene.entries) {
    const widget = cloneWidget(entry.widget, entry.angle);
    const link = widgetLinks.get(entry.widget);
    widget.style.cssText = entry.style;
    widget.toggleAttribute('data-resized', entry.resized);
    if (link) inherited.push({ link, widget });
    else local.push(widget);
  }
  let name = `${slide.name} (Копия)`;
  for (let number = 2; nameTaken(name); number++) name = `${slide.name} (Копия ${number})`;
  const copy = createSlide(name, [...inherited.map(({ widget }) => widget), ...local], inherited);
  presentation.slides.splice(presentation.slides.indexOf(slide) + 1, 0, copy);
  openSlide(copy);
}

function deleteSlide(slide) {
  if (presentation.slides.length === 1) return;
  const index = presentation.slides.indexOf(slide);
  presentation.slides.splice(index, 1);
  for (const link of presentation.links) link.members.delete(slide.id);
  if (slide.id === presentation.activeId) openSlide(presentation.slides[index] ?? presentation.slides[index - 1]);
}

pagesList.addEventListener('submit', event => {
  event.preventDefault();
  if (!pages.draft || !event.target.matches('.slide-name-form')) return;
  const input = event.target.querySelector('input');
  const name = input.value.trim();
  input.setCustomValidity(!name ? 'Введите имя слайда' :
    nameTaken(name, pages.draft.id) ? 'Слайд с таким именем уже есть' : '');
  if (!input.reportValidity()) return;

  const slide = presentation.slides.find(entry => entry.id === pages.draft.id);
  pages.draft = null;
  if (slide) {
    slide.name = name;
  } else {
    addBlankSlide(name);
    pages.dismissed = !pages.pinned;
    pages.keyboard = false;
  }
  renderPages();
  if (slide || pages.pinned) pagesList.querySelector(`[data-slide="${(slide ?? activeSlide()).id}"] .slide-name`)?.focus();
});
pagesList.addEventListener('input', event => {
  event.target.setCustomValidity('');
  pages.draft.name = event.target.value;
});
pagesList.addEventListener('scroll', positionSlideMenu);

pagesSidebar.addEventListener('pointerenter', event => {
  if (event.pointerType === 'touch') return;
  pages.pointer = true;
  syncPagesPanel();
});
pagesSidebar.addEventListener('pointerleave', () => {
  pages.pointer = false;
  pages.dismissed = false;
  syncPagesPanel();
});
pagesSidebar.addEventListener('focusin', event => {
  pages.keyboard = event.target.matches(':focus-visible') && event.target !== pagesRail;
  syncPagesPanel();
});
pagesSidebar.addEventListener('focusout', event => {
  if (pagesSidebar.contains(event.relatedTarget)) return;
  pages.keyboard = false;
  syncPagesPanel();
});
pagesRail.addEventListener('click', () => {
  pages.railOpen = true;
  pages.dismissed = false;
  syncPagesPanel();
  pagesAdd.focus();
});

function closeSlideMenu(returnFocus) {
  const trigger = pagesList.querySelector('[aria-expanded="true"]');
  if (returnFocus) trigger?.focus();
  showSlideMenu(null);
}

pagesSidebar.addEventListener('click', event => {
  const button = event.target.closest('[data-slide-action]');
  if (!button) return;
  const action = button.dataset.slideAction;
  const id = button.closest('[data-slide]')?.dataset.slide ?? pages.menuId;
  const slide = presentation.slides.find(entry => entry.id === id);
  switch (action) {
    case 'pin':
      pages.pinned = !pages.pinned;
      finishDrag();
      editor.toggleAttribute('data-pages-pinned', pages.pinned);
      pagesPin.setAttribute('aria-pressed', String(pages.pinned));
      pagesPin.setAttribute('aria-label', pages.pinned ? 'Открепить страницы' : 'Закрепить страницы');
      pagesPin.innerHTML = glyph(pages.pinned ? 'ebfa' : 'ebfb');
      fitCanvas();
      syncPagesPanel();
      break;
    case 'menu':
      showSlideMenu(pages.menuId === id ? null : id, event.detail === 0);
      break;
    case 'close-menu':
      closeSlideMenu(true);
      break;
    case 'add':
    case 'rename':
      startSlideName(action === 'rename' ? slide : null);
      break;
    case 'cancel': {
      const { id: editedId } = pages.draft;
      pages.draft = null;
      renderPages();
      (editedId ? pagesList.querySelector(`[data-slide="${editedId}"] .slide-more`) : pagesAdd)?.focus();
      break;
    }
    case 'open':
      showSlideMenu(null);
      openSlide(slide);
      renderPages();
      pagesList.querySelector(`[data-slide="${id}"] .slide-name`)?.focus();
      break;
    case 'duplicate':
    case 'delete':
      if (pages.draft?.id === id) pages.draft = null;
      showSlideMenu(null);
      if (action === 'duplicate') duplicateSlide(slide);
      else deleteSlide(slide);
      renderPages();
      pagesList.querySelector('[aria-current="page"]')?.focus();
      break;
  }
});

document.addEventListener('pointerdown', event => {
  if (pages.railOpen && !pagesSidebar.contains(event.target)) {
    pages.railOpen = false;
    syncPagesPanel();
  }
  if (pages.menuId && !slideMenu.contains(event.target) && !event.target.closest('.slide-more')) showSlideMenu(null);
});
pagesSidebar.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  if (pages.menuId) closeSlideMenu(true);
  else if (pages.draft) pagesList.querySelector('.slide-name-cancel')?.click();
  else if (!pages.pinned) {
    pages.railOpen = false;
    pages.dismissed = true;
    pagesRail.focus();
    syncPagesPanel();
  }
});

block.dataset.slideBlock = firstSlide.block.id;
fitCanvas();
new ResizeObserver(() => {
  fitCanvas();
  positionSlideMenu();
}).observe(canvasArea);
renderPages();
renderSelection();
