import {
  DEFAULT_GALLERY_IMAGES,
  DEFAULT_RESULT_LINK_CONFIG,
  detectSocialPlatform,
  GalleryImageItem,
  getSocialEmbedUrl,
  isValidActiveNotice,
  isValidActiveSocialSpotlight,
  normalizeSocialUrl,
  PopupNoticeConfig,
  PortalStoreSnapshot,
  ResultLinkConfig,
  SocialSpotlightConfig,
  sortWhatsAppGroups,
  TICKER_THEMES,
  TickerMarqueeConfig,
  WhatsAppGroupItem,
} from '../types/portal';
import {
  applyFestivalToPublicDom,
  flushQueuedFestivalIfWaiting,
  isFestivalSplashCurrentlyOpen,
  setOnFestivalSplashClosed,
} from './festivalOverlay';

const WA_SVG_ICON = `<svg class="wa-svg-inline" viewBox="0 0 24 24" style="width:1.15rem; height:1.15rem; fill:currentColor; vertical-align:middle;"><path d="M12.031 6.172c-3.181 0-5.767 2.586-5.768 5.766-.001 1.298.38 2.27 1.019 3.287l-.582 2.128 2.182-.573c.978.58 1.911.928 3.145.929 3.178 0 5.767-2.587 5.768-5.766.001-3.187-2.575-5.77-5.764-5.771zm3.392 8.244c-.144.405-.837.774-1.17.824-.312.045-.694.062-2.126-.525-1.704-.7-2.779-2.42-2.864-2.535-.086-.115-.691-.92-1.077-.92-.387 0-.58.077-.788.286-.208.208-.795.777-.795 1.895 0 1.118.814 2.197.928 2.35.114.153 1.589 2.426 3.849 3.401.538.232.958.371 1.286.475.541.172 1.033.148 1.423.09.435-.065 1.336-.546 1.527-1.072.191-.527.191-.979.134-1.073-.058-.094-.211-.153-.443-.269z"/><path d="M12 2C6.477 2 2 6.477 2 12c0 1.891.524 3.66 1.436 5.176L2 22l4.98-1.398A9.957 9.957 0 0 0 12 22c5.523 0 10-4.477 10-10S17.523 2 12 2zm0 18.167c-1.636 0-3.16-.487-4.437-1.326l-.318-.21-2.96.83.844-2.884-.23-.332A8.12 8.12 0 0 1 3.833 12c0-4.503 3.664-8.167 8.167-8.167 4.503 0 8.167 3.664 8.167 8.167 0 4.503-3.664 8.167-8.167 8.167z"/></svg>`;

const IG_SVG_ICON = `<svg viewBox="0 0 24 24" style="width:18px; height:18px; fill:currentColor; flex-shrink:0;"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/></svg>`;

const FB_SVG_ICON = `<svg viewBox="0 0 24 24" style="width:18px; height:18px; fill:currentColor; flex-shrink:0;"><path d="M22.675 0h-21.35c-.732 0-1.325.593-1.325 1.325v21.351c0 .731.593 1.324 1.325 1.324h11.495v-9.294h-3.128v-3.622h3.128v-2.671c0-3.1 1.893-4.788 4.659-4.788 1.325 0 2.463.099 2.795.143v3.24l-1.918.001c-1.504 0-1.795.715-1.795 1.763v2.313h3.587l-.467 3.622h-3.12v9.293h6.116c.73 0 1.323-.593 1.323-1.325v-21.35c0-.732-.593-1.325-1.325-1.325z"/></svg>`;

function escapeHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeHref(url: string): string {
  const trimmed = normalizeSocialUrl(url);
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return '#';
}

function sanitizeImageSrc(url: string | undefined): string | null {
  const trimmed = String(url || '').trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('data:image/') || trimmed.startsWith('/images/')) {
    return trimmed;
  }
  return null;
}

// ==========================================
// MEMOIZED SIGNATURES (Prevents unnecessary DOM rebuilds & marquee stutter)
// ==========================================
let lastAutoPopupVersion: string | null = null;
let lastAutoSpotlightVersion: string | null = null;
let lastRenderedGallerySig = '';
let lastRenderedWaSig = '';
let lastRenderedTickerSig = '';
let lastRenderedResultSig = '';

// Coordination between Full-Page 3-Sec Social Spotlight and Notice Popup
let isSpotlightCurrentlyOpen = false;
let pendingNoticeSnapshot: { data: PopupNoticeConfig | null; ready: boolean } | null = null;
let spotlightTickTimer: number | null = null;
let spotlightCloseTimer: number | null = null;
let spotlightFadeTimer: number | null = null;
let spotlightEscHandler: ((e: KeyboardEvent) => void) | null = null;

function flushPendingNoticeIfReady() {
  if (isSpotlightCurrentlyOpen || isFestivalSplashCurrentlyOpen()) return;
  if (pendingNoticeSnapshot) {
    const queued = pendingNoticeSnapshot;
    pendingNoticeSnapshot = null;
    applyNoticeToPublicDom(queued.data, queued.ready);
  }
}

setOnFestivalSplashClosed(() => {
  flushPendingNoticeIfReady();
});

function ensureSpotlightStyles() {
  if (typeof document === 'undefined' || document.getElementById('mdhss-spotlight-style')) return;
  const style = document.createElement('style');
  style.id = 'mdhss-spotlight-style';
  style.textContent = `
    #mdhssSocialSpotlightOverlay {
      position: fixed;
      inset: 0;
      z-index: 100005;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      font-family: 'Noto Sans Devanagari', 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
      color: #ffffff;
      opacity: 0;
      transition: opacity 0.22s ease;
      overflow: hidden;
    }
    #mdhssSocialSpotlightOverlay.is-visible {
      opacity: 1;
    }
    .mdhss-sp-progress-track {
      position: relative;
      width: 100%;
      height: 5px;
      background: rgba(255, 255, 255, 0.22);
      flex-shrink: 0;
      overflow: hidden;
    }
    .mdhss-sp-progress-fill {
      width: 100%;
      height: 100%;
      background: linear-gradient(90deg, #fde047, #ffffff, #38bdf8);
      transform-origin: left center;
      transform: scaleX(1);
      will-change: transform;
    }
    .mdhss-sp-topbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 12px 16px;
      background: rgba(15, 23, 42, 0.32);
      border-bottom: 1px solid rgba(255, 255, 255, 0.14);
      flex-shrink: 0;
    }
    .mdhss-sp-brand {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
    }
    .mdhss-sp-logo {
      width: 40px;
      height: 40px;
      border-radius: 12px;
      border: 2px solid rgba(255, 255, 255, 0.85);
      object-fit: cover;
      flex-shrink: 0;
      background: #ffffff;
    }
    .mdhss-sp-controls {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-shrink: 0;
    }
    .mdhss-sp-timer {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 6px 11px;
      border-radius: 999px;
      background: rgba(15, 23, 42, 0.65);
      border: 1px solid rgba(255, 255, 255, 0.28);
      font-size: 0.78rem;
      font-weight: 800;
      color: #fde047;
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }
    .mdhss-sp-close {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      padding: 6px 12px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.18);
      border: 1px solid rgba(255, 255, 255, 0.35);
      color: #ffffff;
      font-size: 0.78rem;
      font-weight: 800;
      cursor: pointer;
      transition: background 0.18s ease, transform 0.15s ease;
    }
    .mdhss-sp-close:hover {
      background: rgba(255, 255, 255, 0.3);
      transform: scale(1.03);
    }
    .mdhss-sp-stage {
      flex: 1;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
      overflow-y: auto;
      -webkit-overflow-scrolling: touch;
    }
    .mdhss-sp-card {
      width: 100%;
      max-width: 520px;
      background: #ffffff;
      color: #0f172a;
      border-radius: 22px;
      overflow: hidden;
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.42);
      border: 1.5px solid rgba(255, 255, 255, 0.9);
      display: flex;
      flex-direction: column;
    }
    .mdhss-sp-card-head {
      padding: 16px 18px 12px;
      text-align: center;
      border-bottom: 1px solid #f1f5f9;
    }
    .mdhss-sp-badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 12px;
      border-radius: 999px;
      font-size: 0.75rem;
      font-weight: 800;
      margin-bottom: 8px;
    }
    .mdhss-sp-title {
      font-size: clamp(1.12rem, 3.2vw, 1.42rem);
      font-weight: 800;
      color: #0f172a;
      line-height: 1.32;
      margin: 0;
    }
    .mdhss-sp-subtitle {
      font-size: 0.88rem;
      color: #475569;
      margin: 6px 0 0;
      line-height: 1.5;
    }
    .mdhss-sp-media {
      position: relative;
      background: #f8fafc;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 210px;
      max-height: 48vh;
      overflow: hidden;
    }
    .mdhss-sp-media img.mdhss-sp-poster {
      width: 100%;
      max-height: 48vh;
      object-fit: cover;
      display: block;
    }
    .mdhss-sp-embed-wrap {
      position: relative;
      width: 100%;
      height: min(46vh, 390px);
      background: linear-gradient(135deg, #f8fafc 0%, #eff6ff 100%);
    }
    .mdhss-sp-embed-fallback {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
      padding: 20px;
      gap: 10px;
      z-index: 1;
    }
    .mdhss-sp-embed-iframe {
      position: relative;
      z-index: 2;
      width: 100%;
      height: 100%;
      border: 0;
      background: transparent;
    }
    .mdhss-sp-card-foot {
      padding: 14px 18px 16px;
      background: #ffffff;
      border-top: 1px solid #f1f5f9;
      display: flex;
      flex-direction: column;
      gap: 8px;
      align-items: center;
    }
    .mdhss-sp-cta {
      width: 100%;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 12px 18px;
      border-radius: 13px;
      color: #ffffff !important;
      font-size: 0.94rem;
      font-weight: 800;
      text-decoration: none;
      box-shadow: 0 8px 20px rgba(15, 23, 42, 0.22);
      transition: transform 0.16s ease, filter 0.16s ease;
    }
    .mdhss-sp-cta:hover {
      transform: translateY(-1px);
      filter: brightness(1.06);
    }
    .mdhss-sp-hint {
      font-size: 0.74rem;
      color: #64748b;
      font-weight: 600;
      text-align: center;
    }
    @media (max-width: 520px) {
      .mdhss-sp-topbar { padding: 10px 12px; }
      .mdhss-sp-stage { padding: 12px; }
      .mdhss-sp-card-head { padding: 13px 14px 10px; }
      .mdhss-sp-card-foot { padding: 12px 14px 14px; }
    }
  `;
  document.head.appendChild(style);
}

function clearSpotlightTimers() {
  if (spotlightTickTimer !== null) {
    window.clearInterval(spotlightTickTimer);
    spotlightTickTimer = null;
  }
  if (spotlightCloseTimer !== null) {
    window.clearTimeout(spotlightCloseTimer);
    spotlightCloseTimer = null;
  }
  if (spotlightFadeTimer !== null) {
    window.clearTimeout(spotlightFadeTimer);
    spotlightFadeTimer = null;
  }
  if (spotlightEscHandler) {
    window.removeEventListener('keydown', spotlightEscHandler);
    spotlightEscHandler = null;
  }
}

export function closeSocialSpotlightOverlay() {
  clearSpotlightTimers();
  const overlay = document.getElementById('mdhssSocialSpotlightOverlay');
  if (overlay) {
    overlay.classList.remove('is-visible');
    spotlightFadeTimer = window.setTimeout(() => {
      const el = document.getElementById('mdhssSocialSpotlightOverlay');
      if (el) el.remove();
      document.body.style.overflow = '';
      isSpotlightCurrentlyOpen = false;
      flushQueuedFestivalIfWaiting();
      flushPendingNoticeIfReady();
    }, 220);
  } else {
    document.body.style.overflow = '';
    isSpotlightCurrentlyOpen = false;
    flushQueuedFestivalIfWaiting();
    flushPendingNoticeIfReady();
  }
}

function openSocialSpotlightOverlay(config: SocialSpotlightConfig, isPreview = false) {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  ensureSpotlightStyles();
  clearSpotlightTimers();

  const existing = document.getElementById('mdhssSocialSpotlightOverlay');
  if (existing) existing.remove();

  const safeUrl = sanitizeHref(config.url);
  if (safeUrl === '#') return;

  const platform = config.platform || detectSocialPlatform(safeUrl);
  const rawSeconds = Number(config.durationSeconds);
  const durationSeconds = Number.isFinite(rawSeconds) && rawSeconds >= 2 && rawSeconds <= 15 ? Math.round(rawSeconds) : 3;
  const durationMs = durationSeconds * 1000;

  const isIg = platform === 'instagram';
  const isFb = platform === 'facebook';

  const bgGradient = isIg
    ? 'linear-gradient(155deg, #1e1b4b 0%, #581c87 38%, #be185d 78%, #ea580c 100%)'
    : isFb
    ? 'linear-gradient(155deg, #0b1936 0%, #172554 45%, #1d4ed8 85%, #0284c7 100%)'
    : 'linear-gradient(155deg, #0f172a 0%, #0c4a6e 55%, #0284c7 100%)';

  const ctaBg = isIg
    ? 'linear-gradient(135deg, #f58529 0%, #dd2a7b 52%, #8134af 100%)'
    : isFb
    ? 'linear-gradient(135deg, #1877f2 0%, #1d4ed8 100%)'
    : 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)';

  const badgeBg = isIg ? '#fdf2f8' : isFb ? '#eff6ff' : '#f0f9ff';
  const badgeColor = isIg ? '#be185d' : isFb ? '#1d4ed8' : '#0369a1';
  const platformName = isIg ? 'Instagram पोस्ट' : isFb ? 'Facebook पोस्ट' : 'विशेष अपडेट';
  const platformIcon = isIg ? IG_SVG_ICON : isFb ? FB_SVG_ICON : '✨';
  const ctaLabel = isIg
    ? 'Instagram पर पूरी पोस्ट देखें ↗'
    : isFb
    ? 'Facebook पर पूरी पोस्ट देखें ↗'
    : 'पूरी पोस्ट / लिंक खोलें ↗';

  const titleText = config.title?.trim() || '🏆 विद्यालय की विशेष उपलब्धि एवं नवीनतम पोस्ट!';
  const subtitleText =
    config.subtitle?.trim() || 'माँ दुर्गा उच्चतर माध्यमिक विद्यालय, सेमरिया (रीवा) का आधिकारिक अपडेट';
  const badgeText = config.badge?.trim() || (isIg ? '📸 Instagram विशेष पोस्ट' : isFb ? '📘 Facebook विशेष पोस्ट' : '🏆 विशेष सूचना');
  const posterSrc = sanitizeImageSrc(config.imageUrl);
  const embedUrl = !posterSrc ? getSocialEmbedUrl(safeUrl) : null;

  let displayHost = '';
  try {
    displayHost = new URL(safeUrl).hostname.replace(/^www\./, '');
  } catch {
    displayHost = platformName;
  }

  let mediaMarkup = '';
  if (posterSrc) {
    mediaMarkup = `
      <div class="mdhss-sp-media">
        <img class="mdhss-sp-poster" src="${escapeHtml(posterSrc)}" alt="${escapeHtml(titleText)}" onerror="this.src='/images/school_building.svg'" />
      </div>
    `;
  } else if (embedUrl) {
    mediaMarkup = `
      <div class="mdhss-sp-embed-wrap">
        <div class="mdhss-sp-embed-fallback">
          <div style="width:56px;height:56px;border-radius:16px;background:${ctaBg};color:#fff;display:flex;align-items:center;justify-content:center;box-shadow:0 10px 24px rgba(15,23,42,0.18);">
            ${platformIcon}
          </div>
          <div style="font-size:0.95rem;font-weight:800;color:#0f172a;">${escapeHtml(platformName)} लोड हो रही है...</div>
          <div style="font-size:0.78rem;color:#64748b;max-width:300px;">सीधे पूरी पोस्ट देखने के लिए नीचे दिए बटन पर क्लिक करें।</div>
        </div>
        <iframe
          class="mdhss-sp-embed-iframe"
          src="${escapeHtml(embedUrl)}"
          title="${escapeHtml(titleText)}"
          scrolling="no"
          allowtransparency="true"
          allow="encrypted-media"
        ></iframe>
      </div>
    `;
  } else {
    mediaMarkup = `
      <div class="mdhss-sp-media" style="padding:26px 20px;background:${
        isIg
          ? 'linear-gradient(135deg, #fdf2f8 0%, #fff7ed 50%, #faf5ff 100%)'
          : isFb
          ? 'linear-gradient(135deg, #eff6ff 0%, #e0f2fe 100%)'
          : 'linear-gradient(135deg, #f0f9ff 0%, #f8fafc 100%)'
      };">
        <div style="display:flex;flex-direction:column;align-items:center;text-align:center;gap:12px;">
          <div style="width:72px;height:72px;border-radius:20px;background:${ctaBg};color:#ffffff;display:flex;align-items:center;justify-content:center;box-shadow:0 14px 28px rgba(15,23,42,0.22);transform:scale(1.1);">
            ${platformIcon}
          </div>
          <div style="font-size:0.84rem;font-weight:800;color:${badgeColor};background:#ffffff;padding:5px 14px;border-radius:999px;border:1px solid #e2e8f0;box-shadow:0 2px 8px rgba(15,23,42,0.06);">
            🔗 ${escapeHtml(displayHost)}
          </div>
          <div style="font-size:0.84rem;color:#334155;font-weight:600;max-width:360px;line-height:1.55;">
            MDHSSS सेमरिया की यह विशेष पोस्ट व उपलब्धि देखने के लिए नीचे दिए बटन पर टैप करें।
          </div>
        </div>
      </div>
    `;
  }

  const overlay = document.createElement('div');
  overlay.id = 'mdhssSocialSpotlightOverlay';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', titleText);
  overlay.style.background = bgGradient;

  overlay.innerHTML = `
    <div class="mdhss-sp-progress-track">
      <div class="mdhss-sp-progress-fill" id="mdhssSpProgressFill"></div>
    </div>

    <div class="mdhss-sp-topbar">
      <div class="mdhss-sp-brand">
        <img class="mdhss-sp-logo" src="/images/school_logo.jpg" alt="MDHSSS" onerror="this.onerror=null;this.src='/images/school_building.svg';" />
        <div style="min-width:0;">
          <div style="font-size:0.88rem;font-weight:800;color:#ffffff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
            MDHSSS • माँ दुर्गा उ.मा.वि. सेमरिया
          </div>
          <div style="font-size:0.72rem;color:rgba(255,255,255,0.85);font-weight:600;display:flex;align-items:center;gap:5px;">
            <span>${isPreview ? '👁️ प्रीव्यू मोड' : '✨ विशेष उपलब्धि / सोशल अपडेट'}</span>
          </div>
        </div>
      </div>

      <div class="mdhss-sp-controls">
        <span class="mdhss-sp-timer" id="mdhssSpTimerBadge">⏱️ ${durationSeconds}s</span>
        <button type="button" class="mdhss-sp-close" id="mdhssSpCloseBtn" aria-label="बंद करें">
          ✕ बंद करें
        </button>
      </div>
    </div>

    <div class="mdhss-sp-stage" id="mdhssSpStage">
      <div class="mdhss-sp-card">
        <div class="mdhss-sp-card-head">
          <div class="mdhss-sp-badge" style="background:${badgeBg};color:${badgeColor};">
            ${escapeHtml(badgeText)}
          </div>
          <h2 class="mdhss-sp-title">${escapeHtml(titleText)}</h2>
          <p class="mdhss-sp-subtitle">${escapeHtml(subtitleText)}</p>
        </div>

        ${mediaMarkup}

        <div class="mdhss-sp-card-foot">
          <a
            href="${escapeHtml(safeUrl)}"
            target="_blank"
            rel="noopener noreferrer"
            class="mdhss-sp-cta"
            id="mdhssSpCtaLink"
            style="background:${ctaBg};"
          >
            ${platformIcon}
            <span>${escapeHtml(ctaLabel)}</span>
          </a>
          <div class="mdhss-sp-hint" id="mdhssSpHintText">
            यह स्क्रीन ${durationSeconds} सेकंड में स्वतः बंद हो जाएगी
          </div>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);
  document.body.style.overflow = 'hidden';
  isSpotlightCurrentlyOpen = true;

  // Bind close actions
  const closeBtn = overlay.querySelector('#mdhssSpCloseBtn');
  if (closeBtn) {
    closeBtn.addEventListener('click', () => closeSocialSpotlightOverlay());
  }
  const ctaLink = overlay.querySelector('#mdhssSpCtaLink');
  if (ctaLink) {
    ctaLink.addEventListener('click', () => closeSocialSpotlightOverlay());
  }
  const stage = overlay.querySelector('#mdhssSpStage');
  if (stage) {
    stage.addEventListener('click', (e) => {
      if (e.target === stage) closeSocialSpotlightOverlay();
    });
  }

  spotlightEscHandler = (e: KeyboardEvent) => {
    if (e.key === 'Escape') closeSocialSpotlightOverlay();
  };
  window.addEventListener('keydown', spotlightEscHandler);

  // Trigger smooth entrance + top ad progress bar drain
  window.requestAnimationFrame(() => {
    overlay.classList.add('is-visible');
    const fill = document.getElementById('mdhssSpProgressFill');
    if (fill) {
      fill.style.transition = `transform ${durationMs}ms linear`;
      window.requestAnimationFrame(() => {
        fill.style.transform = 'scaleX(0)';
      });
    }
  });

  // Live 1-second countdown badge update
  let remaining = durationSeconds;
  spotlightTickTimer = window.setInterval(() => {
    remaining -= 1;
    const badge = document.getElementById('mdhssSpTimerBadge');
    const hint = document.getElementById('mdhssSpHintText');
    if (remaining > 0) {
      if (badge) badge.textContent = `⏱️ ${remaining}s`;
      if (hint) hint.textContent = `यह स्क्रीन ${remaining} सेकंड में स्वतः बंद हो जाएगी`;
    } else if (badge) {
      badge.textContent = '⏱️ 0s';
    }
  }, 1000);

  // Exact auto-close timer
  spotlightCloseTimer = window.setTimeout(() => {
    closeSocialSpotlightOverlay();
  }, durationMs);
}

export function previewSocialSpotlightInPublicOverlay(config: SocialSpotlightConfig) {
  openSocialSpotlightOverlay(config, true);
}

export function applySocialSpotlightToPublicDom(
  spotlightData: SocialSpotlightConfig | null,
  ready: boolean
) {
  // Never display anything before Firebase Firestore verifies
  if (!ready) return;

  if (!isValidActiveSocialSpotlight(spotlightData)) {
    return;
  }

  // Only show on public home screen, never interrupt Admin Panel or direct subpages
  const currentPage = (window as any)._currentAppPage || '';
  const rawHash = (window.location.hash || '').replace(/^#/, '').trim().toLowerCase();
  const isHomeScreen =
    currentPage === 'home' ||
    (!currentPage && (!rawHash || rawHash === 'home'));
  if (!isHomeScreen) return;

  const spotlightVer = (spotlightData.updatedAt || spotlightData.url || 'sp-v1').trim();
  const sessionKey = 'mdhss_social_spotlight_seen_' + spotlightVer;
  let alreadyShownThisVisit = false;
  try {
    alreadyShownThisVisit = sessionStorage.getItem(sessionKey) === 'true';
  } catch {
    alreadyShownThisVisit = false;
  }

  if (alreadyShownThisVisit || lastAutoSpotlightVersion === spotlightVer) {
    return;
  }

  lastAutoSpotlightVersion = spotlightVer;
  try {
    sessionStorage.setItem(sessionKey, 'true');
  } catch {
    // ignore storage errors
  }

  openSocialSpotlightOverlay(spotlightData, false);
}

export function applyNoticeToPublicDom(noticeData: PopupNoticeConfig | null, ready: boolean) {
  const modalEl = document.getElementById('firstTimeNoticeModal');
  const bellPulse = document.getElementById('navBellPulseDot');

  // Never flash unverified notice before Firestore check completes
  if (!ready) {
    if (modalEl && !(window as any)._manualNoticeModalOpen) {
      modalEl.style.display = 'none';
    }
    return;
  }

  if (!isValidActiveNotice(noticeData)) {
    if (modalEl && !(window as any)._manualNoticeModalOpen) {
      modalEl.style.display = 'none';
    }
    if (bellPulse) bellPulse.style.display = 'none';
    return;
  }

  // Populate notice modal fields safely via textContent
  const badgeEl = document.getElementById('firstNoticeBadge');
  const titleEl = document.getElementById('firstNoticeTitle');
  const bodyEl = document.getElementById('firstNoticeBodyText');
  const highlightsEl = document.getElementById('firstNoticeHighlights');
  const helplineEl = document.getElementById('firstNoticeHelpline');
  const btnEl = document.getElementById('firstNoticeActionBtn');

  if (badgeEl) badgeEl.textContent = noticeData.badge?.trim() || '🔔 आवश्यक सूचना';
  if (titleEl) titleEl.textContent = noticeData.title?.trim() || '';

  if (bodyEl) {
    if (noticeData.body?.trim()) {
      bodyEl.textContent = noticeData.body.trim();
      bodyEl.style.display = 'block';
    } else {
      bodyEl.textContent = '';
      bodyEl.style.display = 'none';
    }
  }

  if (highlightsEl) {
    if (noticeData.highlights?.trim()) {
      highlightsEl.textContent = noticeData.highlights.trim();
      highlightsEl.style.display = 'block';
    } else {
      highlightsEl.textContent = '';
      highlightsEl.style.display = 'none';
    }
  }

  if (helplineEl) {
    if (noticeData.helpline?.trim()) {
      helplineEl.textContent = noticeData.helpline.trim();
      helplineEl.style.display = 'flex';
    } else {
      helplineEl.textContent = '';
      helplineEl.style.display = 'none';
    }
  }

  if (btnEl) {
    if (noticeData.btnText?.trim()) {
      btnEl.textContent = noticeData.btnText.trim();
      btnEl.style.display = 'inline-flex';
    } else {
      btnEl.textContent = '';
      btnEl.style.display = 'none';
    }
  }

  const noticeVer = (noticeData.updatedAt || noticeData.title || 'v1').trim();
  let lastSeenVer: string | null = null;
  let sessionDismissed: string | null = null;
  try {
    lastSeenVer = localStorage.getItem('mdhss_notice_last_seen_ver');
    sessionDismissed = sessionStorage.getItem('mdhss_notice_dismissed_' + noticeVer);
  } catch {
    // ignore storage errors
  }
  const isNewOrUpdated = lastSeenVer !== noticeVer;

  if (bellPulse) {
    bellPulse.style.display = isNewOrUpdated ? 'block' : 'none';
  }

  // Only auto-open popup when user is NOT actively editing inside Admin Panel
  const currentPage = (window as any)._currentAppPage || '';
  const rawHash = (window.location.hash || '').replace(/^#/, '').trim().toLowerCase();
  if (currentPage === 'admin' || rawHash === 'admin') return;

  // If 3-second Social Spotlight or 3-second Festival Big Splash is displaying, queue notice until finished
  if (isSpotlightCurrentlyOpen || isFestivalSplashCurrentlyOpen()) {
    pendingNoticeSnapshot = { data: noticeData, ready };
    return;
  }

  if ((sessionDismissed !== 'true' || isNewOrUpdated) && lastAutoPopupVersion !== noticeVer) {
    lastAutoPopupVersion = noticeVer;
    if (modalEl) {
      modalEl.style.display = 'flex';
    }
  }
}

export function previewNoticeInPublicModal(noticeData: PopupNoticeConfig) {
  (window as any)._manualNoticeModalOpen = true;
  const badgeEl = document.getElementById('firstNoticeBadge');
  const titleEl = document.getElementById('firstNoticeTitle');
  const bodyEl = document.getElementById('firstNoticeBodyText');
  const highlightsEl = document.getElementById('firstNoticeHighlights');
  const helplineEl = document.getElementById('firstNoticeHelpline');
  const btnEl = document.getElementById('firstNoticeActionBtn');

  if (badgeEl) badgeEl.textContent = noticeData.badge?.trim() || '🔔 आवश्यक सूचना';
  if (titleEl) titleEl.textContent = noticeData.title?.trim() || 'माँ दुर्गा उच्चतर माध्यमिक विद्यालय सेमरिया';

  if (bodyEl) {
    bodyEl.textContent = noticeData.body?.trim() || '';
    bodyEl.style.display = noticeData.body?.trim() ? 'block' : 'none';
  }
  if (highlightsEl) {
    highlightsEl.textContent = noticeData.highlights?.trim() || '';
    highlightsEl.style.display = noticeData.highlights?.trim() ? 'block' : 'none';
  }
  if (helplineEl) {
    helplineEl.textContent = noticeData.helpline?.trim() || '';
    helplineEl.style.display = noticeData.helpline?.trim() ? 'flex' : 'none';
  }
  if (btnEl) {
    btnEl.textContent = noticeData.btnText?.trim() || '';
    btnEl.style.display = noticeData.btnText?.trim() ? 'inline-flex' : 'none';
  }

  const modalEl = document.getElementById('firstTimeNoticeModal');
  if (modalEl) modalEl.style.display = 'flex';
}

export function applyTickerToPublicDom(tickerData: TickerMarqueeConfig | null, ready: boolean) {
  const bar = document.getElementById('portalMarqueeBar');
  if (!bar) return;

  const currentPage = (window as any)._currentAppPage || '';
  const rawHash = (window.location.hash || '').replace(/^#/, '').trim().toLowerCase();
  if (
    currentPage === 'admin' ||
    currentPage === 'teacher' ||
    rawHash === 'admin' ||
    rawHash === 'teacher'
  ) {
    bar.style.setProperty('display', 'none', 'important');
    lastRenderedTickerSig = 'hidden:' + (currentPage || rawHash);
    return;
  }

  if (!ready || !tickerData || tickerData.enabled === 'false' || !tickerData.text || !tickerData.text.trim()) {
    bar.style.display = 'none';
    lastRenderedTickerSig = 'off';
    return;
  }

  const sig = JSON.stringify({
    page: currentPage,
    tag: tickerData.tag,
    text: tickerData.text,
    speed: tickerData.speed,
    theme: tickerData.theme,
    action: tickerData.clickAction,
  });
  if (sig === lastRenderedTickerSig) return;
  lastRenderedTickerSig = sig;

  bar.style.display = 'flex';

  const tagEl = document.getElementById('portalMarqueeTag');
  const tagTextEl = document.getElementById('portalMarqueeTagText');
  const textEl = document.getElementById('portalMarqueeText');

  if (tagTextEl) {
    tagTextEl.textContent = tickerData.tag?.trim() || '🔔 प्रवेश सूचना';
  }

  if (textEl) {
    textEl.textContent = tickerData.text.trim();
    let duration = '52s';
    if (tickerData.speed === 'slow') duration = '80s';
    else if (tickerData.speed === 'fast') duration = '32s';
    textEl.style.animationDuration = duration;
  }

  const theme = TICKER_THEMES[tickerData.theme] || TICKER_THEMES.red;
  bar.style.background = theme.bar;
  if (tagEl) tagEl.style.background = theme.tag;
  bar.dataset.clickAction = tickerData.clickAction || 'admission';
}

export function applyWhatsAppGroupsToPublicDom(groups: WhatsAppGroupItem[], ready: boolean) {
  const grid = document.getElementById('publicWhatsAppCardsGrid');
  if (!grid) return;

  if (!ready) {
    if (lastRenderedWaSig === 'loading') return;
    lastRenderedWaSig = 'loading';
    grid.innerHTML = `
      <div style="grid-column: 1 / -1; text-align:center; padding:1.75rem 1.25rem; background:#f0fdf4; border:1.5px solid #86efac; border-radius:12px; color:#166534;">
        <div style="font-size:1.8rem; margin-bottom:6px;">☁️</div>
        <strong style="font-size:1rem;">नवीनतम व्हाट्सएप ग्रुप लिंक लोड किए जा रहे हैं...</strong>
        <div style="font-size:0.8rem; color:#15803d; margin-top:4px;">कृपया एक पल प्रतीक्षा करें, डेटा लोड हो रहा है।</div>
      </div>
    `;
    return;
  }

  const activeGroups = sortWhatsAppGroups(groups).filter((g) => g.status !== 'inactive');
  const sig = JSON.stringify(activeGroups.map((g) => [g.id, g.className, g.badge, g.sub, g.link, g.btnText, g.status]));
  if (sig === lastRenderedWaSig) return;
  lastRenderedWaSig = sig;

  if (activeGroups.length === 0) {
    grid.innerHTML =
      '<div style="grid-column: 1 / -1; text-align:center; padding:2.5rem; color:#64748b; background:#f8fafc; border-radius:12px; border:1px dashed #cbd5e1;">वर्तमान में कोई व्हाट्सएप ग्रुप लिंक सक्रिय नहीं है। कृपया स्कूल हेल्पलाइन पर संपर्क करें।</div>';
    return;
  }

  grid.innerHTML = activeGroups
    .map((item) => {
      const isCare = item.isCare || item.id === 'wa-helpline';
      const cardStyle = isCare ? 'background:#f0fdf4; border: 1.5px solid #86efac;' : '';
      const bubbleStyle = isCare ? 'background: linear-gradient(135deg, #16a34a, #15803d);' : '';
      const btnStyle = isCare ? 'background: linear-gradient(135deg, #16a34a, #15803d);' : '';
      const btnText = escapeHtml(
        item.btnText || (isCare ? 'Chat on WhatsApp ↗' : `Join ${item.className || 'Group'} ↗`)
      );
      const safeHref = escapeHtml(sanitizeHref(item.link));

      return `
        <div class="wa-class-card" style="${cardStyle}">
          <div class="wa-icon-bubble" style="${bubbleStyle}">${escapeHtml(item.badge || 'WA')}</div>
          <h4 class="wa-class-title">${escapeHtml(item.className || 'WhatsApp Group')}</h4>
          <p class="wa-class-sub">${escapeHtml(item.sub || 'आधिकारिक ग्रुप')}</p>
          <a href="${safeHref}" target="_blank" rel="noopener noreferrer" class="btn-join-wa" style="${btnStyle}">
            ${WA_SVG_ICON}
            ${btnText}
          </a>
        </div>
      `;
    })
    .join('');
}

export function applyGalleryToPublicDom(customImages: GalleryImageItem[]) {
  const track = document.getElementById('galleryTrack');
  if (!track) return;

  const validCustom = Array.isArray(customImages) ? customImages : [];
  const sig = JSON.stringify(validCustom.map((img) => [img.id, img.title, img.tag, img.url?.slice(0, 60)]));
  if (sig === lastRenderedGallerySig && track.children.length > 0) return;
  lastRenderedGallerySig = sig;

  const allImages = [...validCustom, ...DEFAULT_GALLERY_IMAGES];
  const loopImages = [...allImages, ...allImages];

  track.innerHTML = loopImages
    .map((img) => {
      const safeUrl = escapeHtml(img.url || '/images/school_building.svg');
      const safeTitle = escapeHtml(img.title || 'स्कूल फोटो');
      const safeTag = escapeHtml(img.tag || '📸 फोटो');
      const safeDesc = escapeHtml(img.desc || '');
      return `
        <div class="gallery-card" data-preview-url="${safeUrl}" data-preview-title="${safeTitle}" onclick="window.openGalleryLightbox && window.openGalleryLightbox(this.dataset.previewUrl, this.dataset.previewTitle)">
          <div class="gallery-img-box">
            <img src="${safeUrl}" alt="${safeTitle}" loading="lazy" decoding="async" onerror="this.src='/images/school_building.svg'">
            <span class="gallery-tag-pill">${safeTag}</span>
          </div>
          <div class="gallery-info">
            <h4 class="gallery-title">${safeTitle}</h4>
            <p class="gallery-desc">${safeDesc}</p>
          </div>
        </div>
      `;
    })
    .join('');
}

export function applyResultLinkToPublicDom(config: ResultLinkConfig | null) {
  const merged: ResultLinkConfig = {
    ...DEFAULT_RESULT_LINK_CONFIG,
    ...(config || {}),
  };
  if (merged.url && merged.url.includes('online.edumentsolution.com')) {
    merged.url = DEFAULT_RESULT_LINK_CONFIG.url;
  }

  const sig = JSON.stringify([merged.url, merged.btnText, merged.tag, merged.note]);
  if (sig === lastRenderedResultSig) return;
  lastRenderedResultSig = sig;

  const displayUrl = document.getElementById('portalResultUrlDisplay');
  const mainBtn = document.getElementById('portalResultMainBtn') as HTMLAnchorElement | null;
  const btnLabel = document.getElementById('portalResultBtnLabel');
  const tagEl = document.getElementById('portalResultTag');
  const noteEl = document.getElementById('portalResultNote');
  const navResultLink = document.getElementById('navResultLinkDirect') as HTMLAnchorElement | null;

  if (displayUrl) displayUrl.textContent = merged.url;
  if (mainBtn) mainBtn.href = merged.url;
  if (btnLabel) btnLabel.textContent = merged.btnText;
  if (tagEl) tagEl.textContent = merged.tag;
  if (noteEl) noteEl.textContent = merged.note;
  if (navResultLink) navResultLink.href = merged.url;

  ['heroStudentLoginLink', 'hubStudentLoginLink', 'drawerResultLinkDirect'].forEach((id) => {
    const el = document.getElementById(id) as HTMLAnchorElement | null;
    if (el) el.href = merged.url;
  });
}

export function syncAllPublicDom(snapshot: PortalStoreSnapshot) {
  // 1. Social Spotlight (if active) plays first
  applySocialSpotlightToPublicDom(snapshot.socialSpotlight, snapshot.ready.socialSpotlight);
  // 2. Festival 3s Big Splash + 20s Home Decoration (waits cleanly if Spotlight is open)
  applyFestivalToPublicDom(
    snapshot.festivalCelebration,
    snapshot.ready.festivalCelebration,
    isSpotlightCurrentlyOpen
  );
  // 3. Notice Popup (waits cleanly if Spotlight or Festival splash is open)
  applyNoticeToPublicDom(snapshot.popupNotice, snapshot.ready.popupNotice);
  applyTickerToPublicDom(snapshot.tickerMarquee, snapshot.ready.tickerMarquee);
  applyWhatsAppGroupsToPublicDom(snapshot.whatsappGroups, snapshot.ready.whatsappGroups);
  applyGalleryToPublicDom(snapshot.galleryImages);
  applyResultLinkToPublicDom(snapshot.resultLinkConfig);
}

// Clean in-page lightbox for gallery clicks (avoids blocked window.open popups in iframes)
if (typeof window !== 'undefined') {
  (window as any).openGalleryLightbox = (url: string, title: string) => {
    if (!url) return;
    let overlay = document.getElementById('mdhssGalleryLightbox');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'mdhssGalleryLightbox';
      overlay.style.cssText =
        'position:fixed;inset:0;background:rgba(15,23,42,0.88);z-index:999999;display:flex;align-items:center;justify-content:center;padding:16px;';
      overlay.onclick = (e) => {
        if (e.target === overlay && overlay) overlay.style.display = 'none';
      };
      document.body.appendChild(overlay);
    }
    overlay.innerHTML = `
      <div style="background:#ffffff;border-radius:16px;max-width:680px;width:100%;overflow:hidden;box-shadow:0 20px 50px rgba(0,0,0,0.4);">
        <div style="display:flex;align-items:center;justify-content:space-between;padding:12px 16px;background:#0f172a;color:#ffffff;">
          <strong style="font-size:0.95rem;">${escapeHtml(title || 'विद्यालय गैलरी')}</strong>
          <button type="button" onclick="document.getElementById('mdhssGalleryLightbox').style.display='none'" style="background:rgba(255,255,255,0.15);border:none;color:#ffffff;width:30px;height:30px;border-radius:8px;cursor:pointer;font-weight:700;">✕</button>
        </div>
        <div style="padding:12px;background:#f8fafc;display:flex;align-items:center;justify-content:center;">
          <img src="${escapeHtml(url)}" alt="${escapeHtml(title || '')}" style="max-height:70vh;max-width:100%;border-radius:10px;object-fit:contain;" onerror="this.src='/images/school_building.svg'" />
        </div>
      </div>
    `;
    overlay.style.display = 'flex';
  };
}
