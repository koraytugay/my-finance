type Months = readonly number[];
const MONTHLY: Months = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], QUARTERLY: Months = [2, 5, 8, 11], TWICE: Months = [5, 11], NEVER: Months = [];
/**
 * Fixed yearly yields before tax, in %, and the months they are paid in (0 = January). Rough figures looked up in December 2026
 * and rounded down a little to be careful. Never calculated from past payments: to change one, edit it here.
 */
export const YIELDS: Record<string, readonly [number, Months]> = {
    'TSE:XEQT': [1.5, QUARTERLY], 'TSE:CAGE': [1.3, QUARTERLY],
    'TSE:CAUS': [1.0, QUARTERLY], 'TSE:CAUV': [1.3, QUARTERLY], 'TSE:XUU': [0.9, QUARTERLY], VTI: [1.0, QUARTERLY], 'TSE:ZLU': [1.5, QUARTERLY], 'TSE:XMC': [0.8, TWICE], 'TSE:XSMC': [0.8, TWICE],
    'TSE:CADE': [2.0, QUARTERLY], 'TSE:CASV': [1.8, QUARTERLY], 'TSE:XEF': [2.2, TWICE], 'TSE:VIDY': [2.7, QUARTERLY], VXUS: [2.5, QUARTERLY], 'TSE:ZLI': [2.0, QUARTERLY],
    'TSE:CAEM': [2.0, QUARTERLY], 'TSE:XEC': [1.5, TWICE],
    'TSE:CACE': [1.8, QUARTERLY], 'TSE:XEI': [3.3, MONTHLY], 'TSE:ZRE': [4.0, MONTHLY],
    'TSE:XBB': [3.4, MONTHLY], 'TSE:XTLT': [5.0, MONTHLY],
    'TSE:KILO': [0, NEVER], PSLV: [0, NEVER], 'TSE:PSLV': [0, NEVER], 'TSE:ETC': [0, NEVER],
};

/** Interest assumed on cash, in % a year. */
export const CASH_YIELD = 2;

/** Rough tax in Non-Registered accounts, in % of what is paid, for a 40% tax rate in Ontario. Registered accounts: none.
 * Canadian (eligible) dividends: 1.38 × (40% − 15.02% federal credit − 10% Ontario credit) = 20.7%. */
export const TAX = { canadian: 20.7, foreign: 40, bonds: 40, cash: 40 };
/** ETFs whose payments are taxed differently: a REIT's are partly capital gains and return of capital. */
export const TAX_BY_ETF: Record<string, number> = { 'TSE:ZRE': 18 };
