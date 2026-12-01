const QUORUM_CHANGE_TYPES = new Set(['MAJOR', 'CORE_BANKING', 'SECURITY']);

export function getRequiredCabQuorum(change) {
  const type = String(change?.changeType || '').toUpperCase();
  const priority = String(change?.priority || '').toUpperCase();
  if (QUORUM_CHANGE_TYPES.has(type) || priority === 'CRITICAL') {
    return 2;
  }
  return 1;
}

export function detectBlackoutAndScheduleCollision({
  plannedStart,
  plannedEnd,
  changeType,
  affectedSystem,
  changeId,
  existingChanges = [],
}) {
  if (!plannedStart || !plannedEnd) return null;
  const start = new Date(plannedStart);
  const end = new Date(plannedEnd);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
    return { code: 'INVALID_WINDOW', message: 'Planned end must be later than planned start.' };
  }

  const isEmergency = String(changeType || '').toUpperCase() === 'EMERGENCY';
  if (!isEmergency) {
    // 1) Daily Core Banking EOD Settlement Freeze (22:00 - 00:30 UTC)
    const startMinutes = start.getUTCHours() * 60 + start.getUTCMinutes();
    const endMinutes = end.getUTCHours() * 60 + end.getUTCMinutes();
    const hitsEod =
      startMinutes >= 22 * 60 ||
      startMinutes < 30 ||
      endMinutes > 22 * 60 ||
      endMinutes <= 30;
    if (hitsEod) {
      return {
        code: 'BLK-EOD',
        message: 'Window collides with Daily Core Banking EOD Settlement Freeze (22:00–00:30 UTC).',
      };
    }

    // 2) Monthly Payroll & Salary Peak Freeze (25th - 28th of Month)
    const startDay = start.getUTCDate();
    const endDay = end.getUTCDate();
    if ((startDay >= 25 && startDay <= 28) || (endDay >= 25 && endDay <= 28)) {
      return {
        code: 'BLK-SAL',
        message: 'Window collides with Monthly Payroll & Salary Peak Freeze (25th–28th UTC).',
      };
    }

    // 3) Year-End Financial Close Blackout (Dec 29 - Jan 03)
    const checkYearEnd = (d) =>
      (d.getUTCMonth() === 11 && d.getUTCDate() >= 29) ||
      (d.getUTCMonth() === 0 && d.getUTCDate() <= 3);
    if (checkYearEnd(start) || checkYearEnd(end)) {
      return {
        code: 'BLK-YEC',
        message: 'Window collides with Year-End Financial Close Blackout (Dec 29 – Jan 03).',
      };
    }
  }

  // 4) Overlapping active/scheduled change on the same system
  const sys = String(affectedSystem || '').trim().toLowerCase();
  if (sys) {
    for (const other of existingChanges) {
      if (other.id === changeId) continue;
      if (!['SCHEDULED', 'IMPLEMENTING', 'APPROVED'].includes(other.status)) continue;
      if (String(other.affectedSystem || '').trim().toLowerCase() !== sys) continue;
      if (!other.plannedStart || !other.plannedEnd) continue;
      const oStart = new Date(other.plannedStart).getTime();
      const oEnd = new Date(other.plannedEnd).getTime();
      if (start.getTime() < oEnd && end.getTime() > oStart) {
        return {
          code: other.changeKey,
          message: `Maintenance window overlaps with ${other.changeKey} (${other.title}) on ${other.affectedSystem}.`,
        };
      }
    }
  }

  return null;
}
