// One record per drug. The reference pages, the flashcards and every medication game read from these
// records, so a fact is corrected in one place.

export type MedLevel = 'EMT' | 'AEMT' | 'Paramedic' | 'Critical care';
export const LEVELS: MedLevel[] = ['EMT', 'AEMT', 'Paramedic', 'Critical care'];

export const GROUPS = [
  'Heart rhythm', 'Blood pressure support', 'Blood pressure lowering', 'Heart and clotting', 'Breathing',
  'Allergy and steroids', 'Pain', 'Sedation and airway', 'Seizures and behavior', 'Diabetes and hormones',
  'Antidotes', 'Fluids, blood and electrolytes', 'Pregnancy and birth', 'Stomach and gut', 'Infection',
] as const;
export type Group = typeof GROUPS[number];

export interface MedUse {
  key: string;          // shared id for the condition, so two drugs for one problem never compete
  text: string;         // how the condition reads in a question
  dose?: string;        // the usual adult answer, with route
  wrongDoses?: [string, string, string];
  who?: string;         // patient, when it isn't an adult
  level?: MedLevel;     // when this use starts at a higher level than the drug itself
  source?: string;      // key in SOURCES: only set when the dose was read there
}

export interface Med {
  id: string;
  name: string;
  brand?: string;
  kind: 'given' | 'home';   // given by EMS or transport crews, or a home med seen on the patient's list
  level: MedLevel;          // lowest level expected to know it
  group: Group;
  drugClass: string;
  family?: string;          // drugs sharing a class or a family never compete as wrong answers
  mechanism: string;
  uses: MedUse[];
  alsoFor?: string[];       // other condition keys it can treat: never offered as a wrong answer
  avoid: string;            // when not to give it, or what makes it dangerous
  effects: string;          // side effects to watch for
  tip: string;              // the one thing to remember
}

export const SOURCES: Record<string, { name: string; url: string }> = {
  aha: { name: 'American Heart Association 2025 algorithms', url: 'https://cpr.heart.org/en/resuscitation-science/cpr-and-ecc-guidelines/adult-advanced-life-support' },
  ahatox: { name: 'American Heart Association 2025 antidote table', url: 'https://cpr.heart.org/en/resuscitation-science/cpr-and-ecc-guidelines/adult-and-pediatric-special-circumstances-of-resuscitation/content/guidelines-accordion/toxicology-nested-section/table-4' },
  nasemso: { name: 'National Model EMS Clinical Guidelines 2022', url: 'https://hhs.iowa.gov/media/198/download' },
  army: { name: 'US Army Aeromedical Evacuation Guidelines, Nov 2025', url: 'https://jts.health.mil/assets/docs/cpgs/US_Army_Aeromedical_Evacuation_Standard_Medical_Operating_Guidelines_26NOV2025.pdf' },
  ny: { name: 'New York Collaborative EMS Protocols v26', url: 'https://healthweb-back.health.ny.gov/professionals/ems/pdf/ny_collaborative_protocols_v26.0.pdf' },
  bjh: { name: 'Barnes-Jewish Hospital intubation drug guide', url: 'https://sites.wustl.edu/trauma/files/2023/06/BJH-Adult-Intubation-Pharmacologic-Considerations-for-ICU-and-ED-Patient-Care-Areas.pdf' },
  mayo: { name: 'Mayo Clinic seizure treatment review', url: 'https://ce.mayo.edu/sites/default/files/Hitting%20the%20rESETT%20Button%20FINAL_.pdf' },
  pph: { name: 'Postpartum bleeding drug table (PMC10181876)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10181876/table/T1' },
  msdlabor: { name: 'MSD Manual, preterm labor', url: 'https://www.msdmanuals.com/professional/gynecology-and-obstetrics/abnormalities-and-complications-of-labor-and-delivery/preterm-labor' },
  msdk: { name: 'MSD Manual, hyperkalemia', url: 'https://www.msdmanuals.com/professional/nephrology/electrolyte-disorders/hyperkalemia' },
  htn: { name: 'Hypertensive emergency drug table (PMC2515421)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC2515421/table/tbl1' },
  chemm: { name: 'HHS Chemical Hazards, cyanide antidotes', url: 'https://chemm.hhs.gov/antidote_cyanide.htm' },
  ucsf: { name: 'UCSF Hospital Handbook, heparin', url: 'https://hospitalhandbook.ucsf.edu/node/2766' },
  varices: { name: 'Variceal bleeding drug table (PMC9666800)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9666800/table/T2' },
  thyroid: { name: 'Thyroid storm drug table (PMC5014602)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5014602/table/T4' },
  wikemmyx: { name: 'WikEM, myxedema coma', url: 'https://wikem.org/wiki/Myxedema_Coma' },
  drips: { name: 'SUNY Downstate adult IV drip chart, Jul 2026', url: 'https://www.downstate.edu/education-training/fellowship-residency-programs/pharmacy/_documents/std-adult-cont-iv-drip-chart-jul-2026.pdf' },
  nevada: { name: 'Nevada State EMS Protocols, Feb 2026', url: 'https://www.dpbh.nv.gov/contentassets/ce0f830281ac4916bb3f23d561887bab/protocols-nv-ems-2-10-2026.pdf' },
  dka: { name: 'Cleveland Clinic review of the 2024 DKA consensus', url: 'https://www.ccjm.org/content/92/3/152' },
  stroke: { name: 'UIC summary of the 2026 AHA stroke guideline', url: 'https://dig.pharmacy.uic.edu/faqs/2026-2/april-2026-faqs/update-what-are-major-pharmacotherapy-updates-from-the-2026-aha-asa-stroke-guidelines/' },
  eclampsia: { name: 'ACOG District II eclampsia checklist', url: 'https://www.scdhhs.gov/sites/default/files/ACOG-District-II-Checklist-Eclampsia.pdf' },
  merck: { name: 'Merck Manual, specific poisons', url: 'https://www.merckmanuals.com/professional/multimedia/table/symptoms-and-treatment-of-specific-poisons' },
  wikempush: { name: 'WikEM, push-dose pressors', url: 'https://wikem.org/wiki/Push-dose_pressors' },
};
