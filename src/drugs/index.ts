import { GIVEN_1 } from './given1';
import { GIVEN_2 } from './given2';
import { GIVEN_3 } from './given3';
import { GIVEN_4 } from './given4';
import { HOME } from './home';
import type { Med } from './types';
import approved from './approved.json';

export * from './types';

const order = (a: Med, b: Med) => a.name.localeCompare(b.name);
/** Every drug, reviewed or not. Only the review page should read this. */
export const ALL_DRUGS: Med[] = [...GIVEN_1, ...GIVEN_2, ...GIVEN_3, ...GIVEN_4, ...HOME].sort(order);
/** Drugs Scott has approved (approved.json lists their ids). Everything students see reads this.
 *  EXPO_PUBLIC_ALL_DRUGS=1 shows the unreviewed ones too, for preview builds only. */
export const DRUGS: Med[] = process.env.EXPO_PUBLIC_ALL_DRUGS === '1' ? ALL_DRUGS : ALL_DRUGS.filter(m => (approved as string[]).includes(m.id));
