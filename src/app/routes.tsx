import { useEffect, useState } from 'react';

export type RouteName = 'workbench' | 'editor';

export function parseRoute(hash: string): RouteName {
  const path = hash.replace(/^#\/?/, '').split('?')[0];
  return path === 'editor' ? 'editor' : 'workbench';
}

export function routeHash(name: RouteName): string {
  return name === 'editor' ? '#/editor' : '#/';
}

export function navigate(name: RouteName): void {
  const hash = routeHash(name);
  if (window.location.hash !== hash) window.location.hash = hash;
}

/** 极简 hash 路由：工作台 ↔ 编辑器（不引入额外路由依赖）。 */
export function useRoute(): RouteName {
  const [route, setRoute] = useState<RouteName>(() => parseRoute(window.location.hash));
  useEffect(() => {
    const onChange = (): void => setRoute(parseRoute(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}