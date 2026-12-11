import { countryOf } from './map-core.mjs';

export const historicalSettings = [
  'south-vietnam', 'north-vietnam', 'pre-division-vietnam',
  'reunified-vietnam', 'gulf-of-tonkin', 'outside-vietnam',
];

// Readers see the same label on archive events and localized graph nodes.
export function settingTag(record, language) {
  const label = record.settingLabel ?? record.locales?.[language]?.settingLabel;
  if (!label || !historicalSettings.includes(record.setting)) return '';
  return settingBadge(record.setting, label);
}

function settingBadge(setting, label, flag = '') {
  const text = label.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  return `<span class="setting-tag" data-setting="${setting}">${flag}${text}</span>`;
}

// Decorative icons accompany the localized name, which also serves screen readers.
function flagIcon(id) {
  return id ? `<svg class="chronology-flag" aria-hidden="true" focusable="false"><use href="./media/chronology-flags.svg#${id}"></use></svg>` : '';
}

export function laneFlag(lane) {
  return flagIcon({korea:'kr', us:'us-50'}[lane]);
}

// A partial date spanning a change of flag must not pick either side of it.
function withinPeriod(record, start, end) {
  if (!record.date) return false;
  const lower = date => date.length === 4 ? date + '-01-01' : date.length === 7 ? date + '-01' : date;
  const upper = date => date.length === 4 ? date + '-12-31' : date.length === 7 ? date + '-31' : date;
  return lower(record.date) >= start && upper(record.endDate || record.date) < end;
}

function settingFlag(record, country) {
  if (record.setting === 'pre-division-vietnam' && ['e-independence', 'e-first-assembly'].includes(record.id)) {
    return 'vn-drv-1945';
  }
  if (record.setting === 'north-vietnam' || record.setting === 'reunified-vietnam') return 'vn';
  if (record.setting === 'south-vietnam') {
    // Saigon changed governments on 30 April 1975.
    return withinPeriod(record, '1954-07-21', '1975-04-30') ? 'vn-south' : '';
  }
  if (record.setting !== 'outside-vietnam') return '';
  switch (country) {
    case 'KR': return 'kr';
    case 'JP': return 'jp';
    case 'FR': return 'fr';
    case 'CH': return 'ch';
    case 'KH': return withinPeriod(record, '1949-01-01', '1970-10-09') ? 'kh-kingdom' : '';
    case 'LA': return withinPeriod(record, '1955-01-01', '1975-12-02') ? 'la-kingdom' : '';
    case 'US':
      if (withinPeriod(record, '1912-07-04', '1959-07-04')) return 'us-48';
      if (withinPeriod(record, '1959-07-04', '1960-07-04')) return 'us-49';
      return withinPeriod(record, '1960-07-04', '9999-12-31') ? 'us-50' : '';
    default: return '';
  }
}

export function chronologySettingTag(record, atlas, bundle) {
  if (!record.settingLabel || !historicalSettings.includes(record.setting)) return '';
  const country = record.setting === 'outside-vietnam' ? countryOf(record, atlas) : null;
  const flag = settingFlag(record, country);
  const countryName = flag === 'vn-drv-1945' ? bundle.ui.flagEarlyDRV : country && bundle.ui['mapCountry'+country];
  const label = countryName ? `${countryName} · ${record.settingLabel}` : record.settingLabel;
  return settingBadge(record.setting, label, flagIcon(flag));
}
