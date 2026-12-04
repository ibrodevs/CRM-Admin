import { Fragment } from 'react';
import { Icon } from '../icons/index.jsx';

export function Breadcrumbs({ items, label = 'Навигация' }) {
  return <nav className="workspace-breadcrumbs" aria-label={label}>{items.filter(Boolean).map((item, index, all) => <Fragment key={item.key || index}>
    {index > 0 && <Icon name="chevRight" />}
    {item.onClick && index < all.length - 1 ? <button type="button" onClick={item.onClick} title={item.label}>{item.label}</button> : <span title={item.label} aria-current={index === all.length - 1 ? 'page' : undefined}>{item.label}</span>}
  </Fragment>)}</nav>;
}
