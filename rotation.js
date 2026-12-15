export const ROTATION_SNAP_DEGREES = 3;
const ROTATION_STEP = 45;

export function turnVector(x, y, angle) {
  const radians = angle * Math.PI / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return { x: x * cos - y * sin, y: x * sin + y * cos };
}

export function rectCenter({ x, y, width, height }) {
  return { x: x + width / 2, y: y + height / 2 };
}

export function rotationBounds(rect, angle) {
  if (!angle) return rect;
  const center = rectCenter(rect);
  const alongWidth = turnVector(rect.width, 0, angle);
  const alongHeight = turnVector(0, rect.height, angle);
  const width = Math.abs(alongWidth.x) + Math.abs(alongHeight.x);
  const height = Math.abs(alongWidth.y) + Math.abs(alongHeight.y);
  return { x: center.x - width / 2, y: center.y - height / 2, width, height };
}

export function pointerBearing(center, point) {
  const x = point.x - center.x;
  const y = point.y - center.y;
  return Math.hypot(x, y) < .5 ? null : Math.atan2(y, x) * 180 / Math.PI;
}

function normalizedAngle(angle) {
  return ((angle % 360) + 360) % 360;
}

export function bearingDelta(previous, next) {
  return normalizedAngle(next - previous + 180) - 180;
}

export function appliedAngle(raw, shift) {
  const nearest = Math.round(raw / ROTATION_STEP) * ROTATION_STEP;
  const snapped = shift || Math.abs(raw - nearest) <= ROTATION_SNAP_DEGREES + 1e-8;
  return normalizedAngle(snapped ? nearest : Math.round(raw));
}

export function anchoredResize(origin, width, height, horizontal, vertical, angle) {
  const center = rectCenter(origin);
  const shift = turnVector(horizontal * (width - origin.width) / 2, vertical * (height - origin.height) / 2, angle);
  return { x: center.x + shift.x - width / 2, y: center.y + shift.y - height / 2, width, height };
}

export function resizeFraction(from, to, bounds) {
  const start = [from.x, from.y, from.x + from.width, from.y + from.height];
  const end = [to.x, to.y, to.x + to.width, to.y + to.height];
  const limits = [bounds.left, bounds.top, bounds.right, bounds.bottom];
  let fraction = 1;
  for (let index = 0; index < limits.length; index++) {
    const sign = index < 2 ? -1 : 1;
    const delta = sign * (end[index] - start[index]);
    if (delta <= 1e-8) continue;
    const room = Math.max(0, sign * (limits[index] - start[index]));
    fraction = Math.min(fraction, room / delta);
  }
  return fraction;
}
