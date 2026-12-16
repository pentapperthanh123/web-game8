import React from 'react';
import { useTranslation } from 'react-i18next';
import { Clapperboard } from 'lucide-react';
import { TECHNICIAN_WORK_CLIPS, type TechnicianClipName } from '@shared/constants/scene';
import { testTechnicianClip } from '../adminActions';
import { PanelCard } from '../controls/ToggleChip';

type ClipGroupId = 'nail' | 'wash' | 'spa';

interface ClipGroup {
  id: ClipGroupId;
  prefix: string;
}

/** Buttons are grouped by the clip-name prefix used in technician_rigged.glb. */
const CLIP_GROUPS: ClipGroup[] = [
  { id: 'nail', prefix: 'nail_' },
  { id: 'wash', prefix: 'wash_' },
  { id: 'spa', prefix: 'spa_' },
];
const WELCOME_CLIP: TechnicianClipName = 'idle_welcome';

const ClipButton: React.FC<{ clip: TechnicianClipName }> = ({ clip }) => {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      onClick={() => testTechnicianClip(clip)}
      title={clip}
      className="bar-btn bg-[#FFF8EE] hover:bg-[#FFE7B3] px-2 py-1 text-[11px] font-black text-[#3B2820] cursor-pointer"
    >
      {t(`clips.${clip}`, clip)}
    </button>
  );
};

/** Thử hoạt ảnh: one quick-test button per technician clip (plays in place for a few seconds). */
export const TechnicianClipCard: React.FC = () => {
  const { t } = useTranslation();
  return (
    <PanelCard
      icon={Clapperboard}
      title={t('admin.clipTest.title', 'Thử Hoạt Ảnh Kỹ Thuật Viên')}
      subtitle={t('admin.clipTest.subtitle', 'Bấm 1 nút: KTV diễn thử động tác tại chỗ trong vài giây')}
      actions={<ClipButton clip={WELCOME_CLIP} />}
    >
      {CLIP_GROUPS.map((group) => (
        <div key={group.id} className="space-y-1">
          <div className="text-[11px] font-black text-[#7A5F52]">{t(`admin.clipTest.${group.id}`, group.id)}</div>
          <div className="flex flex-wrap gap-1.5">
            {TECHNICIAN_WORK_CLIPS.filter((clip) => clip.startsWith(group.prefix)).map((clip) => (
              <ClipButton key={clip} clip={clip} />
            ))}
          </div>
        </div>
      ))}
    </PanelCard>
  );
};
