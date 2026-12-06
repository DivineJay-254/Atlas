import React, { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

export const OfflineIndicator: React.FC = () => {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div className="px-2.5 py-1 rounded-lg bg-amber-950/75 border border-amber-400/40 text-amber-200 font-mono text-[10px] flex items-center space-x-1.5 whitespace-nowrap shrink-0">
      <WifiOff className="w-3 h-3 text-amber-300" />
      <span>Offline Mode</span>
    </div>
  );
};
