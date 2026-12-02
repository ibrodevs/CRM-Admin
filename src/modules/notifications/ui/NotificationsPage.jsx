import { RegistryWorkspace } from '../../../shared/drafts/RegistryWorkspace.jsx';
import { notificationPresentation } from '../../../shared/lib/notification-presentation.js';
import { PageActionProvider, PageActions } from '../../../shared/ui/PageActions.jsx';
import { SearchToolbar } from '../../../shared/ui/SearchToolbar.jsx';
import { SectionInfo } from '../../../shared/ui/SectionInfo.jsx';
import { useState, useEffect } from 'react';
import { Icon } from '../../../shared/icons/index.jsx';
import { ActionMenu } from '../../../shared/ui/ActionMenu.jsx';
import { Button } from '../../../shared/ui/Button.jsx';
import { Drawer } from '../../../shared/ui/Overlays.jsx';
import { EmptyState } from '../../../shared/ui/EmptyState.jsx';
import { FilterChip } from '../../../shared/ui/FilterChip.jsx';
import { Pill } from '../../../shared/ui/Pill.jsx';
import { SearchBox } from '../../../shared/ui/SearchBox.jsx';
import { Tabs } from '../../../shared/ui/Tabs.jsx';
import { Toggle } from '../../../shared/ui/Toggle.jsx';
import { useToast } from '../../../shared/ui/Toast.jsx';
import { ERR_CATEGORIES, ERR_SEVERITY, ERR_SYSTEMS, INTEGRATION_ERROR_CODES, NOTIF_PRIORITY, NOTIF_PRIO_RANK, NOTIF_SOURCE } from '../../../legacy/data/index.jsx';
import { Topbar } from '../../../shared/ui/Topbar.jsx';
import { notificationsApi } from '../api/notificationsApi.js';




const NOTIF_TAB = { finance: 'finance', documents: 'documents', offers: 'offers', returns: 'aftersale', order: 'overview' };
function notifGo(n, onNavigate, onOpenOrder, orders = []) {

  const link = typeof n.link === 'string' ? { type: n.link } : (n.link || {});
  if (link.type === 'dashboard') { onNavigate?.('dashboard'); return; }
  if (link.type === 'offers' && link.resourceId) { onNavigate?.(`offers/${link.resourceId}`); return; }
  const svc = link.svc;
  const tab = n.source === 'Чаты' ? 'chat' : (svc ? 'services' : (NOTIF_TAB[link.type] || 'overview'));
  if (n.order && onOpenOrder) {
    const o = orders.find((x) => String(x.no) === String(n.order) || String(x.id) === String(n.order));
    if (o) onOpenOrder(o, tab, svc || null);
    else onNavigate && onNavigate(link.type || 'orders');
  } else onNavigate && onNavigate(link.type || 'notifications');
}


function NotificationRow({ n, orders = [], onAct, onRead, onPin, onDismiss, onOpenCode }) {
  const sourceIcon = ({ 'Заказы': 'orders', 'Авиа': 'plane', 'КП': 'template', 'Финансы': 'clock', 'Документы': 'notificationDocument', 'Возвраты': 'refund', 'Чаты': 'notificationMessage', 'Поставщики': 'suppliers', 'Интеграции': 'api', 'Система': 'bell' })[n.source] || 'bell';
  const details = notificationPresentation(n, { orders });
  const createdAt = n.date || n.created_at;
  const date = createdAt ? new Date(createdAt) : null;
  const created = date && Number.isFinite(date.getTime()) ? date.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : n.created || '—';
  return (
    <div className={'ntf ntf-compact p-' + n.priority + (n.read ? '' : ' unread')}>
      <span className="ntf-ic" aria-hidden="true"><Icon name={sourceIcon} /></span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="ntf-title">{!n.read && <span className="ntf-unread-dot" />}{n.title}{n.pinned && <Icon name="star" className="ntf-pinned" title="Закреплено" />}</div>
        <div className="ntf-desc" title={n.desc}>{details.order?.client && <strong className="ntf-client">{details.order.client} · </strong>}{n.desc}</div>
        <div className="ntf-meta">
          <span className="ntf-priority">{n.priority === 'Критический' ? 'Срочно · Критический' : n.priority === 'Высокий' ? 'Требует внимания' : n.priority}</span>
          <span>{n.source}</span>
          {n.errCode && <button type="button" className="ntf-resource" title="Открыть код ошибки" onClick={() => onOpenCode?.(n.errCode)}><Icon name="api" />{n.errCode}</button>}
          {details.orderNumber ? <button type="button" className="ntf-resource" onClick={() => onAct(n)} title="Открыть связанный заказ"><Icon name="orders" />{details.orderNumber}</button> : n.order && <span className="ntf-resource-missing">Заказ недоступен</span>}
          <span className="ntf-owner" title={`Ответственный: ${n.resp || 'Не назначен'}`}><Icon name="user" />{n.resp || 'Не назначен'}</span>
          <time className="ntf-time" title={`Создано: ${n.created || created}`}>{created}</time>
        </div>
        {(n.undelivered || []).length > 0 && (
          <div className="ntf-meta" style={{ marginTop: 4 }}>
            {n.undelivered.map((delivery) => (
              <span key={delivery.channel} title={delivery.error}>
                <Pill tone="amber">{delivery.label}: {delivery.stateLabel}</Pill>
              </span>
            ))}
          </div>
        )}
      </div>
      <div className="ntf-actions">
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          {n.act && <Button variant="secondary" iconRight="chevRight" onClick={() => onAct(n)}>{n.act === 'Перейти' ? 'Открыть' : n.act}</Button>}
          <ActionMenu trigger={<Button variant="ghost" icon="more" aria-label="Действия с уведомлением" />}
            items={[
              { icon: n.read ? 'eyeOff' : 'check', label: n.read ? 'Отметить непрочитанным' : 'Отметить прочитанным', onClick: () => onRead(n.id) },
              { icon: 'star', label: n.pinned ? 'Открепить' : 'Закрепить', onClick: () => onPin(n.id) },
              { sep: true }, { icon: 'x', label: 'Закрыть', danger: true, onClick: () => onDismiss(n.id) },
            ]} />
        </div>
      </div>
    </div>
  );
}


// Те же правила доставки, что и в «Настройках»: раньше здесь стояли локальные
// переключатели, которые никуда не сохранялись и сбрасывались при закрытии.
const NOTIF_RULE_OPTIONS = [
  { label: 'Уведомления о новых заказах', desc: 'Создание и изменение заказов' },
  { label: 'Уведомления о платежах', desc: 'Поступления, возвраты и задолженности' },
  { label: 'SMS-уведомления', desc: 'Требуется подключённая служба доставки' },
  { label: 'E-mail уведомления', desc: 'Дублирование событий на почту' },
  { label: 'Push в Telegram', desc: 'Требуется подключённый бот' },
  { label: 'Просрочки и дедлайны SLA', desc: 'Тайм-лимиты, сроки КП и нормативы отклика' },
];
const NOTIF_RULE_FALLBACK = [true, true, false, true, false, true];

function NotifSettingsDrawer({ open, onClose }) {
  const toast = useToast();
  const [rules, setRules] = useState(NOTIF_RULE_FALLBACK);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const controller = new AbortController();
    setReady(false);
    notificationsApi.rules(controller.signal)
      .then((data) => {
        const rows = Array.isArray(data) ? data : [];
        setRules(NOTIF_RULE_OPTIONS.map((_, i) => rows.find((rule) => rule.event_type === `ui.preference.${i}`)?.is_active ?? NOTIF_RULE_FALLBACK[i]));
        setReady(true);
      })
      .catch((error) => { if (!controller.signal.aborted) toast(error.message || 'Не удалось загрузить настройки', 'err'); });
    return () => controller.abort();
  }, [open]);

  const save = async () => {
    setSaving(true);
    try { await notificationsApi.setRules({ rules }); toast('Настройки уведомлений сохранены', 'ok'); onClose(); }
    catch (error) { toast(error.message || 'Не удалось сохранить настройки', 'err'); }
    finally { setSaving(false); }
  };

  return (
    <Drawer open={open} onClose={onClose} title="Настройки уведомлений"
      footer={<>
        <Button variant="secondary" onClick={onClose}>Отмена</Button>
        <Button style={{ flex: 1 }} icon="check" disabled={!ready || saving} onClick={save}>{saving ? 'Сохранение…' : 'Сохранить'}</Button>
      </>}>
      <p style={{ color: 'var(--muted)', fontSize: 14, marginTop: 0 }}>Выберите, какие события показывать в центре уведомлений и как их доставлять.</p>
      {NOTIF_RULE_OPTIONS.map((option, i) => (
        <div key={option.label} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '16px 0', borderBottom: i < NOTIF_RULE_OPTIONS.length - 1 ? '1px solid var(--line)' : 'none' }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 600, color: 'var(--ink)' }}>{option.label}</div>
            <div style={{ fontSize: 13, color: 'var(--muted)' }}>{option.desc}</div>
          </div>
          <Toggle on={rules[i]} onChange={(value) => setRules((current) => current.map((item, j) => j === i ? value : item))} />
        </div>
      ))}
    </Drawer>
  );
}


function ErrorCodesDrawer({ open, focusCode, onClose }) {
  const [q, setQ] = useState('');
  const [fSys, setFSys] = useState('');
  const [fCat, setFCat] = useState('');
  useEffect(() => { if (open) { setQ(focusCode || ''); setFSys(''); setFCat(''); } }, [open, focusCode]);
  if (!open) return null;
  const rows = INTEGRATION_ERROR_CODES.filter((e) =>
    (!fSys || e.system === fSys) && (!fCat || e.category === fCat) &&
    (!q || `${e.code} ${e.title} ${e.desc} ${e.system} ${e.category}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <Drawer open={open} onClose={onClose} title="Коды ошибок интеграций"
      sub="Сбои API поставщиков и GDS, платёжного шлюза и внутренние ошибки — с расшифровкой и действиями"
      width="min(880px,96vw)"
      footer={<Button className="btn-block" variant="secondary" onClick={onClose}>Закрыть</Button>}>
      <SearchToolbar>
        <SearchBox value={q} onChange={setQ} placeholder="Код, система, описание…" style={{ width: 240 }} />
        <FilterChip label="Система" value={fSys} onChange={setFSys} options={ERR_SYSTEMS} />
        <FilterChip label="Категория" value={fCat} onChange={setFCat} options={ERR_CATEGORIES} />
      </SearchToolbar>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {rows.map((e) => (
          <div key={e.code} className="card card-pad" style={{ borderLeft: '3px solid var(--' + (ERR_SEVERITY[e.severity] || 'muted') + ')' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <code style={{ fontFamily: 'ui-monospace, Menlo, monospace', fontWeight: 700, fontSize: 13, background: 'var(--surface-2)', padding: '3px 9px', borderRadius: 6, color: 'var(--ink)' }}>{e.code}</code>
              <span style={{ fontWeight: 600, color: 'var(--ink)' }}>{e.title}</span>
              <div style={{ flex: 1 }} />
              <Pill tone={ERR_SEVERITY[e.severity]}>{e.severity}</Pill>
            </div>
            <div style={{ display: 'flex', gap: 8, margin: '9px 0', flexWrap: 'wrap' }}>
              <Pill tone="gray">{e.system}</Pill><Pill tone="gray">{e.category}</Pill>
            </div>
            <div style={{ fontSize: 13, color: 'var(--body)', marginBottom: 8 }}>{e.desc}</div>
            <div style={{ fontSize: 13, color: 'var(--muted)', display: 'flex', gap: 7, alignItems: 'flex-start' }}>
              <Icon name="check" style={{ width: 16, height: 16, color: 'var(--green)', flexShrink: 0, marginTop: 2 }} />
              <span><b style={{ color: 'var(--ink)' }}>Что делать:</b> {e.resolution}</span>
            </div>
          </div>
        ))}
        {!rows.length && <EmptyState icon="search" title="Код не найден" sub="Измените запрос или сбросьте фильтры" />}
      </div>
    </Drawer>
  );
}




function NotificationsCenter({ notifications = [], orders = [], onChange, onNavigate, onOpenOrder, compact }) {
  const toast = useToast();
  const [list, setList] = useState(notifications);
  const [q, setQ] = useState('');
  const [tab, setTab] = useState('all');
  const [fPrio, setFPrio] = useState('');
  const [fSource, setFSource] = useState('');
  const [setOpen, setSetOpen] = useState(false);
  const [errOpen, setErrOpen] = useState(null);

  useEffect(() => { setList(notifications); }, [notifications]);

  const commit = (updater) => setList((current) => {
    const next = typeof updater === 'function' ? updater(current) : updater;
    onChange && onChange(next);
    return next;
  });

  const setRead = async (id, v) => {
    const current = list.find((item) => item.id === id);
    const nextValue = v != null ? v : !current?.read;
    try { await notificationsApi.read(id, nextValue); commit((items) => items.map((n) => n.id === id ? { ...n, read: nextValue } : n)); }
    catch (error) { toast(error.message, 'err'); }
  };
  const pin = async (id) => {
    try { await notificationsApi.pin(id); commit((items) => items.map((n) => n.id === id ? { ...n, pinned: !n.pinned } : n)); }
    catch (error) { toast(error.message, 'err'); }
  };
  const dismiss = async (id) => {
    try { await notificationsApi.dismiss(id); commit((items) => items.filter((n) => n.id !== id)); }
    catch (error) { toast(error.message, 'err'); }
  };
  const openCode = (code) => setErrOpen(code || '');
  const act = (n) => { setRead(n.id, true); if (n.errCode && !n.order) { openCode(n.errCode); return; } notifGo(n, onNavigate, onOpenOrder, orders); };

  const actionable = (n) => (n.priority === 'Критический' || n.priority === 'Высокий') && !n.read;
  const tabTest = { all: () => true, unread: (n) => !n.read, pinned: (n) => n.pinned, action: actionable };

  let rows = list.filter((n) => tabTest[tab](n) && (!fPrio || n.priority === fPrio) && (!fSource || n.source === fSource) &&
    (!q || `${n.title} ${n.desc} ${n.order}`.toLowerCase().includes(q.toLowerCase())));
  rows = [...rows].sort((a, b) => (b.pinned - a.pinned) || (NOTIF_PRIO_RANK[a.priority] - NOTIF_PRIO_RANK[b.priority]));

  const STATS = [
    { l: 'Требуют внимания', v: list.filter(actionable).length, tone: 'red' },
    { l: 'Критические', v: list.filter((n) => n.priority === 'Критический').length, tone: 'red' },
    { l: 'Непрочитанные', v: list.filter((n) => !n.read).length },
    { l: 'Закреплённые', v: list.filter((n) => n.pinned).length },
  ];
  const cnt = (t) => list.filter(tabTest[t]).length;
  const TABS = [
    { key: 'all', label: 'Все', count: list.length },
    { key: 'action', label: 'Требуют действия', count: cnt('action') },
    { key: 'unread', label: 'Непрочитанные', count: cnt('unread') },
    { key: 'pinned', label: 'Закреплённые', count: cnt('pinned') },
  ];

  const Actions = compact ? 'div' : PageActions;
  return (
    <div className={`fade-in notifications-center${compact ? ' is-compact' : ''}`}>

      <RegistryWorkspace route={compact ? null : "notifications"} filterState={compact ? null : { q, tab, fPrio, fSource }} onApplyFilters={saved => { setQ(saved.q); setTab(saved.tab); setFPrio(saved.fPrio); setFSource(saved.fSource); }} toolbarClassName="notification-search-toolbar" stats={!compact && <><div className="grid-4" style={{ marginBottom: 22 }}>
          {STATS.map((s) => (<div className="stat-card" key={s.l}><div className="s-label">{s.l}</div><div className="s-value" style={s.tone === 'red' && s.v ? { color: 'var(--red)' } : null}>{s.v}</div></div>))}
        </div></>} toolbarItems={<>
        <SearchBox value={q} onChange={setQ} placeholder="Поиск уведомлений" />
        <div className="notification-toolbar-filters" role="group" aria-label="Фильтры уведомлений">
        <Tabs tabs={TABS} value={tab} onChange={setTab} />
        <div className={`notification-filter${fPrio ? ' is-active' : ''}`}><FilterChip label="Приоритет" value={fPrio} onChange={setFPrio} options={Object.keys(NOTIF_PRIORITY)} /></div>
        <div className={`notification-filter${fSource ? ' is-active' : ''}`}><FilterChip label="Источник" value={fSource} onChange={setFSource} options={Object.keys(NOTIF_SOURCE)} /></div>
        </div>
      </>}>

      <Actions className={compact ? 'notification-drawer-actions' : undefined}>
        <Button variant="secondary" icon="check" onClick={async () => { try { await notificationsApi.readAll(); commit((l) => l.map((n) => ({ ...n, read: true }))); toast('Все отмечены прочитанными', 'ok'); } catch (error) { toast(error.message, 'err'); } }}>Прочитать все</Button>
        <Button variant="secondary" icon="trash" onClick={async () => { try { await notificationsApi.dismissRead(); commit((l) => l.filter((n) => !n.read || n.pinned)); toast('Прочитанные закрыты', 'ok'); } catch (error) { toast(error.message, 'err'); } }}>Закрыть прочитанные</Button>
        <Button variant="secondary" icon="api" onClick={() => openCode('')}>Коды ошибок</Button>
        <Button variant="secondary" icon="settings" onClick={() => setSetOpen(true)}>Настройки</Button>
      </Actions>

      <section className="section-workspace notification-workspace" aria-label="Список уведомлений">
      {rows.length ? rows.map((n) => (
        <NotificationRow key={n.id} n={n} orders={orders} onAct={act} onRead={(id) => setRead(id)} onPin={pin} onDismiss={dismiss} onOpenCode={openCode} />
      )) : <EmptyState icon="bell" title="Здесь пусто" sub="Нет уведомлений по выбранным условиям" />}

      </section>
      <NotifSettingsDrawer open={setOpen} onClose={() => setSetOpen(false)} />
      <ErrorCodesDrawer open={errOpen !== null} focusCode={errOpen} onClose={() => setErrOpen(null)} />
      </RegistryWorkspace>
    </div>
  );
}

function NotificationsPage({ notifications, orders, onChange, onNavigate, onOpenOrder }) {
  return (<PageActionProvider><Topbar title="Уведомления" /><div className="content">
        <SectionInfo section="notifications" /><NotificationsCenter notifications={notifications} orders={orders} onChange={onChange} onNavigate={onNavigate} onOpenOrder={onOpenOrder} />

      </div></PageActionProvider>);
}




function ActivityFeed({ notifications = [], orders = [], onNavigate, onOpenOrder, limit = 6 }) {
  const items = [...notifications]
    .sort((a, b) => (NOTIF_PRIO_RANK[a.priority] - NOTIF_PRIO_RANK[b.priority]))
    .slice(0, limit);
  return (
    <div className="card card-pad">
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: 6 }}>
        <h3 className="card-title" style={{ fontSize: 18 }}>Требует внимания</h3>
        <span className="pill pill-red" style={{ marginLeft: 10 }}>{notifications.filter((n) => (n.priority === 'Критический' || n.priority === 'Высокий') && !n.read).length}</span>
        <div style={{ flex: 1 }} />
        <button className="link-chip" onClick={() => onNavigate('notifications')}>Все уведомления<Icon name="arrowRight" /></button>
      </div>
      {items.map((n) => {
        const src = NOTIF_SOURCE[n.source] || NOTIF_SOURCE['Система'];
        return (
          <div className="feed-item" key={n.id} onClick={() => notifGo(n, onNavigate, onOpenOrder, orders)}>
            <span className="feed-ic" style={{ background: n.priority === 'Критический' ? 'var(--red)' : src.color }}><Icon name={src.icon} /></span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="feed-t">{n.title}</div>
              <div className="feed-d">{n.desc}</div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
              <Pill tone={NOTIF_PRIORITY[n.priority]}>{n.priority}</Pill>
              <span className="ntf-time">{n.time}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

Object.assign(window, { NotificationsCenter, NotificationsPage, ActivityFeed, NotificationRow, NotifSettingsDrawer, ErrorCodesDrawer, notifGo });



export { NOTIF_TAB, notifGo, NotificationRow, NotifSettingsDrawer, ErrorCodesDrawer, NotificationsCenter, NotificationsPage, ActivityFeed };
