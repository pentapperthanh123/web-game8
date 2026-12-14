import React, { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, Radio, Zap } from 'lucide-react';
import {
  COPY_FEEDBACK_DURATION_MS,
  DEFAULT_TIKTOK_USERNAME,
  DRINK_BAR_STORAGE_KEYS,
  TIKTOK_ROOM_ID_REGEX,
} from '@shared/config';
import { getConnectionStatusLabel, getMessages } from '@shared/i18n';
import type {
  Language,
  LivePlatformId,
  TikTokConnectionState,
  TikTokStatusPayload,
} from '@shared/types';
import { drinkBarAdminBridge, getClientStageUrl } from '../services/adminBridge';

interface PlatformMeta {
  label: string;
  placeholder: string;
}

const PLATFORM_META_MAP: Record<LivePlatformId, PlatformMeta> = {
  tiktok: { label: 'TikTok', placeholder: '@username / room_id' },
  youtube: { label: 'YouTube', placeholder: 'https://youtube.com/@channel/live' },
  twitch: { label: 'Twitch', placeholder: 'shroud' },
  nimotv: { label: 'NimoTV', placeholder: 'NimoTV Room ID / URL' },
  gateway: { label: 'Gateway', placeholder: 'http://127.0.0.1:5000' },
};

const PLATFORM_LIST: readonly LivePlatformId[] = ['tiktok', 'youtube', 'twitch', 'nimotv', 'gateway'];

function platformStorageKey(platform: LivePlatformId): string {
  return platform === 'tiktok'
    ? DRINK_BAR_STORAGE_KEYS.LAST_TIKTOK_ID
    : `${DRINK_BAR_STORAGE_KEYS.LAST_TIKTOK_ID}_${platform}`;
}

function readInitialPlatform(): LivePlatformId {
  if (typeof window === 'undefined') return 'tiktok';
  const stored = localStorage.getItem(DRINK_BAR_STORAGE_KEYS.LAST_PLATFORM) as LivePlatformId | null;
  return stored && stored in PLATFORM_META_MAP ? stored : 'tiktok';
}

function readTargetForPlatform(platform: LivePlatformId): string {
  if (typeof window === 'undefined') {
    return platform === 'tiktok' ? DEFAULT_TIKTOK_USERNAME : '';
  }
  const stored = localStorage.getItem(platformStorageKey(platform));
  if (stored) {
    if (platform === 'tiktok' && TIKTOK_ROOM_ID_REGEX.test(stored)) {
      return DEFAULT_TIKTOK_USERNAME;
    }
    return stored;
  }
  return platform === 'tiktok' ? DEFAULT_TIKTOK_USERNAME : '';
}

interface TikTokConnectCardProps {
  language: Language;
  tiktokStatus: TikTokStatusPayload;
}

const STATUS_STYLE_MAP: Record<TikTokConnectionState, string> = {
  CONNECTED: 'bg-[#CBEAD2] text-[#245B3A]',
  CONNECTING: 'bg-[#FFF1C2] text-[#8A5200]',
  RECONNECTING: 'bg-[#FDE0C6] text-[#9A4E1A]',
  ERROR: 'bg-[#FAD7DC] text-[#8E2536]',
  DISCONNECTED: 'bg-[#EFE0CC] text-[#7A5F52]',
};

function normalizeTikTokTarget(rawInput: string): string {
  const trimmed = rawInput.trim();
  const hasExplicitRoomParam = /[?&]room_id=\d{15,22}/i.test(trimmed);
  if (hasExplicitRoomParam) {
    return trimmed;
  }
  const urlMatch = trimmed.match(/tiktok\.com\/@([^/?#]+)/i);
  const candidate = urlMatch ? urlMatch[1] : trimmed;
  return candidate.replace(/^@+/, '').replace(/\/+$/, '');
}

export const TikTokConnectCard: React.FC<TikTokConnectCardProps> = ({
  language,
  tiktokStatus,
}) => {
  const [platform, setPlatform] = useState<LivePlatformId>(readInitialPlatform);
  const [tiktokId, setTiktokId] = useState<string>(() => readTargetForPlatform(readInitialPlatform()));
  const [resolvedRoomId, setResolvedRoomId] = useState<string>('');
  const [connectError, setConnectError] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isCopiedStageUrl, setIsCopiedStageUrl] = useState<boolean>(false);
  const [isCopiedRoomId, setIsCopiedRoomId] = useState<boolean>(false);

  const msg = getMessages(language);
  const stageUrl = getClientStageUrl(false);
  const activeRoomId = tiktokStatus.roomId || resolvedRoomId;
  const isBusyConnecting =
    isSubmitting ||
    tiktokStatus.status === 'CONNECTING' ||
    tiktokStatus.status === 'RECONNECTING';

  useEffect(() => {
    setResolvedRoomId(tiktokStatus.roomId || '');
    if (tiktokStatus.status === 'CONNECTED') {
      setConnectError('');
    }
  }, [tiktokStatus.roomId, tiktokStatus.status]);

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTarget =
      platform === 'tiktok' ? normalizeTikTokTarget(tiktokId) : tiktokId.trim();
    if (!cleanTarget) {
      setConnectError(msg.connectErrorMissingId);
      return;
    }

    localStorage.setItem(DRINK_BAR_STORAGE_KEYS.LAST_PLATFORM, platform);
    const shouldPersistTarget =
      platform !== 'tiktok' ||
      (!TIKTOK_ROOM_ID_REGEX.test(cleanTarget) && !/[?&]room_id=/i.test(cleanTarget));
    if (shouldPersistTarget) {
      setTiktokId(cleanTarget);
      localStorage.setItem(platformStorageKey(platform), cleanTarget);
    }

    setConnectError('');
    setResolvedRoomId('');
    setIsSubmitting(true);
    try {
      const res = await drinkBarAdminBridge.connectPlatform(platform, cleanTarget);
      if (!res.ok) {
        setConnectError(res.error || msg.connectErrorServer);
      }
    } catch {
      setConnectError(msg.connectErrorServer);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyStageUrl = () => {
    void navigator.clipboard.writeText(stageUrl);
    setIsCopiedStageUrl(true);
    window.setTimeout(() => setIsCopiedStageUrl(false), COPY_FEEDBACK_DURATION_MS);
  };

  const handleCopyRoomId = (roomIdToCopy: string) => {
    if (!roomIdToCopy) return;
    void navigator.clipboard.writeText(roomIdToCopy);
    setIsCopiedRoomId(true);
    window.setTimeout(() => setIsCopiedRoomId(false), COPY_FEEDBACK_DURATION_MS);
  };

  return (
    <div className="rounded-[14px] bg-[#F9EFE2] border-2 border-[#3B2820]/25 p-2.5 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center flex-wrap gap-1.5 min-w-0">
          <Radio className="w-3.5 h-3.5 text-[#C5834B] shrink-0" />
          <span className="text-[11.5px] font-black text-[#3B2820]">
            {msg.tiktokConnectTitle}
          </span>
          {activeRoomId && (
            <button
              type="button"
              onClick={() => handleCopyRoomId(activeRoomId)}
              className="px-2 py-0.5 rounded-full bg-[#FFFDF9] border-[1.5px] border-[#3B2820] text-[10px] font-mono font-black text-[#3B2820] inline-flex items-center gap-1 cursor-pointer hover:bg-[#FFF5E6]"
            >
              <span>
                {msg.roomIdLabel}: {activeRoomId}
              </span>
              {isCopiedRoomId ? (
                <Check className="w-2.5 h-2.5 text-[#245B3A]" />
              ) : (
                <Copy className="w-2.5 h-2.5 text-[#7A5F52]" />
              )}
            </button>
          )}
        </div>
        <span
          className={`px-2 py-0.5 rounded-full border-[1.5px] border-[#3B2820] text-[10px] font-black ${
            STATUS_STYLE_MAP[tiktokStatus.status]
          }`}
        >
          {getConnectionStatusLabel(tiktokStatus.status, language)}
        </span>
      </div>

      <form onSubmit={(e) => void handleConnect(e)} className="flex flex-wrap gap-1.5">
        <select
          value={platform}
          onChange={(e) => {
            const next = e.target.value as LivePlatformId;
            setPlatform(next);
            setTiktokId(readTargetForPlatform(next));
            setConnectError('');
            localStorage.setItem(DRINK_BAR_STORAGE_KEYS.LAST_PLATFORM, next);
          }}
          className="bg-[#FFFDF9] border-2 border-[#3B2820] rounded-[11px] px-2 py-1 text-[11px] font-black text-[#3B2820] focus:outline-none cursor-pointer"
        >
          {PLATFORM_LIST.map((id) => (
            <option key={id} value={id}>
              {PLATFORM_META_MAP[id].label}
            </option>
          ))}
        </select>
        <input
          type="text"
          value={tiktokId}
          onChange={(e) => setTiktokId(e.target.value)}
          placeholder={platform === 'tiktok' ? msg.tiktokPlaceholder : PLATFORM_META_MAP[platform].placeholder}
          className="flex-1 min-w-[140px] bg-[#FFFDF9] border-2 border-[#3B2820] rounded-[11px] px-2.5 py-1 text-[11.5px] font-bold text-[#3B2820] placeholder:text-[#9A7F70] focus:outline-none"
        />
        {tiktokStatus.status !== 'CONNECTED' && (
          <button
            type="submit"
            disabled={isSubmitting}
            className="bar-btn bg-[#A7D397] hover:bg-[#93C780] px-3 py-1 text-[11.5px] font-black text-[#3B2820] inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
          >
            <Zap className="w-3.5 h-3.5 text-[#3B2820]" />
            <span>{isBusyConnecting ? msg.btnConnectingLive : msg.btnConnect}</span>
          </button>
        )}
        {tiktokStatus.status !== 'DISCONNECTED' && (
          <button
            type="button"
            onClick={() => void drinkBarAdminBridge.disconnectTikTok()}
            className="bar-btn bg-[#FAD7DC] hover:bg-[#F5C0C8] px-2.5 py-1 text-[11px] font-black text-[#3B2820] cursor-pointer"
          >
            {msg.btnDisconnect}
          </button>
        )}
      </form>

      {(connectError || tiktokStatus.error) && (
        <p className="text-[11px] font-bold text-[#9C2B3C]">
          {connectError || tiktokStatus.error}
        </p>
      )}

      <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#3B2820]/12">
        <span className="text-[10.5px] font-bold text-[#7A5F52] truncate font-mono">
          {msg.stageUrlLabel}: {stageUrl}
        </span>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleCopyStageUrl}
            className="px-2 py-0.5 rounded-[8px] bg-[#FFFDF9] border-2 border-[#3B2820] text-[10.5px] font-black inline-flex items-center gap-1 cursor-pointer"
          >
            {isCopiedStageUrl ? (
              <Check className="w-3 h-3 text-[#245B3A]" />
            ) : (
              <Copy className="w-3 h-3" />
            )}
            {isCopiedStageUrl ? msg.btnCopied : msg.btnCopyUrl}
          </button>
          <a
            href={stageUrl}
            target="_blank"
            rel="noreferrer"
            className="px-2 py-0.5 rounded-[8px] bg-[#FDE0C6] border-2 border-[#3B2820] text-[10.5px] font-black inline-flex items-center gap-1 text-[#3B2820] no-underline"
          >
            <ExternalLink className="w-3 h-3" />
            {msg.btnOpenStage}
          </a>
        </div>
      </div>
    </div>
  );
};
