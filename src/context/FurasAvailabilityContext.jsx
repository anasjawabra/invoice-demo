import React, { createContext, useContext, useMemo } from 'react';
import { investmentContracts } from '../api/investmentContractsClient';
import { furasAvailability } from '../data/dataSources';
import { useAsync } from '../utils/useAsync';

const Context = createContext(furasAvailability({ loading: true }));

// All three source-status surfaces read one result from the active contract
// client. Its present implementation reads bundled demo metadata, with no HTTP.
export function FurasAvailabilityProvider({ children }) {
  const { data, loading, error } = useAsync((signal) => investmentContracts.filters({ signal }), []);
  const value = useMemo(() => furasAvailability({ dataset: data?.dataset, loading, error, connected: investmentContracts.connected }), [data, loading, error]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export const useFurasAvailability = () => useContext(Context);
