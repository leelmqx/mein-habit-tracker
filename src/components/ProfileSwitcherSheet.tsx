import React, { useEffect, useState } from 'react';
import { Check, LayoutGrid, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { TranslationStrings } from '../i18n/translations';
import type { UserProfile } from '../types';

interface ProfileSwitcherSheetProps {
  isOpen: boolean;
  profiles: UserProfile[];
  activeProfileId: string;
  t: TranslationStrings;
  onClose: () => void;
  onSelectProfile: (profileId: string) => void;
  onCreateProfile: () => void;
  onEditProfile: (profile: UserProfile) => void;
  onDeleteProfile: (profileId: string) => void;
  onShowAllProfiles: () => void;
}

export const ProfileSwitcherSheet: React.FC<ProfileSwitcherSheetProps> = ({
  isOpen,
  profiles,
  activeProfileId,
  t,
  onClose,
  onSelectProfile,
  onCreateProfile,
  onEditProfile,
  onDeleteProfile,
  onShowAllProfiles,
}) => {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setConfirmDeleteId(null);
      return;
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const confirmTarget = confirmDeleteId
    ? profiles.find((p) => p.id === confirmDeleteId) ?? null
    : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-start sm:justify-end sm:p-5 sm:pt-16"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-switcher-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-white/[0.1] bg-[#14171D] shadow-2xl sm:w-[390px] sm:rounded-2xl">
        {/* Mobile grab handle */}
        <div className="pt-3 sm:hidden">
          <div className="mx-auto h-1.5 w-10 rounded-full bg-white/[0.18]" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-5 py-4">
          <h2 id="profile-switcher-title" className="text-base font-bold tracking-tight text-[#F4F6F8]">
            {t.profileSwitcherTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-[#98A2B3] transition-colors hover:bg-white/[0.06] hover:text-[#F4F6F8]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Inline Delete Confirmation Prompt */}
        {confirmTarget && (
          <div className="border-b border-[#FB7185]/30 bg-[#FB7185]/10 px-5 py-4">
            <p className="text-sm font-semibold text-[#F4F6F8]">
              {t.profileDeleteConfirmTitle(confirmTarget.name)}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[#FDA4AF]">
              {t.profileDeleteConfirmDesc}
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="min-h-[44px] rounded-xl border border-white/[0.14] bg-[#14171D] text-sm font-medium text-[#F4F6F8]"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  const idToDelete = confirmTarget.id;
                  setConfirmDeleteId(null);
                  onDeleteProfile(idToDelete);
                  if (idToDelete === activeProfileId) {
                    onClose();
                  }
                }}
                className="min-h-[44px] rounded-xl bg-[#FB7185] text-sm font-semibold text-[#0B0D10]"
              >
                {t.deleteForever}
              </button>
            </div>
          </div>
        )}

        {/* Profiles List */}
        <div className="flex-1 divide-y divide-white/[0.06] overflow-y-auto px-3 py-2">
          {profiles.map((profile) => {
            const isActive = profile.id === activeProfileId;
            return (
              <div
                key={profile.id}
                className="flex min-h-[64px] items-center justify-between gap-2 py-1.5"
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectProfile(profile.id);
                    onClose();
                  }}
                  className="flex min-h-[52px] min-w-0 flex-1 items-center gap-3 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-white/[0.05] active:scale-[0.99]"
                >
                  <span
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 text-xl select-none"
                    style={{
                      backgroundColor: `${profile.color}22`,
                      borderColor: profile.color,
                    }}
                    aria-hidden="true"
                  >
                    {profile.emoji}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-[#F4F6F8]">
                      {profile.name}
                    </p>
                    {isActive && (
                      <p className="mt-0.5 flex items-center gap-1 text-xs font-medium text-[#C4F82A]">
                        <Check className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
                        <span>{t.profileActiveLabel}</span>
                      </p>
                    )}
                  </div>
                </button>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onEditProfile(profile);
                    }}
                    aria-label={`${profile.name} — ${t.profileRenameEditAria}`}
                    className="flex h-11 w-11 items-center justify-center rounded-xl text-[#98A2B3] transition-colors hover:bg-white/[0.06] hover:text-[#F4F6F8]"
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(profile.id)}
                    aria-label={`${profile.name} — ${t.profileDeleteBtn}`}
                    className="flex h-11 w-11 items-center justify-center rounded-xl text-[#98A2B3] transition-colors hover:bg-[#FB7185]/12 hover:text-[#FB7185]"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer Actions */}
        <div className="space-y-2 border-t border-white/[0.08] px-4 py-4 pb-safe">
          <button
            type="button"
            onClick={() => {
              onClose();
              onCreateProfile();
            }}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#C4F82A] px-4 text-sm font-semibold text-[#0B0D10] transition-transform hover:brightness-105 active:scale-[0.98]"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
            <span>{t.profileCreateBtn}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onShowAllProfiles();
            }}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-white/[0.1] bg-[#1C2029] px-4 text-sm font-medium text-[#D0D5DD] transition-colors hover:text-[#F4F6F8]"
          >
            <LayoutGrid className="h-4 w-4 text-[#98A2B3]" aria-hidden="true" />
            <span>{t.profileAllProfilesBtn}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
