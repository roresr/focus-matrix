import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Cloud,
  CloudOff,
  Copy,
  Download,
  KeyRound,
  Link2,
  RefreshCw,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { fetchPersonalSyncToken, fetchServerSetupRefreshToken } from '../services/googleDrive';

interface BackupModalProps {
  open: boolean;
  onClose: () => void;
}

export function BackupModal({ open, onClose }: BackupModalProps) {
  const {
    data,
    exportData,
    importData,
    clearSampleData,
    resetDemoData,
    googleClientId,
    setGoogleClientId,
    syncKey,
    userToken,
    authMode,
    connectWithSyncKey,
    driveStatus,
    driveLastSyncedAt,
    driveError,
    connectGoogleDrive,
    connectGoogleDriveRedirect,
    connectGooglePermanent,
    disconnectGoogleDrive,
    syncNowToDrive,
    restoreFromDriveNow,
    showToast,
  } = useApp();

  const [error, setError] = useState<string | null>(null);
  const [clientIdInput, setClientIdInput] = useState(googleClientId);
  const [showGuide, setShowGuide] = useState(false);
  const [showMuseSetup, setShowMuseSetup] = useState(false);
  const [syncKeyInput, setSyncKeyInput] = useState(syncKey);
  const [setupRefreshToken, setSetupRefreshToken] = useState<string | null>(null);
  const [setupTokenLoading, setSetupTokenLoading] = useState(false);
  const [setupTokenError, setSetupTokenError] = useState<string | null>(null);
  const [personalUrl, setPersonalUrl] = useState<string | null>(null);
  const [personalUrlLoading, setPersonalUrlLoading] = useState(false);
  const [personalUrlError, setPersonalUrlError] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<'rt' | 'key' | 'url' | 'personal' | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setClientIdInput(googleClientId);
    setSyncKeyInput(syncKey);
    setSetupTokenError(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, googleClientId, syncKey]);

  if (!open) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      importData(text);
      setError(null);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '파일을 읽는 중 오류가 발생했습니다.');
    } finally {
      e.target.value = '';
    }
  };

  const handleConnectDrive = async () => {
    setGoogleClientId(clientIdInput);
    await connectGoogleDrive();
  };

  const handleConnectDriveRedirect = () => {
    setGoogleClientId(clientIdInput);
    connectGoogleDriveRedirect();
  };

  const handleGenerateSyncKey = () => {
    const bytes = new Uint8Array(18);
    crypto.getRandomValues(bytes);
    const generated = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    setSyncKeyInput(generated);
  };

  const handleCopyText = async (
    text: string,
    field: 'rt' | 'key' | 'url' | 'personal',
    label: string,
  ) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      showToast(`${label} 복사했어요.`);
      window.setTimeout(() => {
        setCopiedField((prev) => (prev === field ? null : prev));
      }, 1800);
    } catch {
      showToast('클립보드 복사에 실패했습니다. 직접 선택해 복사해 주세요.');
    }
  };

  const handleFetchSetupToken = async () => {
    setSetupTokenLoading(true);
    setSetupTokenError(null);
    const res = await fetchServerSetupRefreshToken(syncKey);
    setSetupTokenLoading(false);
    if (res.ok && res.refreshToken) {
      setSetupRefreshToken(res.refreshToken);
    } else {
      setSetupTokenError(res.error || '서버 토큰을 불러오지 못했습니다.');
    }
  };

  const handleFetchPersonalLink = async () => {
    setPersonalUrlLoading(true);
    setPersonalUrlError(null);
    const res = await fetchPersonalSyncToken(userToken);
    setPersonalUrlLoading(false);
    if (res.ok && res.userToken) {
      setPersonalUrl(`${window.location.origin}/?ut=${encodeURIComponent(res.userToken)}`);
    } else {
      setPersonalUrlError(res.error || '개인 자동 연동 URL을 발급하지 못했습니다.');
    }
  };

  const museUrl = syncKeyInput.trim()
    ? `${window.location.origin}/?key=${encodeURIComponent(syncKeyInput.trim())}`
    : '';

  const statusBadge = () => {
    switch (driveStatus) {
      case 'synced':
        return (
          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
            {authMode === 'sync_key' ? '전용 키 자동 연동' : '자동 백업 켜짐'}{' '}
            {driveLastSyncedAt ? `(${driveLastSyncedAt})` : ''}
          </span>
        );
      case 'syncing':
      case 'connecting':
        return (
          <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-semibold text-zinc-700 dark:bg-zinc-950/60 dark:text-zinc-300">
            동기화 중...
          </span>
        );
      case 'expired':
        return (
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
            세션 만료 · 재연결 필요
          </span>
        );
      case 'error':
        return (
          <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
            오류
          </span>
        );
      default:
        return (
          <span className="rounded-full bg-zinc-200 px-2 py-0.5 text-[10px] font-semibold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
            미연결
          </span>
        );
    }
  };

  const isConnected = driveStatus === 'synced' || driveStatus === 'syncing';
  const sampleTodoCount = data.todos.filter((t) => t.isSample).length;
  const sampleHabitCount = data.habits.filter((h) => h.isSample).length;
  const totalSampleCount = sampleTodoCount + sampleHabitCount;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-zinc-200 bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-xl sm:rounded-2xl sm:pb-5 dark:border-zinc-800 dark:bg-zinc-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-semibold">데이터 백업 및 복원</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Section 1: Google Drive Auto Sync */}
        <section className="mb-5 rounded-2xl border border-zinc-200/80 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/50">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Cloud className="h-4 w-4 text-zinc-500" />
              <h4 className="text-xs font-bold">Google 계정</h4>
            </div>
            {statusBadge()}
          </div>

          <p className="mb-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
            할 일과 메모, 습관을 Google Drive에 백업하고 Google 캘린더와 일정을 동기화합니다.
          </p>

          {driveError && (
            <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
              {driveError}
            </div>
          )}

          {!isConnected ? (
            <div className="space-y-2">
              <button
                type="button"
                disabled={driveStatus === 'connecting'}
                onClick={connectGooglePermanent}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#111214] px-4 py-3 text-sm font-semibold text-white transition hover:bg-zinc-800 dark:bg-zinc-100 dark:text-[#111214] dark:hover:bg-zinc-200 disabled:opacity-50"
              >
                <Cloud className="h-4 w-4" />
                {driveStatus === 'expired'
                  ? 'Google 계정 다시 연결'
                  : 'Google 계정 연결'}
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={driveStatus === 'syncing'}
                  onClick={syncNowToDrive}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-zinc-900 px-3 py-2 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${driveStatus === 'syncing' ? 'animate-spin' : ''}`} />
                  지금 백업
                </button>
                <button
                  type="button"
                  disabled={driveStatus === 'syncing'}
                  onClick={restoreFromDriveNow}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                >
                  <Download className="h-3.5 w-3.5" />
                  드라이브에서 복원
                </button>
              </div>
              <button
                type="button"
                onClick={disconnectGoogleDrive}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl py-1.5 text-xs font-medium text-zinc-500 hover:bg-zinc-200/60 dark:text-zinc-400 dark:hover:bg-zinc-800"
              >
                <CloudOff className="h-3.5 w-3.5" />
                Google Drive 연결 해제
              </button>

              {/* Universal Personal Link for Muse / Voice Assistants / Shortcuts */}
              <div className="mt-2.5 rounded-xl border border-zinc-200/80 bg-white/90 p-3 dark:border-zinc-800 dark:bg-zinc-900/70">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-100">
                    <Link2 className="h-3.5 w-3.5 text-indigo-500" />
                    뮤즈 · 음성비서 자동 연동 URL
                  </span>
                  <button
                    type="button"
                    disabled={personalUrlLoading}
                    onClick={handleFetchPersonalLink}
                    className="rounded-lg bg-zinc-900 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
                  >
                    {personalUrlLoading ? '발급 중...' : '내 URL 발급'}
                  </button>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                  뮤즈나 단축어처럼 쿠키가 초기화되는 환경에서 내 구글 계정으로 자동 로그인되는 전용 링크입니다.
                  뒤에 <code className="font-mono">&amp;add_todo=할일</code> 또는{' '}
                  <code className="font-mono">&amp;add_note=메모</code>를 붙이면 바로 저장됩니다.
                </p>
                {personalUrlError && (
                  <p className="mt-1.5 text-[11px] text-rose-600 dark:text-rose-400">
                    {personalUrlError}
                  </p>
                )}
                {personalUrl && (
                  <div className="mt-2 flex items-center gap-1.5">
                    <input
                      type="password"
                      readOnly
                      value={personalUrl}
                      className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-mono text-[10px] text-zinc-700 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300"
                    />
                    <button
                      type="button"
                      onClick={() => handleCopyText(personalUrl, 'personal', '개인 자동 연동 URL을')}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                    >
                      {copiedField === 'personal' ? (
                        <Check className="h-3 w-3 text-emerald-500" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      복사
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          <details className="mt-3 border-t border-stone-200 pt-3 text-xs dark:border-zinc-800">
            <summary className="cursor-pointer font-medium text-zinc-700 dark:text-zinc-300">
              고급 연결 설정
            </summary>
            <div className="mt-3 break-words">
              <div className="mb-3">
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                    Google OAuth Client ID
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowGuide((v) => !v)}
                    className="text-xs font-medium text-zinc-600 hover:underline dark:text-zinc-400"
                  >
                    {showGuide ? '발급 안내 닫기' : 'Client ID 발급 방법'}
                  </button>
                </div>
                <input
                  type="text"
                  value={clientIdInput}
                  onChange={(e) => {
                    setClientIdInput(e.target.value);
                    setGoogleClientId(e.target.value);
                  }}
                  placeholder="1234567890-xxxx.apps.googleusercontent.com"
                  className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 outline-none placeholder:text-zinc-500 dark:placeholder:text-zinc-400 focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-zinc-400"
                />
              </div>

              {showGuide && (
                <ol className="mb-3 list-decimal space-y-1 rounded-xl border border-zinc-200/70 bg-zinc-50/60 p-3 pl-6 text-xs leading-relaxed text-zinc-700 dark:border-zinc-900/50 dark:bg-zinc-950/30 dark:text-zinc-300">
                  <li>
                    Google Cloud Console에서 <strong>Google Drive API</strong> 및 <strong>Google Calendar API</strong> 사용 설정
                  </li>
                  <li>OAuth 동의 화면 설정 및 테스트 사용자에 본인 Gmail 추가</li>
                  <li>사용자 인증 정보 → <strong>OAuth 클라이언트 ID (웹 애플리케이션)</strong> 생성</li>
                  <li>
                    승인된 자바스크립트 원본에 <code className="font-mono">{window.location.origin}</code>,
                    승인된 리디렉션 URI에 <code className="font-mono">{window.location.origin}/api/auth/callback</code> 추가
                  </li>
                  <li>
                    Vercel 환경변수에 <code className="font-mono">VITE_GOOGLE_CLIENT_ID</code>와{' '}
                    <code className="font-mono">GOOGLE_CLIENT_SECRET</code> 등록 후 재배포
                  </li>
                </ol>
              )}

              {!isConnected && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={driveStatus === 'connecting'}
                    onClick={handleConnectDriveRedirect}
                    className="rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-600 transition hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                  >
                    임시 연결 (현재 창)
                  </button>
                  <button
                    type="button"
                    disabled={driveStatus === 'connecting'}
                    onClick={handleConnectDrive}
                    className="rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-600 transition hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                  >
                    임시 연결 (팝업)
                  </button>
                </div>
              )}
              {/* Muse / Multi-device Sync Key Setup */}
              <div className="mt-3 border-t border-zinc-200/80 pt-3 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => setShowMuseSetup((v) => !v)}
                  className="flex w-full items-center justify-between text-left text-xs font-semibold text-zinc-600 hover:text-zinc-500 dark:text-zinc-400"
                >
                  <span className="flex items-center gap-1.5">
                    <KeyRound className="h-3.5 w-3.5" />
                    뮤즈 · 다기기 자동 연동 (전용 키 URL)
                  </span>
                  <span>{showMuseSetup ? '접기' : '설정 열기'}</span>
                </button>

                {showMuseSetup && (
                  <div className="mt-2.5 space-y-2.5 rounded-xl border border-zinc-200/80 bg-white p-3 text-xs dark:border-zinc-800 dark:bg-zinc-900/80">
                    <p className="leading-relaxed text-zinc-500 dark:text-zinc-400">
                      뮤즈처럼 쿠키가 초기화되는 웹뷰에서도 <code className="font-mono">?key=비밀키</code>{' '}
                      주소로 들어가면 매번 자동으로 구글 연동이 유지됩니다.
                    </p>

                    {/* Step 1: Fetch GOOGLE_REFRESH_TOKEN */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-zinc-700 dark:text-zinc-200">
                          1. GOOGLE_REFRESH_TOKEN 발급
                        </span>
                        <button
                          type="button"
                          disabled={setupTokenLoading}
                          onClick={handleFetchSetupToken}
                          className="rounded-lg bg-zinc-900 px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
                        >
                          {setupTokenLoading ? '불러오는 중...' : '토큰 불러오기'}
                        </button>
                      </div>
                      {setupTokenError && (
                        <p className="text-[10px] text-rose-600 dark:text-rose-400">{setupTokenError}</p>
                      )}
                      {setupRefreshToken && (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="password"
                            readOnly
                            value={setupRefreshToken}
                            className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-mono text-[10px] text-zinc-700 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyText(setupRefreshToken, 'rt', 'GOOGLE_REFRESH_TOKEN을')
                            }
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-[10px] font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                          >
                            {copiedField === 'rt' ? (
                              <Check className="h-3 w-3 text-emerald-500" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                            복사
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Step 2: APP_SYNC_KEY + connect */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-zinc-700 dark:text-zinc-200">
                          2. 전용 비밀키 (APP_SYNC_KEY)
                        </span>
                        <button
                          type="button"
                          onClick={handleGenerateSyncKey}
                          className="text-[10px] font-semibold text-zinc-600 hover:underline dark:text-zinc-400"
                        >
                          랜덤 키 생성
                        </button>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={syncKeyInput}
                          onChange={(e) => setSyncKeyInput(e.target.value)}
                          placeholder="직접 입력하거나 랜덤 키 생성"
                          className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 font-mono text-xs text-zinc-900 outline-none focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                        />
                        {syncKeyInput.trim() && (
                          <button
                            type="button"
                            onClick={() => handleCopyText(syncKeyInput.trim(), 'key', 'APP_SYNC_KEY를')}
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-[10px] font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                          >
                            {copiedField === 'key' ? (
                              <Check className="h-3 w-3 text-emerald-500" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                            복사
                          </button>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={!syncKeyInput.trim() || driveStatus === 'connecting'}
                        onClick={() => void connectWithSyncKey(syncKeyInput)}
                        className="w-full rounded-lg bg-zinc-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-zinc-500 disabled:opacity-40"
                      >
                        이 기기에 전용 키로 연결
                      </button>
                    </div>

                    {/* Step 3: Muse URL */}
                    {museUrl && (
                      <div className="space-y-1">
                        <span className="font-semibold text-zinc-700 dark:text-zinc-200">
                          3. 뮤즈 접속용 URL
                        </span>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            readOnly
                            value={museUrl}
                            className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-mono text-[10px] text-zinc-700 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300"
                          />
                          <button
                            type="button"
                            onClick={() => handleCopyText(museUrl, 'url', '뮤즈 접속 URL을')}
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-[10px] font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                          >
                            {copiedField === 'url' ? (
                              <Check className="h-3 w-3 text-emerald-500" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                            복사
                          </button>
                        </div>
                      </div>
                    )}

                    <p className="text-[10px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                      Vercel 프로젝트 설정 → Environment Variables에{' '}
                      <code className="font-mono">GOOGLE_REFRESH_TOKEN</code>과{' '}
                      <code className="font-mono">APP_SYNC_KEY</code>를 추가하고 재배포한 뒤, 위 뮤즈
                      URL을 등록해 주세요.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </details>
        </section>

        {/* Section 2: Local JSON Backup */}
        <section>
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-1 text-xs">
            <span className="font-bold">이 기기에 파일로 백업</span>
            <span className="text-zinc-500 dark:text-zinc-400">
              할 일 {data.todos.length}개 · 습관 {data.habits.length}개 · 메모 {data.notes.length}개
            </span>
          </div>

          {totalSampleCount > 0 && (
            <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-amber-200/80 bg-amber-50/70 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
              <span>
                예시 할 일 {sampleTodoCount}개 · 습관 {sampleHabitCount}개
              </span>
              <button
                type="button"
                onClick={clearSampleData}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2 py-1 text-[10px] font-semibold text-amber-800 shadow-xs hover:bg-amber-100/70 dark:bg-zinc-900 dark:text-amber-300"
              >
                <Trash2 className="h-3 w-3" />
                예시만 정리
              </button>
            </div>
          )}

          {error && (
            <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
              {error}
            </div>
          )}

          <div className="space-y-2">
            <button
              type="button"
              onClick={exportData}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-2 text-xs font-semibold text-zinc-800 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
            >
              <Download className="h-4 w-4" />
              JSON 백업 파일 내보내기
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-2 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <Upload className="h-4 w-4" />
              JSON 백업 파일에서 복원하기
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={handleFileChange}
            />

            <button
              type="button"
              onClick={() => {
                resetDemoData();
                onClose();
              }}
              className="flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-medium text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              샘플 데이터로 초기화
            </button>
          </div>
        </section>

        {/* Legal Links */}
        <footer className="mt-5 flex items-center justify-center gap-3 border-t border-zinc-200/70 pt-3.5 text-[11px] text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
          <a href="/privacy" className="hover:text-zinc-900 hover:underline dark:hover:text-zinc-100">
            개인정보처리방침
          </a>
          <span aria-hidden="true">·</span>
          <a href="/terms" className="hover:text-zinc-900 hover:underline dark:hover:text-zinc-100">
            서비스 이용약관
          </a>
        </footer>
      </div>
    </div>
  );
}
