import React, { useEffect, useState } from 'react';
import { Check, Pipette, Trash2, X } from 'lucide-react';
import type { TranslationStrings } from '../i18n/translations';
import {
  PROFILE_COLOR_PRESETS,
  PROFILE_EMOJI_PRESETS,
} from '../services/firestoreSync';
import type { UserProfile } from '../types';
import { getContrastInk, normalizeHexColor } from '../utils/habits';

export interface ProfileFormValues {
  name: string;
  emoji: string;
  color: string;
}

interface ProfileFormModalProps {
  isOpen: boolean;
  editingProfile: UserProfile | null;
  existingProfiles: UserProfile[];
  t: TranslationStrings;
  onClose: () => void;
  onSave: (values: ProfileFormValues, existingId?: string) => void;
  onDelete?: (profileId: string) => void;
}

function pickInitialProfileColor(existing: UserProfile[]): string {
  const used = new Set(existing.map((p) => p.color.toUpperCase()));
  const next = PROFILE_COLOR_PRESETS.find((c) => !used.has(c.toUpperCase()));
  return next ?? PROFILE_COLOR_PRESETS[existing.length % PROFILE_COLOR_PRESETS.length];
}

function pickInitialProfileEmoji(existing: UserProfile[]): string {
  const used = new Set(existing.map((p) => p.emoji));
  const next = PROFILE_EMOJI_PRESETS.find((e) => !used.has(e));
  return next ?? PROFILE_EMOJI_PRESETS[existing.length % PROFILE_EMOJI_PRESETS.length];
}

export const ProfileFormModal: React.FC<ProfileFormModalProps> = ({
  isOpen,
  editingProfile,
  existingProfiles,
  t,
  onClose,
  onSave,
  onDelete,
}) => {
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('⚡');
  const [color, setColor] = useState('#C4F82A');
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (editingProfile) {
      setName(editingProfile.name);
      setEmoji(editingProfile.emoji);
      setColor(normalizeHexColor(editingProfile.color));
    } else {
      setName('');
      setEmoji(pickInitialProfileEmoji(existingProfiles));
      setColor(pickInitialProfileColor(existingProfiles));
    }
    setError(null);
    setConfirmDelete(false);
  }, [editingProfile, existingProfiles, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError(t.profileErrNameRequired);
      return;
    }
    onSave(
      {
        name: trimmed.slice(0, 32),
        emoji: emoji.trim().slice(0, 16) || '⚡',
        color: normalizeHexColor(color),
      },
      editingProfile?.id
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-white/[0.1] bg-[#14171D] shadow-2xl sm:rounded-3xl">
        {/* Mobile grab handle */}
        <div className="pt-3 sm:hidden">
          <div className="mx-auto h-1.5 w-10 rounded-full bg-white/[0.18]" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-5 py-4">
          <h2 id="profile-modal-title" className="text-lg font-bold tracking-tight text-[#F4F6F8]">
            {editingProfile ? t.profileModalEditTitle : t.profileModalCreateTitle}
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

        {/* Body */}
        <form id="profile-form" onSubmit={handleSubmit} className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {/* Live Avatar Preview */}
          <div className="flex items-center gap-4">
            <div
              className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl border-2 text-4xl transition-colors"
              style={{
                backgroundColor: `${color}22`,
                borderColor: color,
              }}
              aria-hidden="true"
            >
              <span>{emoji}</span>
            </div>
            <div className="min-w-0 flex-1">
              <label
                htmlFor="profile-name-input"
                className="block text-xs font-medium text-[#98A2B3]"
              >
                {t.profileNameLabel}
              </label>
              <input
                id="profile-name-input"
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError(null);
                }}
                maxLength={32}
                autoFocus
                placeholder={t.profileNamePlaceholder}
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-white/[0.14] bg-[#0B0D10] px-3.5 text-base font-semibold text-[#F4F6F8] placeholder:font-normal placeholder:text-[#667085] focus:border-[#C4F82A] focus:outline-none"
              />
            </div>
          </div>

          {error && (
            <p role="alert" className="text-sm text-[#FDA4AF]">
              {error}
            </p>
          )}

          {/* Emoji Picker */}
          <div>
            <p className="mb-2.5 text-xs font-medium text-[#98A2B3]">{t.profileEmojiLabel}</p>
            <div className="grid grid-cols-6 gap-2">
              {PROFILE_EMOJI_PRESETS.map((item) => {
                const selected = emoji === item;
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setEmoji(item)}
                    aria-pressed={selected}
                    aria-label={item}
                    style={
                      selected
                        ? {
                            borderColor: color,
                            backgroundColor: `${color}24`,
                          }
                        : undefined
                    }
                    className={`flex h-11 w-full items-center justify-center rounded-xl border text-xl transition-transform active:scale-95 ${
                      selected
                        ? 'scale-[1.03]'
                        : 'border-white/[0.08] bg-[#0B0D10] hover:border-white/[0.2]'
                    }`}
                  >
                    <span>{item}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Color Picker */}
          <div>
            <p className="mb-2.5 text-xs font-medium text-[#98A2B3]">{t.profileColorLabel}</p>
            <div className="flex flex-wrap items-center gap-2.5">
              {PROFILE_COLOR_PRESETS.map((hex) => {
                const active = color.toUpperCase() === hex.toUpperCase();
                return (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setColor(hex)}
                    aria-pressed={active}
                    aria-label={hex}
                    style={{ backgroundColor: hex }}
                    className={`flex h-10 w-10 items-center justify-center rounded-xl transition-transform active:scale-95 ${
                      active ? 'ring-2 ring-white ring-offset-2 ring-offset-[#14171D]' : ''
                    }`}
                  >
                    {active && (
                      <Check
                        className="h-4 w-4 stroke-[3]"
                        style={{ color: getContrastInk(hex) }}
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}

              <label
                title={t.customColor}
                className="relative flex h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-white/[0.16] bg-[#0B0D10] px-3 text-xs font-medium text-[#D0D5DD] hover:border-white/30"
              >
                <Pipette className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.customColor}</span>
                <input
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value.toUpperCase())}
                  aria-label={t.customColor}
                  className="sr-only"
                />
              </label>
            </div>
          </div>

          {/* Delete Profile (only when editing) with explicit confirmation */}
          {editingProfile && onDelete && (
            <div className="border-t border-white/[0.08] pt-4">
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-[#FB7185]/35 bg-transparent px-4 text-sm font-medium text-[#FB7185] transition-colors hover:bg-[#FB7185]/10"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  <span>{t.profileDeleteBtn}</span>
                </button>
              ) : (
                <div className="space-y-3 rounded-2xl border border-[#FB7185]/45 bg-[#FB7185]/10 p-4">
                  <p className="text-sm font-semibold text-[#F4F6F8]">
                    {t.profileDeleteConfirmTitle(editingProfile.name)}
                  </p>
                  <p className="text-xs leading-relaxed text-[#FDA4AF]">
                    {t.profileDeleteConfirmDesc}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="min-h-[44px] rounded-xl border border-white/[0.14] bg-[#14171D] text-sm font-medium text-[#F4F6F8]"
                    >
                      {t.cancel}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onDelete(editingProfile.id);
                        onClose();
                      }}
                      className="min-h-[44px] rounded-xl bg-[#FB7185] text-sm font-semibold text-[#0B0D10]"
                    >
                      {t.deleteForever}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </form>

        {/* Footer CTA */}
        <div className="flex items-center gap-2.5 border-t border-white/[0.08] px-5 py-4 pb-safe">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] flex-1 rounded-xl border border-white/[0.12] bg-[#1C2029] text-sm font-semibold text-[#D0D5DD] transition-colors hover:text-[#F4F6F8]"
          >
            {t.cancel}
          </button>
          <button
            type="submit"
            form="profile-form"
            className="min-h-[48px] flex-1 rounded-xl bg-[#C4F82A] text-sm font-semibold text-[#0B0D10] transition-transform hover:brightness-105 active:scale-[0.98]"
          >
            {editingProfile ? t.save : t.create}
          </button>
        </div>
      </div>
    </div>
  );
};
