import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bell,
  BellOff,
  BellRing,
  Check,
  ChevronDown,
  Cloud,
  Download,
  Globe,
  LogIn,
  LogOut,
  Pipette,
  Plus,
  RotateCcw,
  Smartphone,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import type { NotificationStatus } from '../hooks/useHabitReminders';
import {
  getSortedLanguageOptions,
  type LanguageCode,
  type TranslationStrings,
} from '../i18n/translations';
import type {
  AppSettings,
  BackupPayload,
  Habit,
  HabitCategory,
  HabitLogs,
  UserProfile,
} from '../types';
import { playTimerCompleteChime, primeAudioContext, triggerHaptic } from '../utils/audio';
import {
  COLOR_PRESETS,
  DEFAULT_CATEGORIES,
  getContrastInk,
  pickNextUnusedColor,
} from '../utils/habits';
import {
  createBackupPayload,
  downloadBackupJson,
  parseAndValidateBackup,
} from '../utils/storage';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  habits: Habit[];
  logs: HabitLogs;
  settings: AppSettings;
  categories: HabitCategory[];
  activeProfile: UserProfile;
  userEmail: string | null;
  isLocalMode: boolean;
  notificationStatus: NotificationStatus;
  t: TranslationStrings;
  onUpdateSettings: (next: AppSettings) => void;
  onAddCategory: (name: string, color: string) => HabitCategory;
  onUpdateCategory: (categoryId: string, patch: { name?: string; color?: string }) => void;
  onDeleteCategory: (categoryId: string) => void;
  onResetCategories: () => void;
  onImportBackup: (payload: BackupPayload) => void;
  onResetAllData: () => void;
  onRestoreStarterHabits: () => void;
  onOpenProfileSwitcher: () => void;
  onRequestNotificationPermission: () => Promise<NotificationStatus>;
  onTestAlarm: () => void;
  onSignOut: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  habits,
  logs,
  settings,
  categories,
  activeProfile,
  userEmail,
  isLocalMode,
  notificationStatus,
  t,
  onUpdateSettings,
  onAddCategory,
  onUpdateCategory,
  onDeleteCategory,
  onResetCategories,
  onImportBackup,
  onResetAllData,
  onRestoreStarterHabits,
  onOpenProfileSwitcher,
  onRequestNotificationPermission,
  onTestAlarm,
  onSignOut,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [backupFeedback, setBackupFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [confirmWipe, setConfirmWipe] = useState(false);

  // New category creator state
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryColor, setNewCategoryColor] = useState(() =>
    pickNextUnusedColor(categories)
  );
  const [categoryError, setCategoryError] = useState<string | null>(null);

  const sortedLanguages = useMemo(
    () => getSortedLanguageOptions(settings.language),
    [settings.language]
  );

  const loggedDaysCount = Object.keys(logs).filter((dk) => {
    const day = logs[dk];
    return day && Object.values(day).some((arr) => arr.some(Boolean));
  }).length;

  const handleExport = () => {
    const payload = createBackupPayload(habits, logs, settings, categories);
    downloadBackupJson(payload);
    setBackupFeedback({
      type: 'success',
      message: t.backupExportedMsg(habits.length, categories.length),
    });
  };

  const handleCreateCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCategoryName.trim();
    if (!trimmed) {
      setCategoryError(t.errCategoryNameRequired);
      return;
    }
    const created = onAddCategory(trimmed, newCategoryColor);
    setNewCategoryName('');
    setNewCategoryColor(pickNextUnusedColor([...categories, created]));
    setCategoryError(null);
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const result = parseAndValidateBackup(text);
      if (!result.ok) {
        setBackupFeedback({ type: 'error', message: result.error });
        return;
      }

      onImportBackup(result.data);
      setBackupFeedback({
        type: 'success',
        message: t.backupImportedMsg(result.data.habits.length),
      });
    } catch {
      setBackupFeedback({
        type: 'error',
        message: t.backupReadError,
      });
    }
  };

  const handleTestSound = () => {
    primeAudioContext();
    playTimerCompleteChime();
    triggerHaptic([80, 40, 120], settings.hapticsEnabled);
  };

  const isDefaultCategories =
    categories.length === DEFAULT_CATEGORIES.length &&
    categories.every(
      (cat, idx) =>
        cat.id === DEFAULT_CATEGORIES[idx].id &&
        cat.name === DEFAULT_CATEGORIES[idx].name &&
        cat.color.toUpperCase() === DEFAULT_CATEGORIES[idx].color.toUpperCase()
    );

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#F4F6F8] [text-wrap:balance]">
          {t.settingsTitle}
        </h1>
        <p className="mt-1 text-sm text-[#98A2B3]">{t.settingsSubtitle}</p>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Account, Active Profile & Cloud Sync Card */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#14171D] p-5 sm:p-6 lg:col-span-2">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3 min-w-0">
              <span
                className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 text-xl select-none"
                style={{
                  backgroundColor: `${activeProfile.color}22`,
                  borderColor: activeProfile.color,
                }}
                aria-hidden="true"
              >
                {activeProfile.emoji}
              </span>
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-[#F4F6F8]">
                  {isLocalMode ? t.localModeCardTitle : t.accountCardTitle}
                </h2>
                <p className="mt-0.5 text-sm text-[#98A2B3]">
                  {isLocalMode ? t.localModeCardDesc : t.accountCardDesc}
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#D0D5DD]">
                  <span>
                    {t.activeProfileLabel}:{' '}
                    <span className="font-semibold text-[#F4F6F8]">{activeProfile.name}</span>
                  </span>
                  {!isLocalMode && userEmail && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="truncate text-[#98A2B3]">{userEmail}</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onOpenProfileSwitcher}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-white/[0.14] bg-[#1C2029] px-4 text-sm font-semibold text-[#F4F6F8] transition-colors hover:border-[#C4F82A]/45 hover:text-[#C4F82A] active:scale-[0.98] whitespace-nowrap"
              >
                {isLocalMode ? (
                  <Smartphone className="h-4 w-4 text-[#C4F82A]" aria-hidden="true" />
                ) : (
                  <Cloud className="h-4 w-4 text-[#C4F82A]" aria-hidden="true" />
                )}
                <span>{t.switchProfileBtn}</span>
              </button>

              <button
                type="button"
                onClick={onSignOut}
                className={`inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border px-4 text-sm font-semibold transition-colors active:scale-[0.98] whitespace-nowrap ${
                  isLocalMode
                    ? 'border-[#C4F82A] bg-[#C4F82A] text-[#0B0D10] hover:brightness-105'
                    : 'border-white/[0.14] bg-[#1C2029] text-[#F4F6F8] hover:border-[#FB7185]/40 hover:text-[#FB7185]'
                }`}
              >
                {isLocalMode ? (
                  <>
                    <LogIn className="h-4 w-4" aria-hidden="true" />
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
          </div>
        </div>

        {/* Alphabetically Sorted 20-Language Selector Card */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#14171D] p-5 sm:p-6 lg:col-span-2">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#C4F82A]/12 text-[#C4F82A]">
                <Globe className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-[#F4F6F8]">{t.languageTitle}</h2>
                <p className="mt-0.5 text-sm text-[#98A2B3]">{t.languageDesc}</p>
              </div>
            </div>

            <div className="relative w-full sm:w-80 shrink-0">
              <label htmlFor="language-select" className="sr-only">
                {t.languageSelectLabel}
              </label>
              <select
                id="language-select"
                value={settings.language}
                onChange={(e) => {
                  const nextLang = e.target.value as LanguageCode;
                  triggerHaptic(10, settings.hapticsEnabled);
                  onUpdateSettings({ ...settings, language: nextLang });
                }}
                aria-label={t.languageSelectLabel}
                className="min-h-[48px] w-full appearance-none rounded-xl border border-white/[0.14] bg-[#0B0D10] py-2.5 ps-4 pe-11 text-sm font-medium text-[#F4F6F8] transition-colors hover:border-white/[0.24] focus:border-[#C4F82A] focus:outline-none"
              >
                {sortedLanguages.map((lang) => (
                  <option
                    key={lang.code}
                    value={lang.code}
                    className="bg-[#14171D] text-[#F4F6F8]"
                  >
                    {lang.displayLabel}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute end-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#98A2B3]"
                aria-hidden="true"
              />
            </div>
          </div>
        </div>

        {/* Categories & Colors Management Card */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#14171D] p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#F4F6F8]">{t.categoriesTitle}</h2>
              <p className="mt-1 text-sm text-[#98A2B3]">{t.categoriesDesc}</p>
            </div>
            {!isDefaultCategories && (
              <button
                type="button"
                onClick={onResetCategories}
                className="min-h-[44px] shrink-0 rounded-xl px-2.5 text-xs font-medium text-[#98A2B3] transition-colors hover:bg-white/[0.06] hover:text-[#F4F6F8] whitespace-nowrap"
              >
                {t.defaultLabel}
              </button>
            )}
          </div>

          {/* Existing Categories List */}
          <div className="mt-4 space-y-2.5">
            {categories.map((cat) => (
              <div key={cat.id} className="flex items-center gap-2.5">
                <label
                  title={cat.name}
                  className="relative flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-white/[0.12] bg-[#0B0D10] transition-colors hover:border-white/30"
                >
                  <span
                    className="h-5 w-5 rounded-md"
                    style={{ backgroundColor: cat.color }}
                    aria-hidden="true"
                  />
                  <input
                    type="color"
                    value={cat.color}
                    onChange={(e) =>
                      onUpdateCategory(cat.id, { color: e.target.value.toUpperCase() })
                    }
                    aria-label={cat.name}
                    className="sr-only"
                  />
                </label>

                <input
                  type="text"
                  value={cat.name}
                  onChange={(e) => onUpdateCategory(cat.id, { name: e.target.value })}
                  onBlur={(e) => {
                    if (!e.target.value.trim()) {
                      const fallback =
                        DEFAULT_CATEGORIES.find((d) => d.id === cat.id)?.name ?? 'Kategorie';
                      onUpdateCategory(cat.id, { name: fallback });
                    }
                  }}
                  maxLength={32}
                  aria-label={cat.name}
                  className="min-h-[48px] w-full rounded-xl border border-white/[0.12] bg-[#0B0D10] px-3.5 text-sm font-medium text-[#F4F6F8] placeholder:text-[#667085] focus:border-[#C4F82A] focus:outline-none"
                />

                {categories.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onDeleteCategory(cat.id)}
                    aria-label={cat.name}
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-[#0B0D10] text-[#98A2B3] transition-colors hover:border-[#FB7185]/40 hover:text-[#FB7185] active:scale-[0.96]"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}
          </div>

          {/* Add New Category Form */}
          <form
            onSubmit={handleCreateCategory}
            className="mt-5 space-y-3 border-t border-white/[0.08] pt-5"
          >
            <p className="text-sm font-medium text-[#F4F6F8]">{t.addNewCategoryTitle}</p>

            {categoryError && (
              <p role="alert" className="text-xs text-[#FDA4AF]">
                {categoryError}
              </p>
            )}

            <input
              type="text"
              value={newCategoryName}
              onChange={(e) => {
                setNewCategoryName(e.target.value);
                if (categoryError) setCategoryError(null);
              }}
              maxLength={32}
              placeholder={t.categoryNamePlaceholder}
              className="min-h-[48px] w-full rounded-xl border border-white/[0.12] bg-[#0B0D10] px-3.5 text-sm text-[#F4F6F8] placeholder:text-[#667085] focus:border-[#C4F82A] focus:outline-none"
            />

            <div className="flex flex-wrap items-center gap-2">
              {COLOR_PRESETS.map((preset) => {
                const active = newCategoryColor.toUpperCase() === preset.hex.toUpperCase();
                return (
                  <button
                    key={preset.hex}
                    type="button"
                    onClick={() => setNewCategoryColor(preset.hex)}
                    aria-label={preset.label}
                    aria-pressed={active}
                    style={{ backgroundColor: preset.hex }}
                    className={`flex h-9 w-9 items-center justify-center rounded-lg transition-transform active:scale-95 ${
                      active ? 'ring-2 ring-white ring-offset-2 ring-offset-[#14171D]' : ''
                    }`}
                  >
                    {active && (
                      <Check
                        className="h-4 w-4 stroke-[3]"
                        style={{ color: getContrastInk(preset.hex) }}
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}

              <label
                title={t.customColor}
                className="relative flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-white/[0.16] bg-[#0B0D10] px-2.5 text-xs font-medium text-[#D0D5DD] hover:border-white/30"
              >
                <Pipette className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.customColor}</span>
                <input
                  type="color"
                  value={newCategoryColor}
                  onChange={(e) => setNewCategoryColor(e.target.value.toUpperCase())}
                  aria-label={t.customColor}
                  className="sr-only"
                />
              </label>
            </div>

            <button
              type="submit"
              style={{
                backgroundColor: newCategoryColor,
                color: getContrastInk(newCategoryColor),
              }}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-transform hover:brightness-105 active:scale-[0.98]"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
              <span>{t.addCategoryBtn}</span>
            </button>
          </form>
        </div>

        {/* Backup Card */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#14171D] p-5 sm:p-6">
          <h2 className="text-base font-semibold text-[#F4F6F8]">{t.backupTitle}</h2>
          <p className="mt-1 text-sm text-[#98A2B3]">{t.backupDesc}</p>

          <p className="mt-3 text-xs text-[#D0D5DD] tabular-nums">
            {t.backupSummary(habits.length, categories.length, loggedDaysCount)}
          </p>

          <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={handleExport}
              className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#C4F82A] px-4 text-sm font-semibold text-[#0B0D10] transition-transform hover:brightness-105 active:scale-[0.98] whitespace-nowrap"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>{t.exportBtn}</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-white/[0.14] bg-[#1C2029] px-4 text-sm font-semibold text-[#F4F6F8] transition-colors hover:bg-[#262B37] active:scale-[0.98] whitespace-nowrap"
            >
              <Upload className="h-4 w-4 text-[#C4F82A]" aria-hidden="true" />
              <span>{t.importBtn}</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={(e) => void handleFileSelected(e)}
              className="sr-only"
              aria-label={t.importBtn}
            />
          </div>

          {backupFeedback && (
            <div
              role="status"
              className={`mt-4 flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm ${
                backupFeedback.type === 'success'
                  ? 'border-[#C4F82A]/35 bg-[#C4F82A]/10 text-[#E5FF94]'
                  : 'border-[#FB7185]/40 bg-[#FB7185]/10 text-[#FDA4AF]'
              }`}
            >
              {backupFeedback.type === 'success' ? (
                <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>{backupFeedback.message}</span>
            </div>
          )}
        </div>

        {/* PWA Installation Card */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#14171D] p-5 sm:p-6">
          <h2 className="text-base font-semibold text-[#F4F6F8]">{t.pwaTitle}</h2>
          <p className="mt-1 text-sm text-[#98A2B3]">{t.pwaDesc}</p>
          <div className="mt-5">
            <PWAInstallButton variant="panel" t={t} />
          </div>
        </div>

        {/* Timer Audio & Haptics Card */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#14171D] p-5 sm:p-6">
          <h2 className="text-base font-semibold text-[#F4F6F8]">{t.audioHapticsTitle}</h2>
          <div className="mt-4 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-[#F4F6F8]">{t.soundOnFinish}</p>
                <p className="text-xs text-[#98A2B3]">{t.soundOnFinishDesc}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.soundEnabled}
                onClick={() =>
                  onUpdateSettings({ ...settings, soundEnabled: !settings.soundEnabled })
                }
                className={`relative flex h-8 w-14 shrink-0 items-center rounded-full p-1 transition-colors ${
                  settings.soundEnabled ? 'bg-[#C4F82A]' : 'bg-[#262B37]'
                }`}
              >
                <span
                  className={`h-6 w-6 rounded-full transition-transform duration-150 ${
                    settings.soundEnabled
                      ? 'translate-x-6 bg-[#0B0D10]'
                      : 'translate-x-0 bg-[#98A2B3]'
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center justify-between gap-4 border-t border-white/[0.07] pt-4">
              <div>
                <p className="text-sm font-medium text-[#F4F6F8]">{t.vibrationLabel}</p>
                <p className="text-xs text-[#98A2B3]">{t.vibrationDesc}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.hapticsEnabled}
                onClick={() =>
                  onUpdateSettings({ ...settings, hapticsEnabled: !settings.hapticsEnabled })
                }
                className={`relative flex h-8 w-14 shrink-0 items-center rounded-full p-1 transition-colors ${
                  settings.hapticsEnabled ? 'bg-[#C4F82A]' : 'bg-[#262B37]'
                }`}
              >
                <span
                  className={`h-6 w-6 rounded-full transition-transform duration-150 ${
                    settings.hapticsEnabled
                      ? 'translate-x-6 bg-[#0B0D10]'
                      : 'translate-x-0 bg-[#98A2B3]'
                  }`}
                />
              </button>
            </div>

            <div className="border-t border-white/[0.07] pt-4">
              <button
                type="button"
                onClick={handleTestSound}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/[0.12] bg-[#1C2029] px-4 text-sm font-medium text-[#F4F6F8] transition-colors hover:bg-[#262B37] active:scale-[0.98]"
              >
                <Volume2 className="h-4 w-4 text-[#C4F82A]" aria-hidden="true" />
                <span>{t.testSoundBtn}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Browser Notifications & Habit Alarms Card */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#14171D] p-5 sm:p-6 lg:col-span-2">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3 min-w-0">
              <span
                className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                  notificationStatus === 'granted'
                    ? 'bg-[#C4F82A]/12 text-[#C4F82A]'
                    : notificationStatus === 'denied'
                      ? 'bg-[#FB7185]/12 text-[#FB7185]'
                      : 'bg-white/[0.07] text-[#D0D5DD]'
                }`}
              >
                {notificationStatus === 'granted' ? (
                  <BellRing className="h-5 w-5" aria-hidden="true" />
                ) : notificationStatus === 'denied' || notificationStatus === 'unsupported' ? (
                  <BellOff className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <Bell className="h-5 w-5" aria-hidden="true" />
                )}
              </span>

              <div className="min-w-0">
                <h2 className="text-base font-semibold text-[#F4F6F8]">{t.notifCardTitle}</h2>
                <p className="mt-0.5 text-sm text-[#98A2B3]">{t.notifCardDesc}</p>
                <p className="mt-2 text-xs text-[#D0D5DD]">
                  <span className="text-[#98A2B3]">{t.notifStatusLabel}:</span>{' '}
                  <span
                    className={`font-semibold ${
                      notificationStatus === 'granted'
                        ? 'text-[#C4F82A]'
                        : notificationStatus === 'denied'
                          ? 'text-[#FB7185]'
                          : 'text-[#F4F6F8]'
                    }`}
                  >
                    {notificationStatus === 'granted'
                      ? t.notifStatusGranted
                      : notificationStatus === 'denied'
                        ? t.notifStatusDenied
                        : notificationStatus === 'unsupported'
                          ? t.notifStatusUnsupported
                          : t.notifStatusDefault}
                  </span>
                </p>
                {notificationStatus === 'denied' && (
                  <p className="mt-1.5 text-xs text-[#FDA4AF]">{t.notifDeniedHint}</p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {notificationStatus === 'default' && (
                <button
                  type="button"
                  onClick={() => void onRequestNotificationPermission()}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#C4F82A] px-4 text-sm font-semibold text-[#0B0D10] transition-transform hover:brightness-105 active:scale-[0.98] whitespace-nowrap"
                >
                  <Bell className="h-4 w-4" aria-hidden="true" />
                  <span>{t.notifRequestBtn}</span>
                </button>
              )}

              <button
                type="button"
                onClick={onTestAlarm}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-white/[0.14] bg-[#1C2029] px-4 text-sm font-semibold text-[#F4F6F8] transition-colors hover:bg-[#262B37] active:scale-[0.98] whitespace-nowrap"
              >
                <BellRing className="h-4 w-4 text-[#C4F82A]" aria-hidden="true" />
                <span>{t.notifTestAlarmBtn}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Reset / Danger Zone Card */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#14171D] p-5 sm:p-6 lg:col-span-2">
          <h2 className="text-base font-semibold text-[#F4F6F8]">{t.manageDataTitle}</h2>
          <p className="mt-1 text-sm text-[#98A2B3]">{t.manageDataDesc}</p>

          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {habits.length === 0 && (
              <button
                type="button"
                onClick={onRestoreStarterHabits}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-white/[0.12] bg-[#1C2029] px-4 text-sm font-medium text-[#F4F6F8] transition-colors hover:bg-[#262B37]"
              >
                <RotateCcw className="h-4 w-4 text-[#C4F82A]" aria-hidden="true" />
                <span>{t.loadStarterHabits}</span>
              </button>
            )}

            {!confirmWipe ? (
              <button
                type="button"
                onClick={() => setConfirmWipe(true)}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[#FB7185]/35 bg-transparent px-4 text-sm font-medium text-[#FB7185] transition-colors hover:bg-[#FB7185]/10"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>{t.deleteAllData}</span>
              </button>
            ) : (
              <div className="space-y-3 rounded-xl border border-[#FB7185]/40 bg-[#FB7185]/10 p-4 sm:col-span-2">
                <p className="text-sm text-[#F4F6F8]">{t.deleteAllConfirm}</p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmWipe(false)}
                    className="min-h-[44px] rounded-xl border border-white/[0.12] bg-[#14171D] text-sm font-medium text-[#F4F6F8]"
                  >
                    {t.cancel}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onResetAllData();
                      setConfirmWipe(false);
                      setBackupFeedback({
                        type: 'success',
                        message: t.allDataDeletedMsg,
                      });
                    }}
                    className="min-h-[44px] rounded-xl bg-[#FB7185] text-sm font-semibold text-[#0B0D10]"
                  >
                    {t.deleteAllAction}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
