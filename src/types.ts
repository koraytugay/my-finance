export type Currency = 'CAD' | 'USD';

/** One weekly record. The last one is the week in progress, at the latest prices. */
export interface Week { d: string; stocks: number; fixed: number; metals: number; crypto: number; cad: number; usd: number; xeqt: number }
/** The last sync of a day. */
export interface Day { d: string; cad: number; usd: number }
/** One sync, at the time `t` (ISO, UTC) it was committed. */
export interface Sync { t: string; cad: number; /** XEQT's price then. */ xeqt?: number }
export interface Lot { t: string; broker: string; account: string; registered: boolean; n: number; value: number }
export interface Ticker {
    t: string;
    strategy: string;
    /** Share of each region or asset class, 0–1. */
    mix: Record<string, number>;
    dayPct: number | null;
    /** By day, same order as `days`; null when not held. */
    price: (number | null)[];
    shares: (number | null)[];
}
export interface Change { d: string; t: string; broker: string; account: string; n: number; value: number }
/** Paid every month, before tax, up to and including `last` (YYYY-MM). Taxed like interest. */
export interface Promotion { name: string; monthly: number; last: string }
/** encrypted/settings.enc: what must not be readable in the code. */
export interface Settings { promotion: Promotion | null }
export interface Data {
    synced: string;
    weeks: Week[];
    days: Day[];
    /** Every sync since the last finished week, oldest first. Missing in files made before December 30, 2026. */
    syncs?: Sync[];
    lots: Lot[];
    tickers: Record<string, Ticker>;
    changes: Change[];
    promotion: Promotion | null;
}
