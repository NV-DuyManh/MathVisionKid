export function isDashboardCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export function hasAccountStatus(total: number, active: number, locked: number) {
  return isDashboardCount(total) && isDashboardCount(active) && isDashboardCount(locked)
    && total - active === locked;
}
