// The medication table. Every question in the medication game is built from these rows
// (see medQuestions.ts), so a fact is corrected here once and every question follows.
//
// status: 'draft' rows are left out of the game until Scott has reviewed them.

export type MedLevel = 'EMT' | 'AEMT' | 'Paramedic';

export interface MedUse {
  key: string;          // shared id for the condition, so two drugs for one problem never compete
  text: string;         // how the condition reads in a question
  dose: string;         // the right adult answer, with route
  wrongDoses: [string, string, string];
  level?: MedLevel;     // when this use starts at a higher level than the drug itself
}

export interface Med {
  id: string;
  name: string;
  level: MedLevel;      // lowest level that gives it
  drugClass: string;    // drugs with the same text here never compete as wrong answers
  mechanism: string;
  uses: MedUse[];
  alsoFor?: string[];   // other condition keys it can treat: never offered as a wrong answer
  status: 'draft' | 'approved';
}

export const MEDS: Med[] = [
  {
    id: 'aspirin', name: 'Aspirin', level: 'EMT', status: 'draft',
    drugClass: 'Antiplatelet', mechanism: 'Blocks thromboxane so platelets do not clump',
    uses: [{ key: 'acs', text: 'Suspected heart attack (ACS)', dose: '162 to 324 mg chewed',
      wrongDoses: ['40 to 50 mg chewed', '650 to 1,000 mg chewed', '0.4 mg under the tongue'] }],
  },
  {
    id: 'nitroglycerin', name: 'Nitroglycerin', level: 'EMT', status: 'draft',
    drugClass: 'Nitrate vasodilator', mechanism: 'Relaxes veins, lowering preload and heart workload',
    uses: [{ key: 'acs', text: 'Cardiac chest pain with a good blood pressure', dose: '0.4 mg SL every 5 min',
      wrongDoses: ['4 mg SL every 5 min', '0.04 mg SL every 5 min', '0.4 mg IM every 20 min'] }],
    alsoFor: ['chf'],
  },
  {
    id: 'albuterol', name: 'Albuterol', level: 'EMT', status: 'draft',
    drugClass: 'Beta-2 agonist', mechanism: 'Relaxes the smooth muscle of the bronchioles',
    uses: [{ key: 'bronchospasm', text: 'Wheezing from asthma or COPD', dose: '2.5 mg nebulized',
      wrongDoses: ['0.25 mg nebulized', '25 mg nebulized', '2.5 mg IM'] }],
    alsoFor: ['anaphylaxis', 'hyperkalemia'],
  },
  {
    id: 'epinephrine', name: 'Epinephrine', level: 'EMT', status: 'draft',
    drugClass: 'Sympathomimetic', mechanism: 'Stimulates alpha and beta receptors',
    uses: [
      { key: 'anaphylaxis', text: 'Anaphylaxis', dose: '0.3 mg IM',
        wrongDoses: ['3 mg IM', '0.03 mg IM', '1 mg IV push'] },
      { key: 'arrest', text: 'Cardiac arrest', dose: '1 mg IV/IO every 3 to 5 min', level: 'Paramedic',
        wrongDoses: ['0.3 mg IV/IO every 3 to 5 min', '1 mg IV/IO every 10 to 15 min', '5 mg IV/IO once'] },
    ],
    alsoFor: ['bronchospasm', 'bradycardia', 'vf'],
  },
  {
    id: 'naloxone', name: 'Naloxone', level: 'EMT', status: 'draft',
    drugClass: 'Opioid antagonist', mechanism: 'Knocks opioids off their receptors and blocks them',
    uses: [{ key: 'opioid', text: 'Opioid overdose with slow or absent breathing', dose: '2 to 4 mg intranasal',
      wrongDoses: ['0.02 to 0.04 mg intranasal', '20 to 40 mg intranasal', '0.2 to 0.4 mg intranasal'] }],
  },
  {
    id: 'glucagon', name: 'Glucagon', level: 'AEMT', status: 'draft',
    drugClass: 'Pancreatic hormone', mechanism: 'Makes the liver release its stored glucose',
    uses: [{ key: 'hypoglycemia', text: 'Low blood sugar with no IV access', dose: '1 mg IM',
      wrongDoses: ['0.1 mg IM', '10 mg IM', '25 g IM'] }],
    alsoFor: ['beta-blocker-od'],
  },
  {
    id: 'dextrose', name: 'Dextrose 10%', level: 'AEMT', status: 'draft',
    drugClass: 'Carbohydrate', mechanism: 'Puts glucose directly into the blood',
    uses: [{ key: 'hypoglycemia', text: 'Low blood sugar with a working IV', dose: '10 to 25 g IV',
      wrongDoses: ['1 to 2 g IV', '100 to 150 g IV', '10 to 25 g IM'] }],
  },
  {
    id: 'adenosine', name: 'Adenosine', level: 'Paramedic', status: 'draft',
    drugClass: 'Class V antiarrhythmic', mechanism: 'Briefly blocks conduction through the AV node',
    uses: [{ key: 'svt', text: 'Stable SVT after vagal maneuvers fail', dose: '6 mg rapid IV push',
      wrongDoses: ['6 mg IV over 10 min', '0.6 mg rapid IV push', '60 mg rapid IV push'] }],
    alsoFor: ['stable-vt'],
  },
  {
    id: 'amiodarone', name: 'Amiodarone', level: 'Paramedic', status: 'draft',
    drugClass: 'Class III antiarrhythmic', mechanism: 'Mainly blocks potassium channels, prolonging repolarization',
    uses: [
      { key: 'vf', text: 'VF or pulseless VT that continues after shocks', dose: '300 mg IV/IO push',
        wrongDoses: ['30 mg IV/IO push', '150 mg IV/IO over 10 min', '1 g IV/IO push'] },
      { key: 'stable-vt', text: 'Stable wide-complex VT with a pulse', dose: '150 mg IV over 10 min',
        wrongDoses: ['300 mg rapid IV push', '15 mg IV over 10 min', '6 mg rapid IV push'] },
    ],
    alsoFor: ['arrest', 'svt'],
  },
  {
    id: 'atropine', name: 'Atropine', level: 'Paramedic', status: 'draft',
    drugClass: 'Anticholinergic', mechanism: 'Blocks acetylcholine at muscarinic (vagal) receptors',
    uses: [{ key: 'bradycardia', text: 'Bradycardia with poor perfusion', dose: '1 mg IV every 3 to 5 min',
      wrongDoses: ['0.1 mg IV every 3 to 5 min', '10 mg IV every 3 to 5 min', '1 mg IV over 30 min'] }],
    alsoFor: ['organophosphate', 'bronchospasm'],
  },
  {
    id: 'midazolam', name: 'Midazolam', level: 'Paramedic', status: 'draft',
    drugClass: 'Benzodiazepine', mechanism: 'Boosts the calming effect of GABA in the brain',
    uses: [{ key: 'seizure', text: 'Active seizure with no IV access', dose: '10 mg IM',
      wrongDoses: ['1 mg IM', '50 mg IM', '100 mg IM'] }],
    alsoFor: ['agitation'],
  },
  {
    id: 'ondansetron', name: 'Ondansetron', level: 'Paramedic', status: 'draft',
    drugClass: 'Antiemetic', mechanism: 'Blocks serotonin (5-HT3) receptors',
    uses: [{ key: 'nausea', text: 'Nausea and vomiting', dose: '4 mg IV',
      wrongDoses: ['0.4 mg IV', '40 mg IV', '25 mg IV'] }],
  },
];
