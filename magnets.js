export const SNAP_DISTANCE = 5;

const EPSILON = 0.0001;

export function blockSpace(block) {
  const bounds = block.getBoundingClientRect();
  const width = block.clientWidth;
  const height = block.clientHeight;
  const scaleX = bounds.width / width;
  const scaleY = bounds.height / height;

  return {
    width,
    height,
    point: (clientX, clientY) => ({
      x: (clientX - bounds.left) / scaleX,
      y: (clientY - bounds.top) / scaleY,
    }),
    contains: ({ x, y }) => x >= 0 && x <= width && y >= 0 && y <= height,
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
      const origin = element.getBoundingClientRect().top;
      return [...element.querySelectorAll('.baseline-probe')].flatMap(probe => {
        const tops = new Set();
        for (const node of probe.parentElement.childNodes) {
          if (node.nodeType !== Node.TEXT_NODE || !node.textContent.trim()) continue;
          range.selectNodeContents(node);
          for (const rect of range.getClientRects()) tops.add(rect.top);
        }
        const firstTop = Math.min(...tops);
        const baseline = probe.getBoundingClientRect().top;
        return [...tops].map(top => (baseline - origin + top - firstTop) / scaleY);
      });
    },
  };
}

function anchors(size) {
  return size ? [0, size / 2, size] : [0];
}

function prefer(candidate, existing) {
  if (!existing) return true;
  const distanceDifference = candidate.distance - existing.distance;
  if (Math.abs(distanceDifference) > EPSILON) return distanceDifference < 0;
  if (candidate.target.isBlock !== existing.target.isBlock) return !candidate.target.isBlock;
  return candidate.coordinate < existing.coordinate;
}

function snapAxis(axis, proposed, moving, targets, min, max, distance) {
  const size = axis === 'x' ? 'width' : 'height';
  const start = Math.max(min, Math.min(proposed, max));
  const edges = anchors(moving[size]);
  const movingBaselines = axis === 'y' ? moving.baselines : [];
  const allMovingPoints = edges.concat(movingBaselines);
  const candidates = [];
  let match;

  function consider(target, coordinates, movingAnchors) {
    for (const coordinate of coordinates) {
      for (const movingAnchor of movingAnchors) {
        const position = coordinate - movingAnchor;
        const difference = Math.abs(position - start);
        if (difference > distance + EPSILON || position < min - EPSILON || position > max + EPSILON) continue;
        const candidate = {
          coordinate, target, distance: difference,
          position: Math.max(min, Math.min(position, max)),
        };
        candidates.push(candidate);
        if (prefer(candidate, match)) match = candidate;
      }
    }
  }

  for (const target of targets) {
    if (target.guide) {
      if (target.guide.axis === axis) consider(target, [target.guide.position], allMovingPoints);
      continue;
    }
    consider(target, anchors(target[size]).map(offset => target[axis] + offset), target.isBlock ? edges : allMovingPoints);
    if (axis === 'y' && target.baselines.length) {
      consider(target, target.baselines.map(offset => target.y + offset), allMovingPoints);
    }
  }

  if (!match) return { position: start };

  const aligned = new Set(candidates.filter(candidate =>
    candidate.target.isBlock === match.target.isBlock
    && Math.abs(candidate.coordinate - match.coordinate) <= EPSILON
    && Math.abs(candidate.position - match.position) <= EPSILON
  ).map(candidate => candidate.target));

  const movingBaseline = movingBaselines.some(offset => Math.abs(match.position + offset - match.coordinate) <= EPSILON);
  return { position: match.position, match: { coordinate: match.coordinate, targets: [...aligned], movingBaseline } };
}

function alignmentTargets(widgets, bounds, guides) {
  const block = { x: 0, y: 0, width: bounds.width, height: bounds.height, baselines: [], isBlock: true };
  return [...widgets, ...guides.map(guide => ({ guide, isBlock: false })), block];
}

export function snapPosition(proposed, moving, widgets, bounds, grab, {
  guides = [], withinBlock = false, distance = SNAP_DISTANCE,
} = {}) {
  const targets = alignmentTargets(widgets, bounds, guides);
  const x = snapAxis('x', proposed.x, moving, targets, withinBlock ? 0 : -grab.x,
    bounds.width - (withinBlock ? moving.width : grab.x), distance);
  const y = snapAxis('y', proposed.y, moving, targets, withinBlock ? 0 : -grab.y,
    bounds.height - (withinBlock ? moving.height : grab.y), distance);

  return {
    rect: { x: x.position, y: y.position, width: moving.width, height: moving.height },
    x: x.match,
    y: y.match,
  };
}

export function snapGuidePosition(axis, proposed, widgets, bounds, distance = SNAP_DISTANCE) {
  const extent = axis === 'x' ? bounds.width : bounds.height;
  return snapAxis(axis, proposed, { width: 0, height: 0, baselines: [] }, widgets, 0, extent, distance);
}

export function snapResizeSize(axis, size, limits, widgets, bounds, guides, distance = SNAP_DISTANCE) {
  const { fixed, direction, min, max } = limits;
  const proposed = fixed + direction * size;
  const minEdge = fixed + Math.min(direction * min, direction * max);
  const maxEdge = fixed + Math.max(direction * min, direction * max);
  const targets = alignmentTargets(widgets, bounds, guides);
  const { position, match } = snapAxis(axis, proposed, { width: 0, height: 0, baselines: [] }, targets, minEdge, maxEdge, distance);
  return { size: (position - fixed) * direction, match, distance: Math.abs(position - proposed) };
}
