import { clampViewport, toOrdinal } from './timeline-model.js';

// A step describes the connection FROM the preceding step. Keep editorial order
// even where a plotting position is the only date we have.
export function resolveThreads(definitions, events, warnings = []) {
  const byId = new Map(events.map(event => [event.id, event]));
  const threads = [];
  for (const definition of definitions) {
    const steps = definition.steps.map((step, index) => {
      // Use evidence from both ends of a link and any additional cited records.
      // Reuse the source URLs in the CSV so later corrections carry through.
      const ids = [definition.steps[index - 1]?.id, step.id, ...(step.evidence ?? [])];
      const sources = ids.flatMap(id => byId.get(id)?.source?.split(' | ') ?? []);
      return { ...step, event: byId.get(step.id), sources: [...new Set(sources)] };
    });
    // Never splice across missing memories in a partial or stale download.
    const missing = steps.find(step => !step.event);
    if (missing) {
      if (steps.some(step => step.event)) warnings.push(`“${definition.title}” is unavailable. Missing memory ${missing.id}.`);
    } else if (steps.length >= 2) {
      threads.push({ ...definition, steps });
    }
  }
  return threads;
}

export function connectionsFor(threads, id) {
  return threads.flatMap(thread => {
    const index = thread.steps.findIndex(step => step.id === id);
    return index < 0 ? [] : [{ thread, index }];
  });
}

export function elapsedTime(previous, current) {
  if (!previous || [previous, current].some(event => event.dateStatus === 'Undated')) return '';
  const years = toOrdinal(current.year) - toOrdinal(previous.year);
  if (years < 0) return '';
  const approx = previous.approx || current.approx;
  if (years === 0) return approx ? 'Around the same time' : 'Same year';
  return `${approx ? 'c. ' : ''}${years.toLocaleString('en-GB')} ${years === 1 ? 'year' : 'years'} later`;
}

export function threadViewport(thread, scale) {
  const points = thread.steps.map(({ event }) => scale.toUnit(event.year));
  const left = Math.min(...points), right = Math.max(...points);
  const padding = Math.max(0.0005, (right - left) * 0.11);
  return clampViewport(left - padding, right + padding);
}

// Keep each stop clickable even when several centuries collapse into a few pixels.
// Pool only overlapping neighbours and centre each group on its true dates.
export function layoutThread(points, width, laneHeight) {
  const positioned = points.map(point => ({ ...point, anchor: point.x }));
  for (const lane of new Set(points.map(point => point.lane))) {
    const row = positioned.filter(point => point.lane === lane).sort((a, b) => a.x - b.x);
    const spacing = Math.min(width > 450 ? 100 : 74, width / Math.max(1, row.length - 1));
    const groups = [];
    for (const [i, point] of row.entries()) {
      // Subtract the minimum spacing so the group origins need only be monotone.
      let origin = point.x - i * spacing, count = 1;
      while (groups.length && groups.at(-1).origin > origin) {
        const last = groups.pop();
        origin = (last.origin * last.count + origin * count) / (last.count + count);
        count += last.count;
      }
      groups.push({ origin, count });
    }
    const limit = Math.max(0, width - spacing * (row.length - 1));
    let index = 0;
    for (const group of groups) {
      const origin = Math.min(limit, Math.max(0, group.origin));
      for (let i = 0; i < group.count; i++, index++) {
        const point = row[index];
        point.x = origin + index * spacing;
        point.compact = spacing < 46;
        point.y = lane * laneHeight + (point.compact ? (index % 2 ? laneHeight - 24 : 24) : 34);
      }
    }
  }
  return positioned;
}

export function connectionPath(a, b, width) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const start = `M${a.x},${a.y}`;
  if (!dy) {
    const lift = Math.min(38, Math.abs(dx) * 0.26);
    return `${start} C${a.x + dx / 3},${a.y - lift} ${b.x - dx / 3},${b.y - lift} ${b.x},${b.y}`;
  }
  // Curve vertically aligned stops away from the edges of the chart.
  const bend = Math.abs(dx) < 65 ? (a.x < width / 2 ? 1 : -1) * Math.min(44, Math.abs(dy) / 3) : 0;
  const x = (a.x + b.x) / 2 + bend;
  return `${start} C${x},${a.y} ${x},${b.y} ${b.x},${b.y}`;
}
