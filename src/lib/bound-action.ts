// Gives a server action its leading arguments, returning the same function for the same arguments.
//
// Use this rather than `action.bind(null, id)` inside useActionState. A form sent before the page's
// JavaScript has loaded is answered by React's server renderer, which waits on the bound arguments
// and then renders the component again. A new bind on every render restarts that wait for ever, and
// the loop leaves the server unable to answer anyone.

const made = new WeakMap<object, Map<string, unknown>>();
const LIMIT = 2000;

export function bound<A extends unknown[], B extends unknown[], R>(action: (...args: [...A, ...B]) => R, ...args: A): (...rest: B) => R {
  let byArgs = made.get(action);
  if (!byArgs) made.set(action, (byArgs = new Map()));
  const key = JSON.stringify(args);
  let result = byArgs.get(key) as ((...rest: B) => R) | undefined;
  if (!result) {
    if (byArgs.size >= LIMIT) byArgs.clear();
    byArgs.set(key, (result = action.bind(null, ...args) as (...rest: B) => R));
  }
  return result;
}
