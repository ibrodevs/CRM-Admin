import { useState } from 'react';
import { PersonEditDrawer } from '../../clients/index.js';
import { Button } from '../../../shared/ui/Button.jsx';
import { proposalTravellerIssues } from '../model/travellers.js';

export function ProposalTravellerValidation({ error, travellers = [], date, onPersonUpdated }) {
  const [editing, setEditing] = useState(null);
  const issues = error ? proposalTravellerIssues(travellers, date) : [];
  return <>
    {error && <div className="kp-traveller-validation" role="alert">
      <p className="kp-error">{error}. {issues.length ? 'Дополните карточку здесь и продолжите подбор.' : 'Проверьте параметры поездки и повторите поиск.'}</p>
      {issues.map(({ person }) => <div className="kp-summary-row" key={person.person_id}>
        <span>{person.name}</span><Button variant="secondary" size="sm" icon="edit" aria-label={`Исправить данные: ${person.name}`} onClick={() => setEditing(person.person_id)}>Исправить данные</Button>
      </div>)}
    </div>}
    {editing && <PersonEditDrawer key={editing} personId={editing} requireBirthDate onClose={() => setEditing(null)} onSaved={onPersonUpdated} />}
  </>;
}
