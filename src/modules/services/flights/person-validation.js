import { freeFlightDate, freeFlightSegments } from './free-flight-search.js';
export const flightPersonBirthDate = person => {
  const value=String(person?.birth_date || person?.birthDate || person?.dob || '').trim();
  const ru=value.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  return ru ? `${ru[3]}-${ru[2]}-${ru[1]}` : value;
};
export function individualPassengerIssues(person, params) {
  if(!person)return [];
  const birth=flightPersonBirthDate(person), parsed=new Date(`${birth}T00:00:00Z`);
  if(!birth)return ['Укажите дату рождения пассажира в карточке CRM.'];
  if(!/^\d{4}-\d{2}-\d{2}$/.test(birth)||!Number.isFinite(parsed.getTime())||parsed.toISOString().slice(0,10)!==birth)return ['Проверьте дату рождения пассажира.'];
  const dates=params.trip==='mc'?freeFlightSegments(params).map(row=>freeFlightDate(row.date)):[freeFlightDate(params.depDate),...(params.trip==='rt'?[freeFlightDate(params.retDate)]:[])];
  for(const day of dates){
    if(!day)return ['Укажите даты всех перелётов.'];
    if(birth>day)return ['Дата рождения пассажира позже даты перелёта.'];
    const age=Number(day.slice(0,4))-Number(birth.slice(0,4))-(day.slice(5)<birth.slice(5)?1:0);
    if(age<12)return ['Для пассажира младше 12 лет нужен общий расчёт со взрослым. Выберите семейный тариф.'];
  }
  return [];
}
