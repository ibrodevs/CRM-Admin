import { internalScenarios } from './internal-scenarios.mjs';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import { createDraftStore } from '../../src/shared/drafts/store.js';
import { liveFlightOffer } from '../../src/modules/services/flights/live-flight-offer.js';
import { flight, user } from './fixtures.mjs';

const button = (page, name) => page.getByRole('button', { name, exact: true });
const content = page => page.locator('.content');
const noOverflow = async page => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Page must fit viewport');
const closeTop = page => page.keyboard.press('Escape');

export const scenarios = {
  ...internalScenarios,
  async workspacePermissions({page,fixture,nav}) {
    const common=['orders.view','crm.view','suppliers.view','documents.view','communications.view_internal'];
    for(const config of [
      {role:'accountant',permissions:[...common,'finance.view'],forbidden:['proposals','integration-incidents','integration-operations','users']},
      {role:'operator',permissions:[...common,'offers.view'],forbidden:['finance/overview','finance/transactions','finance/obligations','finance/payments','integration-incidents','integration-operations','users']},
    ]) {
      fixture.sessionUser={...user,is_superuser:false,roles:[config.role],permissions:config.permissions};
      fixture.forbiddenWorkspacePaths=config.forbidden;fixture.requests.length=0;
      await page.reload({waitUntil:'networkidle'});
      await page.getByRole('heading',{name:'Мой рабочий день',exact:true}).waitFor();
      const forbidden=fixture.requests.filter(row=>config.forbidden.includes(row.path));
      assert.deepEqual(forbidden,[],`Forbidden workspace API must not be requested by ${config.role}`);
      assert.ok(fixture.requests.some(row=>row.path==='user-directory'),'Safe staff directory is still loaded');
      assert.equal(await page.locator('.sidebar .nav-item').and(page.getByTitle('Финансы',{exact:true})).count(),config.role==='accountant'?1:0);
      assert.equal(await page.locator('.sidebar .nav-item').and(page.getByTitle('Ком. предложения',{exact:true})).count(),config.role==='operator'?1:0);
      await nav('Заказы');await page.locator('.orders-registry tbody tr').first().locator('td').nth(1).click();
      const sections=page.locator('.oc-workspace-nav');await sections.waitFor();
      assert.equal(await sections.getByRole('button',{name:/^Финансы/}).count(),config.role==='accountant'?1:0,'Order finance follows the same permissions as the financial workspace');
      if(config.role==='accountant') { await sections.getByRole('button',{name:/^Финансы/}).click();await page.getByRole('heading',{name:'Начисления',exact:true}).waitFor(); }
      await sections.getByRole('button',{name:'Ещё',exact:true}).click();
      assert.equal(await page.getByRole('menuitem',{name:'КП',exact:true}).count(),config.role==='operator'?1:0,'Order proposal menu follows offers.view');
      await page.keyboard.press('Escape');
      assert.deepEqual(fixture.requests.filter(row=>config.forbidden.includes(row.path)),[]);
      await nav('Дашборд');await page.waitForLoadState('networkidle');
    }
  },
  async shiftHandover({ page, fixture, destination }) {
    fixture.sessionUser = { ...user, roles: ['operator'], is_superuser: false };
    fixture.currentShift = { id: 'shift-handover-test', status: 'open', started_at: '2026-12-15T09:00:00Z', operations: [] };
    fixture.shiftPreviewFailure = true;
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: 'Мой рабочий день', exact: true }).waitFor();
    assert.equal(await button(page, 'Продажи').count(), 0);
    assert.equal(await button(page, 'Операторы').count(), 0);
    await page.getByTitle('Смена открыта', { exact: true }).click();
    await page.getByRole('menuitem', { name: 'Закрыть смену', exact: true }).click();
    const drawer = page.getByRole('dialog', { name: 'Закрытие смены', exact: true });
    await drawer.getByText('Ошибка загрузки передачи', { exact: true }).waitFor();
    assert.equal(await button(drawer, 'Закрыть смену').isDisabled(), true);
    fixture.shiftPreviewFailure = false;
    await button(drawer, 'Повторить загрузку').click();
    await drawer.getByText('Незавершённые заказы', { exact: true }).waitFor();
    assert.equal(await button(drawer, 'Закрыть смену').isDisabled(), true);
    await drawer.getByLabel('Передать сотруднику', { exact: true }).selectOption('00000000-0000-4000-8000-000000000099');
    assert.equal(await button(drawer, 'Закрыть смену').isDisabled(), true);
    await drawer.getByLabel('Комментарий для передачи', { exact: true }).fill('Проверить выписку до срока');
    fixture.shiftCloseFailure = true;
    await button(drawer, 'Закрыть смену').click();
    await drawer.getByText('Не удалось передать смену', { exact: true }).waitFor();
    assert.equal(await drawer.getByLabel('Комментарий для передачи', { exact: true }).inputValue(), 'Проверить выписку до срока');
    await page.setViewportSize({ width: 390, height: 844 });
    await noOverflow(page);
    assert.ok(await drawer.evaluate(node => node.scrollWidth <= node.clientWidth + 1));
    await page.screenshot({ path: `${destination}/shift-handover-390.png`, animations: 'disabled' });
    fixture.shiftCloseFailure = false;
    await button(drawer, 'Закрыть смену').click();
    await drawer.waitFor({ state: 'detached' });
    assert.deepEqual(fixture.closedShift, { handover_to: '00000000-0000-4000-8000-000000000099', handover_comment: 'Проверить выписку до срока' });
    await page.getByTitle('Открыть смену', { exact: true }).waitFor();
  },
  async notificationAlignment({ page, destination }) {
    await page.locator('.gtop-notifications').click();
    const drawer = page.getByRole('dialog', { name: 'Уведомления', exact: true }); await drawer.waitFor();
    for (const theme of ['light', 'dark']) {
      await page.evaluate(value => { document.documentElement.dataset.theme = value; }, theme);
      for (const width of [1680, 1440, 1024, 390, 375]) {
        await page.setViewportSize({ width, height: 1000 });
        const controls = drawer.locator('.notification-toolbar-filters');
        const sizes = await controls.locator('button').evaluateAll(nodes => nodes.filter(n => n.getClientRects().length).map(n => ({ text: n.textContent, height: n.getBoundingClientRect().height })));
        assert.ok(sizes.length >= 6);
        assert.ok(sizes.every(n => Math.abs(n.height - 48) < 1), `Notification filters must share a 48px baseline: ${JSON.stringify(sizes)}`);
        const actions = drawer.locator('.notification-drawer-actions');
        if (width >= 1024) {
          const centers = await actions.locator('button').evaluateAll(ns => ns.map(n => {const r=n.getBoundingClientRect(); return r.y+r.height/2;}));
          assert.ok(Math.max(...centers)-Math.min(...centers)<1, 'Notification actions must align in one row');
        }
        if (width === 1680) {
          // Read both rectangles in the same frame: the drawer can still be
          // moving during its opening transition after the viewport resize.
          const centers = await drawer.evaluate(node => ['input[placeholder="Поиск уведомлений"]', '.notification-toolbar-filters'].map(selector => {
            const rect = node.querySelector(selector).getBoundingClientRect();
            return rect.y + rect.height / 2;
          }));
          assert.ok(Math.abs(centers[0] - centers[1]) < 1, `Wide notification search and filters must share a row: ${JSON.stringify(centers)}`);
        }
        assert.ok(await drawer.evaluate(n => n.scrollWidth <= n.clientWidth+1));
        await page.screenshot({ path: `${destination}/notifications-aligned-${theme}-${width}.png`, animations: 'disabled', timeout: 45000 });
      }
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    await drawer.getByRole('button', { name: 'Прочитать все', exact: true }).click();
    await drawer.getByRole('tab', { name: /^Результаты действий/ }).click();
    const event = drawer.locator('.notification-activity-list .toast').filter({ hasText: 'Все отмечены прочитанными' });
    await event.waitFor();
    for (const width of [1440, 375]) {
      await page.setViewportSize({ width, height: 1000 });
      const geometry = await event.evaluate(n => ['.toast-ic','.toast-msg','time','.toast-dismiss'].map(selector => { const r=n.querySelector(selector).getBoundingClientRect(); return {selector,top:r.top,center:r.top+r.height/2}; }));
      assert.ok(Math.max(...geometry.map(r=>r.top))-Math.min(...geometry.map(r=>r.top))<3, `Activity icon, message, time and dismiss must share the first line: ${JSON.stringify(geometry)}`);
      await page.screenshot({ path: `${destination}/notification-activity-aligned-${width}.png`, animations: 'disabled', timeout: 45000 });
    }
    await event.getByRole('button', { name: 'Скрыть уведомление', exact: true }).click();
    await event.waitFor({ state: 'detached' });
  },
  async navigation({ page, nav, destination }) {
    for (const label of ['Работа', 'Сегодня', 'Продажи', 'Операторы', 'Черновики']) { await button(page, label).click(); await noOverflow(page); }
    const drafts = page.locator('.draft-registry-table');
    await drafts.locator('tbody tr').first().waitFor();
    assert.ok((await drafts.locator('tbody tr').first().boundingBox()).height <= 110, 'Draft rows must stay compact');
    const draftWrap = page.locator('.draft-registry-table-wrap');
    assert.ok(await draftWrap.evaluate(node => node.scrollWidth <= node.clientWidth + 1), 'Desktop draft actions must fit the workspace');
    await drafts.getByRole('button', { name: 'Действия с черновиком', exact: true }).first().click();
    await page.getByRole('menuitem', { name: 'Напомнить', exact: true }).waitFor();
    await page.getByRole('menuitem', { name: 'Отметить отправленным', exact: true }).waitFor();
    await closeTop(page);
    for (const name of ['Заказы', 'Задачи', 'Клиенты', 'Компании', 'Поставщики', 'Редактор квитанций', 'Финансы', 'Уведомления']) {
      await nav(name); await page.getByRole('heading', { name, exact: true }).waitFor();
      if (name !== 'Финансы') await page.locator('.registry-workspace').first().waitFor();
      await noOverflow(page);
    }
    for (const width of [1024, 390]) { await page.setViewportSize({ width, height: 844 }); await noOverflow(page); await page.screenshot({ animations: 'disabled', path: `${destination}/notifications-${width}.png` }); }
  },
  async masks({ page, nav, destination }) {
    await nav('Подбор услуг'); await content(page).locator('button').filter({ hasText: 'ЖД билетыЖелезнодорожные' }).click();
    await page.getByRole('heading', { name: 'Свободное бронирование', exact: true }).waitFor();
    for (const width of [1440, 1024, 390, 375]) {
      await page.setViewportSize({ width, height: width <= 390 ? 844 : 1000 });
      for (const name of ['Авиабилеты', 'ЖД билеты', 'Отели', 'Трансферы', 'Автобус', 'Аэроэкспресс', 'Бизнес-залы', 'Страховка', 'Доп. услуга']) {
        await page.locator('.svcp-cattabs button').filter({ hasText: name }).first().click();
        const pane = page.locator('.free-booking-service-pane:not([hidden])'); await pane.waitFor();
        const size = await pane.evaluate(node => ({ width: node.clientWidth, scroll: node.scrollWidth, narrow: [...node.querySelectorAll('input,select')].filter(field => field.getClientRects().length && field.type !== 'checkbox').some(field => field.getBoundingClientRect().width < 90) }));
        assert.ok(size.scroll <= size.width + 1, `${name} at ${width}: overflowing search form (${size.scroll}/${size.width})`);
        assert.equal(size.narrow, false, `${name}: unusably narrow fields`); await noOverflow(page);
      }
      await page.screenshot({ animations: 'disabled', path: `${destination}/masks-${width}.png` });
    }
    await closeTop(page);
  },
  async orderRegistry({ page, nav }) {
    await nav('Заказы'); const row = page.locator('.orders-registry tbody tr').first(); await row.waitFor();
    assert.match(await row.innerText(), /ORD-TEST-001/);
    const amounts = await row.locator('td').evaluateAll(cells => cells.filter(cell => cell.textContent.includes('12') && cell.textContent.includes('678')).map(cell => { const range = document.createRange(); range.selectNodeContents(cell); return { textRight: range.getBoundingClientRect().right, cellRight: cell.getBoundingClientRect().right }; }));
    assert.ok(amounts.length > 0, 'Large amount fixture must be rendered');
    assert.ok(amounts.every(item => item.textRight <= item.cellRight - 4), 'Large totals cannot overlap the next column');
    await row.getByRole('checkbox').check(); assert.equal(await row.getByRole('checkbox').isChecked(), true);
    await row.getByRole('checkbox').uncheck();
    await button(page, 'Столбцы').click(); const dialog = page.getByRole('dialog', { name: 'Столбцы таблицы' }); await dialog.waitFor();
    const labels = await dialog.locator('label').allTextContents(); assert.ok(labels.length >= 8);
    await closeTop(page);
    await page.getByRole('tab', { name: 'Черновики', exact: true }).click(); await page.locator('.registry-workspace').waitFor();
    await page.getByRole('tab', { name: 'Активные', exact: true }).click(); await row.waitFor();
  },
  async financeColumns({ page, nav }) {
    await nav('Финансы'); await button(page, 'Взаиморасчёты').click();
    await page.waitForFunction(() => document.querySelectorAll('.registry-workspace table').length === 2 && document.querySelectorAll('.registry-workspace tbody tr').length >= 2);
    const tables = page.locator('.registry-workspace table');
    await tables.nth(1).getByRole('checkbox', { name: 'Выбрать строку', exact: true }).first().check();
    assert.equal(await tables.nth(1).locator('tr[aria-selected=true]').count(), 1);
    await button(page, 'Снять выбор').last().click();
    await button(page, 'Столбцы').click();
    const columns = page.getByRole('dialog', { name: 'Столбцы таблицы' });
    assert.ok((await columns.locator('label').allTextContents()).includes('Дата'), 'Must include columns of second table');
    await columns.getByLabel('Дата', { exact: true }).uncheck(); await closeTop(page);
    assert.equal(await tables.nth(1).locator('th[data-column-hidden]').count(), 1);
    await page.reload({ waitUntil: 'networkidle' }); await nav('Финансы'); await button(page, 'Взаиморасчёты').click();
    await page.waitForFunction(() => document.querySelectorAll('.registry-workspace table')[1]?.querySelector('th[data-column-hidden]'));
    await button(page, 'Столбцы').click(); await page.getByRole('dialog', { name: 'Столбцы таблицы' }).getByLabel('Дата', { exact: true }).check(); await closeTop(page);
  },
  async financeFailure({ page, nav, fixture }) {
    fixture.financeFailure = true; await nav('Финансы');
    await page.getByRole('alert').filter({ hasText: /финанс/i }).waitFor();
    assert.equal(await page.getByText('Подтверждённых операций пока нет', { exact: true }).count(), 0, 'Failed data must not look like an empty financial ledger');
    fixture.financeFailure = false; await button(page, 'Повторить загрузку').click();
    await button(page, 'Взаиморасчёты').click(); await page.waitForFunction(() => document.querySelectorAll('.registry-workspace table').length === 2);
  },
  async orderDocument({ page, nav, destination }) {
    await nav('Заказы'); await page.locator('.orders-registry tbody tr').first().locator('td').nth(1).click();
    await button(page, /^Пассажиры/).first().click();
    await page.locator('.pax-group-card .btn-icon, .pax-group .btn-icon, .pax-row .btn-icon').first().click();
    await page.getByText('Добавить документ', { exact: true }).click();
    await page.getByRole('heading', { name: 'Добавление документа', exact: true }).waitFor();
    await page.screenshot({ animations: 'disabled', path: `${destination}/order-document.png` }); await closeTop(page);
    await button(page, /^Документы/).first().click(); await button(page, 'Загрузить').first().click();
    await page.getByRole('dialog', { name: 'Загрузка документа' }).waitFor(); await closeTop(page);
  },
  async savedFilters({ page, nav, fixture }) {
    await nav('Заказы'); const search = page.locator('.registry-workspace .workspace-search-query input').first();
    await search.fill('ORD-TEST-001'); await button(page, 'Сохранённые фильтры').click();
    await page.getByPlaceholder('Например: Мои активные заказы').fill('Тестовый набор');
    await button(page, 'Сохранить текущий фильтр').click(); await button(page, 'Тестовый набор · Личный').waitFor();
    assert.equal(fixture.savedFilters[0].filters.q ?? fixture.savedFilters[0].filters.search, 'ORD-TEST-001');
    await closeTop(page); await search.fill('нет совпадений'); await button(page, 'Сохранённые фильтры').click();
    await button(page, 'Тестовый набор · Личный').click(); assert.equal(await search.inputValue(), 'ORD-TEST-001');
    await button(page, 'Сохранённые фильтры').click(); await button(page, 'Удалить фильтр «Тестовый набор»').click();
    await button(page, 'Тестовый набор · Личный').waitFor({ state: 'detached' }); assert.equal(fixture.savedFilters.length, 0);
    await page.getByLabel('Доступ к сохранённому фильтру').selectOption('department');
    assert.equal(await page.getByLabel('Отдел для сохранённого фильтра').inputValue(), '7');
    await page.getByPlaceholder('Например: Мои активные заказы').fill('Для тестового отдела'); await button(page, 'Сохранить текущий фильтр').click();
    await button(page, 'Для тестового отдела · Для отдела').waitFor(); assert.equal(fixture.savedFilters[0].department, 7);
    await closeTop(page);
  },
  async rosterExport({ page, nav, fixture, destination }) {
    fixture.rosterMode=true;
    await nav('Компании'); await page.locator('.registry-workspace tbody tr').first().locator('td').nth(2).click();
    await button(page,'Сотрудники').click();
    fixture.rosterDocumentsFailure=true;
    await button(page,'Унификация списка').click();
    await page.getByRole('alert').filter({hasText:'Не удалось загрузить документы'}).waitFor();
    assert.equal(await page.getByRole('heading',{name:'Унификация списка пассажиров',exact:true}).count(),0,'Failed documents must not look like an empty passport list');
    fixture.rosterDocumentsFailure=false;
    await button(page,'Повторить загрузку документов').click();
    const panel=page.getByRole('dialog',{name:'Унификация списка пассажиров',exact:true});await panel.waitFor();
    const template=panel.getByLabel('Шаблон списка пассажиров',{exact:true});
    const row=panel.locator('table.tbl tbody tr').first();
    assert.equal(await row.locator('td').nth(5).innerText(),'—','Unknown gender stays blank');
    assert.equal(await button(panel,'CSV').isDisabled(),true);
    await button(panel,'Внутренний (РФ)').click();
    await row.getByLabel(/Документ для/).locator('option[value="domestic-roster"]').waitFor({state:'attached'});
    assert.equal(await row.getByLabel(/Документ для/).inputValue(),'domestic-roster');
    assert.match(await row.innerText(),/4510123456/);assert.match(await row.innerText(),/14\.03\.1942/);
    await row.locator('td').nth(5).click();await row.locator('input').fill('Ж');await row.locator('input').press('Enter');
    assert.equal(await button(panel,'CSV').isEnabled(),true);
    await row.getByLabel(/Документ для/).selectOption('foreign-roster');
    assert.match(await row.innerText(),/741234567/);assert.equal(await row.getByLabel(/Документ для/).inputValue(),'foreign-roster');
    await row.locator('td').nth(6).click();await row.locator('input').fill('');await row.locator('input').press('Enter');
    assert.equal(await button(panel,'Excel').isDisabled(),true);assert.equal(await button(panel,'CSV').isDisabled(),true);
    await row.locator('td').nth(6).click();await row.locator('input').fill('741234567');await row.locator('input').press('Enter');
    const downloaded=page.waitForEvent('download');await button(panel,'CSV').click();const download=await downloaded;
    const file=await download.path();const csv=await readFile(file,'utf8');
    assert.match(csv,/741234567/);assert.match(csv,/14\.03\.1942/);assert.match(csv,/Ж/);
    assert.equal(fixture.rosterExport.rows[0][3],'Ж');
    for(const id of ['s7','pegasus']) {
      await template.selectOption(id);
      assert.equal(await button(panel,'CSV').isDisabled(),true,'Template change must preserve unknown canonical gender');
      assert.doesNotMatch(await row.locator('td').nth(4).innerText(),/MALE|М/);
    }
    await page.screenshot({path:`${destination}/roster-validation.png`,animations:'disabled'});
  },
  async departmentPolicy({ page, nav, fixture, ids, destination }) {
    await nav('Компании'); await page.locator('.registry-workspace tbody tr').first().locator('td').nth(2).click();
    await button(page, 'Сотрудники').click(); await button(page, 'Создать отдел').click();
    const dialog = page.getByRole('dialog', { name: 'Новый отдел', exact: true }); await dialog.waitFor();
    await page.getByLabel('Тревел-политика отдела').locator('option').filter({ hasText: 'Тестовая тревел-политика' }).waitFor({ state: 'attached' });
    await page.getByLabel('Тревел-политика отдела').click(); await page.getByRole('listbox', { name: 'Тревел-политика отдела' }).getByRole('option', { name: 'Тестовая тревел-политика', exact: true }).click();
    assert.equal(await page.getByLabel('Тревел-политика отдела').inputValue(), ids.policy);
    await page.getByPlaceholder('Напр.: Отдел продаж').fill('Тестовый отдел'); await page.screenshot({ animations: 'disabled', path: `${destination}/department-policy.png` });
    await button(page, 'Создать отдел').last().click(); await dialog.waitFor({ state: 'detached' });
    const request = fixture.requests.find(item => item.path === `companies/${ids.company}/departments` && item.method === 'POST');
    assert.ok(request); assert.equal(JSON.parse(request.body).travel_policy, ids.policy);
  },
  async receiptPdf({ page, nav, fixture, destination }) {
    await nav('Редактор квитанций');
    const registry = page.locator('.receipt-registry-table');
    assert.equal(await registry.locator('tbody tr').filter({ hasText: 'Тест без стоимости' }).locator('td[data-label="Стоимость"] > b').innerText(), 'Не указана');
    assert.match(await registry.locator('tbody tr').filter({ hasText: 'Тест нулевая стоимость' }).locator('td[data-label="Стоимость"] > b').innerText(), /^0\s*₽$/);
    await button(page, /^(Изменить|Проверить)$/).first().click();
    await page.getByRole('heading', { name: /Проверка ·/ }).waitFor();
    fixture.pdfFailure = true; await page.getByText('Бланк поставщика', { exact: true }).click();
    await page.getByRole('alert').filter({ hasText: /PDF|загруз/i }).waitFor();
    fixture.pdfFailure = false; await button(page, /Повторить/).last().click(); await page.locator('iframe[src^="blob:"]').waitFor();
    const request = fixture.requests.find(item => item.path.endsWith('/supplier-pdf')); assert.ok(request);
    await button(page, 'Фирменный бланк').click(); await page.getByRole('heading', { name: 'Предпросмотр клиентского документа' }).waitFor();
    const placement = page.locator('.receipt-brand-document-scope .receipt-brand-hotel-room').last();
    assert.match(await placement.innerText(), /18\.12\.2027 · 14:00/);
    assert.match(await placement.innerText(), /20\.12\.2027 · 12:00/);
    // Headless shell can also download the supplier PDF opened in the iframe.
    // Match the CRM export, so that unrelated native-viewer download is never
    // mistaken for the result of clicking the branded export button.
    const downloaded = page.waitForEvent('download', { predicate: download => download.suggestedFilename().includes('ORD-TEST-001') }); await button(page, 'Скачать фирменный PDF').click(); const download = await downloaded;
    assert.match(download.suggestedFilename(), /Иванов И\.И\..*Санкт-Петербург.*ORD-TEST-001/);
    const file = `${destination}/voucher.pdf`; await download.saveAs(file); const pdf = await PDFDocument.load(await readFile(file));
    assert.ok(pdf.getPageCount() >= 1); for (const page of pdf.getPages()) { assert.ok(Math.abs(page.getWidth() - 595.28) < 1); assert.ok(Math.abs(page.getHeight() - 841.89) < 1); }
    await closeTop(page); await closeTop(page);
  },
  async compactSelectors({ page, nav }) {
    await nav('Подбор услуг'); await content(page).locator('button').filter({ hasText: 'ЖД билетыЖелезнодорожные' }).click();
    await page.getByRole('heading', { name: 'Свободное бронирование', exact: true }).waitFor();
    await page.locator('.svcp-cattabs button').filter({ hasText: 'Трансферы' }).click();
    await page.locator('.free-booking-service-pane:not([hidden]) .passenger-picker-trigger').first().click();
    const picker = page.locator('.passenger-picker-panel'); await picker.waitFor();
    assert.ok((await picker.boundingBox()).width <= 621); await closeTop(page);
    await page.getByRole('heading', { name: 'Свободное бронирование', exact: true }).waitFor();
    await page.locator('.svcp-cattabs button').filter({ hasText: 'Авиабилеты' }).click();
    const date = page.locator('.free-booking-service-pane:not([hidden])').getByRole('button', { name: /Даты поездки|Дата вылета|Дата отправления|Выбрать дату|Вылет|Туда — обратно/ }).first();
    await date.click(); const calendar = page.locator('.calendar-drawer').first(); await calendar.waitFor();
    assert.ok((await calendar.boundingBox()).width <= 481); await closeTop(page);
    await page.getByRole('heading', { name: 'Свободное бронирование', exact: true }).waitFor();
  },
  async keyboardMenu({ page, nav }) {
    await nav('Заказы'); await page.locator('.orders-registry tbody tr').first().locator('td').nth(1).click(); await button(page, /^Пассажиры/).first().click();
    const trigger = page.locator('.pax-group-card .btn-icon, .pax-group .btn-icon, .pax-row .btn-icon').first();
    await trigger.focus(); await page.keyboard.press('Enter');
    const item = page.getByRole('menuitem', { name: 'Добавить документ', exact: true }); await item.waitFor();
    await page.waitForFunction(() => document.querySelector('[role="menu"] [role="menuitem"]') === document.activeElement);
    await page.keyboard.press('End'); await page.keyboard.press('Home'); await closeTop(page);
    assert.equal(await trigger.evaluate(node => document.activeElement === node), true, 'Escape returns focus to the menu trigger');
    await page.keyboard.press('ArrowDown'); await item.waitFor();
    await page.waitForFunction(() => document.querySelector('[role="menu"] [role="menuitem"]') === document.activeElement);
    for (let step = 0; step < await page.getByRole('menuitem').count(); step++) {
      if (await item.evaluate(node => document.activeElement === node)) break;
      await page.keyboard.press('ArrowDown');
    }
    assert.equal(await item.evaluate(node => document.activeElement === node), true);
    await page.keyboard.press('Enter');
    await page.getByRole('heading', { name: 'Добавление документа', exact: true }).waitFor();
  },
  async supplierMetadata({ page, nav, fixture, destination }) {
    await nav('Поставщики'); await page.locator('.registry-workspace tbody tr').first().locator('td').nth(2).click();
    const header=page.locator('.supplier-detail-header');
    await header.getByRole('heading',{name:'Тестовый API поставщик',exact:true}).waitFor();
    const headerText=await header.innerText();
    assert.doesNotMatch(headerText,/·\s*,|2 бронирований/,'Missing location cannot leave punctuation-only metadata');
    assert.match(headerText,/Бронирования\s+2/,'Booking count must be labelled as a count, not an unknown success rate');
    const detail=page.locator('.supplier-detail-workspace');
    assert.match(await detail.locator('.kv-row').filter({hasText:'Тип организации'}).innerText(),/Отельный поставщик/);
    assert.equal(await detail.locator('.kv-row').filter({hasText:'Страна / город'}).locator('.v').innerText(),'—');
    assert.equal(await detail.locator('.kv-row').filter({has:page.getByText('Приоритет',{exact:true})}).locator('.v').innerText(),'0');
    await button(page, 'Подключение / API').click();
    await page.getByText('test_adapter', { exact: true }).waitFor(); await page.getByText('sandbox', { exact: true }).first().waitFor();
    assert.equal(fixture.requests.some(item => item.path.endsWith('/check-connection')), false, 'Viewing API metadata must not call the supplier');
    await page.screenshot({ animations: 'disabled', path: `${destination}/supplier-api.png` });
  },
  async supplierJournalSelects({ page, nav, fixture, destination }) {
    await nav('Поставщики'); await page.locator('.registry-workspace tbody tr').first().locator('td').nth(2).click();
    await button(page, 'API-логи').click();
    const journal = page.getByRole('region', { name: 'Логи запросов API', exact: true });
    await journal.locator('.supplier-journal-entry').first().waitFor();
    for (const theme of ['light', 'dark']) {
      await page.evaluate(value => { document.documentElement.dataset.theme = value; }, theme);
      for (const width of [1440, 1024, 390, 375]) {
        await page.setViewportSize({ width, height: width <= 390 ? 844 : 1000 });
        const styles = await journal.locator('select').evaluateAll(nodes => nodes.map(node => {
          const style = getComputedStyle(node);
          return { label: node.getAttribute('aria-label'), repeat: style.backgroundRepeat, size: style.backgroundSize, position: style.backgroundPosition, image: style.backgroundImage, padding: parseFloat(style.paddingRight), width: node.getBoundingClientRect().width };
        }));
        assert.equal(styles.length, 3);
        for (const style of styles) {
          assert.equal(style.repeat, 'no-repeat', `${theme}/${width}/${style.label}: repeated dropdown arrow`);
          const [arrowWidth, arrowHeight = 'auto'] = style.size.split(/\s+/);
          assert.equal(arrowWidth, '18px', `${theme}/${width}/${style.label}: oversized dropdown arrow`);
          assert.equal(arrowHeight, 'auto', 'Dropdown arrow must preserve its aspect ratio');
          assert.equal(style.position, 'calc(100% - 14px) 50%');
          assert.ok(style.image.startsWith('url('));
          assert.ok(style.padding >= 42 && style.width >= 180, 'Text and dropdown arrow must have separate space');
        }
        await noOverflow(page);
        await journal.locator('.supplier-journal-filters').scrollIntoViewIfNeeded();
        await page.screenshot({ animations: 'disabled', path: `${destination}/supplier-journal-${theme}-${width}.png` });
      }
      await page.setViewportSize({ width: 1440, height: 1000 });
      for (const [label, option, value, key] of [['Операция', 'Поиск предложений', 'search', 'operation'], ['HTTP статус', '200 — Успешно', '200', 'http_status'], ['Результат', 'Успешно', 'success', 'result']]) {
        await journal.getByLabel(label, { exact: true }).click();
        const options = page.getByRole('listbox'); await options.waitFor();
        const requested = page.waitForRequest(request => new URL(request.url()).pathname.includes('/integration-operations') && new URL(request.url()).searchParams.get(key) === value);
        await options.getByRole('option', { name: option, exact: true }).click(); await requested;
        assert.equal(await journal.getByLabel(label, { exact: true }).inputValue(), value);
      }
      await journal.locator('.supplier-journal-entry').first().waitFor();
      await journal.locator('.supplier-journal-entry summary').first().click();
      await journal.getByRole('heading', { name: 'Ответ API', exact: true }).waitFor();
      await page.screenshot({ animations: 'disabled', path: `${destination}/supplier-journal-${theme}-filtered.png` });
      await journal.locator('.supplier-journal-entry summary').first().click();
      await button(page, 'Сбросить фильтры').click();
      await journal.locator('.supplier-journal-entry').first().waitFor();
      assert.equal(await journal.getByLabel('Операция', { exact: true }).inputValue(), '');
    }
    assert.equal(fixture.requests.some(item => item.path.endsWith('/check-connection')), false);
  },
  async peopleSelection({ page, nav, fixture, destination }) {
    await nav('Заказы'); await page.locator('.orders-registry tbody tr').first().locator('td').nth(1).click(); await button(page, /^Пассажиры/).first().click();
    await button(page, 'Добавить участника').click(); const picker = page.locator('.people-picker-drawer'); await picker.waitFor();
    const row = picker.locator('.people-picker-row').filter({ hasText: 'Петров Пётр Петрович' }); await row.waitFor();
    await row.getByRole('checkbox').check(); assert.equal(await row.evaluate(node => node.classList.contains('selected')), true);
    await page.screenshot({ animations: 'disabled', path: `${destination}/people-selection.png` }); await picker.getByRole('button', { name: 'Отмена', exact: true }).click();
    assert.equal(fixture.requests.filter(request => request.path.endsWith('/participants') && request.method === 'POST').length, 0, 'Cancelling selection must not persist participants');
    await button(page, 'Добавить участника').click(); await row.waitFor(); assert.equal(await row.getByRole('checkbox').isChecked(), false);
    await picker.getByRole('button', { name: 'Отмена', exact: true }).click();
  },
  async flightDetails({ page, nav, fixture, ids, destination }) {
    const open = async () => { await nav('Подбор услуг'); await content(page).locator('button').filter({ hasText: 'ЖД билетыЖелезнодорожные' }).click(); await page.locator('.svcp-cattabs button').filter({ hasText: 'Авиабилеты' }).click(); };
    await open();
    let pane = page.locator('.free-booking-service-pane:not([hidden])');
    await pane.getByRole('button', { name: 'Список', exact: true }).click();
    assert.equal(await pane.locator('thead').count(), 0, 'An empty flight list must not retain its table header');
    const params = { trip: 'ow', from: 'DME', to: 'IST', depDate: new Date('2027-12-18T00:00:00Z'), retDate: null, pax: { adt: 1, chd: 0, infNoSeat: 0, infSeat: 0, special: {}, subsidized: {} }, cabin: 'Эконом', currency: 'RUB' };
    const values = new Map(), storage = { getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
    const store = createDraftStore(storage, `${ids.tenant}:${ids.user}`);
    store.write('free-booking/DetailedSearchPanel', 'aviaParams', params);
    const secondFare = { ...flight, id: 'flight-offer-2', fare: { ...flight.fare, booking_class: 'B' }, price: { amount: '12567.89', currency: 'RUB' } };
    store.write('free-booking/FreeBookingFlightPanel', 'liveOffers', [flight, secondFare].map(raw => ({ ...liveFlightOffer(raw, params), backendOffer: raw })));
    store.write('free-booking/FreeBookingFlightPanel', 'searched', true);
    store.write('free-booking/FreeBookingFlightPanel', 'view', 'cards');
    await page.evaluate(entries => entries.forEach(([key, value]) => localStorage.setItem(key, value)), [...values]);
    await page.reload({ waitUntil: 'networkidle' });
    // The production draft store restores the already open search window.
    await page.getByRole('heading', { name: 'Свободное бронирование', exact: true }).waitFor();
    await page.locator('.svcp-cattabs button').filter({ hasText: 'Авиабилеты' }).click();
    pane = page.locator('.free-booking-service-pane:not([hidden])');
    await pane.getByText('Рейсов: 1 · предложений: 2', { exact: true }).waitFor();
    assert.equal(await pane.getByRole('button', { name: 'Тарифы', exact: true }).count(), 1, 'Identical flights share one card and retain both fares');
    await pane.getByRole('button', { name: 'Тарифы', exact: true }).first().click();
    const itinerary = page.locator('details.flight-fare-itinerary'); await itinerary.waitFor();
    assert.equal(await itinerary.evaluate(node => node.open), false, 'The route must start collapsed');
    assert.match(await itinerary.locator('summary').innerText(), /18.*19/s, 'Summary must retain different departure and arrival days');
    await itinerary.locator('summary').click(); await itinerary.getByText('Самолёт: Airbus A320', { exact: true }).first().waitFor();
    assert.match(await itinerary.innerText(), /23:30/); assert.match(await itinerary.innerText(), /03:30/);
    assert.equal(await page.locator('.fare-class-grid button').count(), 2, 'Each retained booking class is selectable');
    await page.screenshot({ animations: 'disabled', path: `${destination}/flight-details.png` });
    fixture.individualFares=true;
    await button(page,'Пассажиры').click();
    const personal=page.getByRole('dialog',{name:'Тарифы по пассажирам',exact:true});await personal.waitFor();
    await button(personal,'Пассажир').click();
    const picker=page.locator('.people-picker-drawer');await picker.waitFor();
    await picker.locator('.people-picker-row').filter({hasText:'Иванов Иван Иванович'}).getByRole('radio').check();
    await button(picker,'Применить').click();
    await personal.getByRole('alert').filter({hasText:'Укажите дату рождения'}).waitFor();
    assert.equal(await button(personal,'В подборку').isDisabled(),true);
    await button(personal,'Тариф для этого пассажира').click();
    const choice=page.locator('.flight-tariff-choice-drawer');await choice.waitFor();
    await choice.getByText('1 место',{exact:true}).waitFor();
    await button(choice,'Выбрать тариф').click();
    await personal.locator('.passenger-fare-assignment').waitFor();
    assert.equal(await button(personal,'В подборку').isDisabled(),true,'Missing DOB still blocks final addition after fare assignment');
    await button(personal,'Исправить карточку пассажира').click();
    await page.getByRole('heading',{name:'Карточка пассажира',exact:true}).waitFor();
    await page.keyboard.press('Escape');await personal.waitFor();
    assert.equal(await personal.locator('.passenger-fare-assignment').count(),1,'Closing the editor preserves the assigned quote');
    await page.screenshot({animations:'disabled',path:`${destination}/individual-fare-incomplete.png`});

  },
};
