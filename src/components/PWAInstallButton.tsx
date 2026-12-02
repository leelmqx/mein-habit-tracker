import React, { useState } from 'react';
import { Check, Download, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import type { TranslationStrings } from '../i18n/translations';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'panel';
  t: TranslationStrings;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'panel',
  t,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [showManualHint, setShowManualHint] = useState(false);

  if (variant === 'compact') {
    if (isInstalled) return null;
    if (!isInstallable && !isIOS) return null;

    return (
      <>
        <button
          type="button"
          onClick={isInstallable ? () => void install() : () => setShowIOSGuide(true)}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/[0.12] bg-[#1C2029] px-3.5 text-sm font-medium text-[#F4F6F8] transition-colors hover:bg-[#252A36] active:scale-[0.98] whitespace-nowrap shrink-0"
        >
          <Download className="h-4 w-4 text-[#C4F82A]" aria-hidden="true" />
          <span>{t.pwaInstallCompact}</span>
        </button>

        {showIOSGuide && <IOSInstallModal t={t} onClose={() => setShowIOSGuide(false)} />}
      </>
    );
  }

  // Full panel variant for Settings
  if (isInstalled) {
    return (
      <div className="flex items-center gap-3 text-sm text-[#D0D5DD]">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#C4F82A]/15 text-[#C4F82A]">
          <Check className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <p className="font-medium text-[#F4F6F8]">{t.pwaInstalledTitle}</p>
          <p className="text-xs text-[#98A2B3]">{t.pwaInstalledDesc}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {isInstallable ? (
        <button
          type="button"
          onClick={() => void install()}
          className="flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-xl bg-[#C4F82A] px-5 text-sm font-semibold text-[#0B0D10] transition-transform hover:brightness-105 active:scale-[0.98] whitespace-nowrap"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          <span>{t.pwaInstallBtn}</span>
        </button>
      ) : isIOS ? (
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-xl border border-white/[0.12] bg-[#1C2029] px-5 text-sm font-medium text-[#F4F6F8] transition-colors hover:bg-[#252A36] active:scale-[0.98] whitespace-nowrap"
        >
          <Share className="h-4 w-4 text-[#C4F82A]" aria-hidden="true" />
          <span>{t.pwaIosBtn}</span>
        </button>
      ) : (
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => setShowManualHint((v) => !v)}
            className="flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-xl border border-white/[0.12] bg-[#1C2029] px-5 text-sm font-medium text-[#F4F6F8] transition-colors hover:bg-[#252A36] active:scale-[0.98] whitespace-nowrap"
          >
            <Smartphone className="h-4 w-4 text-[#C4F82A]" aria-hidden="true" />
            <span>{t.pwaManualBtn}</span>
          </button>
          {showManualHint && (
            <p className="text-xs leading-relaxed text-[#98A2B3]">{t.pwaManualHint}</p>
          )}
        </div>
      )}

      {showIOSGuide && <IOSInstallModal t={t} onClose={() => setShowIOSGuide(false)} />}
    </div>
  );
};

const IOSInstallModal: React.FC<{ t: TranslationStrings; onClose: () => void }> = ({
  t,
  onClose,
}) => (
  <div
    className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 backdrop-blur-sm sm:items-center"
    role="dialog"
    aria-modal="true"
    aria-labelledby="ios-install-title"
    onClick={onClose}
  >
    <div
      className="w-full max-w-sm rounded-3xl border border-white/[0.1] bg-[#14171D] p-6"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between gap-4">
        <h3 id="ios-install-title" className="text-base font-semibold text-[#F4F6F8]">
          {t.pwaIosTitle}
        </h3>
        <button
          type="button"
          onClick={onClose}
          aria-label={t.close}
          className="flex h-11 w-11 items-center justify-center rounded-xl text-[#98A2B3] transition-colors hover:bg-white/[0.06] hover:text-[#F4F6F8]"
        >
          <X className="h-5 w-5" />
        </button>
      </div>
      <ol className="mt-4 space-y-2.5 text-sm leading-relaxed text-[#D0D5DD]">
        <li>{t.pwaIosStep1}</li>
        <li>{t.pwaIosStep2}</li>
        <li>{t.pwaIosStep3}</li>
      </ol>
      <button
        type="button"
        onClick={onClose}
        className="mt-6 flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[#C4F82A] text-sm font-semibold text-[#0B0D10] transition-transform active:scale-[0.98]"
      >
        {t.understood}
      </button>
    </div>
  </div>
);

export const OfflineIndicator: React.FC<{ t: TranslationStrings }> = ({ t }) => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-xl border border-[#FBBF24]/30 bg-[#14171D] px-4 py-2.5 text-xs font-medium text-[#FBBF24] shadow-lg md:bottom-5"
    >
      <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="whitespace-nowrap">{t.offlineBanner}</span>
    </div>
  );
};
