const months = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
export function parseRosterDate(value, { today = new Date(), kind = 'dob', original } = {}) {
  const text = String(value || '').trim().toUpperCase();
  let match, day, month, year, short = false;
  if ((match = text.match(/^(\d{4})-(\d{2})-(\d{2})$/))) [,year,month,day] = match;
  else if ((match = text.match(/^(\d{2})\.(\d{2})\.(\d{4})$/))) [,day,month,year] = match;
  else if ((match = text.match(/^(\d{2}) ?([A-Z]{3}) ?(\d{2}|\d{4})$/))) {
    day=match[1];month=months.indexOf(match[2])+1;year=Number(match[3]);short=match[3].length===2;
    if (short) {
      const known = original && String(original).trim().toUpperCase() !== text ? parseRosterDate(original, { today, kind }) : null;
      if (known && known.getUTCFullYear()%100===year) year=known.getUTCFullYear();
      else {
        year=Math.floor(today.getFullYear()/100)*100+year;
        if(kind==='dob' && `${year}-${String(month).padStart(2,'0')}-${day}` > `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`) year-=100;
        if(kind==='docExpiry' && year-today.getFullYear()>50) year-=100;
      }
    }
  } else return null;
  const date=new Date(`${String(year).padStart(4,'0')}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.getUTCFullYear()===Number(year) && date.getUTCMonth()+1===Number(month) && date.getUTCDate()===Number(day) ? date : null;
}
export function formatRosterDate(value, style) {
  const date=parseRosterDate(value);
  if(!date)return value || '';
  const year=String(date.getUTCFullYear()),month=String(date.getUTCMonth()+1).padStart(2,'0'),day=String(date.getUTCDate()).padStart(2,'0');
  if(style==='ISO')return `${year}-${month}-${day}`;
  if(style==='EN_MON')return `${day} ${months[date.getUTCMonth()]} ${year}`;
  if(style==='AVIA')return `${day}${months[date.getUTCMonth()]}${year.slice(-2)}`;
  return `${day}.${month}.${year}`;
}
