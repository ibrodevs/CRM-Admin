import { useRef, useState } from 'react';
import { InlineChoice } from './InlineChoice.jsx';
import { Drawer } from './Overlays.jsx';
import { Button } from './Button.jsx';
import { SearchBox } from './SearchBox.jsx';
import { Select } from './Select.jsx';
import { Input } from './Input.jsx';
import { Field } from './Field.jsx';
import { Icon } from '../icons/index.jsx';
import { LOYALTY_PROGRAM_TYPES, loyaltyProgramType, searchLoyaltyPrograms, customLoyaltyProgram } from '../lib/loyalty-programs.js';

export function LoyaltyProgramField({ inline=false, value='', programType='airline', onChange, disabled=false, id, 'aria-label':ariaLabel }) {
  const [open,setOpen]=useState(false);
  const [query,setQuery]=useState('');
  const [type,setType]=useState('all');
  const [manual,setManual]=useState(false);
  const [manualName,setManualName]=useState('');
  const [manualType,setManualType]=useState('airline');
  const trigger=useRef(null);
  const current=value?{name:value,program_type:programType,type:loyaltyProgramType(programType).type}:null;
  const rows=searchLoyaltyPrograms(query,type,current);
  const custom=customLoyaltyProgram(manualName,manualType);
  const close=()=>{setOpen(false);trigger.current?.focus({preventScroll:true});};
  const choose=program=>{onChange(program);close();};
  const show=()=>{setQuery('');setType('all');setManual(false);setManualName('');setManualType(LOYALTY_PROGRAM_TYPES.some(row=>row.value===programType)?programType:'other');setOpen(true);};
  const Panel=inline?InlineChoice:Drawer;
  return <>
    <button ref={trigger} type="button" id={id} className="input loyalty-program-field" disabled={disabled} aria-label={ariaLabel || 'Бонусная программа'} aria-haspopup="dialog" aria-expanded={open} onClick={show}>
      <Icon name="star"/><span className={value?'':'loyalty-program-placeholder'} title={value || 'Выберите программу'}>{value || 'Выберите бонусную программу'}</span><Icon name="chevRight"/>
    </button>
    <Panel open={open} onClose={close} title="Бонусная программа" width="min(560px,96vw)" className="loyalty-program-drawer" footer={<Button variant="secondary" onClick={close}>Закрыть</Button>}>
      <SearchBox autoFocus value={query} onChange={setQuery} placeholder="Название программы" style={{width:'100%'}}/>
      <div className="seg-toggle loyalty-program-types" role="group" aria-label="Тип бонусной программы">{[{value:'all',label:'Все'},...LOYALTY_PROGRAM_TYPES].map(row=><button key={row.value} type="button" className={'seg-btn'+(type===row.value?' active':'')} aria-pressed={type===row.value} onClick={()=>setType(row.value)}>{row.label}</button>)}</div>
      {LOYALTY_PROGRAM_TYPES.map(category=>{
        const programs=rows.filter(row=>row.program_type===category.value);
        return programs.length>0 && <section className="loyalty-program-category" key={category.value} aria-label={category.label}><h3>{category.label} <span>{programs.length}</span></h3><div className="entity-picker-list">{programs.map(program=>{
          const selected=program.name===value && program.program_type===programType;
          return <button key={`${program.program_type}:${program.name}`} type="button" className={'entity-picker-row'+(selected?' is-selected':'')} aria-pressed={selected} onClick={()=>choose(program)}><span className="entity-picker-icon"><Icon name={category.icon}/></span><span><strong>{program.name}</strong><small>{category.type}</small></span><Icon name={selected?'check':'chevRight'}/></button>;
        })}</div></section>;
      })}
      {!rows.length && <p className="loyalty-program-hint" role="status">Программа не найдена. Измените поиск или укажите её вручную.</p>}
      <div className="loyalty-program-manual"><Button variant="secondary" size="sm" icon="plus" aria-expanded={manual} onClick={()=>{setManual(value=>!value);setManualName(query);if(type!=='all')setManualType(type);}}>Программы нет в списке</Button>{manual && <div className="loyalty-program-custom"><Field label="Тип программы"><Select value={manualType} options={LOYALTY_PROGRAM_TYPES.map(row=>({value:row.value,label:row.label}))} onChange={event=>setManualType(event.target.value)}/></Field><Field label="Название программы"><Input locationAutocomplete={false} value={manualName} maxLength={100} onChange={event=>setManualName(event.target.value)} placeholder="Укажите название"/></Field><Button disabled={!custom} onClick={()=>custom&&choose(custom)}>Выбрать программу</Button></div>}</div>
    </Panel>
  </>;
}
