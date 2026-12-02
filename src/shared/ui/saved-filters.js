export function savedFilterEntries(value) {
  const names = new Set();
  return (Array.isArray(value?.items) ? value.items : []).filter(item => {
    if (!item || typeof item.name !== 'string' || !item.name.trim() || names.has(item.name)
      || !item.filters || typeof item.filters !== 'object' || Array.isArray(item.filters)) return false;
    names.add(item.name);
    return true;
  }).map(item => ({ name: item.name, filters: JSON.parse(JSON.stringify(item.filters)) }));
}

// Restore only the fields owned by this screen, including explicit false/zero.
// A damaged or older preset must not inject unrelated state into the page.
export function restoreSavedFilters(saved, current) {
  return Object.fromEntries(Object.entries(current).map(([key, fallback]) => {
    const value = Object.prototype.hasOwnProperty.call(saved || {}, key) ? saved[key] : fallback;
    const valid = fallback === null ? value === null || typeof value === 'object'
      : Array.isArray(fallback) ? Array.isArray(value)
      : typeof fallback === 'object' ? value !== null && typeof value === 'object' && !Array.isArray(value)
      : typeof value === typeof fallback;
    return [key, valid ? (value && typeof value === 'object' ? JSON.parse(JSON.stringify(value)) : value) : fallback];
  }));
}
