// Every route of the given routers, with what its middleware declares:
// a permission (requirePermission) or a public reason (publicRoute)
interface Layer {
  handle: ((...args: never[]) => unknown) & { permission?: string; publicRoute?: string };
  route?: { path: string; methods: Record<string, boolean>; stack: Layer[] };
}

export interface RouteInfo {
  method: string;
  path: string;
  permission?: string;
  publicRoute?: string;
}

export function routeTable(modules: [string, { stack: unknown[] }][]): RouteInfo[] {
  const routes: RouteInfo[] = [];
  for (const [mount, router] of modules) {
    // router.use(...) middleware applies to the routes after it
    const before: Layer["handle"][] = [];
    for (const layer of router.stack as Layer[]) {
      if (!layer.route) {
        before.push(layer.handle);
        continue;
      }
      const handlers = [...before, ...layer.route.stack.map((l) => l.handle)];
      for (const method of Object.keys(layer.route.methods)) {
        routes.push({
          method,
          path: `/api${mount}${layer.route.path === "/" ? "" : layer.route.path}`,
          permission: handlers.find((h) => h.permission)?.permission,
          publicRoute: handlers.find((h) => h.publicRoute)?.publicRoute,
        });
      }
    }
  }
  return routes;
}
