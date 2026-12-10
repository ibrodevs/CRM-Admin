import { Children, cloneElement, isValidElement, useState } from 'react';
import { Checkbox } from './Checkbox.jsx';
import { Button } from './Button.jsx';

// Keep selection attached to record keys when the registry is sorted or filtered.
export function RegistryTable({ children, selectionLabel = 'строк', ...props }) {
  const [selected, setSelected] = useState(() => new Set());
  const sections = Children.toArray(children);
  const selectable = row => isValidElement(row) && row.type === 'tr' && row.key != null && Children.toArray(row.props.children).every(cell => !cell.props?.colSpan || cell.props.colSpan === 1);
  const rows = [];
  sections.filter(section => section.type === 'tbody').forEach(section => Children.forEach(section.props.children, row => { if (selectable(row)) rows.push(row); }));
  const keys = rows.map(row => row.key);
  const all = keys.length > 0 && keys.every(key => selected.has(key));
  const toggle = key => setSelected(current => { const next = new Set(current); if (next.has(key)) next.delete(key); else next.add(key); return next; });
  return <>
    {selected.size > 0 && <div className="registry-selection-bar"><span>Выбрано {selectionLabel}: {selected.size}</span><Button size="sm" variant="secondary" onClick={() => setSelected(new Set())}>Снять выбор</Button></div>}
    <table {...props}>{sections.map(section => {
      if (!['thead', 'tbody'].includes(section.type)) return section;
      return cloneElement(section, {}, Children.map(section.props.children, row => {
        if (!isValidElement(row) || row.type !== 'tr') return row;
        const header = section.type === 'thead';
        if (!header && !selectable(row)) return cloneElement(row, {}, Children.map(row.props.children, cell => isValidElement(cell) && cell.props.colSpan ? cloneElement(cell, { colSpan: cell.props.colSpan + 1 }) : cell));
        const on = selected.has(row.key);
        const Cell = header ? 'th' : 'td';
        return cloneElement(row, header ? {} : { 'aria-selected': on }, <Cell key="selection" className="registry-select-cell" onClick={event => event.stopPropagation()}>
          <Checkbox aria-label={header ? 'Выбрать все строки' : 'Выбрать строку'} on={header ? all : on} disabled={header && !keys.length} onChange={() => header ? setSelected(current => { const next = new Set(current); keys.forEach(key => all ? next.delete(key) : next.add(key)); return next; }) : toggle(row.key)} />
        </Cell>, row.props.children);
      }));
    })}</table>
  </>;
}
