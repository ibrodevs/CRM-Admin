import { cloneElement, isValidElement, useId, useLayoutEffect, useRef, useState } from 'react';
import { Icon } from '../icons/index.jsx';
import { FloatingPanel } from './FloatingPanel.jsx';

function ActionMenu({ items, trigger }) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef(null);
  const panelRef = useRef(null);
  const initialFocus = useRef('first');
  const menuId = useId();
  const options = () => [...(panelRef.current?.querySelectorAll('[role="menuitem"]:not(:disabled)') || [])];
  useLayoutEffect(() => {
    if (!open) return undefined;
    // FloatingPanel first measures and reveals its portal. A hidden menu item
    // cannot receive focus during the parent's initial layout effect.
    const frame = requestAnimationFrame(() => { const nodes = options(); (initialFocus.current === 'last' ? nodes.at(-1) : nodes[0])?.focus(); });
    return () => cancelAnimationFrame(frame);
  }, [open]);
  const triggerKeys = event => {
    if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return;
    event.preventDefault(); event.stopPropagation();
    initialFocus.current = event.key === 'ArrowUp' ? 'last' : 'first'; setOpen(true);
  };
  const menuKeys = event => {
    if (event.key === 'Tab') { setOpen(false); triggerRef.current?.focus(); return; }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault(); event.stopPropagation();
    const nodes = options(), at = nodes.indexOf(document.activeElement);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? nodes.length - 1 : (at + (event.key === 'ArrowUp' ? -1 : 1) + nodes.length) % nodes.length;
    nodes[next]?.focus();
  };
  const control = isValidElement(trigger) ? cloneElement(trigger, { 'aria-haspopup': 'menu', 'aria-expanded': open, 'aria-controls': open ? menuId : undefined }) : trigger;
  return <div style={{ position: 'relative' }}>
    <span ref={node => { triggerRef.current = node?.querySelector('button,[tabindex]') || node; }} style={{ display: 'inline-flex' }} onKeyDown={triggerKeys} onClick={(event) => { event.stopPropagation(); initialFocus.current = 'first'; setOpen((value) => !value); }}>{control}</span>
    {open && <FloatingPanel anchorRef={triggerRef} panelRef={panelRef} id={menuId} role="menu" onKeyDown={menuKeys} onClose={() => setOpen(false)} className="dropdown" width={280} align="end">
      {items.map((item, index) => item.sep ? <div key={index} role="separator" className="dropdown-sep" /> :
        <button key={index} type="button" role="menuitem" tabIndex={-1} disabled={item.disabled} className={'dropdown-item' + (item.danger ? ' danger' : '')} style={{ width: '100%', border: 0, fontFamily: 'inherit', textAlign: 'left' }} onClick={(event) => { event.stopPropagation(); setOpen(false); triggerRef.current?.focus(); item.onClick?.(); }}>
          {item.icon && <Icon name={item.icon} />}{item.label}
        </button>)}
    </FloatingPanel>}
  </div>;
}

export { ActionMenu };
