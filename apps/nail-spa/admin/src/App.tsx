import React, { useEffect } from 'react';
import { useLanguageSync } from './hooks/useLanguageSync';
import { adminBridge } from './services/adminBridge';
import { useAdminStore } from './store/adminStore';
import { ControlPanel } from './ui/ControlPanel';
import { LivePreviewPanel } from './ui/LivePreviewPanel';

/** Admin (port 8041): control panel on the left, the game client's 9:16 preview on the right. */
export const App: React.FC = () => {
  useLanguageSync();
  const isPreviewVisible = useAdminStore((state) => state.isPreviewVisible);

  useEffect(() => {
    adminBridge.start();
    return () => adminBridge.stop();
  }, []);

  return (
    <div className="h-screen w-full overflow-hidden p-0 flex flex-col lg:flex-row gap-0 box-border">
      <ControlPanel />
      {isPreviewVisible && (
        <div className="w-full lg:w-[420px] xl:w-[480px] 2xl:w-[540px] shrink-0 h-[640px] lg:h-full flex flex-col min-h-0 overflow-hidden">
          <LivePreviewPanel />
        </div>
      )}
    </div>
  );
};
