import { useEffect, useRef, useState } from 'react';
import { Button } from './Button.jsx';
import { FloatingPanel } from './FloatingPanel.jsx';
import { readTableColumns, visibleColumnPlan, applyColumnVisibility } from './table-columns.js';

// Workspaces also contain legacy tables. Keep column visibility local to the
// workspace without changing their row data, selection or API requests.
export function TableColumns({ workspaceRef, namespace = 'registry', viewKey }) {
  const anchor = useRef(null);
  const [open, setOpen] = useState(false);
  const [columns, setColumns] = useState([]);
  const [locked, setLocked] = useState([]);
  const [layout, setLayout] = useState({ key: '', hidden: [] });
  const hidden = layout.hidden;
  const key = `crm-table-columns:${namespace}:${viewKey || 'work'}`;
  useEffect(() => {
    try { const stored = JSON.parse(localStorage.getItem(key) || '[]'); setLayout({ key, hidden: Array.isArray(stored) ? stored : [] }); } catch { setLayout({ key, hidden: [] }); }
    setOpen(false);
  }, [key]);
  useEffect(() => {
    const root = workspaceRef.current;
    if (!root || layout.key !== key) return;
    const update = () => {
      const body = root.querySelector(':scope > .registry-workspace-body:not([hidden])') || root;
      const tables = [...body.querySelectorAll('table.tbl')].filter(node => !node.closest('[hidden]') && node.closest('.registry-workspace') === root);
      const plan = visibleColumnPlan(tables.map(readTableColumns), hidden);
      const next = plan.columns;
      setColumns(previous => JSON.stringify(previous) === JSON.stringify(next) ? previous : next);
      setLocked(previous => JSON.stringify(previous) === JSON.stringify(plan.locked) ? previous : plan.locked);
      if (JSON.stringify(plan.hidden) !== JSON.stringify(hidden)) {
        setLayout({ key, hidden: plan.hidden });
        try { localStorage.setItem(key, JSON.stringify(plan.hidden)); } catch {}
      }
      tables.forEach((table, index) => applyColumnVisibility(table, plan.indexes[index]));
    };
    update();
    const observer = new MutationObserver(update);
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [workspaceRef, hidden, viewKey, key, layout.key]);
  if (columns.length < 2 || layout.key !== key) return null;
  const toggle = label => {
    const next = hidden.includes(label) ? hidden.filter(value => value !== label) : [...hidden, label];
    setLayout({ key, hidden: next });
    try { localStorage.setItem(key, JSON.stringify(next)); } catch {}
  };
  return <div ref={anchor} className="registry-column-settings">
    <Button variant="secondary" icon="grid" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(value => !value)}>Столбцы</Button>
    {open && <FloatingPanel anchorRef={anchor} onClose={() => setOpen(false)} width={260} role="dialog" aria-label="Столбцы таблицы" className="table-columns-menu">
      <strong>Столбцы таблицы</strong>
      {columns.map(label => <label key={label}><input type="checkbox" checked={!hidden.includes(label)} disabled={locked.includes(label)} onChange={() => toggle(label)} /><span>{label}</span></label>)}
    </FloatingPanel>}
  </div>;
}
