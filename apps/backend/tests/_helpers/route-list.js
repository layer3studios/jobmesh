// FILE: tests/_helpers/route-list.js
// Every route the server mounts, read from register-routes.js itself, so a route added
// later is tested the day it is added. Import test-db.js before this file.
import { registerRoutes } from '../../src/register-routes.js';

/** Open on purpose: signing in and out. */
const SIGN_IN_ROUTE = /^(post|get) \/api\/(admin|seeker|employer)\/auth\//;

/** The routes of a router and of the routers inside it, as "method /path". */
function listRoutes(router, prefix = '') {
  return router.stack.flatMap((layer) => {
    if (layer.route) return Object.keys(layer.route.methods).map((method) => `${method} ${prefix}${layer.route.path}`);
    if (!layer.handle?.stack) return [];
    const inner = ['/dpdp', ''].find((path) => path === '' || layer.match(`${path}/x`) && !layer.match('/zz/x'));
    return listRoutes(layer.handle, prefix + inner);
  });
}

/** As "method /path", with `id` in place of every parameter. */
export function listMountedRoutes(id) {
  const routes = [];
  const record = (path, ...handlers) => {
    if (typeof path !== 'string') return;
    for (const handler of handlers) if (handler.stack) routes.push(...listRoutes(handler, path));
  };
  registerRoutes({ use: record, set() {}, get() {} });
  return [...new Set(routes)]
    .filter((route) => !SIGN_IN_ROUTE.test(route))
    .map((route) => route.replace(/\{[^}]*\}/g, '').replace(/:[A-Za-z]+/g, id).replace(/\/$/, ''));
}
