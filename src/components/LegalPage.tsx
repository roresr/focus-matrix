import { ArrowLeft, ShieldCheck, FileText } from 'lucide-react';
import { BrandMark } from './BrandMark';

interface LegalPageProps {
  type: 'privacy' | 'terms';
  onBack: () => void;
}

const CONTACT_EMAIL = 'qkgka025@gmail.com';
const OPERATOR_NAME = 'Kojinyoung';
const EFFECTIVE_DATE = '2026년 12월 30일';

export function LegalPage({ type, onBack }: LegalPageProps) {
  const isPrivacy = type === 'privacy';

  return (
    <div className="min-h-screen bg-zinc-50 px-4 py-8 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            앱으로 돌아가기
          </button>
          <div className="flex items-center gap-2">
            <BrandMark className="h-6 w-6 rounded-md" />
            <span className="text-xs font-bold">포커스 매트릭스</span>
          </div>
        </div>

        <article className="space-y-6 rounded-2xl border border-zinc-200/80 bg-white p-6 shadow-xs sm:p-8 dark:border-zinc-800 dark:bg-zinc-900">
          <header className="border-b border-zinc-200/80 pb-5 dark:border-zinc-800">
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
              {isPrivacy ? <ShieldCheck className="h-3.5 w-3.5" /> : <FileText className="h-3.5 w-3.5" />}
              {isPrivacy ? 'Privacy Policy' : 'Terms of Service'}
            </div>
            <h1 className="text-2xl font-bold tracking-tight">
              {isPrivacy ? '개인정보처리방침' : '서비스 이용약관'}
            </h1>
            <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
              시행일: {EFFECTIVE_DATE} · 운영자: {OPERATOR_NAME} · 문의: {CONTACT_EMAIL}
            </p>
          </header>

          {isPrivacy ? (
            <div className="space-y-5 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
              <section className="space-y-2">
                <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                  1. 수집하는 정보 및 저장 방식
                </h2>
                <p>
                  <strong>포커스 매트릭스</strong>(운영자: {OPERATOR_NAME})는 사용자의 할일, 습관, 메모 데이터를
                  개발자의 별도 데이터베이스 서버에 저장하지 않습니다. 모든 데이터는 기본적으로 사용자의 기기
                  브라우저(<code className="rounded bg-zinc-100 px-1 dark:bg-zinc-800">localStorage</code>)에
                  저장되며, 사용자가 Google 동기화를 연결한 경우 <strong>사용자 본인의 Google Drive 앱 전용 공간</strong>(
                  <code className="rounded bg-zinc-100 px-1 dark:bg-zinc-800">appDataFolder</code>)과{' '}
                  <strong>사용자 본인의 Google 캘린더</strong>에만 직접 저장 및 동기화됩니다.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                  2. Google API 권한 사용 목적 (Google API Services User Data Policy)
                </h2>
                <ul className="list-disc space-y-1.5 pl-5">
                  <li>
                    <strong>Google Drive (drive.appdata)</strong>: 사용자가 작성한 할일·습관·메모 백업 파일(
                    <code className="rounded bg-zinc-100 px-1 dark:bg-zinc-800">focus-matrix-backup.json</code>)을
                    사용자 본인의 Drive 숨김 앱 폴더에 자동 백업 및 다기기 동기화하기 위해서만 사용합니다. 앱은
                    사용자의 다른 Drive 파일에 접근할 수 없습니다.
                  </li>
                  <li>
                    <strong>Google Calendar (calendar.events)</strong>: 앱의 캘린더 화면에서 일정을 조회하고,
                    기한이 설정된 할일을 사용자 본인의 기본 Google 캘린더에 등록·수정·삭제하기 위해서만 사용합니다.
                  </li>
                </ul>
                <p className="rounded-xl border border-indigo-200/70 bg-indigo-50/50 p-3 text-xs text-zinc-700 dark:border-indigo-900/50 dark:bg-indigo-950/30 dark:text-zinc-300">
                  <strong>Google API Limited Use Disclosure</strong>: Focus Matrix&apos;s use and transfer of
                  information received from Google APIs to any other app will adhere to the{' '}
                  <a
                    href="https://developers.google.com/terms/api-services-user-data-policy"
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-indigo-600 underline dark:text-indigo-400"
                  >
                    Google API Services User Data Policy
                  </a>
                  , including the Limited Use requirements. We do not sell, share, or use Google user data
                  for advertising or AI/ML model training.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                  3. 인증 토큰 및 쿠키 처리
                </h2>
                <p>
                  영구 자동 로그인을 위해 발급된 Google Refresh Token은 AES-256-GCM으로 암호화되어 사용자의
                  브라우저 HttpOnly 보안 쿠키에만 보관되며, 개발자 서버의 영구 저장소에 기록되지 않습니다.
                  사용자는 언제든지 앱 내 <strong>백업 및 복원 → Google Drive 연결 해제</strong> 또는{' '}
                  <a
                    href="https://myaccount.google.com/permissions"
                    target="_blank"
                    rel="noreferrer"
                    className="text-indigo-600 underline dark:text-indigo-400"
                  >
                    Google 계정 보안 설정
                  </a>
                  에서 권한을 즉시 철회할 수 있습니다.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                  4. 음성 입력 기능
                </h2>
                <p>
                  앱 내 음성 입력 버튼은 브라우저/운영체제에 내장된 음성 인식 기능(Web Speech API)을 사용하며,
                  음성 파일은 본 앱 서버로 전송되거나 저장되지 않습니다.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                  5. 개인정보 보호책임자 및 문의
                </h2>
                <p>
                  개인정보 관련 문의, 데이터 삭제 요청 및 서비스 문의는 아래 이메일로 연락해 주세요.
                </p>
                <ul className="list-disc pl-5 text-xs">
                  <li>운영자: {OPERATOR_NAME}</li>
                  <li>
                    이메일:{' '}
                    <a
                      href={`mailto:${CONTACT_EMAIL}`}
                      className="font-semibold text-indigo-600 underline dark:text-indigo-400"
                    >
                      {CONTACT_EMAIL}
                    </a>
                  </li>
                </ul>
              </section>
            </div>
          ) : (
            <div className="space-y-5 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
              <section className="space-y-2">
                <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">1. 목적</h2>
                <p>
                  본 약관은 {OPERATOR_NAME}(이하 &ldquo;운영자&rdquo;)가 제공하는 <strong>포커스 매트릭스</strong>{' '}
                  웹앱 및 모바일 앱 서비스(이하 &ldquo;서비스&rdquo;)의 이용 조건 및 절차를 규정합니다.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">2. 서비스 내용</h2>
                <p>
                  서비스는 아이젠하워 매트릭스 기반 할일 관리, 습관 트래커, 메모장, Google Drive 자동 백업 및
                  Google 캘린더 양방향 연동 기능을 무료로 제공합니다.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                  3. 사용자 데이터 및 책임
                </h2>
                <p>
                  사용자가 작성한 모든 데이터의 소유권은 사용자에게 있으며, 데이터는 사용자 기기 및 사용자가
                  연결한 개인 Google 계정에 저장됩니다. 기기 초기화나 브라우저 데이터 삭제 전 Google Drive 연동
                  또는 JSON 백업 파일 내보내기를 권장합니다.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                  4. 서비스 변경 및 면책
                </h2>
                <p>
                  운영자는 서비스 품질 향상을 위해 기능을 수정·개선할 수 있으며, Google API 장애, 네트워크 오류
                  등 불가항력적인 사유로 발생한 일시적 서비스 중단에 대해서는 책임을 지지 않습니다.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">5. 문의</h2>
                <p>
                  서비스 이용과 관련한 문의는{' '}
                  <a
                    href={`mailto:${CONTACT_EMAIL}`}
                    className="font-semibold text-indigo-600 underline dark:text-indigo-400"
                  >
                    {CONTACT_EMAIL}
                  </a>
                  로 연락해 주세요.
                </p>
              </section>
            </div>
          )}
        </article>
      </div>
    </div>
  );
}
