const spans = new WeakMap();

function sourceSpan(cell) {
  const previous = spans.get(cell);
  return previous && previous.applied === cell.colSpan ? previous.source : cell.colSpan;
}

export function readTableColumns(table) {
  const cells = table.tHead?.rows?.[0]?.cells || [];
  let start = 0;
  return [...cells].map(cell => {
    const span = sourceSpan(cell);
    const column = { label: cell.textContent.trim(), indexes: Array.from({ length: span }, (_, offset) => start + offset) };
    start += span;
    return column;
  }).filter(column => column.label);
}

export function visibleColumnPlan(groups, requestedHidden = []) {
  const hidden = new Set(requestedHidden.filter(value => typeof value === 'string'));
  const columns = [...new Set(groups.flatMap(group => group.map(column => column.label)))];
  // Every table keeps one data column, even when a saved layout is outdated.
  for (const group of groups) {
    if (group.length && group.every(column => hidden.has(column.label))) hidden.delete(group[0].label);
  }
  const locked = [...new Set(groups.flatMap(group => {
    const visible = group.filter(column => !hidden.has(column.label));
    return visible.length === 1 ? [visible[0].label] : [];
  }))];
  return { columns, hidden: [...hidden], locked, indexes: groups.map(group => new Set(group.filter(column => hidden.has(column.label)).flatMap(column => column.indexes))) };
}

export function applyColumnVisibility(table, hiddenIndexes) {
  for (const row of table.rows) {
    let start = 0;
    for (const cell of row.cells) {
      const source = sourceSpan(cell);
      const visible = Array.from({ length: source }, (_, offset) => start + offset).filter(index => !hiddenIndexes.has(index)).length;
      start += source;
      cell.toggleAttribute('data-column-hidden', visible === 0);
      const applied = Math.max(1, visible);
      if (cell.colSpan !== applied) cell.colSpan = applied;
      spans.set(cell, { source, applied });
    }
  }
}
