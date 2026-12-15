"use strict";
/**
 * R3 (F40/U4) — THE SINGLE SOURCE OF TRUTH for every number the film puts
 * on screen. Before this module, the same statistic was hard-coded per
 * scene: the Nasdaq YTD read +18/+20/+22 in different chapters, the survey
 * trio duplicated the journey-chart values, and the ownership figures were
 * typed three separate times. A finance channel's trust IS its numbers;
 * scenes now render from here so one edit updates every occurrence.
 *
 * Verification (Dec 2026 sources on screen): Investing.com quotes,
 * S&P DJI / Goldman research notes, Federal Reserve SCF/Z.1, Gallup /
 * UMich / Conference Board releases, WSJ July survey of economists,
 * Moody's Analytics (Mark Zandi), FactSet. Values the voice-over rounds
 * ("about 18%") stay compatible with these exact figures.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.FIRST_UPLOAD_CUT_MS = exports.STATS = exports.DATA_AS_OF = void 0;
// VFXW2-F56: the film's data-snapshot date — ONE string, derived
// everywhere (beat title, disclaimer card, description tail) so a data
// refresh is a one-line change, and the film DATES its own data on screen.
exports.DATA_AS_OF = 'mid-July 2026';
exports.STATS = {
    spYtd: { value: '+18.4%', label: 'S&P 500 · 12 mo', source: 'Investing.com' },
    nasdaqYtd: { value: '+22%', label: 'Nasdaq · 12 mo', source: 'Investing.com' },
    nasdaq100Ytd: { value: '+24%', label: 'Nasdaq-100 · 12 mo', source: 'Investing.com' },
    topTenShare: { value: '38%', label: 'top 10 companies', source: 'S&P DJI · Goldman Sachs' },
    topDecileOwnership: { value: '87%', label: 'wealthiest 1 in 10 households', source: 'Federal Reserve' },
    householdStockShare: { value: '58%', prior: '62%', priorYear: '2018', source: 'Federal Reserve · Axios' },
    gallup: { low: '−45', high: '−33', source: 'Gallup Economic Confidence' },
    umich: { low: '52.2', high: '60.1', source: 'University of Michigan Consumer Sentiment' },
    confBoard: { low: '88.2', high: '92.3', source: 'The Conference Board Consumer Confidence' },
    wsjOdds: {
        avg: '1 in 4', avgPct: 25,
        span: [1, 80],
        spanLabel: '1–80% · 79-point spread',
        avgBand: '12–48%',
        source: 'WSJ survey \u00b7 Moody\u2019s Analytics \u00b7 prediction markets',
    },
    zandiOdds: { value: '48%', note: 'practically a coin flip', source: 'Moody\u2019s \u00b7 Mark Zandi' },
    margins: {
        spMargin: '13.4%', profits: '$4.42T', gdpShare: '12.4%',
        source: 'FactSet · BEA',
    },
};
/**
 * R3 (F43) — the documented first-upload cut (the film's first-upload
 * version ends at the close of chapter 4, the 10-12 minute mark the
 * upload plan specifies). Tools (frame-dump --cut first, novelty-audit)
 * read this constant; the value is the end of the c5-gauge group.
 */
exports.FIRST_UPLOAD_CUT_MS = 728000;
