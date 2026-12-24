export const SNAP_DISTANCE = 5;
export const GRID_STEP = 10;
const MAJOR_GRID_STEP = 40;
const MAJOR_GRID_BIAS = 2;
const GRID_LINE_WIDTH = 1;

const EPSILON = 0.0001;

// Build full 10/40 px intervals from both borders, sharing only the middle.
// If the last small interval would exceed 10 px, divide it in half.
export function edgeGridAxis(length) {
  if (!Number.isFinite(length) || length <= 0) return [];
  const left = [];
  for (let coordinate = 0; coordinate <= length / 2 + EPSILON; coordinate += GRID_STEP) {
    left.push({ coordinate, isMajor: coordinate % MAJOR_GRID_STEP === 0 });
  }
  const right = left.map(({ coordinate, isMajor }) => ({ coordinate: length - coordinate, isMajor })).reverse();
  const last = left.at(-1);
  const first = right[0];
  // Fractional layout dimensions can leave two central strokes overlapping
  // visually. Merge them symmetrically into one shared snap/render coordinate.
  if (Math.abs(first.coordinate - last.coordinate) <= GRID_LINE_WIDTH + EPSILON && left.length > 1) {
    left[left.length - 1] = { coordinate: length / 2, isMajor: last.isMajor || first.isMajor };
    right.shift();
  } else if (first.coordinate - last.coordinate > GRID_STEP + EPSILON) {
    left.push({ coordinate: length / 2, isMajor: false });
  }
  return [...left, ...right];
}

let cachedEdgeGrid;
export function edgeGridGeometry(width, height) {
  if (cachedEdgeGrid?.width !== width || cachedEdgeGrid?.height !== height) {
    cachedEdgeGrid = { width, height, x: edgeGridAxis(width), y: edgeGridAxis(height) };
  }
  return cachedEdgeGrid;
}

export function blockSpace(block) {
  const bounds = block.getBoundingClientRect();
  const adaptive = block.dataset.gridMode === 'edges';
  // Use the unscaled layout dimensions, including fractional CSS pixels in
  // the experimental mode. Keep the existing mode's measurements unchanged.
  const style = adaptive ? getComputedStyle(block) : null;
  const width = adaptive ? parseFloat(style.width) || block.clientWidth : block.clientWidth;
  const height = adaptive ? parseFloat(style.height) || block.clientHeight : block.clientHeight;
  const scaleX = bounds.width / width;
  const scaleY = bounds.height / height;

  return {
    width,
    height,
    gridLines: adaptive ? edgeGridGeometry(width, height) : null,
    point: (clientX, clientY) => ({
      x: (clientX - bounds.left) / scaleX,
      y: (clientY - bounds.top) / scaleY,
    }),
    rect(element) {
      const style = getComputedStyle(element);
      return {
        x: parseFloat(style.left),
        y: parseFloat(style.top),
        width: parseFloat(style.width),
        height: parseFloat(style.height),
      };
    },
    baselines(element) {
      const range = document.createRange();
      const origin = element.getBoundingClientRect();
      return [...element.querySelectorAll('.baseline-probe')].flatMap(probe => {
        const lines = new Map();
        for (const node of probe.parentElement.childNodes) {
          if (node.nodeType !== Node.TEXT_NODE || !node.textContent.trim()) continue;
          range.selectNodeContents(node);
          for (const rect of range.getClientRects()) {
            if (!rect.width) continue;
            const line = lines.get(rect.top);
            lines.set(rect.top, line
              ? { left: Math.min(line.left, rect.left), right: Math.max(line.right, rect.right) }
              : { left: rect.left, right: rect.right });
          }
        }
        const firstTop = Math.min(...lines.keys());
        const baseline = probe.getBoundingClientRect().top;
        return [...lines].map(([top, line]) => ({
          offset: (baseline - origin.top + top - firstTop) / scaleY,
          start: (line.left - origin.left) / scaleX,
          end: (line.right - origin.left) / scaleX,
        }));
      });
    },
  };
}

// A point carries its type and real extent along the perpendicular axis.
export function anchors(axis, rect) {
  const size = axis === 'x' ? rect.width : rect.height;
  const length = axis === 'x' ? rect.height : rect.width;
  const points = [0, .5, 1].map((fraction, index) => ({
    kind: index === 1 ? 'center' : 'edge', offset: size * fraction, start: 0, end: length,
  }));
  if (axis === 'y') {
    for (const baseline of rect.baselines ?? []) points.push({ kind: 'baseline', ...baseline });
  }
  return points;
}

function prefer(candidate, existing) {
  if (!existing) return true;
  const distanceDifference = candidate.distance - existing.distance;
  if (Math.abs(distanceDifference) > EPSILON) return distanceDifference < 0;
  if (Boolean(candidate.target.isBlock) !== Boolean(existing.target.isBlock)) return !candidate.target.isBlock;
  return candidate.coordinate < existing.coordinate;
}

function compatible(axis, moving, target, isBlock) {
  if (isBlock) return true;
  if (moving.kind === target.kind) return true;
  return axis === 'y' && ((moving.kind === 'baseline' && target.kind === 'edge')
    || (moving.kind === 'edge' && target.kind === 'baseline'));
}

function targetPoints(axis, targets) {
  return targets.flatMap(target => anchors(axis, target).map(point => ({
    target, point, coordinate: target[axis] + point.offset,
  })));
}

// Used by movement, resizing and exact-match feedback alike.
function candidatesFor(axis, moving, coordinate, points, distance) {
  return points.filter(candidate => compatible(axis, moving, candidate.point, candidate.target.isBlock)
    && Math.abs(candidate.coordinate - coordinate) <= distance + EPSILON)
    .map(candidate => ({ ...candidate, distance: Math.abs(candidate.coordinate - coordinate) }));
}

// Prefer a major line by two logical pixels without overriding widget magnets.
function nearestGridLine(value, min = -Infinity) {
  const minor = Math.max(Math.ceil(min / GRID_STEP), Math.round(value / GRID_STEP)) * GRID_STEP;
  const major = Math.max(Math.ceil(min / MAJOR_GRID_STEP), Math.round(value / MAJOR_GRID_STEP)) * MAJOR_GRID_STEP;
  const candidates = [minor, major].map(coordinate => {
    const distance = Math.abs(coordinate - value);
    const isMajor = coordinate % MAJOR_GRID_STEP === 0;
    return { coordinate, distance, isMajor, score: distance - (isMajor ? MAJOR_GRID_BIAS : 0) };
  });
  return preferGrid(candidates[1], candidates[0]) ? candidates[1] : candidates[0];
}

export function preferGrid(candidate, existing) {
  if (!existing) return true;
  const difference = candidate.score - existing.score;
  if (Math.abs(difference) > EPSILON) return difference < 0;
  if (candidate.isMajor !== existing.isMajor) return candidate.isMajor;
  return candidate.coordinate < existing.coordinate;
}

// Adaptive snapping uses the same finite coordinates that are drawn. A major
// line has the existing 2 px preference when competing with a minor line.
export function snapGridCoordinate(axis, value, bounds, { accept = () => true } = {}) {
  let best;
  for (const { coordinate, isMajor } of bounds.gridLines?.[axis] ?? []) {
    const distance = Math.abs(coordinate - value);
    if (distance > SNAP_DISTANCE + (isMajor ? MAJOR_GRID_BIAS / 2 : 0) + EPSILON || !accept(coordinate)) continue;
    const candidate = { coordinate, isMajor, distance, score: distance - (isMajor ? MAJOR_GRID_BIAS : 0) };
    if (preferGrid(candidate, best)) best = candidate;
  }
  return best;
}

function snapAxis(axis, proposed, moving, targets, distance, grid, bounds) {
  const points = targetPoints(axis, targets);
  const movingPoints = anchors(axis, moving);
  let best;
  for (const point of movingPoints) {
    for (const candidate of candidatesFor(axis, point, proposed + point.offset, points, distance)) {
      const option = { ...candidate, position: candidate.coordinate - point.offset };
      if (prefer(option, best)) best = option;
    }
  }
  if (best) return best.position;
  if (!grid) return proposed;

  // On each free axis align one point, with a slight preference for major lines.
  for (const point of movingPoints) {
    const candidate = bounds.gridLines
      ? snapGridCoordinate(axis, proposed + point.offset, bounds)
      : nearestGridLine(proposed + point.offset);
    if (!candidate) continue;
    const option = { ...candidate, position: candidate.coordinate - point.offset };
    if (preferGrid(option, best)) best = option;
  }
  return best?.position ?? proposed;
}

function alignmentTargets(widgets, bounds) {
  const block = { x: 0, y: 0, width: bounds.width, height: bounds.height, baselines: [], isBlock: true };
  return [...widgets, block];
}

// Collect all actual compatible pairs, including simultaneous matches at different
// coordinates. A guide spans both complete sides/axes (or actual text-line spans).
export function alignmentGuides(rect, widgets, bounds, tolerance = 0) {
  const targets = alignmentTargets(widgets, bounds);
  const guides = axis => {
    const across = axis === 'x' ? 'y' : 'x';
    const points = targetPoints(axis, targets);
    const ranges = [];
    for (const moving of anchors(axis, rect)) {
      const coordinate = rect[axis] + moving.offset;
      for (const { target, point } of candidatesFor(axis, moving, coordinate, points, tolerance)) {
        ranges.push({ coordinate,
          start: Math.min(rect[across] + moving.start, target[across] + point.start),
          end: Math.max(rect[across] + moving.end, target[across] + point.end) });
      }
    }
    ranges.sort((a, b) => a.coordinate - b.coordinate || a.start - b.start || a.end - b.end);
    const merged = [];
    for (const range of ranges) {
      const last = merged.at(-1);
      if (last && Math.abs(last.coordinate - range.coordinate) <= EPSILON && range.start <= last.end + EPSILON) {
        last.end = Math.max(last.end, range.end);
      } else if (range.end > range.start) merged.push(range);
    }
    return merged;
  };
  return { x: guides('x'), y: guides('y') };
}

export function snapPosition(proposed, moving, widgets, bounds, { distance = SNAP_DISTANCE, grid = true } = {}) {
  const targets = alignmentTargets(widgets, bounds);
  const rect = { ...moving,
    x: snapAxis('x', proposed.x, moving, targets, distance, grid, bounds),
    y: snapAxis('y', proposed.y, moving, targets, distance, grid, bounds) };
  return { rect, ...alignmentGuides(rect, widgets, bounds) };
}

export function gridSize(size, min = 0, roundUp = false) {
  if (roundUp) return Math.max(1, Math.ceil(min / GRID_STEP), Math.ceil(size / GRID_STEP - EPSILON)) * GRID_STEP;
  return nearestGridLine(size, Math.max(GRID_STEP, min)).coordinate;
}

// Horizontal text resize still rounds upwards, leaving the excess below the
// text. In edge mode the next visible horizontal line determines that height.
export function gridAutoHeight(top, height, min, bounds) {
  if (bounds.gridLines) {
    const bottom = top + Math.max(height, min);
    const line = bounds.gridLines.y.find(({ coordinate }) => coordinate >= bottom);
    if (line) return line.coordinate - top;
  }
  return gridSize(height, min, true);
}

// An actively moving resize edge (or an anchor of a rotated frame) has a type too.
export function snapCoordinate(axis, coordinate, kind, widgets, bounds, { distance = SNAP_DISTANCE, accept = () => true } = {}) {
  let best;
  const points = targetPoints(axis, alignmentTargets(widgets, bounds));
  for (const candidate of candidatesFor(axis, { kind }, coordinate, points, distance)) {
    if (accept(candidate.coordinate) && prefer(candidate, best)) best = candidate;
  }
  return best;
}

export function snapResizeSize(axis, size, limits, widgets, bounds) {
  const { fixed, direction, min } = limits;
  const proposed = fixed + direction * size;
  const accept = coordinate => {
    const next = (coordinate - fixed) * direction;
    return next >= min - EPSILON && next > 0;
  };
  const match = snapCoordinate(axis, proposed, 'edge', widgets, bounds, { accept });
  if (bounds.gridLines) {
    const gridMatch = match ? null : snapGridCoordinate(axis, proposed, bounds, { accept });
    const target = match ?? gridMatch;
    const snapped = target ? (target.coordinate - fixed) * direction : size;
    return { size: snapped, match, gridMatch, distance: Math.abs(snapped - size) };
  }
  const snapped = match ? (match.coordinate - fixed) * direction : gridSize(size, min);
  return { size: snapped, match, distance: Math.abs(snapped - size) };
}
