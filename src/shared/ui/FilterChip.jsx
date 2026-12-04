import { FloatingPanel, containsFloatingTarget } from './FloatingPanel.jsx';
import { useState, useEffect, useRef } from 'react';
import { Icon } from '../icons/index.jsx';

// Registry filters share one trigger and menu; editing fields keep using Select.
function FilterChip({ label, options = [], value, onChange, icon = 'filter', allLabel = 'Все', allowAll = true, title, className = '', disabled = false, 'aria-label': ariaLabel }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null), trigger = useRef(null), menu = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const frame = requestAnimationFrame(() => (menu.current?.querySelector('[aria-checked="true"]') || menu.current?.querySelector('[role="menuitemradio"]'))?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, [open]);
  useEffect(() => {
    const close = event => { if (ref.current && !containsFloatingTarget(ref.current, event.target)) setOpen(false); };
    document.addEventListener('pointerdown', close, true);
    return () => document.removeEventListener('pointerdown', close, true);
  }, []);
  const hasValue = value !== '' && value != null;
  const cur = options.find(option => (option.value ?? option) === value);
  const curLabel = hasValue ? (cur ? (cur.label ?? cur) : value) : label;
  const pick = next => { onChange(next); setOpen(false); trigger.current?.focus({ preventScroll: true }); };
  const move = event => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const items = [...event.currentTarget.querySelectorAll('[role="menuitemradio"]')];
    const current = items.indexOf(document.activeElement);
    const index = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : (current + (event.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length;
    event.preventDefault(); items[index]?.focus({ preventScroll: true });
  };
  return <div className={'filter-chip' + (className ? ' ' + className : '')} ref={ref}>
    <button ref={trigger} type="button" title={title || (typeof curLabel === 'string' ? curLabel : label)} aria-label={ariaLabel || label} aria-haspopup="menu" aria-expanded={open} disabled={disabled}
      className={'chip filter-chip-trigger' + (hasValue ? ' is-active' : '')}
      onClick={() => setOpen(current => !current)} onKeyDown={event => { if (['ArrowDown', 'ArrowUp'].includes(event.key)) { event.preventDefault(); setOpen(true); } }}>
      <span>{curLabel}</span><Icon name={icon === 'filter' ? 'filter' : 'chevDown'} />
    </button>
    {open && !disabled && <FloatingPanel anchorRef={trigger} panelRef={menu} onClose={() => setOpen(false)} className="dropdown filter-chip-menu" width={260} role="menu" aria-label={ariaLabel || label} onKeyDown={move}>
      {allowAll && <><button type="button" role="menuitemradio" aria-checked={!hasValue} className={'dropdown-item' + (!hasValue ? ' is-selected' : '')} onClick={() => pick('')}>{allLabel}{!hasValue && <Icon name="check" className="dropdown-item-mark" />}</button><div className="dropdown-sep" /></>}
      {options.filter(option => (option?.value ?? option) !== '' && (option?.value ?? option) != null).map(option => {
        const val = option.value ?? option, selected = value === val;
        return <button type="button" key={val} role="menuitemradio" aria-checked={selected} className={'dropdown-item' + (selected ? ' is-selected' : '')} onClick={() => pick(val)}>{option.label ?? option}{selected && <Icon name="check" className="dropdown-item-mark" />}</button>;
      })}
    </FloatingPanel>}
  </div>;
}

export { FilterChip };
