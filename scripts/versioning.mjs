// Keep the former YYYY.MM.DD.N release numbering in India calendar time.
export function nextAppVersion(currentVersion, now = new Date()) {
  const dateParts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now).map(({ type, value }) => [type, value]));
  const today = `${dateParts.year}.${dateParts.month}.${dateParts.day}`;
  const current = /^(\d{4}\.\d{2}\.\d{2})\.(\d+)$/.exec(currentVersion);
  if (!current) throw new Error(`Expected YYYY.MM.DD.N in package.json, received ${currentVersion}`);

  const nextNumber = current[1] === today ? Number(current[2]) + 1 : 1;
  if (!Number.isSafeInteger(nextNumber)) throw new Error('App version counter is too large');
  return `${today}.${nextNumber}`;
}
