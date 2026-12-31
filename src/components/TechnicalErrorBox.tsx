import React from 'react';
import { KeyRound, Terminal } from 'lucide-react';
import {
  extractTechnicalDetailFromError,
  openManualIntegrasiApiModal,
} from '../services/apiKeyService';
import { useAppTheme } from '../context/ThemeContext';

interface TechnicalErrorBoxProps {
  error?: unknown;
  technicalError?: string | null;
  message?: string | null;
  className?: string;
  showManualApiAction?: boolean;
}

/**
 * Kotak detail teknis ringkas & transparan untuk menampilkan kode status HTTP
 * dan pesan error asli dari server Gemini (contoh: `[Detail Teknis: Error 400 - API key not valid]`)
 * serta tombol cepat membuka modal "Manual Integrasi API".
 */
export const TechnicalErrorBox: React.FC<TechnicalErrorBoxProps> = ({
  error,
  technicalError,
  message,
  className = '',
  showManualApiAction = true,
}) => {
  const { isLight } = useAppTheme();

  const rawErrorFallback =
    error instanceof Error && error.message.trim()
      ? `[Detail Teknis: ${error.name || 'Error'} - ${error.message
          .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_API_KEY]')
          .trim()}]`
      : typeof error === 'string' && error.trim()
      ? `[Detail Teknis: ${error
          .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_API_KEY]')
          .trim()}]`
      : null;

  const resolvedTechnical =
    (technicalError && technicalError.trim()) ||
    extractTechnicalDetailFromError(error) ||
    extractTechnicalDetailFromError(message) ||
    rawErrorFallback ||
    null;

  const combinedText = `${resolvedTechnical || ''} ${message || ''} ${
    error instanceof Error ? error.message : typeof error === 'string' ? error : ''
  }`;

  const looksLikeKeyIssue =
    /401|403|400|API[_\s-]?KEY|MISSING_API_KEY|Manual Integrasi API|permission|unauthorized|unauthenticated|quota/i.test(
      combinedText
    );

  if (!resolvedTechnical && !looksLikeKeyIssue) {
    return null;
  }

  return (
    <div
      className={`mt-2 rounded-lg border px-2.5 py-2 text-[11px] font-mono leading-relaxed flex flex-col gap-1.5 ${
        isLight
          ? 'bg-rose-50/90 border-rose-300 text-rose-900'
          : 'bg-slate-950/90 border-rose-500/35 text-rose-200'
      } ${className}`}
    >
      {resolvedTechnical && (
        <div className="flex items-start gap-1.5 break-all">
          <Terminal
            className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
              isLight ? 'text-rose-700' : 'text-rose-400'
            }`}
          />
          <span>{resolvedTechnical}</span>
        </div>
      )}

      {showManualApiAction && looksLikeKeyIssue && (
        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={openManualIntegrasiApiModal}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-sans font-semibold border transition-colors cursor-pointer ${
              isLight
                ? 'bg-white border-rose-300 text-rose-800 hover:bg-rose-100'
                : 'bg-rose-950/70 border-rose-500/40 text-rose-200 hover:bg-rose-900/70'
            }`}
          >
            <KeyRound className="w-3 h-3" />
            <span>Buka Manual Integrasi API</span>
          </button>
        </div>
      )}
    </div>
  );
};
