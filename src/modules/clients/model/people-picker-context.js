const latin = {а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ё:'e',ж:'zh',з:'z',и:'i',й:'i',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'kh',ц:'ts',ч:'ch',ш:'sh',щ:'shch',ъ:'',ы:'y',ь:'',э:'e',ю:'iu',я:'ia'};
export const searchKey = value => String(value ?? '').toLocaleLowerCase('ru').replace(/ё/g,'е').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export const latinKey = value => [...searchKey(value)].map(char => latin[char] ?? char).join('');
export const matchesPeopleQuery = (text, query) => searchKey(query).split(/\s+/).filter(Boolean).every(term => searchKey(text).includes(term) || latinKey(text).includes(latinKey(term)) || latinKey(text).replace(/iu/g,'yu').replace(/ia/g,'ya').includes(latinKey(term)));
export function departmentIds(departments, id) {
  const ids = new Set(id ? [String(id)] : []);
  for (let pass=0;pass<departments.length;pass++) for(const row of departments) if(ids.has(String(row.parent))) ids.add(String(row.id));
  return ids;
}
export function departmentOptions(departments, people) {
  const path = row => { const names=[row.name],seen=new Set([String(row.id)]);let parent=departments.find(item=>String(item.id)===String(row.parent));while(parent&&!seen.has(String(parent.id))){seen.add(String(parent.id));names.unshift(parent.name);parent=departments.find(item=>String(item.id)===String(parent.parent));}return names.join(' / '); };
  return departments.map(row=>{const ids=departmentIds(departments,row.id);return {value:String(row.id),label:`${path(row)} · ${people.filter(person=>ids.has(person.departmentId)).length}`};});
}
export const companySearchText = row => [row.short_name,row.legal_name,row.name,row.tax_id,row.inn,row.kpp,row.ogrn,row.email,row.phone].filter(Boolean).join(' ');
export const orderSearchText = row => [row.number,row.no,row.trip_number,row.client_name,row.client,row.route,row.origin,row.destination,row.travel_start,row.travel_end,row.planned_start,row.planned_end,row.pnr,row.ticket_number,row.passenger_picker?.route,row.passenger_picker?.starts_at,row.passenger_picker?.ends_at,...(row.passenger_picker?.references || []),...(row.passenger_picker?.people || []),...(row.participants || []).map(item=>item.person_name || item.name),...(row.services || []).flatMap(item=>[item.name,item.external_id,item.pnr,item.ticket_number])].filter(Boolean).join(' ');
export function refreshPickedPerson(row, person) {
  return {...row,...(person.peopleEmployment?{departmentId:String(person.peopleEmployment.department_id || ''),category:person.peopleEmployment.category,policyContext:person.peopleEmployment.policy_context || null,position:person.peopleEmployment.position,personnelNumber:person.peopleEmployment.personnel_number,selectionSource:{...row.selectionSource,department_id:person.peopleEmployment.department_id || null}}:{}),person, name:person.full_name || [person.surname,person.given_name,person.middle_name].filter(Boolean).join(' '),birthDate:person.birth_date || '',phone:person.phone || '',email:person.email || '',source:{...row.source,person_detail:person}};
}
export function policyForPerson(person, departments, policies, today=new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())) {
  if(person.policyContext)return {policy:person.policyContext,source:person.policyContext.source};
  const active=policies.filter(p=>p.is_active!==false&&(!p.effective_from||p.effective_from<=today)&&(!p.effective_to||p.effective_to>=today));
  const matches=(kinds,values)=>active.find(p=>p.scopes?.some(scope=>kinds.includes(scope.scope || scope.type)&&values.filter(Boolean).map(value=>String(value).toLowerCase()).includes(String(scope.value).toLowerCase())));
  const individual=matches(['person','employee','Сотрудник'],[person.personId,person.name]);if(individual)return {policy:individual,source:'Индивидуальные условия'};
  const category=matches(['category','Категория сотрудника','Должность'],[person.category,person.position]);if(category)return {policy:category,source:'Категория / должность'};
  let dep=departments.find(d=>String(d.id)===person.departmentId),seen=new Set();
  while(dep&&!seen.has(String(dep.id))){seen.add(String(dep.id));const policy=active.find(p=>String(p.id)===String(dep.travel_policy)) || matches(['department','Подразделение'],[dep.id,dep.name]);if(policy)return {policy,source:`Подразделение: ${dep.name}`};dep=departments.find(d=>String(d.id)===String(dep.parent));}
  const company=active.find(p=>!p.scopes?.length||p.scopes.some(s=>s.scope==='Вся компания' || s.type==='company'));
  return company ? {policy:company,source:'Организация'} : null;
}
