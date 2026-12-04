import { useEffect, useState } from 'react';
import { Drawer } from '../../../shared/ui/Overlays.jsx';
import { Button } from '../../../shared/ui/Button.jsx';
import { servicesApi } from '../api/servicesApi.js';
import { apiRequest } from '../../../shared/api/client.js';
import { documentsApi } from '../../documents/api.js';

export function saveHotelBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url; link.download = filename; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const hotelCatalogText = value => String(value || '').replace(/<br\s*\/?\s*>|<\/p\s*>/gi, '\n').replace(/<[^>]*>/g, '').replace(/&(?:amp;)*nbsp;|&#160;|&#xA0;/gi, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').trim();

function Gallery({ photos, label }) {
  if (!photos?.length) return null;
  return <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
    {photos.map((photo, i) => <a key={photo.url} href={photo.url} target="_blank" rel="noopener noreferrer" style={{ display: 'grid', gap: 4, maxWidth: 220 }} title="Открыть оригинал фотографии для сохранения">
      <img src={photo.thumbnail || photo.url} alt={photo.description || `${label}, фото ${i + 1}`} loading="lazy" referrerPolicy="no-referrer" style={{ width: 200, height: 135, objectFit: 'cover', borderRadius: 8 }} />
      <span style={{ fontSize: 12 }}>Открыть / сохранить фото</span>
    </a>)}
  </div>;
}

export function HotelContent({ offerId, serviceId }) {
  const [expanded, setExpanded] = useState(false);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [exporting, setExporting] = useState(false);
  useEffect(() => {
    if (!expanded) return;
    const controller = new AbortController();
    setData(null); setError('');
    servicesApi.hotelContent({ offerId, serviceId }, controller.signal).then((payload) => {
      if (!controller.signal.aborted) setData(payload);
    }).catch((err) => { if (!controller.signal.aborted) setError(err.message || 'Не удалось загрузить номера'); });
    return () => controller.abort();
  }, [offerId, serviceId, retry, expanded]);
  const exportRooms = async () => {
    setExporting(true); setError('');
    try {
      const blob = await servicesApi.hotelRoomsCsv({ offerId, serviceId });
      saveHotelBlob(blob, `hotel-${data?.hotel?.id || serviceId || offerId}-rooms.csv`);
    } catch (err) { setError(err.message || 'Не удалось выгрузить номера'); }
    finally { setExporting(false); }
  };
  const rooms = data?.rooms || [];
  const detailedRooms = rooms.filter(room => hotelCatalogText(room.description) || room.photos?.length || room.amenities?.length);
  return <div className="hotel-catalog-entry">
    <Button type="button" size="sm" variant="secondary" className="hotel-catalog-trigger" icon="building" iconRight="chevRight" aria-haspopup="dialog" aria-expanded={expanded} onClick={() => setExpanded(true)}>Номера и фото</Button>
    <Drawer open={expanded} onClose={() => setExpanded(false)} title="Об отеле и номерах" sub={data?.hotel?.name} width="min(640px,100vw)" className="hotel-catalog-drawer" footer={<Button variant="secondary" onClick={() => setExpanded(false)}>К выбору номера</Button>}>
      <div className="hotel-catalog-content">
        {error && <div className="hotel-catalog-state" role="alert"><span>{error}</span><Button size="sm" variant="secondary" onClick={() => setRetry(n => n + 1)}>Повторить</Button></div>}
        {!data && !error && <p role="status">Загружаем информацию гостиницы…</p>}
        {data && <>
          <div className="hotel-catalog-toolbar"><strong>Информация поставщика</strong><Button size="sm" variant="secondary" icon="download" disabled={exporting} onClick={exportRooms}>{exporting ? 'Выгрузка…' : 'Скачать CSV'}</Button></div>
          {hotelCatalogText(data.hotel?.description) && <p className="hotel-catalog-description">{hotelCatalogText(data.hotel.description)}</p>}
          <Gallery photos={data.hotel?.photos} label={data.hotel?.name || 'Отель'} />
          {!!rooms.length && <section className="hotel-catalog-categories"><h4>Категории номеров</h4><div>{rooms.map(room => <span key={room.id} className={(data.selected_room_ids || []).includes(room.id) ? 'selected' : ''}>{room.name || 'Категория номера'}</span>)}</div></section>}
          {detailedRooms.map(room => <section key={room.id} className="hotel-catalog-room-detail"><h4>{room.name || 'Категория номера'}</h4>
            {hotelCatalogText(room.description) && <p>{hotelCatalogText(room.description)}</p>}
            {!!room.amenities?.length && <p className="hotel-catalog-note">{room.amenities.join(' · ')}</p>}
            <Gallery photos={room.photos} label={room.name} />
          </section>)}
          {!data.hotel?.photos?.length && !rooms.some(room => room.photos?.length) && <p className="hotel-catalog-note">Фотографии не предоставлены поставщиком.</p>}
          {!rooms.length && <p className="hotel-catalog-note">Каталог номеров не предоставлен поставщиком.</p>}
          <p className="hotel-catalog-note">Наличие и стоимость на выбранные даты указаны в форме выбора номера.</p>
        </>}
      </div>
    </Drawer>
  </div>;
}

export function HotelServiceTools({ serviceId, capabilities, onDocumentCreated }) {
  const [showContent, setShowContent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!capabilities) return null;
  const available = ['confirmed', 'cancelled'].includes(capabilities.certificate_status);
  const certificate = async () => {
    setBusy(true); setError('');
    try {
      const doc = await servicesApi.hotelCertificate(serviceId);
      const blob = await apiRequest(documentsApi.downloadUrl(doc.id));
      saveHotelBlob(blob, `hotel-certificate-${serviceId}.pdf`);
      await onDocumentCreated?.(doc);
    } catch (err) { setError(err.message || 'Не удалось скачать сертификат'); }
    finally { setBusy(false); }
  };
  return <div style={{ margin: '12px 0' }}>
    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
      <Button size="sm" icon="download" disabled={busy || !available} onClick={certificate}>{busy ? 'Формируем…' : capabilities.certificate_status === 'cancelled' ? 'Сертификат об отменённой брони (PDF)' : 'Скачать сертификат на проживание (PDF)'}</Button>
      <Button size="sm" variant="secondary" onClick={() => setShowContent((value) => !value)}>{showContent ? 'Скрыть номера и фото' : 'Номера и фотографии гостиницы'}</Button>
    </div>
    {!available && <p style={{ fontSize: 13, color: 'var(--muted)' }}>Сертификат появится после подтверждения брони. При необходимости обновите статус бронирования.</p>}
    {error && <p role="alert">{error}</p>}
    {showContent && <HotelContent serviceId={serviceId} />}
  </div>;
}
