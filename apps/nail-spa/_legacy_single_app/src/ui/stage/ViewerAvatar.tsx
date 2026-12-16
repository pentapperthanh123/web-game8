import React, { useState } from 'react';

const AVATAR_COLORS = ['#F7A1C4', '#9ED8DB', '#C7B3E5', '#F3C98B', '#A8DCC9', '#F49AC1'];

function pickAvatarColor(nickname: string): string {
  let hash = 0;
  for (let index = 0; index < nickname.length; index += 1) hash = (hash * 31 + nickname.charCodeAt(index)) | 0;
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

interface ViewerAvatarProps {
  nickname: string;
  avatarUrl?: string;
  sizePx: number;
}

/** TikTok avatar when the LIVE event carries one, otherwise a pastel initial bubble. */
export const ViewerAvatar: React.FC<ViewerAvatarProps> = ({ nickname, avatarUrl, sizePx }) => {
  const [hasImageError, setHasImageError] = useState(false);
  const style = { width: sizePx, height: sizePx };

  if (avatarUrl && !hasImageError) {
    return (
      <img
        src={avatarUrl}
        alt={nickname}
        referrerPolicy="no-referrer"
        onError={() => setHasImageError(true)}
        className="rounded-full object-cover border-[3px] border-white shadow-sm shrink-0"
        style={style}
      />
    );
  }
  return (
    <div
      className="rounded-full border-[3px] border-white shadow-sm shrink-0 flex items-center justify-center font-display font-bold text-white"
      style={{ ...style, background: pickAvatarColor(nickname), fontSize: sizePx * 0.42 }}
    >
      {nickname.trim().charAt(0).toUpperCase() || '?'}
    </div>
  );
};
