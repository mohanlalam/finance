import { RDAccount } from '../../../../types/portfolio';
import { compoundValue, roundToCurrency } from '../../../../utils/mathUtils';
import { getDaysInMonth, parseLocalDateObj as parseLocalDate } from '../../../../utils/dateUtils';

export { parseLocalDate };

export function getElapsedMonthsStandard(startDate: Date, endDate: Date = new Date()): number {
  if (!startDate || isNaN(startDate.getTime()) || !endDate || isNaN(endDate.getTime())) return 0;
  const endMs = endDate.getTime();
  const startMs = startDate.getTime();
  if (endMs < startMs) return 0;

  const endYear = endDate.getFullYear();
  const endMonth = endDate.getMonth();
  const rawMonths = (endYear - startDate.getFullYear()) * 12 + (endMonth - startDate.getMonth());
  const startDay = startDate.getDate();
  const currentDay = endDate.getDate();

  const lastDayOfCurrentMonth = getDaysInMonth(endYear, endMonth);
  const isMonthEnd = currentDay === lastDayOfCurrentMonth && startDay >= lastDayOfCurrentMonth;

  const elapsed = rawMonths + (currentDay >= startDay || isMonthEnd ? 1 : 0);
  return Math.max(0, elapsed);
}

export function getRDTotalTenureMonths(account: RDAccount): number {
  if (account.total_tenure_months && account.total_tenure_months > 0) {
    return account.total_tenure_months;
  }
  const s = parseLocalDate(account.start_date);
  const m = parseLocalDate(account.maturity_date);
  if (!s || !m || isNaN(s.getTime()) || isNaN(m.getTime()) || m.getTime() < s.getTime()) {
    return 0;
  }
  const yDiff = m.getFullYear() - s.getFullYear();
  const mDiff = m.getMonth() - s.getMonth();
  const rawMonths = yDiff * 12 + mDiff;
  const startDay = s.getDate();
  const matDay = m.getDate();
  const lastDayOfMatMonth = getDaysInMonth(m.getFullYear(), m.getMonth());

  if (matDay === lastDayOfMatMonth && matDay > startDay) {
    return Math.max(1, rawMonths + 1);
  }
  return Math.max(1, rawMonths);
}

export function getRDInvestedAmount(account: RDAccount, now: Date = new Date()): number {
  if (!account) return 0;
  if (account.contributions && account.contributions.length > 0) {
    let sum = 0;
    const len = account.contributions.length;
    const nowMs = now.getTime();
    for (let i = 0; i < len; i++) {
      const c = account.contributions[i];
      const cDate = parseLocalDate(c?.date);
      if (cDate && !isNaN(cDate.getTime()) && cDate.getTime() <= nowMs) {
        sum += Math.max(0, Number(c?.amount) || 0);
      }
    }
    return sum;
  }
  const startDate = parseLocalDate(account.start_date);
  const monthly = Math.max(0, Number(account.monthly_deposit) || 0);
  if (!startDate || isNaN(startDate.getTime())) return 0;

  const maxTenure = getRDTotalTenureMonths(account);
  const rawElapsed = getElapsedMonthsStandard(startDate, now);
  const elapsedMonths = maxTenure > 0 ? Math.min(maxTenure, rawElapsed) : rawElapsed;
  return elapsedMonths * monthly;
}

export function getRDEffectiveValue(account: RDAccount, upToDate: Date = new Date()): number {
  if (!account) return 0;
  const p = Math.max(0, Number(account.monthly_deposit) || 0);
  const r = Number(account.interest_rate);
  const s = parseLocalDate(account.start_date);
  if (!s || isNaN(s.getTime())) return 0;
  const sMs = s.getTime();

  if (account.status === 'matured') {
    const matAmt = Number(account.maturity_amount);
    if (!isNaN(matAmt) && matAmt > 0) {
      return matAmt;
    }
  }

  const matDate = parseLocalDate(account.maturity_date);
  const matMs = matDate ? matDate.getTime() : NaN;
  const endMs = !isNaN(matMs) && (account.status === 'matured' || matMs < upToDate.getTime()) ? matMs : upToDate.getTime();
  const end = new Date(endMs);

  if (sMs > endMs) return 0;

  const maxTenure = getRDTotalTenureMonths(account);
  const rawElapsed = getElapsedMonthsStandard(s, end);
  const totalMonths = maxTenure > 0 ? Math.min(maxTenure, rawElapsed) : rawElapsed;
  if (totalMonths <= 0) return 0;

  if (!isNaN(r) && r >= 0 && p > 0) {
    if (account.contributions && account.contributions.length > 0) {
      let total = 0;
      const len = account.contributions.length;
      for (let i = 0; i < len; i++) {
        const c = account.contributions[i];
        const cAmt = Math.max(0, Number(c?.amount) || 0);
        const cDate = parseLocalDate(c?.date);
        const cTime = cDate ? cDate.getTime() : NaN;
        if (isNaN(cTime)) {
          total += cAmt;
          continue;
        }
        const remYears = (endMs - cTime) / (1000 * 3600 * 24 * 365.0);
        if (remYears >= 0) {
          total += compoundValue(cAmt, r, 4, remYears);
        }
      }
      return !isNaN(total) && total > 0 ? roundToCurrency(total) : 0;
    } else {
      if (r === 0 || totalMonths <= 0) {
        return p * Math.max(0, totalMonths);
      }
      // Indian Banking standard quarterly compounding RD formula:
      // Maturity = P * ((1 + r/400)^(N/3) - 1) / (1 - (1 + r/400)^(-1/3))
      const qRate = r / 400;
      const numQuarters = totalMonths / 3;
      const numerator = Math.pow(1 + qRate, numQuarters) - 1;
      const denominator = 1 - Math.pow(1 + qRate, -1 / 3);
      if (Math.abs(denominator) < 1e-12) {
        return p * totalMonths;
      }
      const total = p * (numerator / denominator);
      return !isNaN(total) && total > 0 ? roundToCurrency(total) : p * totalMonths;
    }
  }
  return 0;
}

export function getRDMaturityValue(account: RDAccount): number {
  if (!account) return 0;
  const matAmt = Number(account.maturity_amount);
  if (!isNaN(matAmt) && matAmt > 0) return matAmt;
  if (!account.maturity_date) return 0;
  const matDate = parseLocalDate(account.maturity_date);
  return !matDate || isNaN(matDate.getTime()) ? 0 : getRDEffectiveValue(account, matDate);
}
