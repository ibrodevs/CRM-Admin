import { Icon } from '../icons/index.jsx';

function Checkbox({ on, onChange, style, disabled = false, ...props }) {
  return (
    <button {...props} disabled={disabled} role="checkbox" aria-checked={!!on} type="button" className={'checkbox' + (on ? ' on' : '')} style={style} onClick={() => onChange(!on)}>
      {on && <Icon name="check" strokeWidth={3} />}
    </button>
  );
}

export { Checkbox };
