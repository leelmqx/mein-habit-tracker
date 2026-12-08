import React, { useState } from 'react';
import { AlertCircle, LogIn, LogOut, Pencil, Plus } from 'lucide-react';
import type { TranslationStrings } from '../i18n/translations';
import type { UserProfile } from '../types';

interface ProfileSelectorScreenProps {
  profiles: UserProfile[];
  profilesLoaded: boolean;
  userEmail: string | null;
  cloudError: string | null;
  isLocalMode?: boolean;
  t: TranslationStrings;
  onSelectProfile: (profileId: string) => void;
  onCreateProfile: () => void;
  onEditProfile: (profile: UserProfile) => void;
  onSignOut: () => void;
}

export const ProfileSelectorScreen: React.FC<ProfileSelectorScreenProps> = ({
  profiles,
  profilesLoaded,
  userEmail,
  cloudError,
  isLocalMode = false,
  t,
  onSelectProfile,
  onCreateProfile,
  onEditProfile,
  onSignOut,
}) => {
  const [isManaging, setIsManaging] = useState(false);

  return (
    <div className="flex min-h-dvh flex-col bg-[#0B0D10] text-[#F4F6F8]">
      {/* Minimal Top Bar */}
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-5 py-5 sm:px-8">
        <div className="flex items-center gap-2.5">
          <svg
            viewBox="0 0 28 28"
            className="h-7 w-7 shrink-0"
            fill="none"
            aria-hidden="true"
          >
            <rect width="28" height="28" rx="7" fill="#14171D" stroke="#282E3A" strokeWidth="1.2" />
            <rect x="6" y="16" width="4" height="6" rx="1.4" fill="#3B4354" />
            <rect x="12" y="11" width="4" height="11" rx="1.4" fill="#7CA322" />
            <rect x="18" y="6" width="4" height="16" rx="1.4" fill="#C4F82A" />
          </svg>
          <span className="text-lg font-bold tracking-tight text-[#F4F6F8]">Takt</span>
        </div>

        <div className="flex items-center gap-3 min-w-0">
          {userEmail && (
            <span className="hidden truncate text-xs text-[#98A2B3] sm:inline">
              {userEmail}
            </span>
          )}
          <button
            type="button"
            onClick={onSignOut}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/[0.1] bg-[#14171D] px-3.5 text-xs font-semibold text-[#D0D5DD] transition-colors whitespace-nowrap shrink-0 ${
              isLocalMode
                ? 'hover:border-[#C4F82A]/45 hover:text-[#C4F82A]'
                : 'hover:border-[#FB7185]/40 hover:text-[#FB7185]'
            }`}
          >
            {isLocalMode ? (
              <>
                <LogIn className="h-4 w-4 text-[#C4F82A]" aria-hidden="true" />
                <span>{t.localModeSignInBtn}</span>
              </>
            ) : (
              <>
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>{t.signOutBtn}</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main Centered Netflix-Style Selector */}
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center px-5 pb-16 pt-4">
        {cloudError === 'permission-denied' && (
          <div
            role="alert"
            className="mb-8 flex w-full max-w-xl items-start gap-2.5 rounded-2xl border border-[#FB7185]/40 bg-[#FB7185]/10 px-4 py-3 text-sm text-[#FDA4AF]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t.syncErrorPermission}</span>
          </div>
        )}

        <div className="text-center">
          <h1 className="text-3xl font-bold tracking-tight text-[#F4F6F8] sm:text-4xl [text-wrap:balance]">
            {t.profilePickerTitle}
          </h1>
          <p className="mx-auto mt-2.5 max-w-lg text-sm text-[#98A2B3] sm:text-base">
            {profiles.length === 0 && profilesLoaded
              ? t.profileEmptyHint
              : t.profilePickerSubtitle}
          </p>
        </div>

        {!profilesLoaded ? (
          <div className="mt-10 flex flex-wrap items-center justify-center gap-5 sm:gap-7">
            {[0, 1].map((idx) => (
              <div key={idx} className="flex w-32 flex-col items-center gap-3 sm:w-36">
                <div className="aspect-square w-full animate-pulse rounded-2xl border border-white/[0.06] bg-[#14171D]" />
                <div className="h-4 w-20 animate-pulse rounded bg-[#14171D]" />
              </div>
            ))}
          </div>
        ) : (
          <>
            <div className="mt-10 flex flex-wrap items-start justify-center gap-5 sm:gap-7">
              {profiles.map((profile) => (
                <button
                  key={profile.id}
                  type="button"
                  onClick={() => {
                    if (isManaging) {
                      onEditProfile(profile);
                    } else {
                      onSelectProfile(profile.id);
                    }
                  }}
                  className="group flex w-32 flex-col items-center gap-3 focus:outline-none sm:w-36"
                >
                  <div
                    className="relative flex aspect-square w-full items-center justify-center rounded-2xl border-2 transition-transform duration-150 group-hover:scale-[1.04] group-focus-visible:ring-2 group-focus-visible:ring-[#C4F82A] group-focus-visible:ring-offset-4 group-focus-visible:ring-offset-[#0B0D10] group-active:scale-[0.97]"
                    style={{
                      backgroundColor: `${profile.color}22`,
                      borderColor: profile.color,
                    }}
                  >
                    <span
                      className={`text-5xl transition-opacity duration-150 select-none ${
                        isManaging ? 'opacity-45' : 'opacity-100'
                      }`}
                      aria-hidden="true"
                    >
                      {profile.emoji}
                    </span>

                    {isManaging && (
                      <span className="absolute inset-0 flex items-center justify-center rounded-2xl bg-black/35">
                        <span className="flex h-11 w-11 items-center justify-center rounded-full border border-white/30 bg-[#0B0D10]/85 text-[#F4F6F8]">
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                        </span>
                      </span>
                    )}
                  </div>

                  <span className="w-full truncate text-center text-sm font-semibold text-[#D0D5DD] transition-colors group-hover:text-[#F4F6F8] sm:text-base">
                    {profile.name}
                  </span>
                </button>
              ))}

              {/* Create New Profile Tile */}
              <button
                type="button"
                onClick={onCreateProfile}
                className="group flex w-32 flex-col items-center gap-3 focus:outline-none sm:w-36"
              >
                <div className="flex aspect-square w-full items-center justify-center rounded-2xl border-2 border-dashed border-white/[0.18] bg-[#14171D]/70 text-[#98A2B3] transition-all duration-150 group-hover:scale-[1.04] group-hover:border-[#C4F82A]/70 group-hover:text-[#C4F82A] group-focus-visible:ring-2 group-focus-visible:ring-[#C4F82A] group-focus-visible:ring-offset-4 group-focus-visible:ring-offset-[#0B0D10] group-active:scale-[0.97]">
                  <Plus className="h-10 w-10 stroke-[2]" aria-hidden="true" />
                </div>
                <span className="w-full text-center text-sm font-semibold text-[#98A2B3] transition-colors group-hover:text-[#F4F6F8]">
                  {t.profileCreateBtn}
                </span>
              </button>
            </div>

            {/* Secondary Action: Manage Profiles or Prominent First-Time Create CTA */}
            <div className="mt-10">
              {profiles.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setIsManaging((v) => !v)}
                  className={`min-h-[48px] rounded-xl border px-6 text-sm font-semibold transition-colors active:scale-[0.98] ${
                    isManaging
                      ? 'border-[#C4F82A] bg-[#C4F82A] text-[#0B0D10]'
                      : 'border-white/[0.16] bg-[#14171D] text-[#D0D5DD] hover:border-white/[0.3] hover:text-[#F4F6F8]'
                  }`}
                >
                  {isManaging ? t.profileDoneManageBtn : t.profileManageBtn}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onCreateProfile}
                  className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl bg-[#C4F82A] px-6 text-sm font-semibold text-[#0B0D10] transition-transform hover:brightness-105 active:scale-[0.98]"
                >
                  <Plus className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
                  <span>{t.profileCreateBtn}</span>
                </button>
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
};
