import { useEffect, useState } from 'react';
import { Button } from './Button.jsx';

// Fetch the authenticated file before mounting the browser's PDF viewer. A
// failed API response must be visible instead of appearing as a blank iframe.
export function PdfPreview({ url, title = 'Предпросмотр PDF', className = '' }) {
  const [source, setSource] = useState('');
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    setSource(''); setError('');
    if (!url) return;
    const controller = new AbortController();
    let objectUrl;
    const load = async () => {
      const response = await fetch(url, { signal: controller.signal, credentials: 'same-origin', headers: { Accept: 'application/pdf, */*' }, cache: 'no-store' });
      if (!response.ok) throw new Error(response.status === 401 ? 'Сессия истекла. Войдите снова и повторите загрузку.' : `Не удалось загрузить PDF (${response.status})`);
      const blob = await response.blob();
      if (!(await blob.slice(0, 5).text()).startsWith('%PDF-')) throw new Error('Сервер вернул файл, который не является PDF. Откройте исходный файл или повторите загрузку.');
      if (controller.signal.aborted) return;
      objectUrl = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
      setSource(`${objectUrl}#${url.split('#')[1] || 'view=FitH'}`);
    };
    load().catch(failure => { if (!controller.signal.aborted) setError(failure.message || 'Не удалось загрузить PDF'); });
    return () => { controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [url, retry]);
  if (!url) return <div className="pdf-preview-status" role="status">Бланк поставщика не прикреплён.</div>;
  if (error) return <div className="pdf-preview-status" role="alert"><p>{error}</p><Button variant="secondary" onClick={() => setRetry(value => value + 1)}>Повторить загрузку</Button></div>;
  if (!source) return <div className="pdf-preview-status" role="status">Загружаем бланк поставщика…</div>;
  return <iframe className={className} title={title} src={source} />;
}
