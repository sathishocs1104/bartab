const GRACE_DAYS = 7;
const DAY_MS = 86_400_000;

/**
 * Compute transparent SaaS billing & 7-day grace-period status for a bar.
 */
export function computeBarBillingStatus(bar, now = new Date()) {
  if (!bar) {
    return {
      status: 'ACTIVE',
      paymentEnabled: true,
      isFreeActive: false,
      showAlert: false,
      dueDate: null,
      graceEndDate: null,
      graceDaysLeft: null,
      daysOverdue: 0,
      freeUntil: null,
      planNote: '',
    };
  }

  const paymentEnabled = bar.paymentEnabled !== false;
  const freeUntil = bar.freeUntil ? new Date(bar.freeUntil) : null;
  const nextDueDate = bar.nextDueDate ? new Date(bar.nextDueDate) : null;
  const planNote = bar.planNote || '';

  if (!paymentEnabled) {
    if (!freeUntil || now <= freeUntil) {
      return {
        status: 'FREE_TRIAL',
        paymentEnabled: false,
        isFreeActive: true,
        showAlert: false,
        dueDate: freeUntil,
        graceEndDate: null,
        graceDaysLeft: null,
        daysOverdue: 0,
        freeUntil,
        planNote,
      };
    }
    const graceEndDate = new Date(freeUntil.getTime() + GRACE_DAYS * DAY_MS);
    if (now <= graceEndDate) {
      return {
        status: 'GRACE_PERIOD',
        paymentEnabled: false,
        isFreeActive: false,
        showAlert: true,
        dueDate: freeUntil,
        graceEndDate,
        graceDaysLeft: Math.max(1, Math.ceil((graceEndDate - now) / DAY_MS)),
        daysOverdue: 0,
        freeUntil,
        planNote,
      };
    }
    return {
      status: 'OVERDUE',
      paymentEnabled: false,
      isFreeActive: false,
      showAlert: true,
      dueDate: freeUntil,
      graceEndDate,
      graceDaysLeft: 0,
      daysOverdue: Math.max(1, Math.floor((now - graceEndDate) / DAY_MS)),
      freeUntil,
      planNote,
    };
  }

  if (!nextDueDate || now <= nextDueDate) {
    return {
      status: 'ACTIVE',
      paymentEnabled: true,
      isFreeActive: false,
      showAlert: false,
      dueDate: nextDueDate,
      graceEndDate: null,
      graceDaysLeft: null,
      daysOverdue: 0,
      freeUntil: null,
      planNote,
    };
  }

  const graceEndDate = new Date(nextDueDate.getTime() + GRACE_DAYS * DAY_MS);
  if (now <= graceEndDate) {
    return {
      status: 'GRACE_PERIOD',
      paymentEnabled: true,
      isFreeActive: false,
      showAlert: true,
      dueDate: nextDueDate,
      graceEndDate,
      graceDaysLeft: Math.max(1, Math.ceil((graceEndDate - now) / DAY_MS)),
      daysOverdue: 0,
      freeUntil: null,
      planNote,
    };
  }

  return {
    status: 'OVERDUE',
    paymentEnabled: true,
    isFreeActive: false,
    showAlert: true,
    dueDate: nextDueDate,
    graceEndDate,
    graceDaysLeft: 0,
    daysOverdue: Math.max(1, Math.floor((now - graceEndDate) / DAY_MS)),
    freeUntil: null,
    planNote,
  };
}
