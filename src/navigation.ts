export interface NavigationSource {
  menuId?: string; menuName?: string; menuIcon?: string; routerPath?: string;
  path?: string; name?: string; isHidden?: boolean | number;
  meta?: { title?: string; hidden?: boolean }; children?: NavigationSource[]
}
export interface NavigationItem {
  id: string; title: string; path: string; hidden: boolean; icon?: string; children: NavigationItem[]
}
export function normalizeMenus(items: NavigationSource[]): NavigationItem[] {
  return items.map(item => ({ id: String(item.menuId || item.name || ''),
    title: String(item.menuName || item.meta?.title || item.name || ''),
    path: item.routerPath || item.path || '', hidden: Boolean(item.isHidden || item.meta?.hidden),
    icon: item.menuIcon, children: normalizeMenus(item.children || []) }))
}
/** Resolve the actual authorized tree; URL prefixes cannot describe regrouped legacy routes. */
export function menuTrail(tree: NavigationItem[], menuId: string, path: string): NavigationItem[] {
  const trails: NavigationItem[][] = []
  function visit(items: NavigationItem[], parents: NavigationItem[]) {
    for (const item of items) { const trail = [...parents, item]; trails.push(trail); visit(item.children, trail) }
  }
  visit(tree, [])
  return trails.find(t => menuId && t.at(-1)?.id === menuId)
    || trails.find(t => t.at(-1)?.path === path)
    || trails.filter(t => { const i = t.at(-1)!; return !i.children.length && i.path && path.startsWith(i.path + '/') })
      .sort((a, b) => b.at(-1)!.path.length - a.at(-1)!.path.length)[0] || []
}
export function visibleMenus(tree: NavigationItem[]): NavigationItem[] {
  return tree.filter(i => !i.hidden).map(i => ({ ...i, children: visibleMenus(i.children) }))
    .filter(i => !tree.find(t => t.id === i.id)?.children.length || i.children.length > 0)
}
