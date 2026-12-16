import React from 'react';
import { useTranslation } from 'react-i18next';

/** Shown in place of the 3D scene when the browser has no WebGL (GPU disabled / blocklisted). */
export const WebGLUnavailableNotice: React.FC = () => {
  const { t } = useTranslation();
  return (
    <div className="absolute inset-0 flex items-center justify-center p-10">
      <div className="rounded-3xl bg-white/90 border-2 border-[#E3B6C7] px-6 py-5 text-center space-y-2 max-w-[520px]">
        <div className="text-[22px] font-black text-[#5A3646]">{t('stage.webglTitle')}</div>
        <div className="text-[15px] font-bold text-[#8A6673] whitespace-pre-line">{t('stage.webglHint')}</div>
      </div>
    </div>
  );
};
