import { alignmentGuides, anchors, blockSpace, gridAutoHeight, gridSize, preferGrid, snapCoordinate, snapGridCoordinate, snapPosition, snapResizeSize, GRID_STEP } from './magnets.js?v=adaptive-grid-1';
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
// Presentation-wide visual preferences are deliberately outside the scene/history.
const magnetOptions = document.querySelector('#magnet-options');
magnetOptions.addEventListener('change', event => {
  const { name, value } = event.target;
  if (name === 'magnet-width') editor.style.setProperty('--magnet-width', `${value}px`);
  else if (name === 'magnet-color') editor.style.setProperty('--magnet-color', value);
  else if (name === 'magnet-style') editor.dataset.magnetStyle = value;
});
let widgets = [...widgetContent.children];
for (const widget of widgets) widget.dataset.widgetType ||= widget.dataset.object;

const layersTrigger = editor.querySelector('[data-layers-trigger]');
const layersAnchor = layersTrigger.parentElement;
const layersPanel = layersAnchor.querySelector('.layers-panel');
const layersTree = layersPanel.querySelector('.layers-tree');
const undoButton = editor.querySelector('[data-history="undo"]');
const redoButton = editor.querySelector('[data-history="redo"]');
const resetButton = editor.querySelector('[data-reset-scene]');
const resetMenu = document.createElement('section');
resetMenu.id = 'reset-menu';
resetMenu.className = 'reset-menu';
resetMenu.setAttribute('aria-label', 'Сбросить изменения');
resetMenu.hidden = true;
resetMenu.innerHTML = `<header><span>Сбросить изменения</span>
  ${control('Закрыть меню сброса', artwork('98d5130d27aaba31.svg') + artwork('3f4dae7daf4e0c82.svg') + artwork('62230663aa02333f.svg'), 'reset-menu-close', 'data-reset-choice="cancel"')}</header>
  <div class="reset-menu-items"><button type="button" data-reset-choice="slide">Текущего слайда</button>
  <button type="button" data-reset-choice="presentation">Всей презентации</button></div>`;
editor.append(resetMenu);
resetButton.setAttribute('aria-controls', resetMenu.id);
resetButton.setAttribute('aria-expanded', 'false');

function closeResetMenu(focus = false) {
  resetMenu.hidden = true;
  resetButton.setAttribute('aria-expanded', 'false');
  if (focus) resetButton.focus({ preventScroll: true });
}

function positionResetMenu() {
  if (resetMenu.hidden) return;
  const surface = editor.getBoundingClientRect();
  const button = resetButton.getBoundingClientRect();
  resetMenu.style.left = `${Math.max(0, Math.min(button.left - surface.left, editor.clientWidth - 270))}px`;
  resetMenu.style.top = '4px';
}

function toggleResetMenu(keyboard) {
  if (!resetMenu.hidden) return closeResetMenu(keyboard);
  closeWidgetMenu();
  resetMenu.hidden = false;
  resetButton.setAttribute('aria-expanded', 'true');
  positionResetMenu();
  if (keyboard) resetMenu.querySelector('[data-reset-choice="slide"]').focus();
}
document.addEventListener('pointerdown', event => {
  if (!resetMenu.hidden && !resetMenu.contains(event.target) && !resetButton.contains(event.target)) closeResetMenu();
});
window.addEventListener('resize', positionResetMenu);

for (const line of block.querySelectorAll('h1, li')) {
  const probe = document.createElement('span');
  probe.className = 'baseline-probe';
  probe.setAttribute('aria-hidden', 'true');
  line.prepend(probe);
}

const labels = {
  block: 'Блок', heading: 'Заголовок',
  text: 'Текст', button: 'Кнопка', image: 'Изображение', navigation: 'Навигация',
  'horizontal-stack': 'Горизонтальный стек', 'vertical-stack': 'Вертикальный стек', 'layout-block': 'Блок', multiple: 'Выбранные виджеты',
};

const back = control('Назад', glyph('e9a9'), 'toolbar-icon', 'data-back');
const settings = visualControl('Настройки', glyph('e75d'), 'toolbar-icon');
const remove = control('Удалить', glyph('eb72'), 'toolbar-icon delete', 'data-delete-widget disabled');
const more = control('Три точки', glyph('eab4'), 'toolbar-icon',
  'data-widget-menu aria-controls="widget-menu" aria-expanded="false"');
const clickAction = visualControl('По клику', glyph('eb7e'), 'toolbar-icon');
const position = visualControl('Положение', glyph('e63e'), 'toolbar-icon');
const placementTool = control('Разместить на всех страницах', glyph('ea39'), 'toolbar-icon', 'data-widget-placement');
const combineTool = control('Объединить', glyph('ebd1'), 'toolbar-icon', 'data-combine');

const toolbarIcon = (label, code) => visualControl(label, glyph(code), 'toolbar-icon');
const toolbarAsset = (label, file) => visualControl(label, artwork(file), 'toolbar-icon');
const swatch = (className) => visualControl('Выбрать цвет', `<span class="swatch ${className}"></span>`, 'toolbar-icon');
const stackGroups = {
  direction: { label: 'Направление', options: [['columns', 'Колонки', 'eaee'], ['rows', 'Строки', 'eac3']] },
  horizontal: { label: 'Положение по горизонтали', options: [['start', 'Слева', 'ebc2'], ['center', 'По центру', 'ebc5'], ['end', 'Справа', 'ebc1']] },
  vertical: { label: 'Положение по вертикали', options: [['start', 'Сверху', 'ebc3'], ['center', 'По центру', 'ebc6'], ['end', 'Снизу', 'ebc4']] },
};
const stackTools = Object.entries(stackGroups).map(([group, spec]) =>
  control(spec.label, glyph(spec.options[0][2]), 'toolbar-icon', `data-stack-setting="${group}" aria-haspopup="menu" aria-expanded="false" aria-controls="stack-menu"`));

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
    toolbarIcon('Шрифт', 'e764'), swatch('ink'),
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
  navigation: [back, swatch('ink'),
    visualControl('Дополнительный текст', `<span>Дополнительный текст</span>${glyph('e9aa', 'small')}`, 'toolbar-style'),
    toolbarIcon('Шрифт', 'e764'), settings, position, remove, more],
  'horizontal-stack': [back, ...stackTools, settings, position, remove, more],
  'vertical-stack': [back, ...stackTools, settings, position, remove, more],
  'layout-block': [back, settings, position, remove, more],
  multiple: [back, combineTool, remove, more],
};
for (const [type, tools] of Object.entries(toolbars)) {
  if (type !== 'block' && type !== 'multiple' && tools.includes(settings) && !tools.includes(placementTool))
    tools.splice(tools.indexOf(settings) + 1, 0, placementTool);
}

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
const stackMenu = document.createElement('section');
stackMenu.className = 'stack-menu';
stackMenu.id = 'stack-menu';
stackMenu.hidden = true;
stackMenu.setAttribute('role', 'menu');
stackMenu.innerHTML = `<div class="stack-menu-rows"></div>${control('Закрыть меню стека', artwork('bcc75d32161c2d9f.svg'), 'widget-menu-close', 'data-stack-close')}`;
editor.append(stackMenu);
let stackMenuGroup = null;

function stackOptions(state, group) {
  const options = stackGroups[group].options;
  const distribution = state.direction === 'columns' ? 'horizontal' : 'vertical';
  if (group === distribution) {
    const icons = group === 'horizontal' ? ['ebc7', 'ebc8', 'ebc9'] : ['ebfc', 'ebfd', 'ebfe'];
    return [...options, ...['В края', 'В края с отступом', 'С равным отступом'].map((label, index) => [null, label, icons[index]])];
  }
  if (group === 'vertical' && state.direction === 'columns') return [...options, [null, 'По базовой', 'ebcf']];
  return options;
}

function syncStackControls(widget) {
  const state = stackState(widget);
  if (!state) return;
  toolbar.dataset.widgetType = widget.dataset.widgetType;
  toolbar.setAttribute('aria-label', `Тулбар — ${labels[widget.dataset.widgetType]}`);
  for (const [group, spec] of Object.entries(stackGroups)) {
    const button = toolbar.querySelector(`[data-stack-setting="${group}"]`);
    const [, label, icon] = spec.options.find(([value]) => value === state[group]);
    button?.setAttribute('aria-label', `${spec.label}: ${label}`);
    if (button) button.innerHTML = glyph(icon);
  }
}

function closeStackMenu(focus = false) {
  if (stackMenu.hidden) return;
  const trigger = toolbar.querySelector(`[data-stack-setting="${stackMenuGroup}"]`);
  trigger?.setAttribute('aria-expanded', 'false');
  stackMenu.hidden = true;
  stackMenuGroup = null;
  if (focus) trigger?.focus();
}

function positionStackMenu() {
  if (stackMenu.hidden) return;
  const anchor = toolbar.querySelector(`[data-stack-setting="${stackMenuGroup}"]`);
  if (!anchor) return closeStackMenu();
  const a = anchor.getBoundingClientRect();
  const surface = editor.getBoundingClientRect();
  const bar = toolbar.getBoundingClientRect();
  const above = bar.top - 4 - stackMenu.offsetHeight;
  const below = bar.bottom + 4;
  const y = below + stackMenu.offsetHeight <= Math.min(window.innerHeight, surface.bottom) || above < surface.top ? below : above;
  stackMenu.style.left = `${Math.max(8, Math.min(a.left - surface.left - 17, editor.clientWidth - stackMenu.offsetWidth - 22))}px`;
  stackMenu.style.top = `${Math.max(0, Math.min(y, window.innerHeight - stackMenu.offsetHeight) - surface.top)}px`;
}

function openStackMenu(group, keyboard = false) {
  const state = stackState(objects.get(selected));
  if (!state) return;
  const alreadyOpen = stackMenuGroup === group && !stackMenu.hidden;
  closeWidgetMenu();
  if (alreadyOpen) return;
  stackMenuGroup = group;
  stackMenu.dataset.group = group;
  stackMenu.dataset.direction = state.direction;
  stackMenu.setAttribute('aria-label', stackGroups[group].label);
  stackMenu.querySelector('.stack-menu-rows').innerHTML = stackOptions(state, group).map(([value, label, icon]) => {
    const active = value === state[group];
    return control(label, glyph(icon) + `<span>${label}</span><span class="stack-radio">${active
      ? artwork('5848720ea9a1f8f0.svg') : artwork('c9dc37cdcc37d552.svg') + artwork('4414f5d52b770d96.svg')}</span>`,
      'widget-menu-item', `role="menuitemradio" aria-checked="${active}" ${value ? `data-stack-value="${value}"` : 'disabled'}`);
  }).join('');
  stackMenu.hidden = false;
  toolbar.querySelector(`[data-stack-setting="${group}"]`)?.setAttribute('aria-expanded', 'true');
  positionStackMenu();
  if (keyboard) stackMenu.querySelector('[aria-checked="true"]')?.focus();
}

stackMenu.addEventListener('click', event => {
  const option = event.target.closest('[data-stack-value]');
  if (option) {
    const group = stackMenuGroup;
    closeStackMenu(event.detail === 0);
    changeStackSetting(objects.get(selected), group, option.dataset.stackValue);
  } else if (event.target.closest('[data-stack-close]')) closeStackMenu(true);
});
const combineMenu = document.createElement('section');
combineMenu.className = 'combine-menu';
combineMenu.hidden = true;
combineMenu.setAttribute('aria-label', 'Объединить в');
combineMenu.innerHTML = `<header><span>Объединить в</span>${control('Закрыть', artwork('98d5130d27aaba31.svg') +
  artwork('3f4dae7daf4e0c82.svg') + artwork('62230663aa02333f.svg'), 'combine-close', 'data-combine-close')}</header>`
  + [['horizontal-stack', 'Горизонтальный стек', 'eaee'], ['vertical-stack', 'Вертикальный стек', 'eac3'], ['layout-block', 'Блок', 'ea80']]
    .map(([type, label, icon]) => control(label, glyph(icon) + `<span>${label}</span>`, 'widget-menu-item', `data-combine-type="${type}"`)).join('');
editor.append(combineMenu);
let combineAnchor;

function closeCombineMenu() {
  combineMenu.hidden = true;
  combineAnchor = null;
  widgetMenu.removeAttribute('data-submenu-right');
}

function positionCombineMenu() {
  if (combineMenu.hidden || !combineAnchor) return;
  const anchor = combineAnchor.getBoundingClientRect();
  const surface = editor.getBoundingClientRect();
  const direct = combineMenu.hasAttribute('data-direct');
  let x, y;
  if (direct) {
    x = anchor.left - surface.left - 14;
    y = anchor.bottom + 6;
    if (y + combineMenu.offsetHeight > window.innerHeight) y = anchor.top - 6 - combineMenu.offsetHeight;
  } else {
    const menu = widgetMenu.getBoundingClientRect();
    const left = menu.left - surface.left - combineMenu.offsetWidth;
    const opensRight = left < 8;
    x = opensRight ? menu.right - surface.left : left;
    y = anchor.top - 4;
    widgetMenu.toggleAttribute('data-submenu-right', opensRight);
  }
  combineMenu.style.left = `${Math.max(8, Math.min(x, editor.clientWidth - combineMenu.offsetWidth - 8))}px`;
  combineMenu.style.top = `${Math.max(0, Math.min(y, window.innerHeight - combineMenu.offsetHeight) - surface.top)}px`;
}

function openCombineMenu(anchor, direct = false) {
  if (!canCombine()) return;
  if (direct) closeWidgetMenu();
  combineMenu.toggleAttribute('data-direct', direct);
  combineAnchor = anchor;
  combineMenu.hidden = false;
  positionCombineMenu();
}

combineMenu.addEventListener('click', event => {
  const type = event.target.closest('[data-combine-type]')?.dataset.combineType;
  if (type) {
    closeWidgetMenu();
    combineWidgets(type);
  } else if (event.target.closest('[data-combine-close]')) closeWidgetMenu();
});
widgetMenu.addEventListener('pointerover', event => {
  const trigger = event.target.closest('[data-widget-command="combine"]');
  if (trigger && !trigger.disabled) openCombineMenu(trigger);
});
widgetMenu.addEventListener('pointerout', event => {
  if (!combineMenu.hidden && !combineMenu.hasAttribute('data-direct') &&
      !widgetMenu.contains(event.relatedTarget) && !combineMenu.contains(event.relatedTarget)) closeCombineMenu();
});
combineMenu.addEventListener('pointerleave', event => {
  if (!combineMenu.hasAttribute('data-direct') && !widgetMenu.contains(event.relatedTarget)) closeCombineMenu();
});

function closeWidgetMenu(restoreFocus = false) {
  closeStackMenu();
  closeCombineMenu();
  if (widgetMenu.hidden) return;
  widgetMenu.hidden = true;
  const trigger = toolbar.querySelector('[data-widget-menu]');
  trigger?.setAttribute('aria-expanded', 'false');
  if (restoreFocus) trigger?.focus();
}

function positionWidgetMenu() {
  positionStackMenu();
  if (widgetMenu.hidden) {
    positionCombineMenu();
    return;
  }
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
  positionCombineMenu();
}

function renderWidgetMenu() {
  const widget = objects.get(selected);
  const type = selectedMany.length ? 'multiple' : widget?.dataset.widgetType;
  const shared = widgetLinks.has(widget);
  const expanded = widgetMenuExpander.getAttribute('aria-expanded') === 'true';
  const stack = stackState(widget);
  const stackRows = stack ? Object.entries(stackGroups).map(([group, spec]) => {
    const [, label, icon] = spec.options.find(([value]) => value === stack[group]);
    return [label, icon, `stack-${group}`];
  }) : [];
  const rows = type === 'multiple' ? [
    ['Объединить в', 'ebd1', 'combine', true], ...widgetMenuStandard,
  ] : [
    ...(widgetMenuTypes[type] ?? []), ...stackRows,
    ['Настроить', type === 'button' ? 'e75d' : 'e61b'],
    [shared ? 'Разместить на текущей странице' : 'Разместить на всех страницах', shared ? 'e732' : 'ea39', 'placement'],
    ['Переместить', 'e61a', null, true], ['Выровнять', 'e63e', null, true], ['Слои', 'ebf9', null, true],
    ...(expanded ? widgetMenuStandard : []),
  ];
  widgetMenu.toggleAttribute('data-shared', shared);
  widgetMenu.toggleAttribute('data-multiple', type === 'multiple');
  widgetMenuExpander.hidden = type === 'multiple';
  widgetMenuRows.innerHTML = rows.map(([label, icon, command, submenu]) => {
    const enabled = command && (command !== 'combine' || canCombine()) &&
      (command !== 'paste' || pasteAnchor()) && (command !== 'delete' || canDeleteWidget(widget));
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
  if (keyboard) widgetMenuRows.querySelector('button:enabled')?.focus();
}

widgetMenu.addEventListener('click', event => {
  const action = event.target.closest('[data-widget-command]')?.dataset.widgetCommand;
  if (!action) return;
  if (action.startsWith('stack-')) {
    openStackMenu(action.slice(6), event.detail === 0);
  } else if (action === 'combine') {
    openCombineMenu(event.target.closest('[data-widget-command="combine"]'));
  } else if (action === 'expand') {
    const expanded = widgetMenuExpander.getAttribute('aria-expanded') === 'true';
    widgetMenuExpander.setAttribute('aria-expanded', String(!expanded));
    renderWidgetMenu();
  } else if (action === 'placement') {
    closeWidgetMenu();
    toggleWidgetPlacement(objects.get(selected));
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

let renderedGridGeometry;
function renderDragGrid(space = blockSpace(block)) {
  if (renderedGridGeometry === space.gridLines) return;
  renderedGridGeometry = space.gridLines;
  grid.classList.toggle('edge-grid', Boolean(renderedGridGeometry));
  grid.replaceChildren();
  if (!renderedGridGeometry) return;
  const fragment = document.createDocumentFragment();
  for (const axis of ['x', 'y']) {
    for (const { coordinate, isMajor } of renderedGridGeometry[axis]) {
      const line = document.createElement('span');
      line.className = `grid-line ${axis === 'x' ? 'vertical' : 'horizontal'}${isMajor ? ' major' : ''}`;
      line.style.setProperty('--grid-position', `${coordinate}px`);
      fragment.append(line);
    }
  }
  grid.append(fragment);
}

const gridOptions = document.querySelector('#grid-options');
gridOptions.addEventListener('change', event => {
  if (event.target.name !== 'grid-mode') return;
  if (gesture) finishDrag();
  block.dataset.gridMode = event.target.value;
  renderDragGrid();
});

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
let selectedMany = [];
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
  const serialize = ({ widget, children, ...state }) => [widget.dataset.object, state, children?.map(serialize)];
  const key = JSON.stringify(entries.map(serialize));
  return { entries, selected: selection, key };
}

function captureWidget(widget) {
  geometryStyle.cssText = widget.style.cssText;
  geometryStyle.removeProperty('--widget-depth');
  const entry = { widget, style: geometryStyle.cssText, resized: widget.hasAttribute('data-resized'), angle: widgetAngle(widget) };
  const stack = stackState(widget);
  if (stack) entry.stack = stack;
  const content = widget.querySelector(':scope > .container-children');
  if (content) entry.children = [...content.children].map(captureWidget);
  return entry;
}

function currentSelection() {
  return selectedMany.length ? selectedMany.map(widget => widget.dataset.object) : selected;
}

function selectedWidgets() {
  return selectedMany.length ? selectedMany : widgets.filter(widget => widget.dataset.object === selected);
}

function captureScene(elements = widgets, selection = currentSelection()) {
  return sceneSnapshot(elements.map(captureWidget), selection);
}

function restoreWidgetEntry(entry) {
  const { widget, style, resized, angle, children, stack } = entry;
  widget.style.cssText = style;
  setWidgetAngle(widget, angle);
  widget.toggleAttribute('data-resized', resized);
  if (stack) setStackState(widget, stack);
  if (children) {
    children.forEach(restoreWidgetEntry);
    widget.querySelector(':scope > .container-children').replaceChildren(...children.map(child => child.widget));
  }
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
  for (const entry of saved.entries) {
    const { widget } = entry;
    objects.set(widget.dataset.object, widget);
    restoreWidgetEntry(entry);
    const link = widgetLinks.get(widget);
    if (link) applyLinkedGeometry(widget, link.geometry);
  }
  syncWidgetLayers();
  renderNavigation();

  hovered = null;
  const valid = preferred === null || (Array.isArray(preferred)
    ? preferred.some(id => objects.has(id)) : objects.has(preferred));
  restoreSelection(valid ? preferred : saved.selected);
  renderLayers();
  renderSelection();
}

function syncHistoryButtons(currentKey) {
  const { history, initial } = activeSlide().block;
  undoButton.disabled = !history.undo.length;
  redoButton.disabled = !history.redo.length;
  const modified = (currentKey ?? captureScene().key) !== initial.key;
  resetButton.disabled = !modified && presentation.slides.length === 1 && presentation.slides[0] === firstSlide
    && firstSlide.name === firstSlideName && !history.undo.length
    && ![...presentation.links].some(link => link.placement.state === 'linked');
}

function recordChange(before, paste, metadata = {}) {
  const after = captureScene();
  if (before.key === after.key) return;
  addHistoryChange({ before, after, paste, ...metadata }, after.key);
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
    const stackChanged = from && JSON.stringify(from.stack) !== JSON.stringify(to.stack);
    if (from && (from.style !== to.style || from.angle !== to.angle || from.resized !== to.resized || stackChanged)) {
      geometryStyle.cssText = current.style;
      const beforeStyle = document.createElement('span').style;
      const afterStyle = document.createElement('span').style;
      beforeStyle.cssText = from.style;
      afterStyle.cssText = to.style;
      for (const property of new Set([...beforeStyle, ...afterStyle])) {
        const value = afterStyle.getPropertyValue(property);
        if (value !== beforeStyle.getPropertyValue(property)) geometryStyle.setProperty(property, value);
      }
      return [{ ...current, ...(stackChanged ? { stack: to.stack, children: to.children } : {}), style: geometryStyle.cssText,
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
  restoreScene(sceneSnapshot(entries, saved.selected), restoringWidget ? saved.selected : currentSelection());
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
  if (change.paste) {
    const { counts, slideId, count } = change.paste;
    counts.set(slideId, count + (undoing ? 0 : 1));
  }
  // Magnetic guides are transient gesture feedback, not part of history.
  renderSelection();
  syncHistoryButtons();
}

function resetScene() {
  finishDrag();
  closeWidgetMenu();
  closeResetMenu();
  const { history } = activeSlide().block;
  // Undo the structural operations originating on this slide before rebuilding its baseline.
  // A promoted container must be retired on every slide before its children can become roots.
  for (const change of [...history.undo].reverse()) {
    if (change.resetGrouping) change.resetGrouping();
    else if (change.groupContainer) discardGroupLinks(change.groupContainer);
  }
  const { initial } = activeSlide().block;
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
  activeSlide().block.scene = captureScene();
  syncHistoryButtons();
}

function discardGroupLinks(container) {
  const family = new Set([container]);
  const links = new Set();
  let changed;
  do {
    changed = false;
    for (const link of presentation.links) {
      if (links.has(link) || ![...link.members.values()].some(member => family.has(member.widget))) continue;
      links.add(link);
      for (const member of link.members.values()) family.add(member.widget);
      changed = true;
    }
  } while (changed);
  for (const link of [...links].reverse()) applyWidgetPlacement(link, { state: 'deleted' });
}

function resetPresentation() {
  finishDrag();
  closeResetMenu();
  closeWidgetMenu();
  select(null);
  for (const link of presentation.links) {
    for (const member of link.members.values()) {
      setMemberBinding(member, null);
      removedSharedWidgets.delete(member.widget);
    }
  }
  presentation.links.clear();
  presentation.slides = [firstSlide];
  presentation.activeId = firstSlide.id;
  firstSlide.name = firstSlideName;
  firstSlide.block.initial = pristineScene;
  firstSlide.block.scene = pristineScene;
  firstSlide.block.history = { undo: [], redo: [] };
  block.dataset.slideBlock = firstSlide.block.id;
  nextSlideId = 2;
  nextWidgetId = 1;
  nextLinkId = 1;
  copiedWidget = null;
  collapsedLayers.clear();
  pages.draft = null;
  pages.menuId = null;
  pages.pinned = false;
  pages.railOpen = false;
  pages.keyboard = false;
  pages.dismissed = true;
  slideMenu.hidden = true;
  editor.removeAttribute('data-pages-pinned');
  pagesPin.setAttribute('aria-pressed', 'false');
  pagesPin.setAttribute('aria-label', 'Закрепить слайды');
  pagesPin.innerHTML = glyph('ebfb', 'small');
  restoreScene(pristineScene, null);
  fitCanvas();
  renderPages();
  syncHistoryButtons();
}

function linkedGeometry(widget) {
  const { x, y } = blockSpace(block).rect(widget);
  const style = Object.fromEntries([...widget.style].filter(name => name.startsWith('--resize-'))
    .map(name => [name, widget.style.getPropertyValue(name)]));
  const geometry = { position: { x, y }, size: { resized: widget.hasAttribute('data-resized'), style }, angle: widgetAngle(widget) };
  const stack = stackState(widget);
  if (stack) {
    geometry.layout = {
      stack, width: widget.style.getPropertyValue('--container-width'), height: widget.style.getPropertyValue('--container-height'),
      positions: [...widget.querySelector(':scope > .container-children').children].map(child => ({
        x: parseFloat(child.style.left), y: parseFloat(child.style.top),
      })),
    };
  }
  return geometry;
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
  if (geometry.layout) {
    style.setProperty('--container-width', geometry.layout.width);
    style.setProperty('--container-height', geometry.layout.height);
  }
}

function applyLinkedGeometry(widget, geometry) {
  writeLinkedGeometry(widget.style, geometry);
  widget.toggleAttribute('data-resized', geometry.size.resized);
  setWidgetAngle(widget, geometry.angle);
  if (geometry.layout) {
    setStackState(widget, geometry.layout.stack);
    [...widget.querySelector(':scope > .container-children').children].forEach((child, index) => {
      setWidgetPosition(child.style, geometry.layout.positions[index]);
    });
  }
}

function entryWithLinkedGeometry(entry, geometry) {
  geometryStyle.cssText = entry.style;
  writeLinkedGeometry(geometryStyle, geometry);
  geometryStyle.rotate = geometry.angle ? `${geometry.angle}deg` : '';
  const result = { ...entry, style: geometryStyle.cssText, resized: geometry.size.resized, angle: geometry.angle };
  if (geometry.layout) {
    result.stack = geometry.layout.stack;
    result.children = entry.children.map((child, index) => {
      geometryStyle.cssText = child.style;
      setWidgetPosition(geometryStyle, geometry.layout.positions[index]);
      return { ...child, style: geometryStyle.cssText };
    });
  }
  return result;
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
    if (patch.layout) renderLayers();
    renderSelection();
  } });
}

function recordGroupMove(elements, before) {
  const revisions = [];
  for (const widget of elements) {
    const link = widgetLinks.get(widget);
    if (!link) continue;
    const { position } = linkedGeometry(widget);
    if (JSON.stringify(position) === JSON.stringify(link.geometry.position)) continue;
    const revision = { patch: { position }, applied: true };
    link.geometryChanges.push(revision);
    updateLinkGeometry(link);
    revisions.push({ link, revision });
  }
  const after = captureScene();
  if (before.key === after.key && !revisions.length) return;
  addHistoryChange({ applyShared(undoing) {
    for (const { link, revision } of revisions) {
      revision.applied = !undoing;
      updateLinkGeometry(link);
    }
    restoreLocalChange(undoing ? before : after, undoing ? after : before);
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
    const show = isLinked || (placement.state === 'local' && slide.id === placement.slideId)
      || (placement.state === 'original' && slide.id === link.sourceId);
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
  const next = state === 'local' ? { state, slideId: presentation.activeId } : { state };
  const selectedAtStart = selected;
  applyWidgetPlacement(link, next);
  addHistoryChange({ applyShared(undoing) {
    if (link.placement !== (undoing ? next : previous)) return;
    if ([...link.members.values()].some(({ widget }) => widgetLinks.has(widget) && widgetLinks.get(widget) !== link)) return;
    applyWidgetPlacement(link, undoing ? previous : next);
    if (undoing && state === 'deleted' && objects.has(selectedAtStart)) select(selectedAtStart);
  } });
}

function createWidgetLink(widget) {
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
  return link;
}

function toggleWidgetPlacement(widget) {
  const existing = widgetLinks.get(widget);
  if (existing) {
    recordWidgetPlacement(existing, 'local');
    return;
  }
  const link = createWidgetLink(widget);
  recordWidgetPlacement(link, 'linked');
}

const layerIcons = { block: 'ea80', heading: 'eac9', text: 'eac9', button: 'eb7e', image: 'e9a3', navigation: 'ebb9',
  'horizontal-stack': 'eaee', 'vertical-stack': 'eac3', 'layout-block': 'ea80' };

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
      <button type="button" class="layer-name" data-layer-select="${id}" aria-pressed="${selected === id || selectedMany.includes(element)}">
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
  const sources = selectedWidgets();
  if (!sources.length) return false;
  const space = blockSpace(block);
  copiedWidget = { slideId: presentation.activeId, counts: new Map(), items: sources.map(source => ({
    source, template: source.cloneNode(true), angle: widgetAngle(source),
    position: space.rect(source), link: widgetLinks.get(source),
  })) };
  if (!widgetMenu.hidden) renderWidgetMenu();
  return true;
}

function cloneWidget(source, angle) {
  const widget = source.cloneNode(true);
  for (const element of [widget, ...widget.querySelectorAll('.widget[data-object]')]) {
    element.dataset.object = `widget-${nextWidgetId++}`;
    element.removeAttribute('data-outline');
    delete element.dataset.sharedWidget;
    element.querySelector(':scope > .widget-target').setAttribute('aria-pressed', 'false');
    if (element !== widget) setWidgetAngle(element, parseFloat(element.style.rotate) || 0);
  }
  setWidgetAngle(widget, angle);
  return widget;
}

function pasteAnchor() {
  return copiedWidget?.items.length;
}

function pasteWidget() {
  if (!pasteAnchor()) return false;
  const before = captureScene();
  const slideId = presentation.activeId;
  const counts = copiedWidget.counts;
  const sameSlide = copiedWidget.slideId === slideId;
  const count = counts.get(slideId) ?? 0;
  const offset = 16 * (count + (sameSlide ? 1 : 0));
  const copies = copiedWidget.items.map(({ template, angle, position }) => {
    const widget = cloneWidget(template, angle);
    widget.setAttribute('data-widget-copy', '');
    setWidgetPosition(widget.style, { x: position.x + offset, y: position.y + offset });
    objects.set(widget.dataset.object, widget);
    return widget;
  });
  let layer = widgets.findIndex(widget => !widgetLinks.has(widget));
  if (layer < 0) layer = widgets.length;
  if (sameSlide) {
    const index = widgets.findIndex(widget => copiedWidget.items.some(item => item.source === widget));
    if (index >= 0) layer = index;
  } else if (copies.length === 1) {
    const member = copiedWidget.items[0].link?.members.get(presentation.activeId)?.widget;
    if (widgets.includes(member)) layer = widgets.indexOf(member);
  }
  widgets.splice(layer, 0, ...copies);
  counts.set(slideId, count + 1);
  syncWidgetLayers();
  renderNavigation();
  selectMany(copies);
  recordChange(before, { counts, slideId, count });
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
    (angle && (outline === 'selected' || outline === 'resize') ? frame(rotationBounds(rect, angle), 'ancestor', 0, shared) : '') +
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
    const outline = selectedMany.includes(widget) ? 'member' : id === selected ? 'selected' : id === hovered ? 'hover' : '';
    widget.dataset.outline = outline;
    if (outline) outlines.push({ rect: space.rect(widget), outline, angle: widgetAngle(widget),
      shared: widgetLinks.has(widget) });
  }
  if (selectedMany.length) outlines.push({ rect: multipleBounds(space), outline: 'selected', angle: 0 });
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
  if (selectedMany.length) {
    renderMultipleSelection(dragging, magneticLines);
    return;
  }
  const widget = parentOf(selected) === 'block' ? objects.get(selected) : null;
  const layout = widget?.classList.contains('layout-container');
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
  if (!widget || dragging || layout) resizeHitArea.remove();
  rotationControl.hidden = !widget || layout || (dragging && !gesture.rotation);
  if (dragging) {
    marks.replaceChildren();
  } else if (widget) {
    const space = blockSpace(block);
    const rect = space.rect(widget);
    const angle = widgetAngle(widget);
    for (const [key, value] of Object.entries(rect)) resizeHitArea.style.setProperty(`--resize-hit-${key}`, `${value}px`);
    resizeHitArea.style.rotate = `${angle}deg`;
    for (const handle of resizeHitArea.children) handle.style.cursor = angle ? resizeCursor(handle.dataset.resizeHandle, angle) : '';
    if (!layout && !resizeHitArea.isConnected) block.append(resizeHitArea);
    placeRotationControl(rect, angle);
    marks.innerHTML = spacingLines(widget, rotationBounds(rect, angle), space) + magneticLines;
    syncStyleInformer(widget);
  } else {
    marks.replaceChildren();
  }
  const deleteButton = toolbar.querySelector('[data-delete-widget]');
  if (deleteButton) deleteButton.disabled = !canDeleteWidget(widget);
  const placementButton = toolbar.querySelector('[data-widget-placement]');
  if (placementButton) {
    const label = shared ? 'Разместить на текущей странице' : 'Разместить на всех страницах';
    placementButton.setAttribute('aria-label', label);
    placementButton.setAttribute('aria-pressed', String(shared));
    placementButton.innerHTML = glyph(shared ? 'e732' : 'ea39');
  }
  syncStackControls(widget);
  updateOutlines();
  positionWidgetMenu();
}

function select(next) {
  if (selected === next && !selectedMany.length) return;
  if (gesture?.rotation) finishDrag();
  closeStyleChanges();
  closeWidgetMenu();
  for (const widget of selectedMany) widget.querySelector(':scope > .widget-target').setAttribute('aria-pressed', 'false');
  selectedMany = [];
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

function restoreSelection(value) {
  if (Array.isArray(value)) selectMany(widgets.filter(widget => value.includes(widget.dataset.object)));
  else select(objects.has(value) ? value : null);
}

function selectMany(elements) {
  const ordered = widgets.filter(widget => elements.includes(widget));
  if (ordered.length < 2) {
    select(ordered[0]?.dataset.object ?? null);
    return;
  }
  select(null);
  selectedMany = ordered;
  for (const widget of ordered) widget.querySelector(':scope > .widget-target').setAttribute('aria-pressed', 'true');
  toolbar.dataset.owner = 'multiple';
  toolbar.dataset.widgetType = 'multiple';
  toolbar.setAttribute('aria-label', 'Тулбар — выбранные виджеты');
  toolbar.innerHTML = toolbars.multiple.join('');
  toolbar.querySelector('[data-delete-widget]').disabled = true;
  renderSelection();
  renderLayers();
}

function boundsOf(rects) {
  const x = Math.min(...rects.map(rect => rect.x));
  const y = Math.min(...rects.map(rect => rect.y));
  return { x, y, width: Math.max(...rects.map(rect => rect.x + rect.width)) - x,
    height: Math.max(...rects.map(rect => rect.y + rect.height)) - y, baselines: [] };
}

function multipleBounds(space, elements = selectedMany) {
  return boundsOf(elements.map(widget => describeWidget(widget, space)));
}

function canCombine() {
  return selectedMany.length > 1;
}

// Reusable confirmation surface in the top layer; the editor remains inert while open.
const confirmation = document.createElement('dialog');
confirmation.className = 'editor-confirmation';
confirmation.setAttribute('aria-labelledby', 'confirmation-message');
confirmation.setAttribute('aria-describedby', 'confirmation-details');
confirmation.innerHTML = `<div class="confirmation-marker"></div>
  <div class="confirmation-content"><p id="confirmation-message"></p><p id="confirmation-details"></p></div>
  <div class="confirmation-buttons"></div>`;
document.body.append(confirmation);
let pendingConfirmation = null;

function positionConfirmation() {
  if (!confirmation.open) return;
  const rect = editor.getBoundingClientRect();
  confirmation.style.left = `${(Math.max(0, rect.left) + Math.min(innerWidth, rect.right)) / 2}px`;
  confirmation.style.top = `${(Math.max(0, rect.top) + Math.min(innerHeight, rect.bottom)) / 2}px`;
}

function openConfirmation({ message, details, buttons, respond }) {
  if (pendingConfirmation) return;
  pendingConfirmation = { respond, focus: toolbar.querySelector('[data-combine]') };
  confirmation.querySelector('#confirmation-message').textContent = message;
  confirmation.querySelector('#confirmation-details').textContent = details;
  confirmation.querySelector('.confirmation-buttons').replaceChildren(...buttons.map(({ value, label, primary }) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.confirmationChoice = value;
    if (primary) button.classList.add('confirmation-primary');
    button.textContent = label;
    return button;
  }));
  confirmation.showModal();
  positionConfirmation();
  confirmation.querySelector('button').focus({ preventScroll: true });
}

function finishConfirmation(value) {
  if (!pendingConfirmation) return;
  const { respond, focus } = pendingConfirmation;
  pendingConfirmation = null;
  confirmation.close();
  respond(value);
  if (value === 'cancel') focus?.focus({ preventScroll: true });
  else objects.get(selected)?.querySelector(':scope > .widget-target')?.focus({ preventScroll: true });
}

confirmation.addEventListener('click', event => {
  const choice = event.target.closest('[data-confirmation-choice]');
  if (choice) finishConfirmation(choice.dataset.confirmationChoice);
});
confirmation.addEventListener('cancel', event => {
  event.preventDefault();
  finishConfirmation('cancel');
});
confirmation.addEventListener('keydown', event => {
  event.stopPropagation();
  if (event.key === 'Escape') {
    event.preventDefault();
    finishConfirmation('cancel');
  } else if (event.key === 'Tab') {
    const buttons = [...confirmation.querySelectorAll('button')];
    const index = buttons.indexOf(document.activeElement);
    event.preventDefault();
    buttons[(index + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length].focus();
  }
});
window.addEventListener('resize', positionConfirmation);
window.addEventListener('scroll', positionConfirmation, true);

function stackState(widget) {
  const type = widget?.dataset.widgetType;
  if (type !== 'horizontal-stack' && type !== 'vertical-stack') return null;
  return {
    direction: type === 'horizontal-stack' ? 'columns' : 'rows',
    horizontal: widget.dataset.stackHorizontal ?? 'center',
    vertical: widget.dataset.stackVertical ?? 'center',
  };
}

function setStackState(widget, state) {
  const type = state.direction === 'columns' ? 'horizontal-stack' : 'vertical-stack';
  widget.dataset.widgetType = type;
  widget.dataset.label = labels[type];
  widget.dataset.stackHorizontal = state.horizontal;
  widget.dataset.stackVertical = state.vertical;
  widget.querySelector(':scope > .widget-target').setAttribute('aria-label', `Выбрать ${labels[type]}`);
}

function alignmentOffset(free, alignment) {
  return Math.max(0, free) * (alignment === 'start' ? 0 : alignment === 'end' ? 1 : .5);
}

function layoutStack(widget, fit) {
  const state = stackState(widget);
  const horizontal = state.direction === 'columns';
  const mainSize = horizontal ? 'width' : 'height';
  const crossSize = horizontal ? 'height' : 'width';
  const space = blockSpace(block);
  const children = [...widget.querySelector(':scope > .container-children').children].map(element => {
    const rect = space.rect(element);
    return { element, rect, footprint: rotationBounds(rect, widgetAngle(element)) };
  });
  const main = children.reduce((total, child) => total + child.footprint[mainSize], 0) + (children.length - 1) * 8;
  const cross = Math.max(...children.map(child => child.footprint[crossSize]));
  const current = space.rect(widget);
  const width = Math.max(horizontal ? main : cross, fit ? 0 : current.width);
  const height = Math.max(horizontal ? cross : main, fit ? 0 : current.height);
  widget.style.setProperty('--container-width', `${width}px`);
  widget.style.setProperty('--container-height', `${height}px`);
  let cursor = alignmentOffset((horizontal ? width : height) - main, horizontal ? state.horizontal : state.vertical);
  for (const { element, rect, footprint } of children) {
    const x = horizontal ? cursor : alignmentOffset(width - footprint.width, state.horizontal);
    const y = horizontal ? alignmentOffset(height - footprint.height, state.vertical) : cursor;
    setWidgetPosition(element.style, { x: x + rect.x - footprint.x, y: y + rect.y - footprint.y });
    cursor += footprint[mainSize] + 8;
  }
}

function changeStackSetting(widget, group, value) {
  const state = stackState(widget);
  if (!state || state[group] === value) return;
  const before = captureScene();
  setStackState(widget, { ...state, [group]: value });
  layoutStack(widget, group === 'direction');
  recordWidgetChange(widget, before);
  renderLayers();
  renderSelection();
}

function createLayoutContainer(type, children) {
  const space = blockSpace(block);
  const positions = children.map(widget => ({
    widget, rect: space.rect(widget), footprint: describeWidget(widget, space),
  }));
  const bounds = multipleBounds(space, children);
  const stack = type === 'horizontal-stack' || type === 'vertical-stack';
  if (stack) {
    const mainAxis = type === 'vertical-stack' ? 'y' : 'x';
    const crossAxis = mainAxis === 'y' ? 'x' : 'y';
    positions.sort((a, b) => a.footprint[mainAxis] - b.footprint[mainAxis]
      || a.footprint[crossAxis] - b.footprint[crossAxis]);
  }
  const container = document.createElement('div');
  container.className = 'widget layout-container scene-object';
  container.dataset.object = `widget-${nextWidgetId++}`;
  container.dataset.widgetType = type;
  container.dataset.label = labels[type];
  container.setAttribute('data-widget-copy', '');
  setWidgetPosition(container.style, bounds);
  container.style.setProperty('--container-width', `${bounds.width}px`);
  container.style.setProperty('--container-height', `${bounds.height}px`);
  const content = document.createElement('div');
  content.className = 'container-children';
  content.inert = true;
  container.append(content);
  container.insertAdjacentHTML('beforeend', `<button type="button" class="widget-target" aria-label="Выбрать ${labels[type]}" aria-pressed="false"></button>`);
  const index = widgets.indexOf(children[0]);
  select(null);
  positions.forEach(({ widget, rect, footprint }, i) => {
    const x = footprint.x - bounds.x;
    const y = footprint.y - bounds.y;
    setWidgetPosition(widget.style, { x: x + rect.x - footprint.x, y: y + rect.y - footprint.y });
    widget.style.width = `${rect.width}px`;
    widget.style.height = `${rect.height}px`;
    widget.style.zIndex = String(children.length - i);
    objects.delete(widget.dataset.object);
    content.append(widget);
  });
  widgets = widgets.filter(widget => !children.includes(widget));
  widgets.splice(index, 0, container);
  objects.set(container.dataset.object, container);
  syncWidgetLayers();
  if (stack) {
    setStackState(container, stackState(container));
    layoutStack(container, true);
  }
  select(container.dataset.object);
  return container;
}

// Replace only the roots involved in this transaction; other slide edits stay intact.
function replaceCombinedRoots(scene, affected, reference, selection) {
  const entries = scene.entries.filter(entry => !affected.has(entry.widget));
  reference.entries.forEach((entry, index) => {
    if (affected.has(entry.widget)) insertSceneEntry(entries, entry, reference.entries, index);
  });
  return sceneSnapshot(entries, selection);
}

function commitSharedCombination(type, children, global) {
  const before = captureScene();
  const source = activeSlide();
  const previousLinks = children.map(widget => widgetLinks.get(widget)).filter(Boolean).map(link => ({
    link, placement: link.placement, grouped: { state: 'grouped' },
  }));
  // Keep the original root snapshots before any child is reparented.
  for (const { link } of previousLinks) {
    const member = link.members.get(source.id);
    member.layer = before.entries.findIndex(entry => entry.widget === member.widget);
    member.saved = before.entries[member.layer];
  }
  const container = createLayoutContainer(type, children);
  const affected = new Set([...children, container]);
  for (const { link, grouped } of previousLinks) applyWidgetPlacement(link, grouped);
  const parentLink = global ? createWidgetLink(container) : null;
  const linked = { state: 'linked' };
  const absent = { state: 'deleted' };
  if (parentLink) applyWidgetPlacement(parentLink, linked);
  const after = captureScene();
  const restoreSource = reference => {
    const scene = replaceCombinedRoots(captureScene(), affected, reference, reference.selected);
    restoreScene(scene);
    source.block.scene = captureScene();
  };
  const restoreParticipants = () => {
    for (const { link, placement } of [...previousLinks].reverse()) applyWidgetPlacement(link, placement);
    restoreSource(before);
  };
  addHistoryChange({ groupContainer: container, resetGrouping() {
    discardGroupLinks(container);
    restoreParticipants();
  }, applyShared(undoing) {
    if (undoing) {
      if (parentLink) applyWidgetPlacement(parentLink, absent);
      restoreParticipants();
    } else {
      for (const { link, grouped } of previousLinks) applyWidgetPlacement(link, grouped);
      restoreSource(after);
      if (parentLink) applyWidgetPlacement(parentLink, linked);
    }
  } });
}

function combineWidgets(type) {
  if (!canCombine() || pendingConfirmation) return;
  const children = [...selectedMany];
  const globalCount = children.filter(widget => widgetLinks.has(widget)).length;
  if (!globalCount) {
    const before = captureScene();
    const container = createLayoutContainer(type, children);
    recordChange(before, undefined, { groupContainer: container });
  } else if (globalCount === children.length) {
    commitSharedCombination(type, children, true);
  } else {
    const slideId = presentation.activeId;
    const ids = children.map(widget => widget.dataset.object);
    openConfirmation({
      message: 'На каких слайдах объединить виджеты?',
      details: 'При\u00a0объединении на\u00a0текущем слайде глобальные виджеты исчезнут с\u00a0остальных',
      buttons: [
        { value: 'all', label: 'На всех', primary: true },
        { value: 'current', label: 'На текущем' },
        { value: 'cancel', label: 'Отмена' },
      ],
      respond(value) {
        if (value === 'cancel' || slideId !== presentation.activeId) return;
        const participants = ids.map(id => objects.get(id));
        if (participants.some(widget => !widgets.includes(widget))) return;
        commitSharedCombination(type, participants, value === 'all');
      },
    });
  }
}
function renderMultipleSelection(dragging, magneticLines) {
  closeStyleChanges();
  toolbar.removeAttribute('data-shared');
  marks.removeAttribute('data-shared');
  resizeHitArea.remove();
  rotationControl.hidden = true;
  toolbar.hidden = dragging;
  if (dragging) {
    closeWidgetMenu();
    marks.replaceChildren();
    return;
  }
  const space = blockSpace(block);
  const rect = multipleBounds(space);
  const canvas = block.getBoundingClientRect();
  const surface = editor.getBoundingClientRect();
  const scale = canvas.width / space.width;
  toolbar.style.left = `${Math.min(canvas.left + rect.x * scale, canvas.right - toolbar.offsetWidth) - surface.left}px`;
  toolbar.style.top = `${canvas.top + rect.y * scale - surface.top - 6}px`;
  toolbar.querySelector('[data-combine]').disabled = !canCombine();
  marks.innerHTML = spacingLines(selectedMany[0], rect, space) + magneticLines;
  updateOutlines();
  positionWidgetMenu();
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
  if (!widgetMenu.contains(event.target) && !combineMenu.contains(event.target) && !stackMenu.contains(event.target) &&
      !event.target.closest('[data-widget-menu], [data-combine], [data-stack-setting]')) closeWidgetMenu();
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
    toggleResetMenu(event.detail === 0);
    return;
  }
  const resetChoice = event.target.closest('[data-reset-choice]')?.dataset.resetChoice;
  if (resetChoice) {
    closeResetMenu(resetChoice === 'cancel');
    if (resetChoice === 'slide') resetScene();
    else if (resetChoice === 'presentation') resetPresentation();
    return;
  }
  if (event.target.closest('[data-delete-widget]')) {
    deleteSelectedWidget();
    return;
  }
  if (event.target.closest('[data-widget-placement]')) {
    toggleWidgetPlacement(objects.get(selected));
    return;
  }
  const stackTrigger = event.target.closest('[data-stack-setting]');
  if (stackTrigger) {
    openStackMenu(stackTrigger.dataset.stackSetting, event.detail === 0);
    return;
  }
  if (event.target.closest('[data-combine]')) {
    openCombineMenu(event.target.closest('[data-combine]'), true);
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
    select(selectedMany.length ? 'block' : parentOf(selected));
    if (triggeredByKeyboard) objects.get(selected).querySelector(':scope > .widget-target').focus();
    return;
  }

  const target = event.target.closest('.widget-target');
  if (target) {
    const widget = target.parentElement;
    if (widget === block) {
      if (event.detail === 0) select('block');
      else if (event.detail === 1) select(null);
      return;
    }
    if ((event.ctrlKey || event.metaKey) && widgets.includes(widget)) {
      const current = selectedWidgets();
      selectMany(current.includes(widget) ? current.filter(item => item !== widget) : [...current, widget]);
    } else select(widget.dataset.object);
  }
});

block.addEventListener('dblclick', event => {
  if (event.target === block.querySelector(':scope > .widget-target') && !gesture && !ignoreDragClick) {
    select('block');
  }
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
  if (event.ctrlKey || event.metaKey) return;
  if (widget === block) {
    gesture = { ...pointer, marquee: true, start: point };
    return;
  }
  if (!widgets.includes(widget)) return;
  if (selectedMany.includes(widget)) {
    const footprint = multipleBounds(space);
    gesture = { ...pointer, group: selectedMany.map(element => ({ widget: element, origin: space.rect(element) })),
      footprint, grab: { x: point.x - footprint.x, y: point.y - footprint.y } };
    return;
  }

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
  if (gesture.marquee) {
    toolbar.hidden = true;
    marks.replaceChildren();
    resizeHitArea.remove();
    rotationControl.hidden = true;
    closeWidgetMenu();
    return;
  }
  if (gesture.group) {
    for (const member of gesture.group) member.preview = createDragPreview(member.widget, member.origin);
    editor.classList.add('is-dragging');
    renderDragGrid();
    grid.hidden = false;
    renderSelection();
    return;
  }
  if (resize) {
    editor.dataset.resizing = resize.direction;
    if (resize.angle) editor.style.setProperty('--resize-cursor', resizeCursor(resize.direction, resize.angle));
    renderSelection();
    return;
  }
  gesture.preview = createDragPreview(widget, origin);
  editor.classList.add('is-dragging');
  renderDragGrid();
  grid.hidden = false;
  renderSelection();
}

function createDragPreview(widget, origin) {
  const preview = widget.cloneNode(true);
  preview.removeAttribute('data-object');
  for (const child of preview.querySelectorAll('[data-object]')) child.removeAttribute('data-object');
  preview.removeAttribute('data-outline');
  preview.inert = true;
  preview.classList.add('drag-preview');
  preview.style.left = `${origin.x}px`;
  preview.style.top = `${origin.y}px`;
  widget.classList.add('drag-origin');
  widgetContent.append(preview);
  return preview;
}

function moveMarquee(space, point) {
  const start = gesture.start;
  const rect = { x: Math.min(start.x, point.x), y: Math.min(start.y, point.y),
    width: Math.abs(point.x - start.x), height: Math.abs(point.y - start.y) };
  gesture.candidates = widgets.filter(widget => intersectsWidget(rect, space.rect(widget), widgetAngle(widget)));
  paintWidgetOutlines([...gesture.candidates.map(widget => ({
    rect: space.rect(widget), angle: widgetAngle(widget), outline: 'member', shared: widgetLinks.has(widget),
  })), { rect, angle: 0, outline: 'marquee' }]);
}

function intersectsWidget(selection, frame, angle) {
  const center = rectCenter(frame);
  const other = rectCenter(selection);
  const u = turnVector(1, 0, angle);
  const v = turnVector(0, 1, angle);
  const projection = (axis, direction) => axis.x * direction.x + axis.y * direction.y;
  return [{ x: 1, y: 0 }, { x: 0, y: 1 }, u, v].every(axis => {
    const distance = Math.abs(projection(axis, { x: center.x - other.x, y: center.y - other.y }));
    const extent = (Math.abs(axis.x) * selection.width + Math.abs(axis.y) * selection.height +
      Math.abs(projection(axis, u)) * frame.width + Math.abs(projection(axis, v)) * frame.height) / 2;
    return distance <= extent;
  });
}

function moveGroup(space, point) {
  const { group, footprint, grab } = gesture;
  const targets = widgets.filter(widget => !group.some(member => member.widget === widget))
    .map(widget => describeWidget(widget, space));
  const result = snapPosition({ x: point.x - grab.x, y: point.y - grab.y }, footprint, targets, space);
  const delta = { x: result.rect.x - footprint.x, y: result.rect.y - footprint.y };
  const outlines = group.map(({ widget, origin, preview }) => {
    preview.style.translate = `${delta.x}px ${delta.y}px`;
    return { rect: { ...origin, x: origin.x + delta.x, y: origin.y + delta.y }, outline: 'member',
      angle: widgetAngle(widget), shared: widgetLinks.has(widget) };
  });
  paintWidgetOutlines([...outlines, { rect: result.rect, outline: 'selected', angle: 0 }]);
  marks.innerHTML = spacingLines(group[0].widget, result.rect, space, { showLabels: true })
    + magnetGuide('x', result.x) + magnetGuide('y', result.y);
  hideLabelsThatDoNotFit();
  gesture.delta = delta;
}

function magnetGuide(axis, ranges) {
  return ranges.map(({ coordinate, start, end }) =>
    `<span class="magnet-guide ${axis === 'x' ? 'vertical' : 'horizontal'}" style="--position:${coordinate}px;--start:${start}px;--length:${end - start}px"></span>`
  ).join('');
}

function describeWidget(element, space) {
  const angle = widgetAngle(element);
  const text = ['heading', 'text'].includes(element.dataset.widgetType);
  return { ...rotationBounds(space.rect(element), angle), isBlock: false, baselines: angle || !text ? [] : space.baselines(element) };
}

function exactSpatialMatches(rect, targets, space, distance = 0) {
  return alignmentGuides(rect, targets, space, distance);
}

function exactWidgetGuides(widget, space, rect = describeWidget(widget, space)) {
  const targets = widgets.filter(other => other !== widget).map(other => describeWidget(other, space));
  const exact = exactSpatialMatches(rect, targets, space);
  return magnetGuide('x', exact.x) + magnetGuide('y', exact.y);
}

const arrowMoves = { ArrowLeft: ['x', -1], ArrowRight: ['x', 1], ArrowUp: ['y', -1], ArrowDown: ['y', 1] };
const shortcutKeys = { KeyC: 'c', KeyV: 'v', KeyZ: 'z' };

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && gesture) {
    event.preventDefault();
    finishDrag();
    return;
  }
  if (!resetMenu.hidden && event.key === 'Escape') {
    event.preventDefault();
    closeResetMenu(true);
    return;
  }
  if (event.key === 'Escape' && (!widgetMenu.hidden || !combineMenu.hidden || !stackMenu.hidden)) {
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
  if (gesture || !Object.hasOwn(arrowMoves, event.key)) return;
  if (selectedMany.length) {
    if (event.target !== document.body && !selectedMany.some(widget => event.target === widget.querySelector(':scope > .widget-target'))) return;
    event.preventDefault();
    const space = blockSpace(block);
    const [axis, direction] = arrowMoves[event.key];
    const before = captureScene();
    for (const widget of selectedMany) {
      const rect = space.rect(widget);
      rect[axis] += direction;
      setWidgetPosition(widget.style, rect);
    }
    recordGroupMove(selectedMany, before);
    const rect = multipleBounds(space);
    const targets = widgets.filter(widget => !selectedMany.includes(widget)).map(widget => describeWidget(widget, space));
    const exact = exactSpatialMatches(rect, targets, space);
    renderSelection(magnetGuide('x', exact.x) + magnetGuide('y', exact.y));
    return;
  }
  if (parentOf(selected) !== 'block') return;
  const widget = objects.get(selected);
  if (event.target !== document.body && event.target !== widget.querySelector(':scope > .widget-target')) return;

  event.preventDefault();
  const space = blockSpace(block);
  const modelRect = space.rect(widget);
  const [axis, direction] = arrowMoves[event.key];
  const before = captureScene();
  modelRect[axis] += direction;
  setWidgetPosition(widget.style, modelRect);
  recordWidgetChange(widget, before);
  renderSelection(exactWidgetGuides(widget, space));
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
    + magnetGuide('x', result.x) + magnetGuide('y', result.y);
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

function snapRotatedFrame(rect, resize, axes, targets, space, minSize, options = {}) {
  const { origin, angle } = resize;
  const widthDelta = rect.width - origin.width;
  const heightDelta = rect.height - origin.height;
  const travel = Math.max(Math.abs(widthDelta), Math.abs(heightDelta));
  if (travel < .01 && !options.frameAt) return null;
  const step = { width: widthDelta / travel, height: heightDelta / travel };
  const footprint = rotationBounds(rect, angle);
  const frameAt = options.frameAt ?? ((offset) => anchoredResize(origin, rect.width + step.width * offset, rect.height + step.height * offset, ...axes, angle));
  const probe = rotationBounds(frameAt(1), angle);
  let best;
  for (const axis of ['x', 'y']) {
    for (const [index, point] of anchors(axis, footprint).entries()) {
      const coordinate = footprint[axis] + point.offset;
      const speed = probe[axis] + anchors(axis, probe)[index].offset - coordinate;
      if (Math.abs(speed) < .001) continue;
      const accept = value => {
        const offset = (value - coordinate) / speed;
        // A nearly stationary rotated anchor must not cause a large resize.
        if (options.gridOnly && Math.abs(offset) > GRID_STEP) return false;
        const candidate = frameAt(offset);
        return candidate.width >= minSize.width && candidate.height >= minSize.height
          && (!options.accept || options.accept(candidate));
      };
      const snap = options.gridOnly
        ? snapGridCoordinate(axis, coordinate, space, { accept })
        : snapCoordinate(axis, coordinate, point.kind, targets, space, { accept });
      if (!snap || (best && (options.gridOnly ? !preferGrid(snap, best.snap) : snap.distance >= best.distance))) continue;
      const candidate = frameAt((snap.coordinate - coordinate) / speed);
      best = { rect: candidate, distance: snap.distance, snap };
    }
  }
  return best?.rect ?? null;
}

// A proportional gesture chooses only one axis: an object magnet always wins
// over a grid candidate, and the other dimension follows the original ratio.
function chooseResizeSnap(x, y) {
  if (!x) return y ? 'y' : null;
  if (!y) return 'x';
  if (Boolean(x.match) !== Boolean(y.match)) return x.match ? 'x' : 'y';
  if (!x.match && !y.match && ('gridMatch' in x || 'gridMatch' in y)) {
    if (Boolean(x.gridMatch) !== Boolean(y.gridMatch)) return x.gridMatch ? 'x' : 'y';
    if (x.gridMatch && y.gridMatch) return preferGrid(y.gridMatch, x.gridMatch) ? 'y' : 'x';
  }
  return x.distance <= y.distance ? 'x' : 'y';
}

function gridResizeDimensions(width, height, origin, axes, minSize, proportional) {
  const [horizontal, vertical] = axes;
  const w = horizontal ? gridSize(width, minSize.width) : width;
  const h = vertical ? gridSize(height, minSize.height) : height;
  if (!proportional) return { width: w, height: h };
  const axis = chooseResizeSnap(horizontal && { distance: Math.abs(w - width) },
    vertical && { distance: Math.abs(h - height) });
  const factor = axis === 'x' ? w / origin.width : h / origin.height;
  return { width: origin.width * factor, height: origin.height * factor };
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
  if (!next && space.gridLines) {
    if (autoHeight) {
      // Text keeps its natural wrap (rounded upwards) while a changing
      // external anchor follows a visible grid line, if both are possible.
      const safeHeight = gridSize(height, minSize.height, true);
      const base = frame(width, safeHeight);
      next = snapRotatedFrame(base, resize, axes, targets, space, minSize, {
        gridOnly: true,
        frameAt: offset => frame(width + offset, safeHeight),
        accept: candidate => gridSize(measureHeight(candidate), minSize.height, true) === safeHeight,
      }) ?? base;
    } else {
      next = snapRotatedFrame(free, resize, axes, targets, space, minSize, { gridOnly: true }) ?? free;
    }
  }
  if (!next) {
    const dimensions = gridResizeDimensions(width, height, origin, axes, minSize, proportional);
    next = frame(dimensions.width, dimensions.height);
  }
  if (autoHeight) next = frame(next.width, gridSize(measureHeight(next), minSize.height, true));
  let fontSize = initialFont;
  if (scalingText) {
    const scaledFont = initialFont * next.width / origin.width;
    fontSize = Math.max(1, Math.round(scaledFont));
  }
  const changed = Math.abs(next.width - origin.width) >= .01 || Math.abs(next.height - origin.height) >= .01;
  if (!changed) {
    restoreResize(widget, resize);
  } else {
    applyResizeFrame(widget, next, text, fontSize, `${next.height}px`);
  }
  const rect = space.rect(widget);
  const footprint = describeWidget(widget, space);
  const matches = exactSpatialMatches(footprint, targets, space, .04);
  paintResizeFeedback(widget, rect, footprint, space, matches.x, matches.y);
}

function paintResizeFeedback(widget, rect, footprint, space, xMatch, yMatch) {
  paintWidgetOutlines([{ rect, outline: 'resize', angle: widgetAngle(widget), shared: widgetLinks.has(widget) }]);
  marks.innerHTML = spacingLines(widget, footprint, space, { showLabels: true })
    + magnetGuide('x', xMatch) + magnetGuide('y', yMatch);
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
    const axis = chooseResizeSnap(snapX, snapY);
    const snappedFactor = axis === 'x' ? snapX.size / origin.width : axis === 'y' ? snapY.size / origin.height : null;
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
    if (snapX) width = snapX.size;
    if (snapY) height = snapY.size;
  }
  if (width > 0 && height > 0) {
    if (Math.abs(width - origin.width) < .01 && Math.abs(height - origin.height) < .01) {
      restoreResize(widget, resize);
    } else {
      const previous = { style: widget.style.cssText, resized: widget.hasAttribute('data-resized') };
      const next = { x: x.position - width * x.fraction, y: y.position - height * y.fraction, width };
      const renderedHeight = text && !scalingText && horizontal && !vertical ? 'auto' : `${height}px`;
      applyResizeFrame(widget, next, text, fontSize, renderedHeight);
      if (renderedHeight === 'auto') {
        // Keep the text's natural wrap; only add space below, never clip a row.
        widget.style.setProperty('--resize-height', `${gridAutoHeight(next.y, space.rect(widget).height, minHeight, space)}px`);
      }
      const rendered = space.rect(widget);
      if (rendered.width && rendered.height) visibleRect = rendered;
      else restoreResize(widget, previous);
    }
  }
  const rect = visibleRect ?? space.rect(widget);
  // Only actual compatible matches on the rendered frame get feedback (CSS
  // can quantize fractional pixels). Grid snaps themselves never draw magnets.
  const footprint = describeWidget(widget, space);
  const matches = exactSpatialMatches(footprint, targets, space, .04);
  paintResizeFeedback(widget, rect, footprint, space, matches.x, matches.y);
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
  if (!grid.hidden) renderDragGrid(space);
  if (gesture.marquee) moveMarquee(space, point);
  else if (gesture.group) moveGroup(space, point);
  else if (gesture.resize) moveResize(space, point, event);
  else moveDrag(space, point);
});

function finishDrag(commit = false) {
  if (!gesture) return;
  const { id, widget, preview, result, rotation, resize, started, before, origin, marquee, candidates, group, delta } = gesture;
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
  if (marquee) {
    if (commit) selectMany(candidates ?? []);
    renderSelection();
    return;
  }
  if (group) {
    for (const member of group) {
      member.preview.remove();
      member.widget.classList.remove('drag-origin');
      if (commit && delta) setWidgetPosition(member.widget.style, { x: member.origin.x + delta.x, y: member.origin.y + delta.y });
    }
    editor.classList.remove('is-dragging');
    grid.hidden = true;
    if (commit && delta && (Math.abs(delta.x) >= .01 || Math.abs(delta.y) >= .01)) recordGroupMove(group.map(member => member.widget), before);
    renderSelection();
    return;
  }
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
  if (gesture.marquee || gesture.group) {
    if (gesture.marquee) moveMarquee(space, point);
    else moveGroup(space, point);
    finishDrag(true);
    return;
  }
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
  if ((selected || selectedMany.length) && !gesture) renderSelection();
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
  ${control('Закрепить слайды', glyph('ebfb'), 'pages-pin', 'data-slide-action="pin" aria-pressed="false"')}`);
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
const firstSlideName = firstSlide.name;
const pristineScene = firstSlide.block.initial;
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
    for (const navigation of widget.querySelectorAll('.slide-navigation')) navigation.innerHTML = arrow('e9a9', current > 0) + numbers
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
  if ((selected || selectedMany.length) && !gesture) renderSelection();
  syncHistoryButtons();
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
  const verticalOffset = 280;
  return ['heading', 'text'].map(type => {
    const widget = document.createElement('div');
    widget.className = `widget ${type} scene-object empty-slide-widget`;
    widget.dataset.object = `widget-${nextWidgetId++}`;
    widget.dataset.widgetType = type;
    widget.style.top = `${(type === 'heading' ? 40 : 111) + verticalOffset}px`;
    const content = document.createElement(type === 'heading' ? 'h1' : 'ul');
    content.dataset.placeholder = type === 'heading' ? 'Заголовок 1' : 'Введите текст';
    const probe = document.createElement('span');
    probe.className = 'baseline-probe';
    probe.setAttribute('aria-hidden', 'true');
    content.append(probe, document.createTextNode(content.dataset.placeholder));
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
      pagesPin.setAttribute('aria-label', pages.pinned ? 'Открепить слайды' : 'Закрепить слайды');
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
new ResizeObserver(() => renderDragGrid()).observe(block);
renderPages();
renderSelection();
