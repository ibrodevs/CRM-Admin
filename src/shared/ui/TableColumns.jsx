import { useEffect, useRef, useState } from 'react';
import { Button } from './Button.jsx';
import { FloatingPanel } from './FloatingPanel.jsx';

// Workspaces also contain legacy tables. Keep column visibility local to the
// workspace without changing their row data, selection or API requests.
export function TableColumns({ workspaceRef, namespace = 'registry', viewKey }) {
  const anchor = useRef(null);
  const [open, setOpen] = useState(false);
  const [columns, setColumns] = useState([]);
  const [hidden, setHidden] = useState([]);
  const key = `crm-table-columns:${namespace}:${viewKey || 'work'}`;
  useEffect(() => {
    try { const stored = JSON.parse(localStorage.getItem(key) || '[]'); setHidden(Array.isArray(stored) ? stored : []); } catch { setHidden([]); }
    setOpen(false);
  }, [key]);
  useEffect(() => {
    const root = workspaceRef.current;
    if (!root) return;
    const update = () => {
      const body = root.querySelector(':scope > .registry-workspace-body:not([hidden])') || root;
      const table = [...body.querySelectorAll('table.tbl')].find(node => !node.closest('[hidden]') && node.closest('.registry-workspace') === root);
      const headers = [...table?.querySelectorAll('thead > tr:first-child > th') || []];
      const next = headers.map((node, index) => ({ index, label: node.textContent.trim() })).filter(column => column.label);
      setColumns(previous => JSON.stringify(previous) === JSON.stringify(next) ? previous : next);
      if (!table) return;
      const hiddenIndexes = new Set(next.filter(column => hidden.includes(column.label)).map(column => column.index));
      // If a saved preference refers to every current column, keep the first.
      if (hiddenIndexes.size === next.length && next.length) hiddenIndexes.delete(next[0].index);
      for (const row of table.rows) {
        [...row.cells].forEach((cell, index) => {
          cell.toggleAttribute('data-column-hidden', cell.colSpan === 1 && hiddenIndexes.has(index));
        });
      }
    };
    update();
    const observer = new MutationObserver(update);
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [workspaceRef, hidden, viewKey]);
  if (columns.length < 2) return null;
  const toggle = label => {
    const next = hidden.includes(label) ? hidden.filter(value => value !== label) : [...hidden, label];
    setHidden(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch {}
  };
  return <div ref={anchor} className="registry-column-settings">
    <Button variant="secondary" icon="grid" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(value => !value)}>Столбцы</Button>
    {open && <FloatingPanel anchorRef={anchor} onClose={() => setOpen(false)} width={260} role="dialog" aria-label="Столбцы таблицы" className="table-columns-menu">
      <strong>Столбцы таблицы</strong>
      {columns.map(column => <label key={column.index}><input type="checkbox" checked={!hidden.includes(column.label)} disabled={!hidden.includes(column.label) && columns.filter(item => !hidden.includes(item.label)).length <= 1} onChange={() => toggle(column.label)} /><span>{column.label}</span></label>)}
    </FloatingPanel>}
  </div>;
}
