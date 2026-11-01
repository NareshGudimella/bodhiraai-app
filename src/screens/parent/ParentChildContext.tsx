/**
 * The child the parent is looking at, shared by every parent screen. The
 * provider loads `/parent/home` once; the profile's switcher (and the Home
 * chips) change the selection, and Home, Child, Attendance, Reports and
 * Assignments all read it. Defaults to the first linked child.
 */
import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { useApi, type UseApiState } from '../../hooks/useApi';
import { ParentApi, type ParentChildSummary, type ParentHome } from '../../api';

interface ParentChildValue {
  /** The shared `/parent/home` request (stats for every child, alerts). */
  home: UseApiState<ParentHome>;
  children: ParentChildSummary[];
  /** The selected child, or null when none is linked. */
  child: ParentChildSummary | null;
  childId: number | null;
  select: (id: number) => void;
}

const Ctx = createContext<ParentChildValue | null>(null);

export const ParentChildProvider: React.FC<{ children: React.ReactNode }> = ({ children: tree }) => {
  const home = useApi(signal => ParentApi.home(signal), []);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const select = useCallback((id: number) => setSelectedId(id), []);

  const value = useMemo<ParentChildValue>(() => {
    const list = home.data?.children ?? [];
    const child = list.find(c => c.id === selectedId) ?? list[0] ?? null;
    return { home, children: list, child, childId: child?.id ?? null, select };
  }, [home, selectedId, select]);

  return <Ctx.Provider value={value}>{tree}</Ctx.Provider>;
};

export function useParentChild(): ParentChildValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useParentChild must be used inside ParentChildProvider');
  return v;
}
