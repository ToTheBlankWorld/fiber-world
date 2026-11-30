const intFmt = new Intl.NumberFormat('en-US');
const oneDecFmt = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

export function formatInt(value: number): string {
  return intFmt.format(Math.round(value));
}

export function formatMs(value: number): string {
  return oneDecFmt.format(value);
}

export function formatPercent(value: number): string {
  return `${oneDecFmt.format(value)}%`;
}

export function formatVelocityKmS(kmPerSec: number): string {
  const k = Math.round(kmPerSec / 1000);
  return `${formatInt(k)}k km/s`;
}

export function truncateLabel(text: string, maxChars = 28): string {
  if (text.length <= maxChars) return text;
  return `${text.slice(0, maxChars - 1).trimEnd()}…`;
}

export function normalizeSearchText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}
