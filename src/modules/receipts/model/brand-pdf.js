const A4 = { width: 210, height: 297, margin: 12 };

export function receiptDocumentName(type, draft = {}) {
  const passenger = draft.passengers?.[0]?.name || draft.passenger || '';
  const [surname, ...names] = String(passenger).trim().split(/\s+/);
  const person = [surname, names.map(name => `${name[0]}.`).join('')].filter(Boolean).join(' ');
  const leg = draft.legs?.[0] || {};
  return [person, draft.hotel?.city || leg.to || leg.toCode, [leg.date, leg.endDate].filter(Boolean).join(' - '), draft.crmOrderNo && `№ ${draft.crmOrderNo}`]
    .filter(Boolean).join(' · ').replace(/[<>:"/\\|?*\u0000-\u001f]/g, '').slice(0, 180).trim()
    .concat('.pdf').replace(/^\.pdf$/, `${type || 'Документ'}.pdf`);
}

// Coordinates are in canvas pixels. Move a page break above a text block
// whenever the whole block fits on the next A4 page.
export function a4PageSlices(width, height, blocks = []) {
  if (!(width > 0 && height > 0)) throw new Error('Пустое изображение документа');
  const capacity = Math.floor(width * (A4.height - 2 * A4.margin) / (A4.width - 2 * A4.margin));
  const slices = [];
  for (let top = 0; top < height;) {
    let bottom = Math.min(height, top + capacity);
    if (bottom < height) {
      const crossing = blocks.filter(block => block.top > top && block.top < bottom && block.bottom > bottom && block.bottom - block.top <= capacity);
      if (crossing.length) bottom = Math.floor(Math.min(...crossing.map(block => block.top)));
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
