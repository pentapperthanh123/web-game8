import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bug, Shirt, Upload, UserRound } from 'lucide-react';
import { ACCEPTED_MODEL_EXTENSIONS, CHARACTER_MODEL_ORDER } from '@shared/constants/scene';
import { OUTFIT_ORDER } from '@shared/constants/themes';
import type { CharacterModelId, OutfitId } from '@shared/core/types';
import { useSpaStore } from '../../store/spaStore';
import { toggleSetting, updateSettings, uploadCustomModel } from '../adminActions';
import { PanelCard, Segmented, ToggleChip } from '../controls/ToggleChip';

/** Nhân vật & Model 3D: character model, outfit, local .vrm/.glb test upload, Debug 3D toggle. */
export const CharacterModelCard: React.FC = () => {
  const { t } = useTranslation();
  const settings = useSpaStore((state) => state.snapshot.settings);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const modelStatuses = useSpaStore((state) => state.telemetry.models);
  const [isUploadBlocked, setIsUploadBlocked] = useState(false);

  const handleFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    // The file goes to the preview client, which turns it into a blob URL the Mirror window can load too
    void uploadCustomModel(file).then((isSent) => setIsUploadBlocked(!isSent));
  };

  return (
    <PanelCard
      icon={UserRound}
      title={t('admin.character.title', 'Nhân Vật & Model 3D')}
      subtitle={t('admin.character.subtitle', 'Chibi 3D mặc đồ spa kín đáo, hoặc nạp file .vrm / .glb')}
      actions={<ToggleChip icon={Bug} label={t('admin.character.debug', 'Debug 3D / Camera')} isActive={settings.isDebug3d} activeTone="lilac" onClick={() => toggleSetting('isDebug3d')} />}
    >
      <div className="space-y-1">
        <div className="text-[11px] font-black text-[#7A5F52]">{t('admin.character.model', 'Mẫu nhân vật')}</div>
        <Segmented<CharacterModelId>
          options={CHARACTER_MODEL_ORDER}
          value={settings.characterId}
          getLabel={(option) => t(`characters.${option}`, option)}
          onChange={(characterId) => updateSettings({ characterId })}
        />
      </div>
      <div className="space-y-1">
        <div className="text-[11px] font-black text-[#7A5F52] inline-flex items-center gap-1">
          <Shirt className="w-3 h-3" /> {t('admin.character.outfit', 'Trang phục')}
        </div>
        <Segmented<OutfitId> options={OUTFIT_ORDER} value={settings.outfitId} getLabel={(option) => t(`outfits.${option}`, option)} onChange={(outfitId) => updateSettings({ outfitId })} />
      </div>
      <div className="flex items-center gap-2 flex-wrap">
        <button type="button" onClick={() => fileInputRef.current?.click()} className="bar-btn bg-[#E9DEFA] hover:bg-[#DCCBF6] px-2.5 py-1 text-[11px] font-black text-[#4B2F7A] inline-flex items-center gap-1 cursor-pointer">
          <Upload className="w-3 h-3" /> {t('admin.character.upload', 'Nạp thử .vrm / .glb')}
        </button>
        <input ref={fileInputRef} type="file" accept={ACCEPTED_MODEL_EXTENSIONS} className="hidden" onChange={handleFile} />
        <span className="text-[10.5px] font-extrabold text-[#7A5F52] truncate max-w-[220px]">
          {settings.customModelName ?? t('admin.character.noUpload', 'Chưa nạp file nào')}
        </span>
        {isUploadBlocked && (
          <span className="text-[10.5px] font-black text-[#8E2536]">{t('admin.character.uploadNeedsPreview', 'Bật Preview để nạp file')}</span>
        )}
      </div>
      <div className="rounded-xl bg-[#F9EFE2] border-2 border-dashed border-[#D8C2B0] px-2.5 py-1.5 space-y-0.5">
        <div className="text-[10.5px] font-black text-[#7A5F52]">{t('admin.character.modelStatus', 'Model trạm (public/assets/models)')}</div>
        {modelStatuses.map((status) => (
          <div key={status.fileName} className="text-[10.5px] font-extrabold text-[#3B2820] flex justify-between gap-2">
            <span className="truncate">{status.fileName}</span>
            <span className={status.source === 'glb' ? 'text-[#245B3A]' : 'text-[#9A5B00]'}>
              {t(`modelSource.${status.source}`, status.source)} · {status.triangles.toLocaleString()} tris
            </span>
          </div>
        ))}
      </div>
    </PanelCard>
  );
};
