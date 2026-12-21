import assert from 'node:assert/strict';
const button = (page, name) => page.getByRole('button', { name, exact: true });
const noOverflow = async page => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
export const internalScenarios = {
  async expressOrder({ page, nav, destination }) {
    await nav('Заказы');await button(page,'Добавить заказ').click();
    const form=page.locator('.order-create-drawer');await form.getByRole('button',{name:'Создать заказ и подобрать услуги',exact:true}).waitFor();
    assert.equal(await form.locator('.oce-client.found').count(),0,'Fresh order requires an explicit customer choice');
    for(const width of [1440,390,375]) {
      await page.setViewportSize({width,height:1000});
      assert.ok(await form.evaluate(n=>n.scrollWidth<=n.clientWidth+1),'Express order content and footer must fit the viewport');
      await noOverflow(page);
      await page.screenshot({animations:'disabled',path:`${destination}/express-order-${width}.png`});
    }
    await page.setViewportSize({width:1440,height:1000});await form.locator('.oce-city').first().click();
    await page.getByRole('heading',{name:'Добавление города',exact:true}).waitFor();await page.keyboard.press('Escape');await form.waitFor();
    await button(form,'Отмена').click();
  },
  async internalTrips({ page, nav, fixture, destination }) {
    await nav('Поездки'); await button(page, 'Создать поездку').click();
    const drawer = page.getByRole('dialog', { name: 'Новая поездка', exact: true });
    await drawer.getByLabel('Название поездки', { exact: true }).fill('Командировка в Казань');
    await drawer.getByRole('button', { name: 'Заказы поездки', exact: true }).click();
    const picker = page.getByRole('dialog', { name: 'Заказы поездки', exact: true });
    await picker.getByRole('checkbox', { name: 'Заказ ORD-TEST-001', exact: true }).check();
    await button(picker, 'Применить').click(); await button(drawer, 'Сохранить поездку').click();
    await page.getByRole('heading', { name: 'Карточка поездки', exact: true }).waitFor();
    await page.getByRole('heading', { name: 'Командировка в Казань', exact: true }).waitFor();
    assert.equal(fixture.trips[0].orders_count, 1);
    await page.getByRole('button', { name: /^Хронология/ }).click(); await page.getByText('Тестовая поездка ЖД', { exact: true }).waitFor();
    await page.setViewportSize({ width: 390, height: 844 }); await noOverflow(page);
    const tabTops = await page.locator('.trip-detail-tabs .tab').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().top));
    assert.ok(Math.max(...tabTops) - Math.min(...tabTops) < 1, 'Trip detail tabs stay on one horizontally scrollable row');
    await page.screenshot({ path: `${destination}/internal-trip-390.png`, animations: 'disabled' });
    await button(page, 'История').click(); await page.getByText(/trip.created/).waitFor();
  },
  async internalAccounting({ page, nav, fixture, destination }) {
    await nav('Чаты');
    assert.equal(await page.getByRole('tab', { name: 'Рабочий список', exact: true }).count(), 0, 'Chats do not have a registry work/drafts switch');
    assert.equal(await page.getByRole('tab', { name: 'Черновики', exact: true }).count(), 0);
    await nav('Бухгалтерия');
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 1000 });
      const gap = await page.locator('.content > .tabs').evaluate(tabs => tabs.nextElementSibling.getBoundingClientRect().top - tabs.getBoundingClientRect().bottom);
      assert.ok(gap >= 15, `Accounting documents are separated from tabs at ${width}px: ${gap}`);
      await noOverflow(page);
      await page.screenshot({ path: `${destination}/accounting-spacing-${width}.png`, animations: 'disabled' });
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    await button(page, 'Сформировать документ').click(); await button(page, 'Контрагент').click();
    const picker = page.getByRole('dialog', { name: 'Контрагент для бухгалтерии', exact: true });
    await picker.getByRole('button', { name: /Тестовая организация.*Компания/ }).click();
    fixture.accountingPreviewFailure = true; await button(page, 'Проверить операции').click();
    await page.getByText('Ошибка расчёта документа', { exact: true }).waitFor();
    fixture.accountingPreviewFailure = false; await button(page, 'Проверить операции').click();
    await page.getByText('Проезд Москва — Казань', { exact: true }).waitFor();
    const wait = page.waitForEvent('download'); await button(page, 'Сформировать и скачать PDF').click();
    const download = await wait; assert.equal(download.suggestedFilename(), 'INVOICE-2026-000001.pdf');
    assert.equal(fixture.accountingBody.counterparty_type, 'company'); assert.equal(fixture.accountingBody.preview_fingerprint, 'a'.repeat(64));
    await page.getByText('INVOICE-2026-000001', { exact: true }).waitFor();
    await page.screenshot({ path: `${destination}/internal-accounting.png`, animations: 'disabled' });
  },
  async internalSupplier({ page, nav }) {
    await nav('Поставщики'); await page.getByText('Тестовый API поставщик', { exact: true }).first().click();
    assert.ok(await page.locator('.supplier-detail-header .oc-svc-ic').evaluate(n => { const s = getComputedStyle(n); return s.backgroundColor !== 'rgba(0, 0, 0, 0)' && s.backgroundColor !== s.color; }), 'Supplier icon must have an actual readable brand background');
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 1000 });
      const navigation = page.locator('.supplier-detail-navigation .tabs');
      assert.ok(await navigation.evaluate(node => node.scrollWidth <= node.clientWidth + 1 && getComputedStyle(node).flexWrap === 'wrap'), 'Supplier tabs themselves must wrap, not scroll');
      assert.ok(await navigation.evaluate(node => { const r = node.getBoundingClientRect(); return [...node.querySelectorAll('button')].every(button => { const b = button.getBoundingClientRect(); return b.left >= r.left - 1 && b.right <= r.right + 1; }); }), 'Every supplier tab must remain inside its navigation area');
      await noOverflow(page);
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    await button(page, 'Работа с поставщиком').click(); await page.getByText('Тестовая услуга поставщика', { exact: true }).waitFor();
    await page.getByRole('heading', { name: 'Взаиморасчёты', exact: true }).waitFor();
    await button(page, 'Правила, реестр и акт сверки').click(); await page.getByRole('heading', { name: 'Бухгалтерия', exact: true }).waitFor();
  },
  async internalComplexServices({ page, nav, fixture, destination }) {
    await nav('Заказы'); await page.locator('.orders-registry tbody tr').first().locator('td').nth(1).click(); await button(page, 'Комплекс услуг').click();
    const drawer = page.getByRole('dialog', { name: 'Комплекс услуг', exact: true });
    await drawer.getByLabel('Название услуги', { exact: true }).fill('Перелёт группы'); await button(drawer, 'Добавить ещё услугу').click();
    await drawer.getByLabel('Название услуги', { exact: true }).nth(1).fill('Отель подгруппы');
    fixture.batchFailure = true; await button(drawer, 'Добавить комплекс услуг').click();
    await page.getByText('Ошибка сохранения комплекса', { exact: true }).waitFor(); fixture.batchFailure = false;
    await page.setViewportSize({ width: 390, height: 844 }); await noOverflow(page);
    await page.screenshot({ path: `${destination}/internal-complex-390.png`, animations: 'disabled' });
    await button(drawer, 'Добавить комплекс услуг').click(); await drawer.waitFor({ state: 'detached' });
    assert.deepEqual(fixture.batchBody.services.map(row => row.title), ['Перелёт группы', 'Отель подгруппы']); assert.equal(fixture.batchBody.services[0].participants.length, 1);
  },
};
