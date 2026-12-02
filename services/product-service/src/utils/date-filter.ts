export function buildDateRangeCondition(
  dateFromRaw: unknown,
  dateToRaw: unknown,
): { $gte?: Date; $lte?: Date } | null {
  const range: { $gte?: Date; $lte?: Date } = {};

  if (dateFromRaw) {
    const raw = String(dateFromRaw).trim();
    if (raw) {
      const d = /^\d{4}-\d{2}-\d{2}$/.test(raw)
        ? new Date(`${raw}T00:00:00.000Z`)
        : new Date(raw);
      if (!Number.isNaN(d.getTime())) {
        range.$gte = d;
      }
    }
  }

  if (dateToRaw) {
    const raw = String(dateToRaw).trim();
    if (raw) {
      const d = /^\d{4}-\d{2}-\d{2}$/.test(raw)
        ? new Date(`${raw}T23:59:59.999Z`)
        : new Date(raw);
      if (!Number.isNaN(d.getTime())) {
        range.$lte = d;
      }
    }
  }

  return range.$gte || range.$lte ? range : null;
}
