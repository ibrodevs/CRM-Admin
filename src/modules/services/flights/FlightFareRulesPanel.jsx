import { flightFareConditions } from './flight-fare-conditions.js';
import { Breadcrumbs } from '../../../shared/ui/Breadcrumbs.jsx';
import { StackPanel } from '../../locations/index.js';
import { Button } from '../../../shared/ui/Button.jsx';
import { Icon } from '../../../shared/icons/index.jsx';
import { formatMoney } from '../../../shared/lib/money.js';
import { fareRuleSections } from './fare-rules.js';

export function FlightFareRulesPanel({ fare, route, rules, loading, error, onRetry, onRefreshSearch, onSelect, onClose, priceCaption = 'За всех пассажиров и весь маршрут' }) {
  const sections = fareRuleSections(rules);
  const source = fare.offer.backendOffer || fare.offer.selectedOffer || fare.offer;
  const conditions = flightFareConditions({...source, fare_rules:rules});
  return <StackPanel closeOnBackdrop className="free-booking flight-rules-drawer" title="Условия тарифа" width="min(760px,96vw)" onClose={onClose}
    footer={<><Button variant="secondary" onClick={onClose}>К списку тарифов</Button><Button disabled={loading} icon="check" onClick={onSelect}>Выбрать этот тариф</Button></>}>
    <Breadcrumbs items={[{label:'Авиабилеты'}, {label:'Тарифы',onClick:onClose}, {label:'Условия тарифа'}]} /><section className="flight-rules-summary"><div><span>Выбранный тариф</span><h4>{fare.name}</h4>{route && <p>{route}</p>}</div><div><strong>{formatMoney(fare.offer.fare + fare.offer.fee, fare.offer.currency)}</strong><span>{priceCaption}</span>{fare.priceChanged && <p role="status">Цена обновлена при перепроверке</p>}</div></section>
    <dl className="flight-rules-allowances">{conditions.map(condition => <div key={condition.k}>
      <dt>{condition.k}</dt><dd>{loading && condition.tone === 'unknown' ? 'Загружаем…' : condition.v}{condition.segments?.map((segment,index) => <span key={index}>{segment.route}: {segment.v}</span>)}</dd>
      {condition.sourceLabel && <small>{condition.sourceLabel}</small>}
      {condition.note && <p>{condition.note}</p>}
    </div>)}</dl>
    {loading ? <div className="flight-rules-state" role="status"><Icon name="clock" /><div><h4>Уточняем условия тарифа</h4><p>При необходимости перепроверим предложение, затем загрузим правила поставщика.</p></div></div>
      : error ? <div className="flight-rules-state warning" role="alert"><Icon name="alertCircle" /><div><h4>Не удалось загрузить правила</h4><p>{error}</p><p>Повторите запрос или выберите другой тариф. Перед бронированием условия нужно уточнить у поставщика.</p><div className="flight-rules-retry"><Button variant="secondary" size="sm" onClick={onRetry}>Повторить загрузку</Button>{onRefreshSearch && <Button variant="secondary" size="sm" onClick={onRefreshSearch}>Обновить поиск</Button>}</div></div></div>
        : !sections.length ? <div className="flight-rules-state warning" role="status"><Icon name="alertCircle" /><div><h4>Подробные условия не предоставлены</h4><p>Поставщик не вернул правила. Это не означает, что обмен и отмена бесплатны. Повторите запрос или уточните условия до бронирования.</p><div className="flight-rules-retry"><Button variant="secondary" size="sm" onClick={onRetry}>Повторить загрузку</Button>{onRefreshSearch && <Button variant="secondary" size="sm" onClick={onRefreshSearch}>Обновить поиск</Button>}</div></div></div>
          : <div className="flight-rules-sections">{sections.map((section, index) => <details key={index}><summary><span>{section.title}{section.route && <small>{section.route}</small>}</span><Icon name="chevDown" /></summary><p>{section.text}</p></details>)}</div>}
    <p className="flight-rules-note">Выбор тарифа не создаёт бронь. Перед подтверждением в заказе повторно проверяются цена и наличие мест.</p>
  </StackPanel>;
}
