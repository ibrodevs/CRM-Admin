const A4 = { width: 210, height: 297, margin: 12 };

export function receiptHotelCity(draft = {}) {
  if (draft.hotel?.city) return String(draft.hotel.city).trim();
  // Older imports retained a labelled Russian address but no separate city.
  const city = String(draft.hotel?.address || '').match(/(?:^|,\s*)(?:Россия|Russia)\s*,\s*(?:г\.?\s+)?([^,]+)/i)?.[1]?.trim().replace(/\s*-\s*/g, '-');
  return city && /^[\p{L}\s.'’-]{2,60}$/u.test(city) ? city : '';
}

export function receiptDocumentName(type, draft = {}) {
  const passenger = draft.passengers?.[0] || {};
  const familyName = passenger.surname || passenger.last_name || passenger.lastName;
  const structuredName = [familyName, passenger.given_name || passenger.first_name || passenger.firstName, passenger.middle_name || passenger.middleName].filter(Boolean).join(' ');
  const fullName = String(structuredName || draft.crmPerson || passenger.name || draft.passenger || '').trim();
  const [surname, ...names] = fullName.split(/\s+/);
  // Two unlabelled words may be either surname-first or given-name-first.
  // Preserve both until the operator supplies a verified short name.
  const person = draft.output?.documentPerson?.trim() || (!familyName && !draft.crmPerson && names.length === 1 && passenger.name_order !== 'surname_first'
    ? fullName : [surname, names.map(name => `${name[0]}.`).join('')].filter(Boolean).join(' '));
  const leg = draft.legs?.[0] || {};
  const city = type === 'Гостиница' ? receiptHotelCity(draft) : draft.hotel?.city || leg.to || leg.toCode;
  return [person.slice(0, 50), String(city || '').slice(0, 50), [leg.date, leg.endDate].filter(Boolean).join(' - ').slice(0, 35), draft.crmOrderNo && `№ ${String(draft.crmOrderNo).slice(0, 32)}`]
    .filter(Boolean).join(' · ').replace(/[<>:"/\\|?*\u0000-\u001f]/g, '').trim().replace(/\.+$/, '')
    .concat('.pdf').replace(/^\.pdf$/, `${type || 'Документ'}.pdf`);
}

// Coordinates are in canvas pixels. Move a page break above a text block
// whenever the whole block fits on the next A4 page.
export function a4PageSlices(width, height, blocks = []) {
  if (!(Number.isFinite(width) && Number.isFinite(height) && width >= 1 && height >= 1)) throw new Error('Пустое изображение документа');
  const capacity = Math.floor(width * (A4.height - 2 * A4.margin) / (A4.width - 2 * A4.margin));
  const slices = [];
  for (let top = 0; top < height;) {
    let bottom = Math.min(height, top + capacity);
    if (bottom < height) {
      const crossing = blocks.filter(block => block.top > top && block.top < bottom && block.bottom > bottom && block.bottom - block.top <= capacity);
      if (crossing.length) {
        const candidate = Math.floor(Math.min(...crossing.map(block => block.top)));
        // Fractional browser geometry can round a near-page-height block back
        // to this page's start. Never emit a zero-height page or stop advancing.
        if (candidate > top) bottom = candidate;
      }
    }
    slices.push({ top, height: bottom - top });
    top = bottom;
  }
  return slices;
}

export async function saveBrandPdf(node, { html2canvas, jsPDF, filename }) {
  const host = document.createElement('div');
  host.className = 'receipt-pdf-export';
  Object.assign(host.style, { position: 'fixed', left: '-10000px', top: '0', width: '794px', background: '#fff', color: '#172033' });
  const clone = node.cloneNode(true);
  Object.assign(clone.style, { width: '794px', maxWidth: 'none', zoom: '1' });
  host.append(clone);
  document.body.append(host);
  try {
    await document.fonts?.ready;
    const canvas = await html2canvas(clone, { scale: 2, backgroundColor: '#fff', useCORS: true, windowWidth: 1024, width: 794 });
    const bounds = clone.getBoundingClientRect();
    const scale = canvas.width / bounds.width;
    const blocks = [...clone.querySelectorAll('h3,h4,h5,p,header,footer,.receipt-brand-terms>div,.receipt-brand-list>div,.receipt-brand-hotel-room-grid>div,.receipt-brand-passenger-grid>div,.receipt-brand-segment-grid>div')]
      .map(element => { const box = element.getBoundingClientRect(); return { top: (box.top - bounds.top) * scale, bottom: (box.bottom - bounds.top) * scale }; });
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
    a4PageSlices(canvas.width, canvas.height, blocks).forEach((slice, index) => {
      if (index) pdf.addPage('a4', 'portrait');
      const page = document.createElement('canvas');
      page.width = canvas.width; page.height = slice.height;
      page.getContext('2d').drawImage(canvas, 0, slice.top, canvas.width, slice.height, 0, 0, page.width, page.height);
      const contentWidth = A4.width - 2 * A4.margin;
      pdf.addImage(page.toDataURL('image/jpeg', .94), 'JPEG', A4.margin, A4.margin, contentWidth, page.height * contentWidth / page.width);
    });
    pdf.save(filename);
  } finally { host.remove(); }
}
