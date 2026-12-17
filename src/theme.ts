export const C = {
  bg: '#0d0f12', panel: '#161a20', panel2: '#1d222a', line: '#2a3038',
  ink: '#eef0f2', mute: '#a4acb6', blue: '#2f6fc4', blue2: '#7fb0ff', silver: '#c9ccd1',
  ok: '#4fd18b', warn: '#ffb547', bad: '#ff6b73',
};
export const AREAS = ['Airway, Respiration & Ventilation', 'Cardiology & Resuscitation', 'Trauma', 'Medical & OB/GYN', 'EMS Operations'] as const;
export const SHORT: Record<string, string> = {
  'Airway, Respiration & Ventilation': 'Airway', 'Cardiology & Resuscitation': 'Cardiology', 'Trauma': 'Trauma',
  'Medical & OB/GYN': 'Medical & OB', 'EMS Operations': 'Operations',
};
