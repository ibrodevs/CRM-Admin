import { Button } from './Button.jsx';

// A choice inside an already nested editor must not open a third drawer.
export function InlineChoice({ open, title, children, footer, onClose, className = '' }) {
  if (!open) return null;
  return <section className={`inline-choice ${className}`} aria-label={title}>
    <header><strong>{title}</strong><Button variant="ghost" size="sm" icon="x" aria-label={`Закрыть: ${title}`} onClick={onClose} /></header>
    <div className="inline-choice-body">{children}</div>
    {footer && <footer>{footer}</footer>}
  </section>;
}
