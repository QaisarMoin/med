const { executeQuery } = require('../config/db');
const {
  round2,
  getClinicTodayDate,
  getClinicPeriodBounds,
  toClinicDateParts,
} = require('../utils/clinicDate.util');

/**
 * Splits a payment amount across doctors on a bill proportionally by item net_price
 * using integer-paisa Largest-Remainder apportionment so the sum of all doctor shares
 * equals the exact payment amount with zero paise drift.
 *
 * @param {number|string} paymentAmount
 * @param {Array<{doctor_id: number|null, net_total: number|string}>} itemWeights
 * @param {number|null} fallbackDoctorId
 * @returns {Map<string, number>} Map keyed by String(doctorId) or 'unassigned' -> rupee amount
 */
const allocatePaymentAcrossDoctors = (paymentAmount, itemWeights = [], fallbackDoctorId = null) => {
  const totalPaise = Math.round(Number(paymentAmount || 0) * 100);
  const allocation = new Map();
  if (!Number.isFinite(totalPaise) || totalPaise <= 0) {
    return allocation;
  }

  const aggregated = new Map();
  for (const row of itemWeights || []) {
    const docId = row.doctor_id ?? fallbackDoctorId ?? null;
    const key = docId !== null && docId !== undefined ? String(docId) : 'unassigned';
    const net = Math.max(0, Number(row.net_total || 0));
    aggregated.set(key, (aggregated.get(key) || 0) + net);
  }

  let entries = Array.from(aggregated.entries())
    .map(([key, weight]) => ({ key, weight }))
    .filter((e) => e.weight > 0);

  if (entries.length === 0) {
    const fallbackKey =
      fallbackDoctorId !== null && fallbackDoctorId !== undefined
        ? String(fallbackDoctorId)
        : 'unassigned';
    entries = [{ key: fallbackKey, weight: 1 }];
  }

  const totalWeight = entries.reduce((sum, e) => sum + e.weight, 0);
  const parts = entries.map((entry) => {
    const exactPaise = (totalPaise * entry.weight) / totalWeight;
    const floorPaise = Math.floor(exactPaise);
    return {
      key: entry.key,
      paise: floorPaise,
      remainder: exactPaise - floorPaise,
    };
  });

  const allocatedSoFar = parts.reduce((sum, p) => sum + p.paise, 0);
  let leftover = totalPaise - allocatedSoFar;

  if (leftover > 0) {
    const byRemainder = [...parts].sort((a, b) => {
      if (b.remainder !== a.remainder) return b.remainder - a.remainder;
      return a.key.localeCompare(b.key);
    });
    for (let i = 0; i < leftover; i += 1) {
      byRemainder[i % byRemainder.length].paise += 1;
    }
  }

  for (const part of parts) {
    allocation.set(part.key, part.paise / 100);
  }
  return allocation;
};

/**
 * Computes clinic-wide & target-user billing revenue totals and monthly/daily chart series
 * from `bill_payments` + `bills` + `bill_items` (excluding CANCELLED bills).
 */
const computeBillingRevenueFromRows = ({
  paymentRows = [],
  billItemWeightRows = [],
  targetUserId = null,
  bounds,
}) => {
  const weightsByBill = new Map();
  for (const row of billItemWeightRows || []) {
    const bId = Number(row.bill_id);
    if (!weightsByBill.has(bId)) weightsByBill.set(bId, []);
    weightsByBill.get(bId).push({
      doctor_id: row.effective_doctor_id !== null && row.effective_doctor_id !== undefined
        ? Number(row.effective_doctor_id)
        : null,
      net_total: Number(row.net_total || 0),
    });
  }

  const targetKey =
    targetUserId !== null && targetUserId !== undefined ? String(targetUserId) : null;

  const monthlyMap = new Map(); // month (1..12) -> { revenue_all, revenue_me }
  const dailyMap = new Map(); // day (1..31) -> { revenue_all, revenue_me }
  const weeklyMap = new Map(); // 'YYYY-MM-DD' -> { revenue_all, revenue_me }
  const hourlyMap = new Map(); // hour (0..23) -> { revenue_all, revenue_me }

  let todayAll = 0;
  let todayMe = 0;
  let weeklyAll = 0;
  let weeklyMe = 0;
  let monthlyAll = 0;
  let monthlyMe = 0;
  let yearlyAll = 0;
  let yearlyMe = 0;

  for (const p of paymentRows || []) {
    const amount = round2(p.amount);
    if (amount <= 0) continue;

    const dateParts = toClinicDateParts(p.paid_at_str || p.paid_at);
    if (!dateParts) continue;

    const inRollingWeek = Boolean(
      bounds.weekStartDate &&
      dateParts.dateStr >= bounds.weekStartDate &&
      dateParts.dateStr <= bounds.today
    );
    const inCurrentYear = dateParts.year === bounds.yearPrefix;
    if (!inRollingWeek && !inCurrentYear) continue;

    let meShare = 0;
    if (targetKey) {
      const splitMap = allocatePaymentAcrossDoctors(
        amount,
        weightsByBill.get(Number(p.bill_id)) || [],
        p.bill_doctor_id !== null && p.bill_doctor_id !== undefined ? Number(p.bill_doctor_id) : null
      );
      meShare = splitMap.get(targetKey) || 0;
    }

    if (inCurrentYear) {
      yearlyAll = round2(yearlyAll + amount);
      yearlyMe = round2(yearlyMe + meShare);

      const mEntry = monthlyMap.get(dateParts.month) || { revenue_all: 0, revenue_me: 0 };
      mEntry.revenue_all = round2(mEntry.revenue_all + amount);
      mEntry.revenue_me = round2(mEntry.revenue_me + meShare);
      monthlyMap.set(dateParts.month, mEntry);

      if (dateParts.monthPrefix === bounds.monthPrefix) {
        monthlyAll = round2(monthlyAll + amount);
        monthlyMe = round2(monthlyMe + meShare);

        const dEntry = dailyMap.get(dateParts.day) || { revenue_all: 0, revenue_me: 0 };
        dEntry.revenue_all = round2(dEntry.revenue_all + amount);
        dEntry.revenue_me = round2(dEntry.revenue_me + meShare);
        dailyMap.set(dateParts.day, dEntry);
      }
    }

    if (inRollingWeek) {
      weeklyAll = round2(weeklyAll + amount);
      weeklyMe = round2(weeklyMe + meShare);

      const wEntry = weeklyMap.get(dateParts.dateStr) || { revenue_all: 0, revenue_me: 0 };
      wEntry.revenue_all = round2(wEntry.revenue_all + amount);
      wEntry.revenue_me = round2(wEntry.revenue_me + meShare);
      weeklyMap.set(dateParts.dateStr, wEntry);
    }

    if (dateParts.dateStr === bounds.today) {
      todayAll = round2(todayAll + amount);
      todayMe = round2(todayMe + meShare);

      const hr = Number.isInteger(dateParts.hour) ? dateParts.hour : 0;
      const hEntry = hourlyMap.get(hr) || { revenue_all: 0, revenue_me: 0 };
      hEntry.revenue_all = round2(hEntry.revenue_all + amount);
      hEntry.revenue_me = round2(hEntry.revenue_me + meShare);
      hourlyMap.set(hr, hEntry);
    }
  }

  return {
    revenue: {
      todayAll,
      todayMe,
      weeklyAll,
      weeklyMe,
      monthlyAll,
      monthlyMe,
      yearlyAll,
      yearlyMe,
    },
    hourlyMap,
    weeklyMap,
    monthlyMap,
    dailyMap,
  };
};

// Dashboard summary stats
// filter_doctor_id is optional — when provided (role=doctor), patient/consultation stats are scoped to that doctor
// current_user_id + selected_staff_id drive 'Me' vs 'All' billing revenue, registration, and consultation subsets
const getDashboardStats = async (clinic_id, filter_doctor_id = null, current_user_id = null, selected_staff_id = null, todayDateOverride = null) => {
  // Fetch clinic staff list (admins, doctors, receptionists) for Dashboard dropdown filtering
  const staffList = await executeQuery(
    `SELECT id, name, role, status
     FROM users
     WHERE clinic_id = ? AND role IN ('admin', 'doctor', 'receptionist')
     ORDER BY FIELD(role, 'receptionist', 'doctor', 'admin'), name ASC`,
    [clinic_id]
  );

  const selectedStaff = selected_staff_id
    ? (staffList.find((s) => Number(s.id) === Number(selected_staff_id)) || null)
    : null;
  const targetUserId = selectedStaff ? selectedStaff.id : current_user_id;

  const bounds = getClinicPeriodBounds(todayDateOverride || getClinicTodayDate());

  // Conditional patient/consultation filter for doctor role
  const doctorPatientFilter = filter_doctor_id ? ' AND doctor_id = ?' : '';
  const doctorJoinFilter = filter_doctor_id ? ' AND p.doctor_id = ?' : '';
  const basePatientParams = filter_doctor_id ? [clinic_id, filter_doctor_id] : [clinic_id];
  const baseConsultParams = filter_doctor_id ? [clinic_id, filter_doctor_id] : [clinic_id];

  // Total & today's patients
  const [patientStats] = await executeQuery(`
    SELECT 
      COUNT(*) AS total_patients,
      SUM(DATE(created_at) = ?) AS today_patients,
      SUM(gender = 'male') AS total_male,
      SUM(gender = 'female') AS total_female,
      SUM(gender = 'other') AS total_other
    FROM patients
    WHERE clinic_id = ? AND is_deleted = 0${doctorPatientFilter}
  `, [bounds.today, ...basePatientParams]);

  // Consultations total
  const [consultStats] = await executeQuery(`
    SELECT COUNT(*) AS total_consultations 
    FROM consultations c
    JOIN patients p ON c.patient_id = p.id
    WHERE p.clinic_id = ? AND c.is_deleted = 0 AND p.is_deleted = 0${doctorJoinFilter}
  `, baseConsultParams);

  // Staff counts — always clinic-wide regardless of role
  const [staffStats] = await executeQuery(`
    SELECT
      COUNT(*) AS total_staff,
      SUM(status = 'active') AS active_staff,
      SUM(status = 'inactive') AS inactive_staff
    FROM users 
    WHERE role = 'receptionist' AND clinic_id = ?
  `, [clinic_id]);

  // Monthly patient registrations (current year)
  const monthlyData = await executeQuery(`
    SELECT 
      MONTH(created_at) AS month,
      COUNT(*) AS count
    FROM patients
    WHERE created_at >= ? AND created_at < DATE_ADD(?, INTERVAL 1 YEAR) AND clinic_id = ? AND is_deleted = 0${doctorPatientFilter}
    GROUP BY month
    ORDER BY month
  `, [bounds.yearStart, bounds.yearStart, ...basePatientParams]);

  // Daily patient registrations (last 7 days)
  const weeklyData = await executeQuery(`
    SELECT 
      DAYOFWEEK(created_at) AS dow,
      DATE(created_at) AS date,
      COUNT(*) AS count
    FROM patients
    WHERE created_at >= DATE_SUB(?, INTERVAL 6 DAY) AND clinic_id = ? AND is_deleted = 0${doctorPatientFilter}
    GROUP BY date, dow
    ORDER BY date
  `, [bounds.today, ...basePatientParams]);

  // ─── Billing Revenue from bills + bill_payments (aligned with daily-collection IST dates) ──
  // In early January, rolling 7-day week starts in December of the previous year, so widen lower bound.
  const billingFetchStart = bounds.weekStart < bounds.yearStart ? bounds.weekStart : bounds.yearStart;
  const paymentRows = await executeQuery(`
    SELECT
      bp.id AS payment_id,
      bp.bill_id,
      bp.amount,
      DATE_FORMAT(bp.paid_at, '%Y-%m-%d %H:%i:%s') AS paid_at_str,
      b.doctor_id AS bill_doctor_id
    FROM bill_payments bp
    JOIN bills b ON bp.bill_id = b.id
    WHERE b.clinic_id = ?
      AND b.status != 'CANCELLED'
      AND bp.paid_at >= ?
      AND bp.paid_at < DATE_ADD(?, INTERVAL 1 YEAR)
    ORDER BY bp.paid_at ASC, bp.id ASC
  `, [clinic_id, billingFetchStart, bounds.yearStart]);

  // Aggregate live bill_items weights per doctor; when items are added/revised on a bill
  // (Phase 3), existing payments on that bill re-allocate proportionally across updated weights.
  let billItemWeightRows = [];
  const billIdsWithPayments = [...new Set((paymentRows || []).map((r) => Number(r.bill_id)).filter(Boolean))];
  if (billIdsWithPayments.length > 0) {
    const placeholders = billIdsWithPayments.map(() => '?').join(',');
    billItemWeightRows = await executeQuery(`
      SELECT
        bi.bill_id,
        COALESCE(bi.doctor_id, b.doctor_id) AS effective_doctor_id,
        SUM(bi.net_price) AS net_total
      FROM bill_items bi
      JOIN bills b ON bi.bill_id = b.id
      WHERE b.clinic_id = ?
        AND b.status != 'CANCELLED'
        AND bi.bill_id IN (${placeholders})
      GROUP BY bi.bill_id, COALESCE(bi.doctor_id, b.doctor_id)
    `, [clinic_id, ...billIdsWithPayments]);
  }

  const billingSummary = computeBillingRevenueFromRows({
    paymentRows,
    billItemWeightRows,
    targetUserId,
    bounds,
  });

  // Consultation count tracking (counts only; revenue comes strictly from billing)
  const monthlyConsultCounts = await executeQuery(`
    SELECT 
      MONTH(c.created_at) AS month,
      COUNT(*) AS count_all,
      SUM(IF(p.doctor_id = COALESCE(?, 0), 1, 0)) AS count_me
    FROM consultations c
    JOIN patients p ON c.patient_id = p.id
    WHERE c.created_at >= ? AND c.created_at < DATE_ADD(?, INTERVAL 1 YEAR) AND p.clinic_id = ? AND c.is_deleted = 0 AND p.is_deleted = 0
    GROUP BY month
    ORDER BY month
  `, [targetUserId, bounds.yearStart, bounds.yearStart, clinic_id]);

  const dailyConsultCounts = await executeQuery(`
    SELECT 
      DAY(c.created_at) AS day,
      COUNT(*) AS count_all,
      SUM(IF(p.doctor_id = COALESCE(?, 0), 1, 0)) AS count_me
    FROM consultations c
    JOIN patients p ON c.patient_id = p.id
    WHERE c.created_at >= ? AND c.created_at < DATE_ADD(?, INTERVAL 1 MONTH) AND p.clinic_id = ? AND c.is_deleted = 0 AND p.is_deleted = 0
    GROUP BY day
    ORDER BY day
  `, [targetUserId, bounds.monthStart, bounds.monthStart, clinic_id]);

  const hourlyConsultCounts = await executeQuery(`
    SELECT
      HOUR(c.created_at) AS hour,
      COUNT(*) AS count_all,
      SUM(IF(p.doctor_id = COALESCE(?, 0), 1, 0)) AS count_me
    FROM consultations c
    JOIN patients p ON c.patient_id = p.id
    WHERE c.created_at >= ? AND c.created_at < DATE_ADD(?, INTERVAL 1 DAY) AND p.clinic_id = ? AND c.is_deleted = 0 AND p.is_deleted = 0
    GROUP BY hour
    ORDER BY hour
  `, [targetUserId, bounds.todayStart, bounds.today, clinic_id]);

  const weeklyConsultCounts = await executeQuery(`
    SELECT
      DATE_FORMAT(c.created_at, '%Y-%m-%d') AS date_str,
      COUNT(*) AS count_all,
      SUM(IF(p.doctor_id = COALESCE(?, 0), 1, 0)) AS count_me
    FROM consultations c
    JOIN patients p ON c.patient_id = p.id
    WHERE c.created_at >= ? AND c.created_at < DATE_ADD(?, INTERVAL 1 DAY) AND p.clinic_id = ? AND c.is_deleted = 0 AND p.is_deleted = 0
    GROUP BY date_str
    ORDER BY date_str
  `, [targetUserId, bounds.weekStart, bounds.today, clinic_id]);

  const [consultPeriodObj] = await executeQuery(`
    SELECT
      SUM(IF(c.created_at >= ? AND c.created_at < DATE_ADD(?, INTERVAL 1 DAY), 1, 0)) AS count_today_all,
      SUM(IF(c.created_at >= ? AND c.created_at < DATE_ADD(?, INTERVAL 1 MONTH), 1, 0)) AS count_monthly_all,
      COUNT(*) AS count_yearly_all,
      SUM(IF(c.created_at >= ? AND c.created_at < DATE_ADD(?, INTERVAL 1 DAY) AND p.doctor_id = COALESCE(?, 0), 1, 0)) AS count_today_me,
      SUM(IF(c.created_at >= ? AND c.created_at < DATE_ADD(?, INTERVAL 1 MONTH) AND p.doctor_id = COALESCE(?, 0), 1, 0)) AS count_monthly_me,
      SUM(IF(p.doctor_id = COALESCE(?, 0), 1, 0)) AS count_yearly_me
    FROM consultations c
    JOIN patients p ON c.patient_id = p.id
    WHERE p.clinic_id = ?
      AND c.is_deleted = 0
      AND p.is_deleted = 0
      AND c.created_at >= ?
      AND c.created_at < DATE_ADD(?, INTERVAL 1 YEAR)
  `, [
    bounds.todayStart, bounds.todayStart,
    bounds.monthStart, bounds.monthStart,
    bounds.todayStart, bounds.todayStart, targetUserId,
    bounds.monthStart, bounds.monthStart, targetUserId,
    targetUserId,
    clinic_id,
    bounds.yearStart, bounds.yearStart,
  ]);

  // Merge monthly/daily revenue series with consultation counts
  const monthlyConsultMap = new Map((monthlyConsultCounts || []).map((m) => [Number(m.month), m]));
  const allMonths = new Set([...billingSummary.monthlyMap.keys(), ...monthlyConsultMap.keys()]);
  const rawRevenueChart = Array.from(allMonths)
    .sort((a, b) => a - b)
    .map((month) => {
      const rev = billingSummary.monthlyMap.get(month) || { revenue_all: 0, revenue_me: 0 };
      const cnt = monthlyConsultMap.get(month) || { count_all: 0, count_me: 0 };
      return {
        month,
        revenue_all: rev.revenue_all,
        revenue_me: rev.revenue_me,
        count_all: Number(cnt.count_all || 0),
        count_me: Number(cnt.count_me || 0),
      };
    });

  const dailyConsultMap = new Map((dailyConsultCounts || []).map((d) => [Number(d.day), d]));
  const allDays = new Set([...billingSummary.dailyMap.keys(), ...dailyConsultMap.keys()]);
  const rawDailyRevenueChart = Array.from(allDays)
    .sort((a, b) => a - b)
    .map((day) => {
      const rev = billingSummary.dailyMap.get(day) || { revenue_all: 0, revenue_me: 0 };
      const cnt = dailyConsultMap.get(day) || { count_all: 0, count_me: 0 };
      return {
        day,
        revenue_all: rev.revenue_all,
        revenue_me: rev.revenue_me,
        count_all: Number(cnt.count_all || 0),
        count_me: Number(cnt.count_me || 0),
      };
    });

  const monthlyRegistrationsAllAndMe = await executeQuery(`
    SELECT 
      MONTH(created_at) AS month,
      COUNT(*) AS count_all,
      SUM(IF(registered_by = COALESCE(?, 0), 1, 0)) AS count_me
    FROM patients
    WHERE created_at >= ? AND created_at < DATE_ADD(?, INTERVAL 1 YEAR) AND clinic_id = ? AND is_deleted = 0
    GROUP BY month
    ORDER BY month
  `, [targetUserId, bounds.yearStart, bounds.yearStart, clinic_id]);

  const dailyRegistrationsAllAndMe = await executeQuery(`
    SELECT 
      DAY(created_at) AS day,
      COUNT(*) AS count_all,
      SUM(IF(registered_by = COALESCE(?, 0), 1, 0)) AS count_me
    FROM patients
    WHERE created_at >= ? AND created_at < DATE_ADD(?, INTERVAL 1 MONTH) AND clinic_id = ? AND is_deleted = 0
    GROUP BY day
    ORDER BY day
  `, [targetUserId, bounds.monthStart, bounds.monthStart, clinic_id]);

  const hourlyRegistrationsAllAndMe = await executeQuery(`
    SELECT
      HOUR(created_at) AS hour,
      COUNT(*) AS count_all,
      SUM(IF(registered_by = COALESCE(?, 0), 1, 0)) AS count_me
    FROM patients
    WHERE created_at >= ? AND created_at < DATE_ADD(?, INTERVAL 1 DAY) AND clinic_id = ? AND is_deleted = 0
    GROUP BY hour
    ORDER BY hour
  `, [targetUserId, bounds.todayStart, bounds.today, clinic_id]);

  const weeklyRegistrationsAllAndMe = await executeQuery(`
    SELECT
      DATE_FORMAT(created_at, '%Y-%m-%d') AS date_str,
      COUNT(*) AS count_all,
      SUM(IF(registered_by = COALESCE(?, 0), 1, 0)) AS count_me
    FROM patients
    WHERE created_at >= ? AND created_at < DATE_ADD(?, INTERVAL 1 DAY) AND clinic_id = ? AND is_deleted = 0
    GROUP BY date_str
    ORDER BY date_str
  `, [targetUserId, bounds.weekStart, bounds.today, clinic_id]);

  // Build full 24-hour (00..23 IST) series for Today view
  const hourlyConsultMap = new Map((hourlyConsultCounts || []).map((h) => [Number(h.hour), h]));
  const rawHourlyRevenueChart = Array.from({ length: 24 }, (_, hr) => {
    const rev = billingSummary.hourlyMap.get(hr) || { revenue_all: 0, revenue_me: 0 };
    const cnt = hourlyConsultMap.get(hr) || { count_all: 0, count_me: 0 };
    return {
      hour: hr,
      revenue_all: rev.revenue_all,
      revenue_me: rev.revenue_me,
      count_all: Number(cnt.count_all || 0),
      count_me: Number(cnt.count_me || 0),
    };
  });

  const hourlyRegMap = new Map((hourlyRegistrationsAllAndMe || []).map((h) => [Number(h.hour), h]));
  const rawHourlyRegistrationChart = Array.from({ length: 24 }, (_, hr) => {
    const cnt = hourlyRegMap.get(hr) || { count_all: 0, count_me: 0 };
    return {
      hour: hr,
      count_all: Number(cnt.count_all || 0),
      count_me: Number(cnt.count_me || 0),
    };
  });

  // Build rolling 7-day series (including cross-year December->January days)
  const weeklyConsultMap = new Map((weeklyConsultCounts || []).map((w) => [String(w.date_str).slice(0, 10), w]));
  const rawWeeklyRevenueChart = (bounds.weekDays || []).map((dateStr) => {
    const rev = billingSummary.weeklyMap.get(dateStr) || { revenue_all: 0, revenue_me: 0 };
    const cnt = weeklyConsultMap.get(dateStr) || { count_all: 0, count_me: 0 };
    return {
      date: dateStr,
      revenue_all: rev.revenue_all,
      revenue_me: rev.revenue_me,
      count_all: Number(cnt.count_all || 0),
      count_me: Number(cnt.count_me || 0),
    };
  });

  const weeklyRegMap = new Map((weeklyRegistrationsAllAndMe || []).map((w) => [String(w.date_str).slice(0, 10), w]));
  const rawWeeklyRegistrationChart = (bounds.weekDays || []).map((dateStr) => {
    const cnt = weeklyRegMap.get(dateStr) || { count_all: 0, count_me: 0 };
    return {
      date: dateStr,
      count_all: Number(cnt.count_all || 0),
      count_me: Number(cnt.count_me || 0),
    };
  });

  const consultWeeklyAll = (weeklyConsultCounts || []).reduce((s, r) => s + Number(r.count_all || 0), 0);
  const consultWeeklyMe = (weeklyConsultCounts || []).reduce((s, r) => s + Number(r.count_me || 0), 0);
  const regWeeklyAll = (weeklyRegistrationsAllAndMe || []).reduce((s, r) => s + Number(r.count_all || 0), 0);
  const regWeeklyMe = (weeklyRegistrationsAllAndMe || []).reduce((s, r) => s + Number(r.count_me || 0), 0);

  return {
    patients: {
      total: patientStats?.total_patients || 0,
      today: patientStats?.today_patients || 0,
      male: patientStats?.total_male || 0,
      female: patientStats?.total_female || 0,
      other: patientStats?.total_other || 0,
    },
    consultations: {
      total: consultStats?.total_consultations || 0,
      todayAll: Number(consultPeriodObj?.count_today_all || 0),
      todayMe: Number(consultPeriodObj?.count_today_me || 0),
      weeklyAll: consultWeeklyAll,
      weeklyMe: consultWeeklyMe,
      monthlyAll: Number(consultPeriodObj?.count_monthly_all || 0),
      monthlyMe: Number(consultPeriodObj?.count_monthly_me || 0),
      yearlyAll: Number(consultPeriodObj?.count_yearly_all || 0),
      yearlyMe: Number(consultPeriodObj?.count_yearly_me || 0),
    },
    staff: {
      total: staffStats?.total_staff || 0,
      active: staffStats?.active_staff || 0,
      inactive: staffStats?.inactive_staff || 0,
      list: staffList,
      selected: selectedStaff ? { id: selectedStaff.id, name: selectedStaff.name, role: selectedStaff.role } : null,
    },
    chart: {
      monthly: monthlyData,
      weekly: weeklyData,
      rawHourlyRevenueChart,
      rawWeeklyRevenueChart,
      rawRevenueChart,
      rawDailyRevenueChart,
      rawHourlyRegistrationChart,
      rawWeeklyRegistrationChart,
      rawRegistrationChart: monthlyRegistrationsAllAndMe,
      rawDailyRegistrationChart: dailyRegistrationsAllAndMe,
    },
    revenue: billingSummary.revenue,
    // Registration counts (New patients created)
    registrations: {
      todayAll: patientStats?.today_patients || 0,
      todayMe: await executeQuery(
        'SELECT COUNT(*) as count FROM patients WHERE registered_by = ? AND clinic_id = ? AND is_deleted = 0 AND created_at >= ? AND created_at < DATE_ADD(?, INTERVAL 1 DAY)',
        [targetUserId, clinic_id, bounds.todayStart, bounds.todayStart]
      ).then((res) => res[0]?.count || 0),
      weeklyAll: regWeeklyAll,
      weeklyMe: regWeeklyMe,
      monthlyAll: await executeQuery(
        'SELECT COUNT(*) as count FROM patients WHERE clinic_id = ? AND is_deleted = 0 AND created_at >= ? AND created_at < DATE_ADD(?, INTERVAL 1 MONTH)',
        [clinic_id, bounds.monthStart, bounds.monthStart]
      ).then((res) => res[0]?.count || 0),
      monthlyMe: await executeQuery(
        'SELECT COUNT(*) as count FROM patients WHERE registered_by = ? AND clinic_id = ? AND is_deleted = 0 AND created_at >= ? AND created_at < DATE_ADD(?, INTERVAL 1 MONTH)',
        [targetUserId, clinic_id, bounds.monthStart, bounds.monthStart]
      ).then((res) => res[0]?.count || 0),
      yearlyAll: await executeQuery(
        'SELECT COUNT(*) as count FROM patients WHERE clinic_id = ? AND is_deleted = 0 AND created_at >= ? AND created_at < DATE_ADD(?, INTERVAL 1 YEAR)',
        [clinic_id, bounds.yearStart, bounds.yearStart]
      ).then((res) => res[0]?.count || 0),
      yearlyMe: await executeQuery(
        'SELECT COUNT(*) as count FROM patients WHERE registered_by = ? AND clinic_id = ? AND is_deleted = 0 AND created_at >= ? AND created_at < DATE_ADD(?, INTERVAL 1 YEAR)',
        [targetUserId, clinic_id, bounds.yearStart, bounds.yearStart]
      ).then((res) => res[0]?.count || 0),
    },
  };
};

module.exports = {
  getDashboardStats,
  allocatePaymentAcrossDoctors,
  computeBillingRevenueFromRows,
};
