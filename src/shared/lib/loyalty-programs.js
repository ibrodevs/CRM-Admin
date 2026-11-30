// Existing CRM directory; selecting a program does not imply supplier support.
export const LOYALTY_PROGRAM_TYPES = [
  {value:'airline',label:'Авиакомпании',type:'Авиакомпания',icon:'plane'},
  {value:'hotel',label:'Отели',type:'Отель',icon:'building'},
  {value:'rail',label:'ЖД',type:'Ж/Д',icon:'train'},
  {value:'other',label:'Другие',type:'Другая программа',icon:'star'},
];
export const LOYALTY_PROGRAMS = [
  {name:'Аэрофлот Бонус',program_type:'airline',type:'Авиакомпания',popular:true},
  {name:'S7 Priority',program_type:'airline',type:'Авиакомпания',popular:true},
  {name:'Miles & More',program_type:'airline',type:'Авиакомпания',popular:true},
  {name:'Turkish Miles&Smiles',program_type:'airline',type:'Авиакомпания',popular:true},
  {name:'Marriott Bonvoy',program_type:'hotel',type:'Отель'},
  {name:'Accor ALL',program_type:'hotel',type:'Отель'},
  {name:'РЖД Бонус',program_type:'rail',type:'Ж/Д'},
];
export const loyaltyProgramType = value => LOYALTY_PROGRAM_TYPES.find(row=>row.value===value) || LOYALTY_PROGRAM_TYPES.at(-1);
const normalize = value => String(value || '').trim().toLocaleLowerCase('ru');
export function searchLoyaltyPrograms(query='',type='all',current) {
  const programs=[...LOYALTY_PROGRAMS];
  if(current?.name && !programs.some(row=>normalize(row.name)===normalize(current.name)&&row.program_type===current.program_type))programs.push(current);
  const needle=normalize(query);
  return programs.filter(row=>(type==='all'||row.program_type===type)&&(!needle||normalize(`${row.name} ${row.type || loyaltyProgramType(row.program_type).label}`).includes(needle)));
}
export function customLoyaltyProgram(name,programType) {
  const value=String(name || '').trim();
  if(!value || value.length>100 || !LOYALTY_PROGRAM_TYPES.some(row=>row.value===programType))return null;
  return {name:value,program_type:programType,type:loyaltyProgramType(programType).type};
}
