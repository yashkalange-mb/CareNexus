const dateFmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
const dateTimeFmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export const formatDate = (iso: string | null | undefined) => (iso ? dateFmt.format(new Date(iso)) : '—');
export const formatDateTime = (iso: string | null | undefined) => (iso ? dateTimeFmt.format(new Date(iso)) : '—');
/** Date-only values (YYYY-MM-DD) are rendered without timezone shifts. */
export const formatPlainDate = (ymd: string | null | undefined) =>
  ymd ? dateFmt.format(new Date(`${ymd}T12:00:00`)) : '—';
