import { screens as A } from "./A";
import { screens as B } from "./B";
import { screens as C } from "./C";
import { screens as D } from "./D";
import { screens as E } from "./E";
import { screens as F } from "./F";
import { screens as F2 } from "./F2";
import { screens as G } from "./G";
import { screens as I } from "./I";
import { screens as V } from "./V";
import { screens as QA } from "./QA";
import type { QaScreen } from "./types";

export type { QaScreen } from "./types";

/** Every QA screen. Each area registers screens only in its own file. */
export const qaScreens: QaScreen[] = [
  ...A, ...B, ...C, ...D, ...E, ...F, ...F2, ...G, ...I, ...V, ...QA,
];
