import { getExactAgeInMonths, getAgeFormatted } from './growthChartData';

export { getExactAgeInMonths, getAgeFormatted };

export const isMaleGender = (gender) => {
  const g = String(gender || '').trim().toLowerCase();
  return g.startsWith('m') || g.startsWith('b');
};

// Standard normal Z-scores corresponding to the 7 reference percentile curves
export const PERCENTILE_KEYS = ['p3', 'p10', 'p25', 'p50', 'p75', 'p90', 'p97'];
export const PERCENTILE_Z = {
  p3: -1.88079,
  p10: -1.28155,
  p25: -0.67449,
  p50: 0,
  p75: 0.67449,
  p90: 1.28155,
  p97: 1.88079,
};

/**
 * WHO 2006 Child Growth Standards (0-60 months / 0-5.0 years)
 * L=1 for Length/Height-for-age; 24m+ uses standing height.
 * Row 5.0 is kept strictly for LMS interpolation in [4.5y, 5.0y);
 * chart curves transition to IAP 2015 starting at ageYears = 5.0.
 */
const WHO_HEIGHT_BOYS_LMS = [
  { ageYears: 0.0, L: 1, M: 49.8842, S: 0.03795 },
  { ageYears: 0.25, L: 1, M: 61.4292, S: 0.03328 },
  { ageYears: 0.5, L: 1, M: 67.6236, S: 0.03165 },
  { ageYears: 0.75, L: 1, M: 71.9687, S: 0.03117 },
  { ageYears: 1.0, L: 1, M: 75.7488, S: 0.03137 },
  { ageYears: 1.5, L: 1, M: 82.2587, S: 0.03279 },
  { ageYears: 2.0, L: 1, M: 87.1161, S: 0.03479 },
  { ageYears: 2.5, L: 1, M: 91.9327, S: 0.03704 },
  { ageYears: 3.0, L: 1, M: 96.0835, S: 0.03858 },
  { ageYears: 3.5, L: 1, M: 99.8515, S: 0.03971 },
  { ageYears: 4.0, L: 1, M: 103.3273, S: 0.04059 },
  { ageYears: 4.5, L: 1, M: 106.6668, S: 0.04139 },
  { ageYears: 5.0, L: 1, M: 109.9638, S: 0.04214 },
];

const WHO_HEIGHT_GIRLS_LMS = [
  { ageYears: 0.0, L: 1, M: 49.1477, S: 0.03790 },
  { ageYears: 0.25, L: 1, M: 59.8029, S: 0.03520 },
  { ageYears: 0.5, L: 1, M: 65.7311, S: 0.03448 },
  { ageYears: 0.75, L: 1, M: 70.1435, S: 0.03444 },
  { ageYears: 1.0, L: 1, M: 74.0150, S: 0.03479 },
  { ageYears: 1.5, L: 1, M: 80.7079, S: 0.03598 },
  { ageYears: 2.0, L: 1, M: 85.7153, S: 0.03764 },
  { ageYears: 2.5, L: 1, M: 90.6797, S: 0.03893 },
  { ageYears: 3.0, L: 1, M: 95.0515, S: 0.04006 },
  { ageYears: 3.5, L: 1, M: 99.0448, S: 0.04105 },
  { ageYears: 4.0, L: 1, M: 102.7312, S: 0.04193 },
  { ageYears: 4.5, L: 1, M: 106.1578, S: 0.04271 },
  { ageYears: 5.0, L: 1, M: 109.4233, S: 0.04347 },
];

const WHO_WEIGHT_BOYS_LMS = [
  { ageYears: 0.0, L: 0.3487, M: 3.3464, S: 0.14602 },
  { ageYears: 0.25, L: 0.1738, M: 6.3762, S: 0.11727 },
  { ageYears: 0.5, L: 0.1257, M: 7.9340, S: 0.10958 },
  { ageYears: 0.75, L: 0.0917, M: 8.9014, S: 0.10881 },
  { ageYears: 1.0, L: 0.0644, M: 9.6479, S: 0.10925 },
  { ageYears: 1.5, L: 0.0211, M: 10.9385, S: 0.11119 },
  { ageYears: 2.0, L: -0.0137, M: 12.1515, S: 0.11426 },
  { ageYears: 2.5, L: -0.0431, M: 13.3000, S: 0.11781 },
  { ageYears: 3.0, L: -0.0689, M: 14.3429, S: 0.12116 },
  { ageYears: 3.5, L: -0.0921, M: 15.3000, S: 0.12437 },
  { ageYears: 4.0, L: -0.1131, M: 16.3489, S: 0.12759 },
  { ageYears: 4.5, L: -0.1325, M: 17.3452, S: 0.13133 },
  { ageYears: 5.0, L: -0.1506, M: 18.3366, S: 0.13517 },
];

const WHO_WEIGHT_GIRLS_LMS = [
  { ageYears: 0.0, L: 0.3809, M: 3.2322, S: 0.14171 },
  { ageYears: 0.25, L: 0.0402, M: 5.8458, S: 0.12619 },
  { ageYears: 0.5, L: -0.0756, M: 7.2970, S: 0.12204 },
  { ageYears: 0.75, L: -0.1507, M: 8.2254, S: 0.12199 },
  { ageYears: 1.0, L: -0.2024, M: 8.9481, S: 0.12268 },
  { ageYears: 1.5, L: -0.2637, M: 10.2315, S: 0.12309 },
  { ageYears: 2.0, L: -0.2941, M: 11.4775, S: 0.12390 },
  { ageYears: 2.5, L: -0.3101, M: 12.7055, S: 0.12587 },
  { ageYears: 3.0, L: -0.3201, M: 13.8503, S: 0.12919 },
  { ageYears: 3.5, L: -0.3283, M: 14.9727, S: 0.13376 },
  { ageYears: 4.0, L: -0.3361, M: 16.0697, S: 0.13884 },
  { ageYears: 4.5, L: -0.3440, M: 17.1551, S: 0.14371 },
  { ageYears: 5.0, L: -0.3528, M: 18.1759, S: 0.14815 },
];

/**
 * Revised IAP 2015 Growth Charts (5.0-18.0 years, Khadilkar et al., Indian Pediatrics Jan 2015, Vol 52)
 */
export const IAP_HEIGHT_BOYS = [
  { ageYears: 5.0, p3: 99.0, p10: 102.3, p25: 105.6, p50: 108.9, p75: 112.4, p90: 115.9, p97: 119.4, sd: 5.7 },
  { ageYears: 5.5, p3: 101.6, p10: 105.0, p25: 108.4, p50: 111.9, p75: 115.4, p90: 119.0, p97: 122.7, sd: 5.3 },
  { ageYears: 6.0, p3: 104.2, p10: 107.7, p25: 111.2, p50: 114.8, p75: 118.5, p90: 122.2, p97: 126.0, sd: 5.6 },
  { ageYears: 6.5, p3: 106.8, p10: 110.4, p25: 114.0, p50: 117.8, p75: 121.6, p90: 125.4, p97: 129.3, sd: 5.5 },
  { ageYears: 7.0, p3: 109.3, p10: 113.0, p25: 116.8, p50: 120.7, p75: 124.6, p90: 128.6, p97: 132.6, sd: 5.9 },
  { ageYears: 7.5, p3: 111.8, p10: 115.7, p25: 119.6, p50: 123.5, p75: 127.6, p90: 131.7, p97: 135.9, sd: 5.7 },
  { ageYears: 8.0, p3: 114.3, p10: 118.2, p25: 122.3, p50: 126.4, p75: 130.5, p90: 134.8, p97: 139.1, sd: 6.3 },
  { ageYears: 8.5, p3: 116.7, p10: 120.8, p25: 124.9, p50: 129.1, p75: 133.4, p90: 137.8, p97: 142.2, sd: 6.1 },
  { ageYears: 9.0, p3: 119.0, p10: 123.2, p25: 127.5, p50: 131.8, p75: 136.3, p90: 140.7, p97: 145.3, sd: 6.4 },
  { ageYears: 9.5, p3: 121.3, p10: 125.6, p25: 130.0, p50: 134.5, p75: 139.1, p90: 143.7, p97: 148.3, sd: 6.4 },
  { ageYears: 10.0, p3: 123.6, p10: 128.1, p25: 132.6, p50: 137.2, p75: 141.9, p90: 146.6, p97: 151.4, sd: 6.8 },
  { ageYears: 10.5, p3: 125.9, p10: 130.5, p25: 135.2, p50: 139.9, p75: 144.7, p90: 149.5, p97: 154.4, sd: 6.5 },
  { ageYears: 11.0, p3: 128.2, p10: 133.0, p25: 137.8, p50: 142.7, p75: 147.6, p90: 152.5, p97: 157.5, sd: 7.6 },
  { ageYears: 11.5, p3: 130.7, p10: 135.6, p25: 140.6, p50: 145.5, p75: 150.5, p90: 155.6, p97: 160.6, sd: 7.3 },
  { ageYears: 12.0, p3: 133.2, p10: 138.3, p25: 143.3, p50: 148.4, p75: 153.5, p90: 158.6, p97: 163.7, sd: 8.1 },
  { ageYears: 12.5, p3: 135.7, p10: 141.0, p25: 146.2, p50: 151.4, p75: 156.5, p90: 161.7, p97: 166.8, sd: 7.9 },
  { ageYears: 13.0, p3: 138.3, p10: 143.7, p25: 149.0, p50: 154.3, p75: 159.5, p90: 164.7, p97: 169.9, sd: 9.0 },
  { ageYears: 13.5, p3: 140.9, p10: 146.4, p25: 151.8, p50: 157.2, p75: 162.4, p90: 167.6, p97: 172.7, sd: 8.4 },
  { ageYears: 14.0, p3: 143.4, p10: 149.0, p25: 154.5, p50: 159.9, p75: 165.1, p90: 170.3, p97: 175.4, sd: 9.0 },
  { ageYears: 14.5, p3: 145.8, p10: 151.5, p25: 157.0, p50: 162.3, p75: 167.6, p90: 172.7, p97: 177.7, sd: 7.8 },
  { ageYears: 15.0, p3: 148.0, p10: 153.7, p25: 159.2, p50: 164.5, p75: 169.7, p90: 174.8, p97: 179.7, sd: 7.9 },
  { ageYears: 15.5, p3: 150.0, p10: 155.7, p25: 161.2, p50: 166.5, p75: 171.6, p90: 176.5, p97: 181.4, sd: 6.6 },
  { ageYears: 16.0, p3: 151.8, p10: 157.4, p25: 162.9, p50: 168.1, p75: 173.1, p90: 178.0, p97: 182.7, sd: 7.2 },
  { ageYears: 16.5, p3: 153.4, p10: 159.1, p25: 164.5, p50: 169.6, p75: 174.5, p90: 179.3, p97: 183.8, sd: 6.7 },
  { ageYears: 17.0, p3: 155.0, p10: 160.6, p25: 165.9, p50: 171.0, p75: 175.8, p90: 180.4, p97: 184.8, sd: 6.9 },
  { ageYears: 17.5, p3: 156.6, p10: 162.1, p25: 167.3, p50: 172.3, p75: 177.0, p90: 181.5, p97: 185.8, sd: 6.1 },
  { ageYears: 18.0, p3: 158.1, p10: 163.6, p25: 168.7, p50: 173.6, p75: 178.2, p90: 182.5, p97: 186.7, sd: 6.9 },
];

export const IAP_WEIGHT_BOYS = [
  { ageYears: 5.0, p3: 13.2, p10: 14.3, p25: 15.6, p50: 17.1, p75: 19.0, p90: 21.3, p97: 24.2, sd: 3.2 },
  { ageYears: 5.5, p3: 13.8, p10: 15.0, p25: 16.5, p50: 18.2, p75: 20.3, p90: 22.9, p97: 26.1, sd: 2.9 },
  { ageYears: 6.0, p3: 14.5, p10: 15.8, p25: 17.4, p50: 19.3, p75: 21.7, p90: 24.6, p97: 28.3, sd: 3.6 },
  { ageYears: 6.5, p3: 15.3, p10: 16.8, p25: 18.6, p50: 20.7, p75: 23.3, p90: 26.6, p97: 30.8, sd: 3.8 },
  { ageYears: 7.0, p3: 16.0, p10: 17.6, p25: 19.6, p50: 21.9, p75: 24.9, p90: 28.6, p97: 33.4, sd: 4.2 },
  { ageYears: 7.5, p3: 16.7, p10: 18.5, p25: 20.7, p50: 23.3, p75: 26.6, p90: 30.8, p97: 36.2, sd: 4.9 },
  { ageYears: 8.0, p3: 17.5, p10: 19.5, p25: 21.9, p50: 24.8, p75: 28.5, p90: 33.2, p97: 39.4, sd: 5.7 },
  { ageYears: 8.5, p3: 18.3, p10: 20.5, p25: 23.2, p50: 26.4, p75: 30.5, p90: 35.7, p97: 42.6, sd: 6.5 },
  { ageYears: 9.0, p3: 19.1, p10: 21.5, p25: 24.3, p50: 27.9, p75: 32.3, p90: 38.0, p97: 45.5, sd: 6.3 },
  { ageYears: 9.5, p3: 19.9, p10: 22.4, p25: 25.6, p50: 29.4, p75: 34.3, p90: 40.5, p97: 48.6, sd: 7.0 },
  { ageYears: 10.0, p3: 20.7, p10: 23.5, p25: 26.9, p50: 31.1, p75: 36.3, p90: 43.0, p97: 51.8, sd: 7.9 },
  { ageYears: 10.5, p3: 21.6, p10: 24.6, p25: 28.3, p50: 32.8, p75: 38.5, p90: 45.8, p97: 55.2, sd: 8.3 },
  { ageYears: 11.0, p3: 22.6, p10: 25.9, p25: 29.8, p50: 34.7, p75: 40.9, p90: 48.7, p97: 58.7, sd: 8.9 },
  { ageYears: 11.5, p3: 23.8, p10: 27.3, p25: 31.6, p50: 36.9, p75: 43.5, p90: 51.8, p97: 62.5, sd: 9.3 },
  { ageYears: 12.0, p3: 24.9, p10: 28.7, p25: 33.3, p50: 39.0, p75: 46.0, p90: 54.8, p97: 66.1, sd: 10.0 },
  { ageYears: 12.5, p3: 26.1, p10: 30.2, p25: 35.1, p50: 41.2, p75: 48.6, p90: 57.8, p97: 69.5, sd: 10.6 },
  { ageYears: 13.0, p3: 27.5, p10: 31.8, p25: 37.0, p50: 43.3, p75: 51.1, p90: 60.7, p97: 72.6, sd: 11.3 },
  { ageYears: 13.5, p3: 29.0, p10: 33.6, p25: 39.1, p50: 45.7, p75: 53.8, p90: 63.6, p97: 75.6, sd: 11.4 },
  { ageYears: 14.0, p3: 30.7, p10: 35.5, p25: 41.3, p50: 48.2, p75: 56.4, p90: 66.3, p97: 78.3, sd: 12.1 },
  { ageYears: 14.5, p3: 32.6, p10: 37.7, p25: 43.7, p50: 50.8, p75: 59.1, p90: 69.1, p97: 80.9, sd: 11.6 },
  { ageYears: 15.0, p3: 34.5, p10: 39.8, p25: 45.9, p50: 53.1, p75: 61.6, p90: 71.5, p97: 83.1, sd: 12.1 },
  { ageYears: 15.5, p3: 36.1, p10: 41.6, p25: 47.9, p50: 55.2, p75: 63.6, p90: 73.4, p97: 84.7, sd: 11.2 },
  { ageYears: 16.0, p3: 37.5, p10: 43.1, p25: 49.5, p50: 56.8, p75: 65.2, p90: 74.8, p97: 85.8, sd: 12.2 },
  { ageYears: 16.5, p3: 38.7, p10: 44.4, p25: 50.9, p50: 58.2, p75: 66.6, p90: 76.1, p97: 86.8, sd: 12.6 },
  { ageYears: 17.0, p3: 39.8, p10: 45.6, p25: 52.1, p50: 59.5, p75: 67.8, p90: 77.1, p97: 87.5, sd: 12.3 },
  { ageYears: 17.5, p3: 40.8, p10: 46.7, p25: 53.2, p50: 60.6, p75: 68.7, p90: 77.8, p97: 88.0, sd: 12.3 },
  { ageYears: 18.0, p3: 41.8, p10: 47.7, p25: 54.3, p50: 61.6, p75: 69.7, p90: 78.6, p97: 88.4, sd: 11.3 },
];

export const IAP_HEIGHT_GIRLS = [
  { ageYears: 5.0, p3: 97.2, p10: 100.5, p25: 103.9, p50: 107.5, p75: 111.3, p90: 115.2, p97: 119.3, sd: 5.4 },
  { ageYears: 5.5, p3: 99.8, p10: 103.2, p25: 106.8, p50: 110.5, p75: 114.4, p90: 118.3, p97: 122.5, sd: 5.7 },
  { ageYears: 6.0, p3: 102.3, p10: 106.0, p25: 109.7, p50: 113.5, p75: 117.4, p90: 121.5, p97: 125.6, sd: 5.8 },
  { ageYears: 6.5, p3: 104.9, p10: 108.7, p25: 112.5, p50: 116.5, p75: 120.5, p90: 124.6, p97: 128.7, sd: 5.5 },
  { ageYears: 7.0, p3: 107.4, p10: 111.4, p25: 115.4, p50: 119.4, p75: 123.5, p90: 127.7, p97: 131.9, sd: 6.1 },
  { ageYears: 7.5, p3: 110.0, p10: 114.1, p25: 118.2, p50: 122.4, p75: 126.6, p90: 130.8, p97: 135.0, sd: 6.0 },
  { ageYears: 8.0, p3: 112.6, p10: 116.8, p25: 121.1, p50: 125.4, p75: 129.6, p90: 133.9, p97: 138.1, sd: 6.2 },
  { ageYears: 8.5, p3: 115.2, p10: 119.6, p25: 124.0, p50: 128.4, p75: 132.7, p90: 137.0, p97: 141.3, sd: 6.8 },
  { ageYears: 9.0, p3: 117.8, p10: 122.4, p25: 126.9, p50: 131.4, p75: 135.8, p90: 140.2, p97: 144.5, sd: 6.9 },
  { ageYears: 9.5, p3: 120.5, p10: 125.2, p25: 129.9, p50: 134.4, p75: 138.9, p90: 143.3, p97: 147.6, sd: 6.6 },
  { ageYears: 10.0, p3: 123.3, p10: 128.1, p25: 132.8, p50: 137.4, p75: 142.0, p90: 146.4, p97: 150.8, sd: 7.8 },
  { ageYears: 10.5, p3: 126.1, p10: 130.9, p25: 135.7, p50: 140.4, p75: 145.0, p90: 149.5, p97: 153.9, sd: 7.3 },
  { ageYears: 11.0, p3: 128.8, p10: 133.7, p25: 138.6, p50: 143.3, p75: 147.9, p90: 152.4, p97: 156.8, sd: 7.9 },
  { ageYears: 11.5, p3: 131.5, p10: 136.4, p25: 141.2, p50: 145.9, p75: 150.6, p90: 155.1, p97: 159.6, sd: 7.1 },
  { ageYears: 12.0, p3: 134.0, p10: 138.9, p25: 143.7, p50: 148.4, p75: 153.0, p90: 157.5, p97: 162.0, sd: 7.0 },
  { ageYears: 12.5, p3: 136.3, p10: 141.1, p25: 145.8, p50: 150.5, p75: 155.1, p90: 159.6, p97: 164.1, sd: 6.7 },
  { ageYears: 13.0, p3: 138.2, p10: 142.9, p25: 147.6, p50: 152.2, p75: 156.8, p90: 161.3, p97: 165.9, sd: 6.9 },
  { ageYears: 13.5, p3: 139.9, p10: 144.5, p25: 149.1, p50: 153.6, p75: 158.2, p90: 162.7, p97: 167.2, sd: 6.0 },
  { ageYears: 14.0, p3: 141.3, p10: 145.8, p25: 150.2, p50: 154.7, p75: 159.2, p90: 163.7, p97: 168.2, sd: 6.6 },
  { ageYears: 14.5, p3: 142.4, p10: 146.8, p25: 151.1, p50: 155.5, p75: 160.0, p90: 164.5, p97: 169.0, sd: 5.9 },
  { ageYears: 15.0, p3: 143.3, p10: 147.5, p25: 151.8, p50: 156.1, p75: 160.5, p90: 165.0, p97: 169.5, sd: 6.6 },
  { ageYears: 15.5, p3: 144.1, p10: 148.1, p25: 152.3, p50: 156.6, p75: 160.9, p90: 165.3, p97: 169.8, sd: 5.9 },
  { ageYears: 16.0, p3: 144.7, p10: 148.6, p25: 152.7, p50: 156.9, p75: 161.2, p90: 165.6, p97: 170.1, sd: 6.1 },
  { ageYears: 16.5, p3: 145.2, p10: 149.1, p25: 153.1, p50: 157.2, p75: 161.4, p90: 165.7, p97: 170.2, sd: 6.4 },
  { ageYears: 17.0, p3: 145.7, p10: 149.5, p25: 153.4, p50: 157.4, p75: 161.6, p90: 165.9, p97: 170.4, sd: 6.5 },
  { ageYears: 17.5, p3: 146.2, p10: 149.8, p25: 153.6, p50: 157.6, p75: 161.7, p90: 166.0, p97: 170.5, sd: 6.7 },
  { ageYears: 18.0, p3: 146.6, p10: 150.2, p25: 153.9, p50: 157.8, p75: 161.9, p90: 166.1, p97: 170.6, sd: 6.6 },
];

export const IAP_WEIGHT_GIRLS = [
  { ageYears: 5.0, p3: 12.3, p10: 13.4, p25: 14.8, p50: 16.4, p75: 18.5, p90: 21.3, p97: 25.0, sd: 2.5 },
  { ageYears: 5.5, p3: 13.0, p10: 14.3, p25: 15.7, p50: 17.6, p75: 19.9, p90: 22.9, p97: 27.0, sd: 3.5 },
  { ageYears: 6.0, p3: 13.7, p10: 15.1, p25: 16.7, p50: 18.7, p75: 21.3, p90: 24.6, p97: 29.1, sd: 3.4 },
  { ageYears: 6.5, p3: 14.4, p10: 15.9, p25: 17.7, p50: 19.9, p75: 22.7, p90: 26.3, p97: 31.2, sd: 4.1 },
  { ageYears: 7.0, p3: 15.1, p10: 16.8, p25: 18.7, p50: 21.2, p75: 24.2, p90: 28.2, p97: 33.4, sd: 4.4 },
  { ageYears: 7.5, p3: 15.9, p10: 17.7, p25: 19.9, p50: 22.5, p75: 25.9, p90: 30.1, p97: 35.7, sd: 4.8 },
  { ageYears: 8.0, p3: 16.7, p10: 18.7, p25: 21.1, p50: 24.0, p75: 27.6, p90: 32.2, p97: 38.1, sd: 5.2 },
  { ageYears: 8.5, p3: 17.5, p10: 19.7, p25: 22.3, p50: 25.5, p75: 29.5, p90: 34.4, p97: 40.7, sd: 6.4 },
  { ageYears: 9.0, p3: 18.5, p10: 20.9, p25: 23.7, p50: 27.2, p75: 31.5, p90: 36.7, p97: 43.4, sd: 6.4 },
  { ageYears: 9.5, p3: 19.5, p10: 22.1, p25: 25.3, p50: 29.0, p75: 33.6, p90: 39.3, p97: 46.3, sd: 6.9 },
  { ageYears: 10.0, p3: 20.7, p10: 23.5, p25: 26.9, p50: 31.0, p75: 36.0, p90: 42.0, p97: 49.4, sd: 7.7 },
  { ageYears: 10.5, p3: 22.0, p10: 25.1, p25: 28.8, p50: 33.2, p75: 38.4, p90: 44.8, p97: 52.6, sd: 8.3 },
  { ageYears: 11.0, p3: 23.3, p10: 26.7, p25: 30.7, p50: 35.4, p75: 41.0, p90: 47.7, p97: 55.9, sd: 8.5 },
  { ageYears: 11.5, p3: 24.8, p10: 28.4, p25: 32.6, p50: 37.6, p75: 43.6, p90: 50.6, p97: 59.1, sd: 9.1 },
  { ageYears: 12.0, p3: 26.2, p10: 30.0, p25: 34.5, p50: 39.8, p75: 46.0, p90: 53.4, p97: 62.1, sd: 9.0 },
  { ageYears: 12.5, p3: 27.6, p10: 31.6, p25: 36.3, p50: 41.8, p75: 48.2, p90: 55.8, p97: 64.8, sd: 9.7 },
  { ageYears: 13.0, p3: 28.9, p10: 33.1, p25: 37.9, p50: 43.6, p75: 50.2, p90: 57.9, p97: 67.1, sd: 9.4 },
  { ageYears: 13.5, p3: 30.2, p10: 34.4, p25: 39.4, p50: 45.1, p75: 51.8, p90: 59.7, p97: 69.0, sd: 9.8 },
  { ageYears: 14.0, p3: 31.3, p10: 35.6, p25: 40.6, p50: 46.4, p75: 53.2, p90: 61.1, p97: 70.4, sd: 9.6 },
  { ageYears: 14.5, p3: 32.3, p10: 36.6, p25: 41.7, p50: 47.5, p75: 54.3, p90: 62.2, p97: 71.4, sd: 9.4 },
  { ageYears: 15.0, p3: 33.1, p10: 37.5, p25: 42.5, p50: 48.4, p75: 55.1, p90: 62.9, p97: 72.1, sd: 9.6 },
  { ageYears: 15.5, p3: 34.0, p10: 38.3, p25: 43.3, p50: 49.1, p75: 55.8, p90: 63.5, p97: 72.5, sd: 8.7 },
  { ageYears: 16.0, p3: 34.7, p10: 39.1, p25: 44.0, p50: 49.7, p75: 56.3, p90: 64.0, p97: 72.8, sd: 8.7 },
  { ageYears: 16.5, p3: 35.5, p10: 39.8, p25: 44.7, p50: 50.3, p75: 56.9, p90: 64.4, p97: 73.1, sd: 9.2 },
  { ageYears: 17.0, p3: 36.2, p10: 40.5, p25: 45.3, p50: 50.9, p75: 57.3, p90: 64.7, p97: 73.3, sd: 8.8 },
  { ageYears: 17.5, p3: 36.9, p10: 41.1, p25: 46.0, p50: 51.5, p75: 57.8, p90: 65.0, p97: 73.4, sd: 9.5 },
  { ageYears: 18.0, p3: 37.6, p10: 41.8, p25: 46.6, p50: 52.0, p75: 58.2, p90: 65.3, p97: 73.5, sd: 10.2 },
];

const round1 = (num) => Math.round(num * 10) / 10;

export const lmsToValue = (L, M, S, z) => {
  if (Math.abs(L) < 1e-6) return M * Math.exp(S * z);
  return M * Math.pow(1 + L * S * z, 1 / L);
};

export const valueToZ = (value, L, M, S) => {
  if (value === null || value === undefined || value <= 0 || !M || !S) return null;
  if (Math.abs(L) < 1e-6) return Math.log(value / M) / S;
  return (Math.pow(value / M, L) - 1) / (L * S);
};

export const normalCDF = (z) => {
  if (z === null || z === undefined || Number.isNaN(z)) return null;
  const clamped = Math.max(-6, Math.min(6, z));
  const absZ = Math.abs(clamped);
  const t = 1 / (1 + 0.2316419 * absZ);
  const d = 0.3989422804014327 * Math.exp((-absZ * absZ) / 2);
  const p = d * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  const cdf = clamped >= 0 ? 1 - p : p;
  return Math.max(0.01, Math.min(99.99, cdf * 100));
};

export const formatOrdinalPercentile = (pct) => {
  if (pct === null || pct === undefined || Number.isNaN(pct)) return '—';
  if (pct < 1) return '< 1st';
  if (pct > 99) return '> 99th';
  const rounded = Math.round(pct);
  const mod100 = rounded % 100;
  const mod10 = rounded % 10;
  let suffix = 'th';
  if (mod100 < 11 || mod100 > 13) {
    if (mod10 === 1) suffix = 'st';
    else if (mod10 === 2) suffix = 'nd';
    else if (mod10 === 3) suffix = 'rd';
  }
  return `${rounded}${suffix}`;
};

const interpolateByAge = (rows, ageYears, fields) => {
  if (!rows || rows.length === 0) return null;
  if (ageYears <= rows[0].ageYears) return { ...rows[0] };
  const last = rows[rows.length - 1];
  if (ageYears >= last.ageYears) return { ...last };

  for (let i = 0; i < rows.length - 1; i += 1) {
    const r0 = rows[i];
    const r1 = rows[i + 1];
    if (ageYears >= r0.ageYears && ageYears <= r1.ageYears) {
      const span = r1.ageYears - r0.ageYears;
      const frac = span > 0 ? (ageYears - r0.ageYears) / span : 0;
      const out = { ageYears };
      fields.forEach((f) => {
        out[f] = r0[f] + (r1[f] - r0[f]) * frac;
      });
      return out;
    }
  }
  return { ...last };
};

const convertWhoRowToPercentiles = (lmsRow) => {
  const out = {};
  PERCENTILE_KEYS.forEach((key) => {
    out[key] = round1(lmsToValue(lmsRow.L, lmsRow.M, lmsRow.S, PERCENTILE_Z[key]));
  });
  return out;
};

/**
 * Generates unified 0-18 year Height & Weight percentile curve points for boys or girls.
 * - Ages 0.0 to 4.5y use official WHO 2006 MGRS LMS tables.
 * - Ages 5.0 to 18.0y use attached IAP 2015 CSV datasets verbatim.
 */
export const generateCombinedChartData = (gender) => {
  const boy = isMaleGender(gender);
  const whoHeight = boy ? WHO_HEIGHT_BOYS_LMS : WHO_HEIGHT_GIRLS_LMS;
  const whoWeight = boy ? WHO_WEIGHT_BOYS_LMS : WHO_WEIGHT_GIRLS_LMS;
  const iapHeight = boy ? IAP_HEIGHT_BOYS : IAP_HEIGHT_GIRLS;
  const iapWeight = boy ? IAP_WEIGHT_BOYS : IAP_WEIGHT_GIRLS;

  const points = [];

  // 0 to 4.5 years (WHO 2006 MGRS; row at 5.0 is skipped here so IAP starts cleanly at 5.0)
  for (let i = 0; i < whoHeight.length - 1; i += 1) {
    const hPerc = convertWhoRowToPercentiles(whoHeight[i]);
    const wPerc = convertWhoRowToPercentiles(whoWeight[i]);
    points.push({
      ageYears: whoHeight[i].ageYears,
      source: 'WHO 2006',
      h_p3: hPerc.p3,
      h_p10: hPerc.p10,
      h_p25: hPerc.p25,
      h_p50: hPerc.p50,
      h_p75: hPerc.p75,
      h_p90: hPerc.p90,
      h_p97: hPerc.p97,
      w_p3: wPerc.p3,
      w_p10: wPerc.p10,
      w_p25: wPerc.p25,
      w_p50: wPerc.p50,
      w_p75: wPerc.p75,
      w_p90: wPerc.p90,
      w_p97: wPerc.p97,
    });
  }

  // 5.0 to 18.0 years (IAP 2015 verbatim from CSV)
  for (let i = 0; i < iapHeight.length; i += 1) {
    const hRow = iapHeight[i];
    const wRow = iapWeight[i];
    points.push({
      ageYears: hRow.ageYears,
      source: 'IAP 2015',
      h_p3: hRow.p3,
      h_p10: hRow.p10,
      h_p25: hRow.p25,
      h_p50: hRow.p50,
      h_p75: hRow.p75,
      h_p90: hRow.p90,
      h_p97: hRow.p97,
      w_p3: wRow.p3,
      w_p10: wRow.p10,
      w_p25: wRow.p25,
      w_p50: wRow.p50,
      w_p75: wRow.p75,
      w_p90: wRow.p90,
      w_p97: wRow.p97,
    });
  }

  return points;
};

const estimateZFromPercentileRow = (value, row) => {
  const knots = PERCENTILE_KEYS.map((key) => ({
    val: row[key],
    z: PERCENTILE_Z[key],
  }));

  if (value <= knots[0].val) {
    const sd = row.sd && row.sd > 0 ? row.sd : Math.max(1, (row.p50 - row.p3) / 1.88079);
    return knots[0].z - (knots[0].val - value) / sd;
  }
  const lastIdx = knots.length - 1;
  if (value >= knots[lastIdx].val) {
    const sd = row.sd && row.sd > 0 ? row.sd : Math.max(1, (row.p97 - row.p50) / 1.88079);
    return knots[lastIdx].z + (value - knots[lastIdx].val) / sd;
  }

  for (let i = 0; i < lastIdx; i += 1) {
    const k0 = knots[i];
    const k1 = knots[i + 1];
    if (value >= k0.val && value <= k1.val) {
      const span = k1.val - k0.val;
      const frac = span > 0 ? (value - k0.val) / span : 0;
      return k0.z + (k1.z - k0.z) * frac;
    }
  }
  return 0;
};

const classifyByBand = (metric, value, p3, p97) => {
  const isHeight = metric === 'height';
  if (value < p3) {
    return {
      band: 'below_3rd',
      bandLabel: isHeight ? 'Short Stature (< 3rd)' : 'Underweight (< 3rd)',
      severity: 'danger',
      dotColor: '#dc2626',
    };
  }
  if (value > p97) {
    return {
      band: 'above_97th',
      bandLabel: isHeight ? 'Tall Stature (> 97th)' : 'Overweight Risk (> 97th)',
      severity: isHeight ? 'info' : 'warning',
      dotColor: isHeight ? '#0284c7' : '#d97706',
    };
  }
  return {
    band: 'normal',
    bandLabel: isHeight ? 'Normal (3rd–97th)' : 'Normal (3rd–97th)',
    severity: 'normal',
    dotColor: '#10b981',
  };
};

/**
 * Evaluate a child's Height (cm) or Weight (kg) against WHO 2006 (0-5y) + IAP 2015 (5-18y).
 * @param {'height'|'weight'} metric
 * @param {string} gender
 * @param {string|Date|number} dobOrAgeYears DOB string/Date OR explicit age in years (number)
 * @param {number|string|null} measuredValue
 * @param {Date} [referenceDate]
 */
export const evaluateMeasurementPercentile = (
  metric,
  gender,
  dobOrAgeYears,
  measuredValue,
  referenceDate = new Date()
) => {
  const numVal =
    measuredValue !== null && measuredValue !== undefined && measuredValue !== ''
      ? Number(measuredValue)
      : null;

  let ageYears = null;
  if (typeof dobOrAgeYears === 'number' && !Number.isNaN(dobOrAgeYears)) {
    ageYears = Math.max(0, dobOrAgeYears);
  } else if (dobOrAgeYears) {
    const exactMonths = getExactAgeInMonths(dobOrAgeYears, referenceDate);
    if (exactMonths !== null) {
      ageYears = exactMonths / 12;
    }
  }

  if (ageYears === null || numVal === null || Number.isNaN(numVal) || numVal <= 0) {
    return {
      hasValue: false,
      ageYears,
      value: null,
      percentile: null,
      percentileLabel: '—',
      zScore: null,
      median: null,
      p3: null,
      p97: null,
      source: null,
      isOutOfRange: false,
      band: null,
      bandLabel: 'Not Recorded',
      severity: 'neutral',
      dotColor: '#64748b',
    };
  }

  if (ageYears > 18) {
    return {
      hasValue: true,
      ageYears: round1(ageYears),
      value: numVal,
      percentile: null,
      percentileLabel: 'Age > 18y',
      zScore: null,
      median: null,
      p3: null,
      p97: null,
      source: null,
      isOutOfRange: true,
      band: 'out_of_range',
      bandLabel: 'Age > 18 yrs (Outside 0–18y Chart)',
      severity: 'neutral',
      dotColor: '#64748b',
    };
  }

  const boy = isMaleGender(gender);
  let p3;
  let p50;
  let p97;
  let zScore;
  let source;

  if (ageYears < 5) {
    source = 'WHO 2006';
    const whoTable =
      metric === 'height'
        ? boy
          ? WHO_HEIGHT_BOYS_LMS
          : WHO_HEIGHT_GIRLS_LMS
        : boy
          ? WHO_WEIGHT_BOYS_LMS
          : WHO_WEIGHT_GIRLS_LMS;
    const lms = interpolateByAge(whoTable, ageYears, ['L', 'M', 'S']);
    zScore = valueToZ(numVal, lms.L, lms.M, lms.S);
    p3 = round1(lmsToValue(lms.L, lms.M, lms.S, PERCENTILE_Z.p3));
    p50 = round1(lms.M);
    p97 = round1(lmsToValue(lms.L, lms.M, lms.S, PERCENTILE_Z.p97));
  } else {
    source = 'IAP 2015';
    const iapTable =
      metric === 'height'
        ? boy
          ? IAP_HEIGHT_BOYS
          : IAP_HEIGHT_GIRLS
        : boy
          ? IAP_WEIGHT_BOYS
          : IAP_WEIGHT_GIRLS;
    const row = interpolateByAge(iapTable, ageYears, [...PERCENTILE_KEYS, 'sd']);
    zScore = estimateZFromPercentileRow(numVal, row);
    p3 = round1(row.p3);
    p50 = round1(row.p50);
    p97 = round1(row.p97);
  }

  const percentile = normalCDF(zScore);
  const classification = classifyByBand(metric, numVal, p3, p97);

  return {
    hasValue: true,
    ageYears: Number(ageYears.toFixed(2)),
    value: numVal,
    percentile: percentile !== null ? Number(percentile.toFixed(1)) : null,
    percentileLabel: formatOrdinalPercentile(percentile),
    zScore: zScore !== null ? Number(zScore.toFixed(2)) : null,
    median: p50,
    p3,
    p97,
    source,
    isOutOfRange: false,
    ...classification,
  };
};

