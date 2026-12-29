import type { Currency } from '../types.ts';

const MINUS = '−';
const sgn = (v: number, sign: boolean) => (v < 0 ? MINUS : sign && v > 0 ? '+' : '');

export function money(v: number, cur: Currency = 'CAD', { sign = false, cents = false } = {}): string {
    const r = cents ? v : Math.round(v);
    return `${sgn(r, sign)}${cur === 'USD' ? 'US$' : '$'}${Math.abs(r).toLocaleString('en-CA', { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 })}`;
}
/** $12.8k */
export function short(v: number, cur: Currency = 'CAD', sign = false, fixed = false): string {
    const a = Math.abs(v), p = cur === 'USD' ? 'US$' : '$';
    const n = a >= 1e6 ? `${+(a / 1e6).toFixed(2)}M` : a >= 1000 ? `${fixed ? (a / 1000).toFixed(1) : +(a / 1000).toFixed(a >= 1e5 ? 0 : 1)}k` : `${Math.round(a)}`;
    return `${sgn(v, sign)}${p}${n}`;
}
export function pct(v: number, digits = 1, sign = true): string {
    const r = +v.toFixed(digits);
    return `${sgn(r, sign)}${Math.abs(r).toFixed(digits)}%`;
}
const at = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00`);
export const day = (d: string) => at(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
export const date = (d: string) => at(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
export const weekday = (d: string) => at(d).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const month = (ym: string) => `${MONTHS[+ym.slice(5, 7) - 1]} ${ym.slice(0, 4)}`;
export const name = (t: string) => t.replace(/^TSE:/, '');
export const count = (n: number) => Math.abs(n).toLocaleString('en-CA', { maximumFractionDigits: 2 });
export const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
