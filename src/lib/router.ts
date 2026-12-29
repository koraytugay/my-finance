// Hash routing; the controls live in the query string, so every view can be bookmarked.
import { useEffect, useState } from 'preact/hooks';

export interface Route { path: string[]; query: URLSearchParams }

function parse(): Route {
    const [path, query = ''] = location.hash.replace(/^#\/?/, '').split('?');
    return { path: path.split('/').filter(Boolean).map(decodeURIComponent), query: new URLSearchParams(query) };
}
export function useRoute(): Route {
    const [route, setRoute] = useState(parse);
    useEffect(() => {
        const f = () => setRoute(parse());
        addEventListener('hashchange', f);
        return () => removeEventListener('hashchange', f);
    }, []);
    return route;
}
export function setQuery(route: Route, changes: Record<string, string | null>) {
    const q = new URLSearchParams(route.query);
    for (const [k, v] of Object.entries(changes)) v === null ? q.delete(k) : q.set(k, v);
    history.replaceState(null, '', `#/${route.path.map(encodeURIComponent).join('/')}${q.size ? `?${q}` : ''}`);
    dispatchEvent(new HashChangeEvent('hashchange'));
}
