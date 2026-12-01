/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useState, ReactNode, useCallback, useMemo } from 'react';

interface PrivacyContextType {
  isBalancesHidden: boolean;
  toggleHideBalances: () => void;
  formatPrivacyValue: (valueStr: string) => string;
}

const PrivacyContext = createContext<PrivacyContextType | undefined>(undefined);

export function PrivacyProvider({ children }: { children: ReactNode }) {
  const [isBalancesHidden, setIsBalancesHidden] = useState(() => {
    try {
      if (typeof localStorage === 'undefined') return false;
      return localStorage.getItem('privacy_hide_balances') === 'true';
    } catch {
      return false;
    }
  });

  const toggleHideBalances = useCallback(() => {
    setIsBalancesHidden((prev) => {
      const newVal = !prev;
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem('privacy_hide_balances', newVal.toString());
        }
      } catch {
        // ignore storage restrictions
      }
      return newVal;
    });
  }, []);

  const formatPrivacyValue = useCallback((valueStr: string) => {
    return isBalancesHidden ? '••••••' : valueStr;
  }, [isBalancesHidden]);

  const value = useMemo(() => ({
    isBalancesHidden,
    toggleHideBalances,
    formatPrivacyValue,
  }), [isBalancesHidden, toggleHideBalances, formatPrivacyValue]);

  return (
    <PrivacyContext.Provider value={value}>
      {children}
    </PrivacyContext.Provider>
  );
}

export function usePrivacy() {
  const context = useContext(PrivacyContext);
  if (context === undefined) {
    throw new Error('usePrivacy must be used within a PrivacyProvider');
  }
  return context;
}
