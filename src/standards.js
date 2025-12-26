export const DEFAULT_STANDARD = {
  setback: 4,
  totalHeight: 200
};

export const COUNTRY_STANDARDS = {
  'United Arab Emirates': { setback: 4, totalHeight: 280 },
  'Saudi Arabia': { setback: 5, totalHeight: 240 },
  'Qatar': { setback: 5, totalHeight: 220 },
  'United States': { setback: 6, totalHeight: 200 },
  'United Kingdom': { setback: 6, totalHeight: 180 }
};

export function resolveStandard(country) {
  return COUNTRY_STANDARDS[country] || DEFAULT_STANDARD;
}
