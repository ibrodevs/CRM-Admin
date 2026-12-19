export function searchFailure(status) {
 const codes = (status.provider_runs || []).map(run => run.error_code);
 if (codes.some(code => ['PROVIDER_NOT_CONFIGURED','NOT_SUPPORTED','DOCUMENTATION_REQUIRED','SUPPLIER_DOCUMENTATION_REQUIRED'].includes(code))) return 'Автоматический поиск этой услуги не подключён. Обратитесь к администратору или добавьте услугу вручную.';
 if (codes.some(code => ['AUTH_ERROR','AUTHENTICATION_FAILED','ONELYA_REJECTED'].includes(code))) return 'Поставщик отклонил доступ. Администратору необходимо проверить подключение.';
 if (codes.includes('TIMEOUT')) return 'Поставщик не ответил вовремя. Повторите запрос позднее.';
 return 'Ошибка поиска у поставщика. Повторите запрос или обратитесь к администратору.';
}
