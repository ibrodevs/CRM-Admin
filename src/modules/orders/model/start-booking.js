const BEFORE_START = new Set(['draft', 'preflight_ok']);

// Resolve a persisted workflow before any new supplier command. A lost start
// response must lead back to its status, not to another reservation.
export async function startBookingWorkflow({ api, workflowId, orderId, serviceIds, onWorkflow, confirmChanges }) {
  let workflow = workflowId
    ? await api.status(workflowId)
    : await api.create({ order: orderId, services: serviceIds });
  onWorkflow(workflow);
  if (!BEFORE_START.has(workflow.status)) return { workflow, recovered: true };
  const currentIds = workflow.items?.map(item => String(item.service));
  if (currentIds?.length && (currentIds.length !== serviceIds.length || currentIds.some(id => !serviceIds.map(String).includes(id)))) {
    throw new Error('Состав услуг изменился. Вернитесь в заказ и откройте бронирование для актуального состава.');
  }
  const preflight = await api.preflight(workflow.id);
  workflow = { ...workflow, status: preflight.ok ? 'preflight_ok' : 'draft', preflight_result: preflight };
  onWorkflow(workflow);
  if (!preflight.ok) throw new Error(preflight.blocking_errors?.map(item => item.message).join('; ') || 'Проверка бронирования не пройдена');
  const needsConfirmation = Boolean(preflight.price_changes?.length || preflight.warnings?.length);
  if (needsConfirmation && !await confirmChanges(preflight)) return { workflow, cancelled: true };
  const result = await api.start(workflow.id, needsConfirmation);
  workflow = result.workflow || workflow;
  onWorkflow(workflow);
  return { workflow, recovered: false };
}
