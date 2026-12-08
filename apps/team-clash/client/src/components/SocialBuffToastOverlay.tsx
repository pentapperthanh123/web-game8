import React from 'react';
import { useI18n, type TranslationKey } from '../i18n';
import { useClashStore } from '../store/clashStore';
import { ViewerAvatar } from './ViewerAvatar';

const TOAST_KEY_BY_SOURCE: Record<'FOLLOW' | 'SHARE', TranslationKey> = {
  FOLLOW: 'hud.followBuff',
  SHARE: 'hud.shareBuff',
};

/**
 * Compact 2.2s toast for Follow (+5% Support) & Share (+8% Reinforcements),
 * pinned cleanly below Top 3 SideBadges (top-392px) inside the 9:16 Safe Zone.
 */
export const SocialBuffToastOverlay: React.FC = () => {
  const toast = useClashStore((s) => s.activeSocialToast);
  const roundStatus = useClashStore((s) => s.roundStatus);
  const { t } = useI18n();

  if (!toast || roundStatus !== 'PLAYING') {
    return null;
  }

  const isShare = toast.source === 'SHARE';
  const percentText = Number.isInteger(toast.pushPercent)
    ? String(toast.pushPercent)
    : toast.pushPercent.toFixed(1);
  const message = t(TOAST_KEY_BY_SOURCE[toast.source], {
    username: toast.nickname,
    percent: percentText,
  });

  return (
    <div
      key={toast.id}
      className="absolute top-[392px] inset-x-0 z-30 pointer-events-none flex justify-center px-4"
    >
      <div
        className="max-w-[540px] flex items-center gap-2.5 px-3.5 py-1.5 rounded-full border-2 backdrop-blur-md shadow-2xl animate-plate-pop"
        style={{
          borderColor: isShare ? '#FDE047' : toast.teamColor,
          background: isShare
            ? `linear-gradient(90deg, ${toast.teamColor}CC 0%, rgba(15, 23, 42, 0.94) 55%, rgba(234, 179, 8, 0.35) 100%)`
            : `linear-gradient(90deg, rgba(15, 23, 42, 0.94) 0%, ${toast.teamColor}B3 100%)`,
          boxShadow: `0 0 22px ${isShare ? 'rgba(250, 204, 21, 0.55)' : toast.teamColor}`,
        }}
      >
        <ViewerAvatar
          src={toast.avatarUrl}
          name={toast.nickname}
          seed={toast.username}
          sizePx={34}
          ringColor={isShare ? '#FDE047' : toast.teamColor}
          ringWidthPx={2}
        />
        <span className="truncate text-[14px] font-black text-white tracking-wide drop-shadow">
          {message}
        </span>
      </div>
    </div>
  );
};
