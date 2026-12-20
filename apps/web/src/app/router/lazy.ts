import { lazy, type ComponentType } from 'react';

/**
 * `React.lazy` for a named export. The cast restores the export's exact prop types, which `lazy` erases.
 */
export function lazyNamed<M, K extends keyof M>(load: () => Promise<M>, name: K): M[K] {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return lazy(async () => ({ default: (await load())[name] as ComponentType<any> })) as unknown as M[K];
}
