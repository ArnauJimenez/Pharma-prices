import { useSyncExternalStore } from 'react';

function subscribeToNothing() {
  return () => {};
}

export function useClientOnlyValue<S, C>(server: S, client: C): S | C {
  return useSyncExternalStore<S | C>(subscribeToNothing, () => client, () => server);
}
