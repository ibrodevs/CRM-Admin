const labels = {
 'auth.login':'Вход в систему','auth.logout':'Выход из системы',
 'order.created':'Создан заказ','order.updated':'Изменён заказ','order.transitioned':'Изменён статус заказа','order.route_changed':'Изменён маршрут заказа','order.reassigned':'Назначен ответственный',
 'order.task_created':'Создана задача заказа','order.task_updated':'Изменена задача заказа','order.task_deleted':'Удалена задача заказа','task.updated':'Изменена задача',
 'services.created':'Добавлена услуга','services.updated':'Изменена услуга','services.cancelled':'Отменена услуга',
 'offers.proposal_created':'Создано КП','offers.proposal_updated':'Изменено КП','offers.proposal_sent':'Отправлено КП','offers.proposal_approved':'Согласовано КП',
 'order.participant_added':'Добавлен пассажир заказа','order.participant_removed':'Удалён пассажир заказа','order.status_changed':'Изменён статус заказа',
 'services.archived':'Архивирована услуга','services.passengers_changed':'Изменены пассажиры услуги','services.manual_booked':'Услуга забронирована вручную','services.manual_issued':'Услуга оформлена вручную','services.status_changed':'Изменён статус услуги','services.book':'Забронирована услуга','services.issue':'Оформлена услуга','services.cancel':'Отменена услуга','services.responsible_changed':'Назначен ответственный по услуге',
 'offers.proposal_draft_replaced':'Сохранён черновик КП','offers.kp_draft_saved':'Сохранён черновик КП','offers.kp_published':'Опубликована версия КП','offers.kp_selected':'Получен выбор клиента','offers.kp_approved':'Согласована версия КП','offers.kp_restored':'Восстановлена версия КП',
 'crm.person_created':'Создано физическое лицо','crm.person_updated':'Изменено физическое лицо','crm.person_merged':'Объединены физические лица',
 'crm.client_created':'Создана карточка клиента','crm.client_updated':'Изменена карточка клиента','crm.employee_created':'Добавлен сотрудник компании','crm.employee_updated':'Изменён сотрудник компании','crm.company_created':'Создана компания','crm.company_updated':'Изменена компания',
 'documents.uploaded':'Загружен документ','documents.version_added':'Добавлена версия документа','workspace.setting_saved':'Сохранены настройки рабочего пространства',
};
export const auditActionLabel = action => labels[action] || 'Изменение данных';
