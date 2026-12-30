import type { ComponentChildren } from 'preact';

const SIGNED = /([+−](?:US)?\$?\d(?:[\d,.]*\d)?%?)/;
/** Text with its signed amounts coloured: +$1,300 green, −$1,300 red. Anything that isn't text stays as it is. */
export const Signed = ({ children }: { children?: ComponentChildren }) => <>{typeof children !== 'string' ? children
    : children.split(SIGNED).map((s, i) => (i % 2 ? <span class={s[0] === '+' ? 'up' : 'down'}>{s}</span> : s))}</>;
