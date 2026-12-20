export function employeeRosterRow(employee, documents = []) {
 const person=employee.personSource || employee.person_detail || {};
 return {id:employee.personId || employee.person,person:employee.personId || employee.person,name:employee.name || person.full_name || '',dob:person.birth_date || (employee.dob==='—'?'':employee.dob) || '',gender:person.gender || '',citizenship:person.citizenship || '',phone:person.phone || '',documents,
   role:employee.role || 'Взрослый',_empId:employee.id,_dept:employee.dept || ''};
}
export async function companyExportRoster(employees, api) {
 const rows=[];
 for(let offset=0;offset<employees.length;offset+=4){
   rows.push(...await Promise.all(employees.slice(offset,offset+4).map(async employee=>{
     const id=employee.personId || employee.person;
     if(!id)throw new Error('У сотрудника отсутствует ссылка на физическое лицо');
     const payload=await api.personDocuments(id);
     const documents=Array.isArray(payload)?payload:payload.results;
     if(!Array.isArray(documents))throw new Error('Не удалось загрузить документы сотрудника');
     return employeeRosterRow(employee,documents);
   })));
 }
 return rows;
}
