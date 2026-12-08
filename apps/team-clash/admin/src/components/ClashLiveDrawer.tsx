import {
  Bot,
  ExternalLink,
  Maximize2,
  Minimize2,
  Radio,
  RefreshCw,
  Swords,
  X,
} from 'lucide-react';
import React, { useState } from 'react';
import { CLASH_PORTS } from '../../../shared/constants/clashConfig';
import { useI18n } from '../i18n';
import { registerClashPopup } from '../services/adminEmitter';
import { useClashClientUrl } from '../services/clashUrls';

interface ClashLiveDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  clientUrl?: string;
  isWide?: boolean;
  onToggleWide?: (wide: boolean) => void;
  isAutoBotActive?: boolean;
  onToggleAutoBot?: () => void;
}

export const ClashLiveDrawer: React.FC<ClashLiveDrawerProps> = ({
  isOpen,
  onClose,
  clientUrl: clientUrlOverride,
  isWide = false,
  onToggleWide,
  isAutoBotActive = false,
  onToggleAutoBot,
}) => {
  const [iframeKey, setIframeKey] = useState<number>(0);
  const [internalWide, setInternalWide] = useState<boolean>(isWide);
  const { t } = useI18n();
  // localhost / LAN → port 8030 on the same host; via ngrok → the clash-client tunnel URL.
  const resolvedClientUrl = useClashClientUrl();
  const clientUrl = clientUrlOverride ?? resolvedClientUrl;

  if (!isOpen) {
    return null;
  }

  const effectiveWide = onToggleWide ? isWide : internalWide;

  const handleReload = () => {
    setIframeKey((prev) => prev + 1);
  };

  const handleToggleWide = () => {
    const next = !effectiveWide;
    if (onToggleWide) {
      onToggleWide(next);
    } else {
      setInternalWide(next);
    }
  };

  const handleOpenExternal = () => {
    const popup = window.open(clientUrl, '_blank');
    registerClashPopup(popup);
  };

  return (
    <div className="w-full h-full flex flex-col bg-slate-950 select-none overflow-hidden">
      {/* Drawer Header */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 bg-gradient-to-r from-slate-900 via-pink-950/30 to-cyan-950/30 border-b border-pink-500/20 select-none shrink-0">
        <div className="flex items-center gap-2 flex-1 min-w-0 overflow-hidden">
          <div className="p-1.5 rounded-lg bg-pink-500/20 text-pink-400 border border-pink-500/30 shrink-0">
            <Swords className="w-4 h-4 animate-pulse" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-black text-pink-200 flex items-center gap-1.5 min-w-0">
              <span className="truncate">{t('admin.drawer.title')}</span>
              <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-900 text-cyan-400 font-mono border border-cyan-800 shrink-0">
                :{CLASH_PORTS.CLIENT}
              </span>
            </div>
            <div className="text-[10px] text-slate-400 flex items-center gap-1 min-w-0">
              <Radio className="w-2.5 h-2.5 text-emerald-400 shrink-0" />
              <span className="truncate">{t('admin.drawer.specs')}</span>
            </div>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-1 shrink-0">
          {/* Quick Auto-Bot Toggle inside Live Drawer */}
          {onToggleAutoBot && (
            <button
              type="button"
              onClick={onToggleAutoBot}
              title={isAutoBotActive ? t('admin.header.stopBot') : t('admin.header.autoBot')}
              className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-black shadow-sm transition-all active:scale-95 cursor-pointer border whitespace-nowrap ${
                isAutoBotActive
                  ? 'bg-rose-600 text-white border-rose-400 animate-pulse'
                  : 'bg-emerald-950/80 hover:bg-emerald-900 text-emerald-300 border-emerald-600/50'
              }`}
            >
              <Bot className="w-3.5 h-3.5 shrink-0" />
              <span>{isAutoBotActive ? t('admin.drawer.botOff') : t('admin.drawer.botOn')}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleReload}
            title={t('admin.drawer.reloadTitle')}
            className="p-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white transition active:scale-95 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={handleToggleWide}
            title={effectiveWide ? t('admin.drawer.shrinkTitle') : t('admin.drawer.expandTitle')}
            className="p-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white transition active:scale-95 hidden md:flex cursor-pointer"
          >
            {effectiveWide ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={handleOpenExternal}
            title={t('admin.drawer.popoutTitle')}
            className="p-1.5 rounded-lg bg-pink-950/80 hover:bg-pink-900 border border-pink-700/60 text-pink-300 transition active:scale-95 cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onClose}
            title={t('admin.drawer.closeTitle')}
            className="p-1.5 rounded-lg bg-rose-950/80 hover:bg-rose-900 border border-rose-800 text-rose-300 hover:text-white transition active:scale-95 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Drawer Body - Full Width Iframe without restrictive paddings */}
      <div className="flex-1 min-h-0 w-full h-full bg-black relative overflow-hidden flex items-center justify-center">
        <iframe
          key={iframeKey}
          src={`${clientUrl}?t=${iframeKey}`}
          title="Team Clash Live Stage (9:16)"
          className="w-full h-full border-0 bg-black select-none block"
          allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
        />
      </div>
    </div>
  );
};
