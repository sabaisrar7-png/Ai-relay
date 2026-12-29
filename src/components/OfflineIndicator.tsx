import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 md:bottom-4 left-4 z-50 inline-flex items-center gap-2 rounded-xl bg-[#1E3A8A] border border-[#3B82F6]/50 px-3 py-2 text-xs font-medium text-blue-50 shadow-xl"
    >
      <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
      <span>Offline — cached app shell active</span>
    </div>
  );
}
