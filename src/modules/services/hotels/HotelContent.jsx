import { useEffect, useState } from 'react';
import { Icon } from '../../../shared/icons/index.jsx';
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
      saveHotelBlob(blob, `hotel-${data.hotel.id}-rooms.csv`);
    } catch (err) { setError(err.message || 'Не удалось выгрузить номера'); }
    finally { setExporting(false); }
  };
  const bodyId = `hotel-catalog-${serviceId || offerId}`;
  return <section className="hotel-catalog" aria-label="Номерной фонд и фотографии">
    <button type="button" className="hotel-catalog-toggle" aria-expanded={expanded} aria-controls={bodyId} onClick={() => setExpanded(value => !value)}>
      <Icon name="building" /><span><strong>Номерной фонд и фотографии</strong><small>Справочная информация об отеле</small></span><span className="hotel-catalog-toggle-label">{expanded ? 'Скрыть' : 'Показать'}</span><Icon name={expanded ? 'chevUp' : 'chevDown'} />
    </button>
    {expanded && <div className="hotel-catalog-body" id={bodyId}>
      {error && <div className="hotel-catalog-state" role="alert"><span>{error}</span><Button size="sm" variant="secondary" onClick={() => setRetry(n => n + 1)}>Повторить</Button></div>}
      {!data && !error && <p role="status">Загружаем информацию гостиницы…</p>}
      {data && <>
        <div className="hotel-catalog-toolbar"><p>Описание категорий. Доступность и цены показаны ниже в результатах поиска.</p><Button size="sm" variant="secondary" icon="download" disabled={exporting} onClick={exportRooms}>{exporting ? 'Выгрузка…' : 'Скачать CSV'}</Button></div>
        {data.hotel?.description && <p className="hotel-catalog-description">{hotelCatalogText(data.hotel.description)}</p>}
        <Gallery photos={data.hotel?.photos} label={data.hotel?.name || 'Отель'} />
        {!data.hotel?.photos?.length && !(data.rooms || []).some(room => room.photos?.length) && <p className="hotel-catalog-note">Фотографии не предоставлены поставщиком.</p>}
        {!(data.rooms || []).length && <p className="hotel-catalog-note">Каталог номеров не предоставлен поставщиком.</p>}
        <div className="hotel-catalog-rooms">{(data.rooms || []).map(room => <article key={room.id}>
          <h4>{room.name || 'Категория номера'}{(data.selected_room_ids || []).includes(room.id) && <small> · Выбранный тариф</small>}</h4>
          {room.description && <p>{hotelCatalogText(room.description)}</p>}
          {!!room.amenities?.length && <p className="hotel-catalog-note">{room.amenities.join(' · ')}</p>}
          <Gallery photos={room.photos} label={room.name} />
        </article>)}</div>
      </>}
    </div>}
  </section>;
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
