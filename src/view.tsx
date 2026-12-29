// Each chart has its own range, currency and unit, remembered in this browser.
import { useState } from 'preact/hooks';
import type { Currency } from './types.ts';
import { Choice } from './ui.tsx';

export interface View { r: string; c: Currency; u: 'val' | 'pct'; x: boolean; /** XEQT's own gains instead of yours. */ g: boolean }
const START: View = { r: 'all', c: 'CAD', u: 'val', x: false, g: false };

/** `first` wins over what is remembered; `usual` is what the chart starts with. */
export function useView(id: string, first: Partial<View> = {}, usual: Partial<View> = {}) {
    const key = `view-${id}`;
    const [v, set] = useState<View>(() => ({ ...START, ...usual, ...JSON.parse(localStorage.getItem(key) ?? '{}'), ...first }));
    return [v, (c: Partial<View>) => { const n = { ...v, ...c }; localStorage.setItem(key, JSON.stringify(n)); set(n); }] as const;
}
export function Controls({ view: v, set, years, xeqt, gains }: { view: View; set: (c: Partial<View>) => void; years?: string[]; xeqt?: boolean; gains?: boolean }) {
    return <div class="view">
        {xeqt && <label class="check"><input type="checkbox" checked={v.x} onChange={() => set({ x: !v.x, g: false })} /> vs XEQT</label>}
        {gains && <label class="check" title="What XEQT alone would have gained on the same money"><input type="checkbox" checked={v.g} onChange={() => set({ g: !v.g, x: false })} /> Gains</label>}
        {years && <Choice label="Range" value={v.r} onChange={r => set({ r })} options={[['all', 'All'], ['52w', '52w'], ...[...years].reverse().map(y => [y, y] as [string, string])]} />}
        <Choice label="Currency" value={v.c} onChange={c => set({ c })} options={[['CAD', 'CAD'], ['USD', 'USD']]} />
        <Choice label="Unit" value={v.u} onChange={u => set({ u })} options={[['val', '$'], ['pct', '%']]} />
    </div>;
}
