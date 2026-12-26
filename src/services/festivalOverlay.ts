import {
  FESTIVAL_THEMES,
  FestivalCelebrationConfig,
  isValidActiveFestival,
} from '../types/portal';

// Dedicated, lag-free GPU-accelerated Festival Celebration Engine:
// Phase 1: Crisp Big-Letter 3-Second Greeting Splash (auto-closes smoothly, zero blur lag)
// Phase 2: Lightweight Home Decoration (jhalar, mini balloons, confetti/ribbons, waving Indian Flag)
//          that automatically stops after 20 seconds OR immediately when leaving the Home page!

let lastRenderedFestivalSig = '';
let lastSplashVersion: string | null = null;
let isFestivalPreviewActive = false;
let isFestivalSplashOpen = false;
let navListenersAttached = false;

let splashCloseTimer: number | null = null;
let splashTickTimer: number | null = null;
let splashFadeTimer: number | null = null;
let splashEscHandler: ((e: KeyboardEvent) => void) | null = null;
let decorationAutoStopTimer: number | null = null;
let queuedSplashConfig: FestivalCelebrationConfig | null = null;
let splashFinishedCallback: (() => void) | null = null;

function escapeHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeSessionGet(key: string): string | null {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSessionSet(key: string, value: string): void {
  try {
    sessionStorage.setItem(key, value);
  } catch {
    // ignore private mode / quota errors
  }
}

function isOnHomePage(): boolean {
  if (typeof window === 'undefined') return false;
  const currentPage = (window as any)._currentAppPage || '';
  const rawHash = (window.location.hash || '').replace(/^#/, '').trim().toLowerCase();
  if (currentPage) return currentPage === 'home';
  return !rawHash || rawHash === 'home';
}

function shouldShowIndianFlag(config: FestivalCelebrationConfig): boolean {
  if (typeof config.showFlag === 'boolean') return config.showFlag;
  return config.preset === 'republic_day' || config.preset === 'independence_day';
}

function getSplashSeconds(config: FestivalCelebrationConfig): number {
  const val = typeof config.splashDurationSeconds === 'number' ? config.splashDurationSeconds : 3;
  if (val <= 0) return 0;
  return Math.min(8, Math.max(2, Math.round(val)));
}

function getAutoCloseSeconds(config: FestivalCelebrationConfig): number {
  const val = typeof config.autoCloseSeconds === 'number' ? config.autoCloseSeconds : 20;
  return Math.min(60, Math.max(5, Math.round(val)));
}

function clearTimersOnly() {
  if (splashCloseTimer !== null) {
    window.clearTimeout(splashCloseTimer);
    splashCloseTimer = null;
  }
  if (splashTickTimer !== null) {
    window.clearInterval(splashTickTimer);
    splashTickTimer = null;
  }
  if (splashFadeTimer !== null) {
    window.clearTimeout(splashFadeTimer);
    splashFadeTimer = null;
  }
  if (decorationAutoStopTimer !== null) {
    window.clearTimeout(decorationAutoStopTimer);
    decorationAutoStopTimer = null;
  }
  if (splashEscHandler) {
    window.removeEventListener('keydown', splashEscHandler);
    splashEscHandler = null;
  }
}

function attachPageExitListeners() {
  if (navListenersAttached || typeof window === 'undefined') return;
  navListenersAttached = true;

  const handleLeaveCheck = (targetPage?: string) => {
    if (isFestivalPreviewActive) return;
    const isHome = targetPage ? targetPage === 'home' : isOnHomePage();
    if (!isHome) {
      queuedSplashConfig = null;
      clearFestivalOverlay();
    }
  };

  window.addEventListener('mdhss_page_changed', (e: Event) => {
    const custom = e as CustomEvent<{ page?: string }>;
    handleLeaveCheck(custom.detail?.page);
  });
  window.addEventListener('hashchange', () => handleLeaveCheck());
  window.addEventListener('popstate', () => handleLeaveCheck());
}

export function setOnFestivalSplashClosed(cb: () => void) {
  splashFinishedCallback = cb;
}

export function isFestivalSplashCurrentlyOpen(): boolean {
  return isFestivalSplashOpen;
}

function ensureFestivalStyles() {
  if (typeof document === 'undefined' || document.getElementById('mdhss-festival-style')) return;
  const style = document.createElement('style');
  style.id = 'mdhss-festival-style';
  style.textContent = `
    /* ============================================================
       PHASE 1: BIG BOLD 3-SECOND GREETING SPLASH (Zero Blur Lag)
       ============================================================ */
    #mdhssFestivalSplash {
      position: fixed;
      inset: 0;
      z-index: 100020;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 20px;
      color: #ffffff;
      font-family: 'Noto Sans Devanagari', 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
      opacity: 0;
      transform: scale(1.02);
      transition: opacity 0.2s ease-out, transform 0.22s ease-out;
      overflow: hidden;
      contain: layout style;
    }
    #mdhssFestivalSplash.is-visible {
      opacity: 1;
      transform: scale(1);
    }
    .mdhss-fs-progress {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 5px;
      background: rgba(255, 255, 255, 0.22);
      overflow: hidden;
    }
    .mdhss-fs-progress-fill {
      width: 100%;
      height: 100%;
      background: linear-gradient(90deg, #fde047, #ffffff, #38bdf8);
      transform-origin: left center;
      transform: scaleX(1);
    }
    .mdhss-fs-topbar {
      position: absolute;
      top: 14px;
      right: 14px;
      display: flex;
      align-items: center;
      gap: 8px;
      z-index: 3;
    }
    .mdhss-fs-timer {
      padding: 6px 12px;
      border-radius: 999px;
      background: rgba(15, 23, 42, 0.55);
      border: 1px solid rgba(255, 255, 255, 0.35);
      font-size: 0.82rem;
      font-weight: 800;
      color: #fef08a;
      font-variant-numeric: tabular-nums;
    }
    .mdhss-fs-close {
      padding: 6px 13px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.2);
      border: 1px solid rgba(255, 255, 255, 0.45);
      color: #ffffff;
      font-size: 0.82rem;
      font-weight: 800;
      cursor: pointer;
    }
    .mdhss-fs-close:hover {
      background: rgba(255, 255, 255, 0.32);
    }
    .mdhss-fs-content {
      position: relative;
      z-index: 2;
      max-width: 760px;
      width: 100%;
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 14px;
    }
    .mdhss-fs-badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 16px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.16);
      border: 1.5px solid rgba(254, 240, 138, 0.72);
      font-size: clamp(0.8rem, 2.5vw, 0.96rem);
      font-weight: 800;
      color: #fef9c3;
      letter-spacing: 0.01em;
    }
    .mdhss-fs-emoji {
      font-size: clamp(3rem, 9vw, 4.75rem);
      line-height: 1.05;
      animation: mdhssSplashBounce 1.1s ease-in-out infinite alternate;
    }
    @keyframes mdhssSplashBounce {
      from { transform: translate3d(0, 0, 0) scale(1); }
      to { transform: translate3d(0, -8px, 0) scale(1.06); }
    }
    .mdhss-fs-title {
      margin: 0;
      font-size: clamp(1.9rem, 6vw, 3.6rem);
      font-weight: 900;
      line-height: 1.18;
      color: #ffffff;
      text-shadow: 0 4px 18px rgba(0, 0, 0, 0.32);
    }
    .mdhss-fs-message {
      margin: 0;
      max-width: 620px;
      font-size: clamp(0.98rem, 2.8vw, 1.24rem);
      font-weight: 600;
      line-height: 1.55;
      color: rgba(255, 255, 255, 0.95);
    }
    .mdhss-fs-school {
      margin-top: 6px;
      font-size: clamp(0.78rem, 2.2vw, 0.92rem);
      font-weight: 700;
      color: #fde68a;
      opacity: 0.95;
    }
    .mdhss-fs-jhalar {
      position: absolute;
      top: 5px;
      left: 0;
      right: 0;
      height: 36px;
      pointer-events: none;
      z-index: 1;
    }
    .mdhss-fs-jhalar svg {
      width: 100%;
      height: 36px;
      display: block;
    }

    /* ============================================================
       SMOOTH WAVING INDIAN TRICOLOR FLAG (Pure SVG + CSS Transform)
       ============================================================ */
    .mdhss-flag-stage {
      display: flex;
      align-items: flex-end;
      justify-content: center;
      margin: 4px 0 2px;
    }
    .mdhss-flag-unit {
      display: flex;
      align-items: flex-start;
      line-height: 0;
    }
    .mdhss-flag-pole {
      width: 7px;
      height: 138px;
      background: linear-gradient(90deg, #92400e 0%, #f59e0b 45%, #fef08a 65%, #78350f 100%);
      border-radius: 99px 99px 4px 4px;
      position: relative;
      flex-shrink: 0;
    }
    .mdhss-flag-pole::before {
      content: '';
      position: absolute;
      top: -10px;
      left: 50%;
      transform: translateX(-50%);
      width: 15px;
      height: 15px;
      border-radius: 50%;
      background: radial-gradient(circle at 35% 30%, #fef9c3, #d97706);
      border: 1px solid #92400e;
    }
    .mdhss-flag-pole::after {
      content: '';
      position: absolute;
      bottom: -8px;
      left: 50%;
      transform: translateX(-50%);
      width: 30px;
      height: 10px;
      border-radius: 5px 5px 2px 2px;
      background: linear-gradient(180deg, #f59e0b, #78350f);
    }
    .mdhss-flag-cloth {
      margin-top: 6px;
      transform-origin: left center;
      animation: mdhssFlagWave 2.1s ease-in-out infinite alternate;
      position: relative;
      overflow: hidden;
      border-radius: 0 5px 5px 0;
      box-shadow: 0 8px 20px rgba(0, 0, 0, 0.28);
    }
    .mdhss-flag-cloth svg {
      display: block;
    }
    .mdhss-flag-cloth::after {
      content: '';
      position: absolute;
      inset: 0;
      background: linear-gradient(
        105deg,
        transparent 10%,
        rgba(255, 255, 255, 0.22) 38%,
        rgba(0, 0, 0, 0.08) 62%,
        transparent 88%
      );
      transform: translate3d(-60%, 0, 0);
      animation: mdhssFlagSheen 2.1s ease-in-out infinite alternate;
      pointer-events: none;
    }
    @keyframes mdhssFlagWave {
      0% { transform: skewY(-2deg) scaleX(0.97) rotate(-1deg); }
      50% { transform: skewY(2.2deg) scaleX(1) rotate(1deg); }
      100% { transform: skewY(-1.5deg) scaleX(0.985) rotate(-0.5deg); }
    }
    @keyframes mdhssFlagSheen {
      0% { transform: translate3d(-55%, 0, 0); }
      100% { transform: translate3d(55%, 0, 0); }
    }
    .mdhss-chakra-spin {
      transform-origin: 90px 60px;
      animation: mdhssChakraTurn 16s linear infinite;
    }
    @keyframes mdhssChakraTurn {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }

    /* Corner mini waving Indian Flag during 20s Home Celebration */
    .mdhss-corner-flag {
      position: fixed;
      left: 14px;
      bottom: 84px;
      z-index: 9997;
      pointer-events: none;
      display: flex;
      align-items: flex-start;
      animation: mdhssBannerSlideIn 0.3s ease-out;
    }
    .mdhss-corner-flag .mdhss-flag-pole {
      width: 5px;
      height: 82px;
    }
    .mdhss-corner-flag .mdhss-flag-pole::before {
      width: 10px;
      height: 10px;
      top: -7px;
    }
    .mdhss-corner-flag .mdhss-flag-pole::after {
      width: 20px;
      height: 7px;
      bottom: -5px;
    }
    .mdhss-corner-flag .mdhss-flag-cloth {
      margin-top: 4px;
    }
    @keyframes mdhssBannerSlideIn {
      from { opacity: 0; transform: translate3d(-12px, 0, 0); }
      to { opacity: 1; transform: translate3d(0, 0, 0); }
    }

    /* ============================================================
       PHASE 2: LIGHTWEIGHT 20-SECOND HOME DECORATION LAYER
       ============================================================ */
    #mdhssFestivalRoot {
      position: fixed;
      inset: 0;
      z-index: 9995;
      pointer-events: none;
      overflow: hidden;
      contain: layout style;
    }
    .mdhss-fest-jhalar {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      height: 34px;
      pointer-events: none;
      z-index: 9996;
      overflow: hidden;
    }
    .mdhss-fest-jhalar svg {
      width: 100%;
      height: 34px;
      display: block;
    }
    .mdhss-fest-balloon {
      position: fixed;
      bottom: -76px;
      pointer-events: none;
      animation-name: mdhssBalloonFloat;
      animation-timing-function: linear;
      animation-iteration-count: infinite;
    }
    @keyframes mdhssBalloonFloat {
      0% { transform: translate3d(0, 0, 0); opacity: 0; }
      10% { opacity: 0.9; }
      50% { transform: translate3d(var(--sway, 16px), -55vh, 0); opacity: 0.92; }
      90% { opacity: 0.82; }
      100% { transform: translate3d(calc(var(--sway, 16px) * -0.4), -116vh, 0); opacity: 0; }
    }
    .mdhss-fest-piece {
      position: fixed;
      top: -24px;
      pointer-events: none;
      animation-name: mdhssConfettiFall;
      animation-timing-function: linear;
      animation-iteration-count: infinite;
    }
    .mdhss-fest-piece.shape-confetti { width: 7px; height: 11px; border-radius: 2px; }
    .mdhss-fest-piece.shape-ribbon { width: 4px; height: 18px; border-radius: 99px; }
    .mdhss-fest-piece.shape-petal { width: 9px; height: 12px; border-radius: 80% 0 80% 0; }
    .mdhss-fest-piece.shape-snow { width: 7px; height: 7px; border-radius: 50%; }
    @keyframes mdhssConfettiFall {
      0% { transform: translate3d(0, 0, 0) rotate(0deg); opacity: 0; }
      8% { opacity: 0.92; }
      50% { transform: translate3d(var(--drift, 20px), 52vh, 0) rotate(180deg); opacity: 0.9; }
      92% { opacity: 0.8; }
      100% { transform: translate3d(calc(var(--drift, 20px) * -0.5), 112vh, 0) rotate(360deg); opacity: 0; }
    }

    /* Slim bottom-center School Greeting Strip with subtle auto-stop line */
    .mdhss-fest-banner {
      position: fixed;
      bottom: 14px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 9998;
      pointer-events: auto;
      display: flex;
      align-items: center;
      gap: 10px;
      max-width: min(560px, calc(100vw - 24px));
      padding: 10px 14px 12px;
      border-radius: 16px;
      border: 1.5px solid #fde047;
      color: #ffffff;
      box-shadow: 0 10px 26px rgba(15, 23, 42, 0.32);
      font-family: 'Noto Sans Devanagari', 'Plus Jakarta Sans', system-ui, sans-serif;
      overflow: hidden;
      animation: mdhssBannerSlideUp 0.28s ease-out;
    }
    .mdhss-fest-banner-progress {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      height: 3px;
      background: rgba(255, 255, 255, 0.2);
    }
    .mdhss-fest-banner-progress-fill {
      width: 100%;
      height: 100%;
      background: #fde047;
      transform-origin: left center;
      transform: scaleX(1);
    }
    @keyframes mdhssBannerSlideUp {
      from { opacity: 0; transform: translate3d(-50%, 16px, 0); }
      to { opacity: 1; transform: translate3d(-50%, 0, 0); }
    }
    .mdhss-fest-banner-emoji {
      font-size: 1.45rem;
      line-height: 1;
      flex-shrink: 0;
    }
    .mdhss-fest-banner-body {
      min-width: 0;
      flex: 1;
    }
    .mdhss-fest-banner-title {
      font-size: 0.9rem;
      font-weight: 800;
      line-height: 1.3;
      color: #ffffff;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .mdhss-fest-banner-msg {
      font-size: 0.72rem;
      font-weight: 500;
      color: rgba(255, 255, 255, 0.92);
      line-height: 1.35;
      margin-top: 1px;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .mdhss-fest-banner-close {
      background: rgba(255, 255, 255, 0.22);
      border: 1px solid rgba(255, 255, 255, 0.38);
      color: #ffffff;
      min-width: 28px;
      height: 28px;
      padding: 0 8px;
      border-radius: 999px;
      font-size: 0.78rem;
      font-weight: 800;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .mdhss-fest-banner-close:hover {
      background: rgba(255, 255, 255, 0.35);
    }

    @media (max-width: 520px) {
      .mdhss-flag-pole { height: 112px; width: 6px; }
      .mdhss-corner-flag { left: 10px; bottom: 82px; }
      .mdhss-corner-flag .mdhss-flag-pole { height: 66px; }
      .mdhss-fest-banner {
        bottom: 10px;
        padding: 9px 11px 11px;
        gap: 8px;
        border-radius: 14px;
      }
      .mdhss-fest-banner-emoji { font-size: 1.25rem; }
      .mdhss-fest-banner-title { font-size: 0.82rem; }
      .mdhss-fest-banner-msg { font-size: 0.69rem; }
    }

    @media (prefers-reduced-motion: reduce) {
      .mdhss-fest-balloon,
      .mdhss-fest-piece,
      .mdhss-flag-cloth,
      .mdhss-flag-cloth::after,
      .mdhss-chakra-spin,
      .mdhss-fs-emoji {
        animation: none !important;
      }
      .mdhss-fest-balloon,
      .mdhss-fest-piece {
        display: none !important;
      }
    }
  `;
  document.head.appendChild(style);
}

function buildIndianFlagSvg(width: number, height: number): string {
  const spokes: string[] = [];
  for (let i = 0; i < 24; i++) {
    const angle = (i * 15 * Math.PI) / 180;
    const x2 = (90 + Math.cos(angle) * 14.8).toFixed(2);
    const y2 = (60 + Math.sin(angle) * 14.8).toFixed(2);
    spokes.push(`<line x1="90" y1="60" x2="${x2}" y2="${y2}" stroke="#000080" stroke-width="1.05" />`);
  }
  return `
    <svg width="${width}" height="${height}" viewBox="0 0 180 120" aria-label="भारतीय तिरंगा ध्वज">
      <rect x="0" y="0" width="180" height="40" fill="#FF9933" />
      <rect x="0" y="40" width="180" height="40" fill="#FFFFFF" />
      <rect x="0" y="80" width="180" height="40" fill="#138808" />
      <g class="mdhss-chakra-spin">
        <circle cx="90" cy="60" r="15.5" fill="none" stroke="#000080" stroke-width="2.1" />
        <circle cx="90" cy="60" r="2.6" fill="#000080" />
        ${spokes.join('')}
      </g>
    </svg>
  `;
}

function buildJhalarSvg(colors: string[]): string {
  const flagCount = 24;
  const vbWidth = 1440;
  const step = vbWidth / flagCount;
  const flags: string[] = [];
  const bulbs: string[] = [];

  for (let i = 0; i < flagCount; i++) {
    const x1 = i * step;
    const x2 = (i + 1) * step;
    const xm = (x1 + x2) / 2;
    const sag = i % 2 === 0 ? 10 : 12;
    const color = colors[i % colors.length];
    flags.push(
      `<polygon points="${x1 + 3},${sag - 3} ${x2 - 3},${sag - 3} ${xm},${sag + 19}" fill="${color}" opacity="0.93" />`
    );
    if (i % 2 === 0) {
      bulbs.push(
        `<circle cx="${xm}" cy="${sag - 3}" r="3.2" fill="#fef08a" stroke="${color}" stroke-width="0.9" />`
      );
    }
  }

  return `
    <svg viewBox="0 0 ${vbWidth} 34" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0,4 Q360,14 720,5 T1440,5" fill="none" stroke="rgba(255,255,255,0.78)" stroke-width="1.5" />
      ${flags.join('')}
      ${bulbs.join('')}
    </svg>
  `;
}

function buildBalloonSvg(color: string, width: number): string {
  const height = Math.round(width * 1.48);
  return `
    <svg width="${width}" height="${height}" viewBox="0 0 36 54" aria-hidden="true">
      <path d="M18 35 Q14 42 20 47 T17 53" fill="none" stroke="rgba(100,116,139,0.52)" stroke-width="1.2" stroke-linecap="round"/>
      <polygon points="15.5,33 20.5,33 18,36.5" fill="${color}" />
      <ellipse cx="18" cy="18" rx="14" ry="16" fill="${color}" />
      <ellipse cx="13" cy="12" rx="3.6" ry="5.8" fill="rgba(255,255,255,0.36)" transform="rotate(-18 13 12)" />
    </svg>
  `;
}

function seeded(i: number, mult = 1): number {
  const x = Math.sin((i + 1) * 12.9898 * mult) * 43758.5453;
  return x - Math.floor(x);
}

export function clearFestivalOverlay() {
  clearTimersOnly();
  isFestivalPreviewActive = false;
  isFestivalSplashOpen = false;
  const splash = document.getElementById('mdhssFestivalSplash');
  if (splash) splash.remove();
  const root = document.getElementById('mdhssFestivalRoot');
  if (root) root.remove();
  lastRenderedFestivalSig = 'off';
}

function renderDecorationLayer(config: FestivalCelebrationConfig, isPreview: boolean) {
  if (typeof document === 'undefined') return;
  if (!isPreview && !isOnHomePage()) return;

  ensureFestivalStyles();

  const existing = document.getElementById('mdhssFestivalRoot');
  if (existing) existing.remove();
  if (decorationAutoStopTimer !== null) {
    window.clearTimeout(decorationAutoStopTimer);
    decorationAutoStopTimer = null;
  }

  const theme = FESTIVAL_THEMES[config.theme] || FESTIVAL_THEMES.royal_gold;
  const colors = theme.colors;
  const showFlag = shouldShowIndianFlag(config);
  const autoCloseSec = getAutoCloseSeconds(config);

  const isMobile = typeof window !== 'undefined' && window.innerWidth <= 640;
  // Tuned ultra-lightweight counts so zero lag on mobile & desktop
  const counts = {
    light: { balloons: isMobile ? 3 : 5, confetti: isMobile ? 6 : 10 },
    medium: { balloons: isMobile ? 4 : 7, confetti: isMobile ? 9 : 14 },
    festive: { balloons: isMobile ? 6 : 10, confetti: isMobile ? 12 : 20 },
  }[config.intensity || 'medium'];

  const root = document.createElement('div');
  root.id = 'mdhssFestivalRoot';
  root.setAttribute('aria-live', 'off');

  const parts: string[] = [];

  // 1. Top decorative Jhalar / Toran
  if (config.showJhalar) {
    parts.push(`<div class="mdhss-fest-jhalar">${buildJhalarSvg(colors)}</div>`);
  }

  // 2. Smooth waving corner Indian Flag for 26 January / 15 August / toggle
  if (showFlag) {
    const fw = isMobile ? 66 : 84;
    const fh = isMobile ? 44 : 56;
    parts.push(`
      <div class="mdhss-corner-flag" aria-label="भारतीय तिरंगा ध्वज">
        <div class="mdhss-flag-pole"></div>
        <div class="mdhss-flag-cloth">${buildIndianFlagSvg(fw, fh)}</div>
      </div>
    `);
  }

  // 3. Mini rising Balloons along left/right edges
  if (config.showBalloons) {
    const balloonsHtml: string[] = [];
    for (let i = 0; i < counts.balloons; i++) {
      const side = i % 2 === 0 ? 'left' : 'right';
      const edgeOffset = Math.round(2 + seeded(i, 3.1) * (isMobile ? 20 : 25));
      const size = Math.round((isMobile ? 22 : 26) + seeded(i, 5.7) * 9);
      const duration = (10 + seeded(i, 2.3) * 6).toFixed(2);
      const delay = (-seeded(i, 7.9) * 8).toFixed(2);
      const sway = Math.round((seeded(i, 4.1) > 0.5 ? 1 : -1) * (10 + seeded(i, 9.2) * 14));
      const color = colors[i % colors.length];
      balloonsHtml.push(
        `<div class="mdhss-fest-balloon" style="${side}:${edgeOffset}%; --sway:${sway}px; animation-duration:${duration}s; animation-delay:${delay}s;">${buildBalloonSvg(color, size)}</div>`
      );
    }
    parts.push(balloonsHtml.join(''));
  }

  // 4. Falling Confetti / Tricolor Ribbons / Petals / Snow
  if (config.showConfetti) {
    const piecesHtml: string[] = [];
    for (let i = 0; i < counts.confetti; i++) {
      const left = (seeded(i, 1.9) * 96 + 2).toFixed(1);
      const duration = (6 + seeded(i, 3.7) * 4.5).toFixed(2);
      const delay = (-seeded(i, 6.3) * 7).toFixed(2);
      const drift = Math.round((seeded(i, 8.1) > 0.5 ? 1 : -1) * (12 + seeded(i, 11.4) * 24));
      const color = colors[i % colors.length];
      piecesHtml.push(
        `<div class="mdhss-fest-piece shape-${theme.particleShape}" style="left:${left}%; background:${color}; --drift:${drift}px; animation-duration:${duration}s; animation-delay:${delay}s;"></div>`
      );
    }
    parts.push(piecesHtml.join(''));
  }

  // 5. Compact slim School Greeting Strip with subtle 20s draining bar
  if (config.showBanner || isPreview) {
    const title = config.title?.trim() || 'नव वर्ष 2027 की हार्दिक शुभकामनाएं!';
    const message =
      config.message?.trim() ||
      'माँ दुर्गा उच्चतर माध्यमिक विद्यालय, सेमरिया परिवार की ओर से मंगलकामनाएं।';
    const emoji = config.emoji?.trim() || (showFlag ? '🇮🇳' : '🎉');
    const closeLabel = isPreview ? '✕ प्रीव्यू बंद' : '✕';

    parts.push(`
      <div class="mdhss-fest-banner" role="status" style="background:${theme.bannerBg}; border-color:${theme.bannerBorder};">
        <span class="mdhss-fest-banner-emoji" aria-hidden="true">${escapeHtml(emoji)}</span>
        <div class="mdhss-fest-banner-body">
          <div class="mdhss-fest-banner-title">${escapeHtml(title)}</div>
          <div class="mdhss-fest-banner-msg">${escapeHtml(message)}</div>
        </div>
        <button type="button" class="mdhss-fest-banner-close" id="mdhssFestivalDismissBtn" aria-label="उत्सव सजावट बंद करें" title="सजावट बंद करें">
          ${closeLabel}
        </button>
        <div class="mdhss-fest-banner-progress">
          <div class="mdhss-fest-banner-progress-fill" id="mdhssFestBannerFill"></div>
        </div>
      </div>
    `);
  }

  root.innerHTML = parts.join('');
  document.body.appendChild(root);

  const fill = root.querySelector('#mdhssFestBannerFill') as HTMLElement | null;
  if (fill) {
    window.requestAnimationFrame(() => {
      fill.style.transition = `transform ${autoCloseSec * 1000}ms linear`;
      window.requestAnimationFrame(() => {
        fill.style.transform = 'scaleX(0)';
      });
    });
  }

  const dismissBtn = root.querySelector('#mdhssFestivalDismissBtn');
  if (dismissBtn) {
    dismissBtn.addEventListener('click', () => {
      if (!isPreview) {
        const ver = config.updatedAt || `${config.preset}_${config.title}`;
        safeSessionSet('mdhss_festival_dismissed_' + ver, 'true');
      }
      clearFestivalOverlay();
    });
  }

  // Auto-stop after 20 seconds (or Admin-configured autoCloseSeconds) so CPU stays idle!
  decorationAutoStopTimer = window.setTimeout(() => {
    const el = document.getElementById('mdhssFestivalRoot');
    if (el) el.remove();
    decorationAutoStopTimer = null;
    if (isPreview) {
      isFestivalPreviewActive = false;
    } else {
      const ver = config.updatedAt || `${config.preset}_${config.title}`;
      safeSessionSet('mdhss_festival_dismissed_' + ver, 'true');
    }
  }, autoCloseSec * 1000);
}

function closeSplashAndContinue(config: FestivalCelebrationConfig, isPreview: boolean) {
  if (splashCloseTimer !== null) {
    window.clearTimeout(splashCloseTimer);
    splashCloseTimer = null;
  }
  if (splashTickTimer !== null) {
    window.clearInterval(splashTickTimer);
    splashTickTimer = null;
  }
  if (splashEscHandler) {
    window.removeEventListener('keydown', splashEscHandler);
    splashEscHandler = null;
  }

  const splash = document.getElementById('mdhssFestivalSplash');
  if (splash) {
    splash.classList.remove('is-visible');
    if (splashFadeTimer !== null) window.clearTimeout(splashFadeTimer);
    splashFadeTimer = window.setTimeout(() => {
      const existing = document.getElementById('mdhssFestivalSplash');
      if (existing) existing.remove();
      splashFadeTimer = null;
    }, 200);
  }

  isFestivalSplashOpen = false;

  // Flush any Notice Popup queued behind splash
  if (splashFinishedCallback) {
    try {
      splashFinishedCallback();
    } catch {
      // ignore
    }
  }

  // Transition cleanly into the 20-second Home celebration
  if (isPreview || isOnHomePage()) {
    const hasDecorations =
      config.showBalloons ||
      config.showJhalar ||
      config.showConfetti ||
      config.showBanner ||
      shouldShowIndianFlag(config);
    if (hasDecorations) {
      renderDecorationLayer(config, isPreview);
    } else if (isPreview) {
      isFestivalPreviewActive = false;
    }
  } else if (isPreview) {
    isFestivalPreviewActive = false;
  }
}

function openFestivalSplash(config: FestivalCelebrationConfig, isPreview: boolean) {
  if (typeof document === 'undefined') return;
  if (!isPreview && !isOnHomePage()) return;

  ensureFestivalStyles();
  clearTimersOnly();

  const oldSplash = document.getElementById('mdhssFestivalSplash');
  if (oldSplash) oldSplash.remove();
  const oldRoot = document.getElementById('mdhssFestivalRoot');
  if (oldRoot) oldRoot.remove();

  const theme = FESTIVAL_THEMES[config.theme] || FESTIVAL_THEMES.royal_gold;
  const showFlag = shouldShowIndianFlag(config);
  const splashSec = getSplashSeconds(config);
  const durationMs = splashSec * 1000;
  const title = config.title?.trim() || 'नव वर्ष 2027 की हार्दिक शुभकामनाएं!';
  const message =
    config.message?.trim() ||
    'माँ दुर्गा उच्चतर माध्यमिक विद्यालय, सेमरिया परिवार की ओर से आपको व आपके परिवार को हार्दिक शुभकामनाएं।';
  const badge =
    config.badge?.trim() ||
    (showFlag ? '🇮🇳 राष्ट्रीय पर्व • MDHSSS सेमरिया' : '🎉 विशेष शुभकामनाएं • MDHSSS सेमरिया');
  const emoji = config.emoji?.trim() || (showFlag ? '🇮🇳' : '🎉');

  const splash = document.createElement('div');
  splash.id = 'mdhssFestivalSplash';
  splash.setAttribute('role', 'dialog');
  splash.setAttribute('aria-modal', 'true');
  splash.setAttribute('aria-label', title);
  splash.style.background = theme.bannerBg;

  const isMobile = typeof window !== 'undefined' && window.innerWidth <= 520;
  const flagWidth = isMobile ? 132 : 174;
  const flagHeight = isMobile ? 88 : 116;

  const heroGraphic = showFlag
    ? `
      <div class="mdhss-flag-stage">
        <div class="mdhss-flag-unit">
          <div class="mdhss-flag-pole"></div>
          <div class="mdhss-flag-cloth">${buildIndianFlagSvg(flagWidth, flagHeight)}</div>
        </div>
      </div>
    `
    : `<div class="mdhss-fs-emoji" aria-hidden="true">${escapeHtml(emoji)}</div>`;

  splash.innerHTML = `
    <div class="mdhss-fs-progress">
      <div class="mdhss-fs-progress-fill" id="mdhssFsProgressFill"></div>
    </div>
    ${config.showJhalar ? `<div class="mdhss-fs-jhalar">${buildJhalarSvg(theme.colors)}</div>` : ''}
    <div class="mdhss-fs-topbar">
      <span class="mdhss-fs-timer" id="mdhssFsTimerBadge">⏱️ ${splashSec}s</span>
      <button type="button" class="mdhss-fs-close" id="mdhssFsCloseBtn">✕ बंद करें</button>
    </div>
    <div class="mdhss-fs-content">
      <div class="mdhss-fs-badge">${escapeHtml(badge)}</div>
      ${heroGraphic}
      <h2 class="mdhss-fs-title">${escapeHtml(title)}</h2>
      <p class="mdhss-fs-message">${escapeHtml(message)}</p>
      <div class="mdhss-fs-school">माँ दुर्गा उच्चतर माध्यमिक विद्यालय, सेमरिया (रीवा, म.प्र.)</div>
    </div>
  `;

  document.body.appendChild(splash);
  isFestivalSplashOpen = true;

  const closeBtn = splash.querySelector('#mdhssFsCloseBtn');
  if (closeBtn) {
    closeBtn.addEventListener('click', () => closeSplashAndContinue(config, isPreview));
  }
  splash.addEventListener('click', (e) => {
    if (e.target === splash) closeSplashAndContinue(config, isPreview);
  });

  splashEscHandler = (e: KeyboardEvent) => {
    if (e.key === 'Escape') closeSplashAndContinue(config, isPreview);
  };
  window.addEventListener('keydown', splashEscHandler);

  window.requestAnimationFrame(() => {
    splash.classList.add('is-visible');
    const fill = document.getElementById('mdhssFsProgressFill');
    if (fill) {
      fill.style.transition = `transform ${durationMs}ms linear`;
      window.requestAnimationFrame(() => {
        fill.style.transform = 'scaleX(0)';
      });
    }
  });

  let remaining = splashSec;
  splashTickTimer = window.setInterval(() => {
    remaining -= 1;
    const badgeEl = document.getElementById('mdhssFsTimerBadge');
    if (badgeEl) badgeEl.textContent = `⏱️ ${Math.max(0, remaining)}s`;
  }, 1000);

  splashCloseTimer = window.setTimeout(() => {
    closeSplashAndContinue(config, isPreview);
  }, durationMs);
}

export function previewFestivalOverlay(config: FestivalCelebrationConfig) {
  attachPageExitListeners();
  isFestivalPreviewActive = true;
  lastRenderedFestivalSig = 'preview-' + Date.now();
  const safeCfg: FestivalCelebrationConfig = { ...config, enabled: 'true' };
  if (getSplashSeconds(safeCfg) > 0) {
    openFestivalSplash(safeCfg, true);
  } else {
    renderDecorationLayer(safeCfg, true);
  }
}

export function flushQueuedFestivalIfWaiting() {
  if (!queuedSplashConfig || isFestivalPreviewActive) return;
  const cfg = queuedSplashConfig;
  queuedSplashConfig = null;
  if (!isOnHomePage()) return;
  if (getSplashSeconds(cfg) > 0) {
    openFestivalSplash(cfg, false);
  } else {
    renderDecorationLayer(cfg, false);
  }
}

export function applyFestivalToPublicDom(
  config: FestivalCelebrationConfig | null,
  ready: boolean,
  deferBecauseSpotlightOpen = false
) {
  attachPageExitListeners();
  if (!ready) return;

  // Keep Admin's active live preview visible until dismissed or timer ends
  if (isFestivalPreviewActive) return;

  // Only show Festival Celebration on the Home page — immediately stop if user navigates away
  if (!isOnHomePage()) {
    queuedSplashConfig = null;
    clearFestivalOverlay();
    return;
  }

  if (!isValidActiveFestival(config)) {
    queuedSplashConfig = null;
    clearFestivalOverlay();
    return;
  }

  const ver = (config.updatedAt || `${config.preset}_${config.title}`).trim();
  if (safeSessionGet('mdhss_festival_dismissed_' + ver) === 'true') {
    clearFestivalOverlay();
    return;
  }

  const sig = JSON.stringify([
    config.enabled,
    config.preset,
    config.theme,
    config.emoji,
    config.badge,
    config.title,
    config.message,
    config.showBalloons,
    config.showJhalar,
    config.showConfetti,
    config.showBanner,
    config.showFlag,
    config.splashDurationSeconds,
    config.autoCloseSeconds,
    config.intensity,
    config.updatedAt,
  ]);
  if (sig === lastRenderedFestivalSig) {
    return;
  }
  lastRenderedFestivalSig = sig;

  // If 3s Social Spotlight is currently open, queue Festival splash to play right after it finishes
  if (deferBecauseSpotlightOpen) {
    queuedSplashConfig = config;
    return;
  }

  const splashKey = 'mdhss_festival_splash_seen_' + ver;
  const splashAlreadyShown =
    safeSessionGet(splashKey) === 'true' || lastSplashVersion === ver;

  if (!splashAlreadyShown && getSplashSeconds(config) > 0) {
    lastSplashVersion = ver;
    safeSessionSet(splashKey, 'true');
    openFestivalSplash(config, false);
  } else {
    renderDecorationLayer(config, false);
  }
}
