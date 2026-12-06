import { createContext, useContext } from 'react';
import { useTabs } from './TabsContext';

export const CurrentTabContext = createContext(null);

export function useIsActiveTab() {
    const id = useContext(CurrentTabContext);
    const { activeTabId } = useTabs();
    return id === activeTabId;
}
