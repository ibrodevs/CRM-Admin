import { useEffect, useRef } from 'react';
import ReactDOM from 'react-dom';
import { Icon } from '../icons/index.jsx';
import { Button } from './Button.jsx';

// ——— Слои модальных окон ————————————————————————————————————————————————
// Каждое открытое окно (Drawer / Modal) регистрируется в общем стеке. Escape
// закрывает только верхний слой, иначе одно нажатие схлопывало сразу все
// панели: оператор из вложенного предпросмотра вылетал в общий список,
// потеряв открытый редактор.
const OVERLAY_LAYERS = [];
let overlayLayerOrder = 0;

// ——— Порядок наложения ————————————————————————————————————————————————
// Все оверлеи рендерятся порталом в body, поэтому порядок в DOM не отражает
// вложенность: Drawer, открытый изнутри StackPanel, оказывался под ним и
// выглядел как «кнопка не работает». Каждый слой при открытии получает свой
// z-index — на 10 выше предыдущего, — и всегда ложится поверх того, из
// которого его открыли. Потолок 170 держит слои ниже тостов (200).
const OVERLAY_Z_BASE = 80;
const OVERLAY_Z_STEP = 10;
const OVERLAY_Z_MAX = 170;
let overlayZDepth = 0;

function useOverlayZIndex(open) {
  const zRef = useRef(0);
  if (open && !zRef.current) {
    overlayZDepth += 1;
    zRef.current = Math.min(OVERLAY_Z_MAX, OVERLAY_Z_BASE + overlayZDepth * OVERLAY_Z_STEP);
  }
  useEffect(() => {
    if (!open) return undefined;
    return () => { overlayZDepth = Math.max(0, overlayZDepth - 1); zRef.current = 0; };
  }, [open]);
  return zRef.current || OVERLAY_Z_BASE + OVERLAY_Z_STEP;
}

let overlayEscapeBound = false;

// Service workflows share one canvas. A child reveals a small strip of the
// previous panel instead of choosing an unrelated width or resizing its parent.
function workspacePanelLeft(viewportWidth, sidebarRight, depth) {
  if (viewportWidth <= 760) return 0;
  const base = Math.max(0, Math.min(sidebarRight, viewportWidth - 680));
  return base + Math.min(Math.min(depth, 4) * 12, Math.max(0, viewportWidth - base - 680));
}

function syncOverlayWorkspace() {
  if (typeof document === 'undefined') return;
  const viewportWidth = document.documentElement?.clientWidth || window.innerWidth;
  const sidebarRight = document.querySelector('.sidebar')?.getBoundingClientRect().right || 0;
  let depth = -1;
  window.dispatchEvent(new CustomEvent('crm-workspace-overlay', { detail: { open: OVERLAY_LAYERS.some(layer => layer.panelRef?.current && !layer.compact) } }));
  for (const layer of OVERLAY_LAYERS) {
    const panel = layer.panelRef?.current;
    if (!panel?.classList) continue;
    if (!layer.compact && depth < 0) depth = 0;
    const managed = depth >= 0 && !layer.compact;
    panel.classList.toggle('service-overlay-panel', managed);
    panel.parentElement?.classList.toggle('service-overlay', managed);
    if (managed) {
      panel.style.setProperty('--workspace-left', `${workspacePanelLeft(viewportWidth, sidebarRight, depth)}px`);
      panel.dataset.workspaceDepth = String(depth++);
    } else {
      panel.style.removeProperty('--workspace-left');
      delete panel.dataset.workspaceDepth;
    }
  }
}

let overlayWorkspaceObserver;
function observeOverlayWorkspace() {
  if (typeof document === 'undefined') return;
  window.addEventListener('resize', syncOverlayWorkspace);
  const sidebar = document.querySelector('.sidebar');
  if (!overlayWorkspaceObserver && sidebar && typeof ResizeObserver !== 'undefined') {
    overlayWorkspaceObserver = new ResizeObserver(syncOverlayWorkspace);
    overlayWorkspaceObserver.observe(sidebar);
  }
}

// Диалог печати браузера возвращает фокус в страницу и в части браузеров
// доставляет туда же Escape, которым его закрыли. На время печати и коротко
// после неё закрытие по Escape и по клику вне окна блокируется — редактор
// обязан пережить печать.
let printGuardUntil = 0;

function isPrintGuardActive() {
  return Date.now() < printGuardUntil;
}

// Устанавливает окно защиты абсолютно, а не «не меньше текущего»: иначе
// длинное удержание на время диалога печати не снималось бы после его
// закрытия и окна нельзя было бы закрыть ещё минуту.
function holdOverlaysDuringPrint(ms = 1200) {
  printGuardUntil = Date.now() + ms;
}

// Печать конкретного окна без выхода из редактора: подсветили нужный слой,
// напечатали, сняли подсветку и удержали слои от закрытия.
function printOverlayScope(node, { onDone } = {}) {
  if (typeof window === 'undefined') return;
  const overlay = node?.closest?.('.drawer-overlay') || null;
  const cleanup = () => {
    document.body.classList.remove('receipt-printing');
    overlay?.classList.remove('receipt-print-target');
    holdOverlaysDuringPrint(1200);
    if (onDone) onDone();
  };
  holdOverlaysDuringPrint(60000);
  overlay?.classList.add('receipt-print-target');
  document.body.classList.add('receipt-printing');
  window.addEventListener('afterprint', cleanup, { once: true });
  try {
    window.print();
  } finally {
    window.setTimeout(cleanup, 1000);
  }
}

function bindOverlayEscape() {
  if (overlayEscapeBound || typeof window === 'undefined') return;
  overlayEscapeBound = true;
  window.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    if (document.querySelector('.session-lock')) { event.preventDefault(); event.stopImmediatePropagation(); return; }
    if (!OVERLAY_LAYERS.length) return;
    // A held key must not close the search underneath the room details.
    if (event.repeat) { event.preventDefault(); event.stopImmediatePropagation(); return; }
    if (isPrintGuardActive()) { event.preventDefault(); event.stopPropagation(); return; }
    const top = OVERLAY_LAYERS[OVERLAY_LAYERS.length - 1];
    event.preventDefault();
    event.stopImmediatePropagation();
    top.close();
  }, true);
}

// Регистрация окна в стеке. onClose читается через ref, поэтому пересоздание
// обработчика на каждом рендере не переставляет слой в конец стека.
function useOverlayLayer(open, onClose, { panelRef, workspace = false, compact = false } = {}) {
  const closeRef = useRef(onClose);
  const layerRef = useRef(null);
  const orderRef = useRef(0);
  if (!open) orderRef.current = 0;
  else if (!orderRef.current) orderRef.current = ++overlayLayerOrder;
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return undefined;
    bindOverlayEscape();
    const layer = { order: orderRef.current, panelRef, workspace, compact, close: () => { if (closeRef.current) closeRef.current(); } };
    layerRef.current = layer;
    OVERLAY_LAYERS.push(layer);
    // React commits child effects first; visual nesting follows render order.
    OVERLAY_LAYERS.sort((a, b) => a.order - b.order);
    if (panelRef) { syncOverlayWorkspace(); observeOverlayWorkspace(); }
    return () => {
      const index = OVERLAY_LAYERS.indexOf(layer);
      if (index >= 0) OVERLAY_LAYERS.splice(index, 1);
      layerRef.current = null;
      syncOverlayWorkspace();
      if (!OVERLAY_LAYERS.length) {
        if (typeof window !== 'undefined') window.removeEventListener('resize', syncOverlayWorkspace);
        overlayWorkspaceObserver?.disconnect();
        overlayWorkspaceObserver = undefined;
      }
    };
  }, [open, panelRef, workspace, compact]);
  return layerRef;
}

// Клик по подложке закрывает окно, но не сразу после печати и не когда поверх
// открыт ещё один слой (клик по нему не должен ронять нижние панели).
function overlayBackdropClose(event, onClose, layerRef) {
  if (event.target !== event.currentTarget) return;
  if (layerRef && OVERLAY_LAYERS.at(-1) !== layerRef.current) return;
  if (isPrintGuardActive()) return;
  if (onClose) onClose();
}

const MODAL_FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function useOverlayFocus(open, modalRef, layerRef) {
  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const previousFocus = document.activeElement;
    const panel = modalRef.current;
    const isTop = () => OVERLAY_LAYERS.at(-1) === layerRef.current;
    const frame = window.requestAnimationFrame(() => {
      if (isTop() && panel && !panel.contains(document.activeElement)) panel.focus({ preventScroll: true });
    });
    const h = (e) => {
      if (e.key !== 'Tab' || !modalRef.current || !isTop()) return;
      const controls = Array.from(modalRef.current.querySelectorAll(MODAL_FOCUSABLE)).filter((node) =>
        !node.closest?.('[hidden], [inert], [aria-hidden="true"]') && (!node.getClientRects || node.getClientRects().length));
      if (!controls.length) {
        e.preventDefault();
        modalRef.current.focus();
        return;
      }
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === modalRef.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (document.activeElement === last || document.activeElement === modalRef.current)) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', h);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('keydown', h);
      if ((document.activeElement === document.body || document.activeElement === panel || panel?.contains(document.activeElement)) && previousFocus?.isConnected !== false) {
        previousFocus?.focus?.({ preventScroll: true });
      }
    };
  }, [open, modalRef, layerRef]);
}

function Modal({ open, onClose, children, size, className = '', ariaLabel = 'Диалоговое окно' }) {
  const modalRef = useRef(null);
  const layerRef = useOverlayLayer(open, onClose);
  const zIndex = useOverlayZIndex(open);
  useOverlayFocus(open, modalRef, layerRef);
  if (!open) return null;
  const sizeClass = size ? 'modal-' + size + ' ' : '';
  return (
    <div className="overlay" style={{ zIndex }} onMouseDown={(e) => overlayBackdropClose(e, onClose, layerRef)}>
      <div ref={modalRef} className={'modal ' + sizeClass + className} role="dialog" aria-modal="true" aria-label={ariaLabel} tabIndex={-1}>
        <div className="modal-content scroll">{children}</div>
      </div>
    </div>
  );
}

function ModalHeader({ title, sub, onClose }) {
  return (
    <div className="modal-head">
      <div>
        <h2 className="modal-title">{title}</h2>
        {sub && <div className="modal-sub">{sub}</div>}
      </div>
      {onClose && <button type="button" className="modal-close" onClick={onClose} aria-label={'Закрыть окно «' + title + '»'}><Icon name="x" /></button>}
    </div>
  );
}

function Drawer({ open, onClose, title, sub, children, footer, width, compact = false, className = '' }) {
  const drawerRef = useRef(null);
  const layerRef = useOverlayLayer(open, onClose, { panelRef: drawerRef, compact });
  const zIndex = useOverlayZIndex(open);
  useOverlayFocus(open, drawerRef, layerRef);
  if (!open) return null;
  // Рендерим порталом в body: иначе вложенный в другую панель (container-type/overflow)
  // Drawer с position:fixed привязывается к коробке родителя и открывается неправильно.
  const node = (
    <div className="drawer-overlay" style={{ zIndex }} onMouseDown={(e) => overlayBackdropClose(e, onClose, layerRef)}>
      <div ref={drawerRef} className={`drawer scroll${compact ? ' compact-selector-panel' : ''}${className ? ` ${className}` : ''}`} style={width ? { width } : null} role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : 'Диалоговое окно'} tabIndex={-1}>
        <div className="drawer-head">
          <div>
            <h2 className="modal-title" style={{ fontSize: 24 }}>{title}</h2>
            {sub && <div className="modal-sub">{sub}</div>}
          </div>
          <button type="button" className="modal-close" aria-label={'Закрыть окно «' + title + '»'} onClick={onClose}><Icon name="x" /></button>
        </div>
        <div className="drawer-body">{children}</div>
        {footer && <div className="drawer-foot">{footer}</div>}
      </div>
    </div>
  );
  return (typeof document !== 'undefined') ? ReactDOM.createPortal(node, document.body) : node;
}

function ConfirmDialog({ open, title = 'Вы уверены?', message, confirmLabel = 'Удалить', confirmVariant = 'danger', onConfirm, onCancel }) {
  return (
    <Drawer compact open={open} onClose={onCancel} title={title} width="min(440px,92vw)" className="confirm-dialog-drawer"
      footer={<>
        <Button variant="secondary" onClick={onCancel} style={{ flex: 1 }}>Отменить</Button>
        <Button variant={confirmVariant} onClick={onConfirm} style={{ flex: 1 }}>{confirmLabel}</Button>
      </>}>
      <div style={{ color: 'var(--muted)', fontSize: 15, lineHeight: 1.5 }}>{message}</div>
    </Drawer>
  );
}

export { OVERLAY_LAYERS, OVERLAY_Z_BASE, useOverlayZIndex, overlayEscapeBound, printGuardUntil, isPrintGuardActive, holdOverlaysDuringPrint, printOverlayScope, bindOverlayEscape, useOverlayLayer, useOverlayFocus, workspacePanelLeft, syncOverlayWorkspace, overlayBackdropClose, MODAL_FOCUSABLE, Modal, ModalHeader, Drawer, ConfirmDialog };
