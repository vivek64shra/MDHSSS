import React, { useEffect, useState } from 'react';
import {
  Clock,
  ExternalLink,
  Eye,
  Image as ImageIcon,
  Link2,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  deleteSettingFromCloud,
  fetchSettingFromCloud,
  saveSettingToCloud,
  usePortalStore,
} from '../../../firebase';
import {
  compressImageToTargetSize,
  detectSocialPlatform,
  getSocialEmbedUrl,
  isValidActiveSocialSpotlight,
  normalizeSocialUrl,
  SocialSpotlightConfig,
} from '../../../types/portal';
import { previewSocialSpotlightInPublicOverlay } from '../../../services/publicSyncBridge';
import { ConfirmDialogState } from '../AdminUiHelpers';

interface Props {
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
  onConfirm: (dialog: ConfirmDialogState) => void;
}

const EMPTY_SPOTLIGHT: SocialSpotlightConfig = {
  enabled: 'true',
  platform: 'instagram',
  url: '',
  title: '',
  subtitle: '',
  badge: '🏆 विशेष उपलब्धि',
  imageUrl: '',
  durationSeconds: 3,
};

export default function SocialSpotlightTab({ onToast, onConfirm }: Props) {
  const { socialSpotlight, ready } = usePortalStore();
  const [form, setForm] = useState<SocialSpotlightConfig>(EMPTY_SPOTLIGHT);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [compressing, setCompressing] = useState(false);

  useEffect(() => {
    if (socialSpotlight && socialSpotlight.url) {
      setForm({
        ...EMPTY_SPOTLIGHT,
        ...socialSpotlight,
        durationSeconds: Number(socialSpotlight.durationSeconds) || 3,
      });
    } else if (ready.socialSpotlight && !socialSpotlight) {
      setForm(EMPTY_SPOTLIGHT);
    }
  }, [socialSpotlight, ready.socialSpotlight]);

  const isLive = isValidActiveSocialSpotlight(socialSpotlight);
  const detectedPlatform = detectSocialPlatform(form.url);
  const hasEmbedPreview = Boolean(getSocialEmbedUrl(form.url));

  const handleUrlChange = (nextUrl: string) => {
    const plat = detectSocialPlatform(nextUrl);
    setForm((prev) => ({
      ...prev,
      url: nextUrl,
      platform: plat,
      badge:
        prev.badge === '🏆 विशेष उपलब्धि' ||
        prev.badge === '📸 Instagram विशेष पोस्ट' ||
        prev.badge === '📘 Facebook विशेष पोस्ट'
          ? plat === 'instagram'
            ? '📸 Instagram विशेष पोस्ट'
            : plat === 'facebook'
            ? '📘 Facebook विशेष पोस्ट'
            : '🏆 विशेष उपलब्धि'
          : prev.badge,
    }));
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCompressing(true);
    try {
      const result = await compressImageToTargetSize(file, 24);
      setForm((prev) => ({ ...prev, imageUrl: result.base64 }));
      onToast('success', `🖼️ पोस्टर फोटो तैयार (${result.sizeKb} KB — तेज़ लोडिंग के लिए ऑप्टिमाइज़्ड)`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'फोटो अपलोड में त्रुटि आई।');
    } finally {
      setCompressing(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUrl = normalizeSocialUrl(form.url);
    if (!cleanUrl || !/^https?:\/\//i.test(cleanUrl)) {
      onToast('error', 'कृपया एक वैध Instagram या Facebook लिंक (https://...) दर्ज करें।');
      return;
    }

    const platform = detectSocialPlatform(cleanUrl);
    const durationSeconds = Math.min(15, Math.max(2, Number(form.durationSeconds) || 3));

    setSaving(true);
    try {
      const payload: SocialSpotlightConfig = {
        enabled: form.enabled,
        platform,
        url: cleanUrl,
        title: form.title.trim() || '🏆 विद्यालय की नई उपलब्धि / विशेष पोस्ट!',
        subtitle:
          form.subtitle.trim() ||
          'माँ दुर्गा उच्चतर माध्यमिक विद्यालय, सेमरिया (रीवा) की नवीनतम झलक देखें',
        badge:
          form.badge.trim() ||
          (platform === 'instagram'
            ? '📸 Instagram विशेष पोस्ट'
            : platform === 'facebook'
            ? '📘 Facebook विशेष पोस्ट'
            : '🏆 विशेष उपलब्धि'),
        imageUrl: form.imageUrl?.trim() || '',
        durationSeconds,
        updatedAt: new Date().toISOString(),
      };

      // Ensure freshly published spotlight plays immediately on next home visit
      sessionStorage.removeItem('mdhss_social_spotlight_seen_' + payload.updatedAt);

      const ok = await saveSettingToCloud('social_spotlight', payload);
      if (ok) {
        onToast(
          'success',
          `✅ सोशल स्पॉटलाइट सुरक्षित हो गया — होम स्क्रीन पर विजिट करते ही ${durationSeconds} सेकंड के लिए फुल-पेज दिखेगा!`
        );
      } else {
        onToast('info', '⚠️ ऑफलाइन मोड: सेटिंग स्थानीय कैश में सुरक्षित है, इंटरनेट मिलते ही सिंक होगी।');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    onConfirm({
      title: 'सोशल स्पॉटलाइट स्थायी रूप से हटाएं?',
      message:
        'क्या आप निश्चित हैं कि आप Firebase से इस Instagram / Facebook फुल-पेज स्पॉटलाइट को हटाना चाहते हैं?\n\nहटाने के बाद वेबसाइट खोलने पर यह नहीं दिखेगा।',
      confirmLabel: '🗑️ हाँ, Firebase से हटाएं',
      danger: true,
      onConfirm: async () => {
        const ok = await deleteSettingFromCloud('social_spotlight');
        setForm(EMPTY_SPOTLIGHT);
        if (ok) {
          onToast('success', '🗑️ सोशल स्पॉटलाइट Firebase से हटा दिया गया है।');
        } else {
          onToast('error', 'हटाने में समस्या आई, कृपया पुनः प्रयास करें।');
        }
      },
    });
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await fetchSettingFromCloud('social_spotlight');
    setRefreshing(false);
    onToast('info', '🔄 नवीनतम सोशल स्पॉटलाइट स्थिति रीफ्रेश हो गई।');
  };

  const handlePreview = () => {
    const cleanUrl = normalizeSocialUrl(form.url);
    if (!cleanUrl || !/^https?:\/\//i.test(cleanUrl)) {
      onToast('error', 'प्रीव्यू देखने के लिए पहले Instagram या Facebook लिंक पेस्ट करें।');
      return;
    }
    previewSocialSpotlightInPublicOverlay({
      ...form,
      url: cleanUrl,
      platform: detectSocialPlatform(cleanUrl),
      enabled: 'true',
      durationSeconds: Math.min(15, Math.max(2, Number(form.durationSeconds) || 3)),
    });
  };

  return (
    <div className="space-y-5">
      {/* Live Status Card */}
      <div className="bg-white rounded-xl border border-pink-200 p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                isLive ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
              }`}
            />
            <h3 className="text-sm font-extrabold text-slate-900 m-0">
              सक्रिय फुल-पेज सोशल स्पॉटलाइट स्थिति (Insta / FB)
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-pink-50 hover:bg-pink-100 text-pink-700 border border-pink-200 rounded-lg cursor-pointer transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              रीफ्रेश
            </button>
            {socialSpotlight && (
              <button
                type="button"
                onClick={handleDelete}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-lg cursor-pointer transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Firebase से हटाएं
              </button>
            )}
          </div>
        </div>

        {!ready.socialSpotlight ? (
          <div className="text-sm text-slate-500 py-2">☁️ नवीनतम स्थिति लोड हो रही है...</div>
        ) : !isLive ? (
          <div className="flex items-start gap-2.5 text-slate-600">
            <span className="text-lg">⚪</span>
            <div>
              <div className="text-sm font-bold text-slate-900">
                अभी कोई Instagram / Facebook स्पॉटलाइट सक्रिय नहीं है
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                नीचे Instagram या Facebook का लिंक डालकर सेव करें — वेबसाइट खोलते ही होम स्क्रीन पर 3 सेकंड का फुल-पेज एड-स्टाइल स्पॉटलाइट अपने आप दिखेगा और बंद हो जाएगा।
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <div className="text-[11px] font-bold text-slate-500">शीर्षक / उपलब्धि</div>
                <div className="text-sm font-extrabold text-pink-700">{socialSpotlight.title}</div>
              </div>
              <div>
                <div className="text-[11px] font-bold text-slate-500">प्लेटफॉर्म व समय</div>
                <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                  <span
                    className={`px-2 py-0.5 text-xs font-bold rounded-md ${
                      socialSpotlight.platform === 'instagram'
                        ? 'bg-pink-100 text-pink-800'
                        : socialSpotlight.platform === 'facebook'
                        ? 'bg-blue-100 text-blue-800'
                        : 'bg-sky-100 text-sky-800'
                    }`}
                  >
                    {socialSpotlight.platform === 'instagram'
                      ? '📸 Instagram'
                      : socialSpotlight.platform === 'facebook'
                      ? '📘 Facebook'
                      : '🔗 Web Link'}
                  </span>
                  <span className="px-2 py-0.5 text-xs font-bold rounded-md bg-amber-100 text-amber-800">
                    ⏱️ {socialSpotlight.durationSeconds || 3} सेकंड Auto-Close
                  </span>
                </div>
              </div>
              <div>
                <div className="text-[11px] font-bold text-slate-500">अंतिम अपडेट</div>
                <div className="text-xs font-semibold text-slate-700">
                  {socialSpotlight.updatedAt
                    ? new Date(socialSpotlight.updatedAt).toLocaleString('hi-IN')
                    : 'सक्रिय'}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-slate-50 border border-slate-200 rounded-lg p-2.5">
              <span className="truncate text-slate-700 font-mono max-w-full sm:max-w-[75%]">
                🔗 {socialSpotlight.url}
              </span>
              <a
                href={normalizeSocialUrl(socialSpotlight.url)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-bold text-sky-700 hover:underline shrink-0"
              >
                लिंक खोलें <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        )}
      </div>

      {/* Editor Form */}
      <form
        onSubmit={handleSave}
        className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4"
      >
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 flex-wrap">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-pink-600" />
            <h4 className="text-base font-extrabold text-slate-900 m-0">
              Instagram / Facebook उपलब्धि स्पॉटलाइट सेट करें (3-Sec Full Page)
            </h4>
          </div>
          {form.url.trim() && (
            <span
              className={`px-2.5 py-1 rounded-full text-xs font-extrabold ${
                detectedPlatform === 'instagram'
                  ? 'bg-pink-100 text-pink-800'
                  : detectedPlatform === 'facebook'
                  ? 'bg-blue-100 text-blue-800'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              {detectedPlatform === 'instagram'
                ? '📸 Instagram लिंक पहचाना गया'
                : detectedPlatform === 'facebook'
                ? '📘 Facebook लिंक पहचाना गया'
                : '🌐 वेब लिंक'}
            </span>
          )}
        </div>

        {/* URL Input (Main Required Field) */}
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            Instagram या Facebook पोस्ट / रील / पेज लिंक (URL) *
          </label>
          <div className="relative">
            <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="url"
              required
              value={form.url}
              onChange={(e) => handleUrlChange(e.target.value)}
              placeholder="https://www.instagram.com/p/... या https://www.facebook.com/..."
              className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-pink-500 font-mono"
            />
          </div>
          <p className="text-[11px] text-slate-500 mt-1 mb-0">
            {form.url.trim()
              ? hasEmbedPreview
                ? '✅ यह पोस्ट सीधे फुल-पेज प्रीव्यू कार्ड में एम्बेड होगी और "पूरी पोस्ट देखें" बटन से खुलेगी।'
                : '✅ यह लिंक आकर्षक फुल-पेज उपलब्धि कार्ड + सीधे ओपन बटन के साथ 3 सेकंड के लिए खुलेगा (नीचे पोस्टर फोटो भी जोड़ सकते हैं)।'
              : 'केवल Instagram या Facebook का लिंक पेस्ट करके सेव कर दें — बाकी सब अपने आप सेट हो जाएगा!'}
          </p>
        </div>

        {/* Status & Duration Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              प्रदर्शन स्थिति (Display Status)
            </label>
            <select
              value={form.enabled}
              onChange={(e) => setForm({ ...form, enabled: e.target.value as 'true' | 'false' })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-pink-500"
            >
              <option value="true">🟢 सक्रिय (होम स्क्रीन पर फुल-पेज दिखाएं)</option>
              <option value="false">🔴 बंद (अस्थायी रूप से रोकें)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-amber-600" />
              ऑटो-क्लोज़ समय (Auto Close Timer)
            </label>
            <select
              value={form.durationSeconds}
              onChange={(e) => setForm({ ...form, durationSeconds: Number(e.target.value) || 3 })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-pink-500"
            >
              <option value={3}>⏱️ 3 सेकंड (अनुशंसित — तेज़ एड-स्टाइल)</option>
              <option value={5}>⏱️ 5 सेकंड</option>
              <option value={7}>⏱️ 7 सेकंड</option>
              <option value={10}>⏱️ 10 सेकंड</option>
            </select>
          </div>
        </div>

        {/* Title & Badge */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              उपलब्धि / पोस्ट शीर्षक (वैकल्पिक — Optional)
            </label>
            <input
              type="text"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="उदा: 🏆 बोर्ड परीक्षा में 100% सफलता / विद्यालय की नई उपलब्धि!"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-pink-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              बैज टैग (Badge Label)
            </label>
            <input
              type="text"
              value={form.badge}
              onChange={(e) => setForm({ ...form, badge: e.target.value })}
              placeholder="🏆 विशेष उपलब्धि"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-pink-500"
            />
          </div>
        </div>

        {/* Short Caption */}
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            संक्षिप्त विवरण / कैप्शन (वैकल्पिक — Optional)
          </label>
          <textarea
            rows={2}
            value={form.subtitle}
            onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
            placeholder="उदा: हमारे होनहार विद्यार्थियों ने रीवा जिले में विद्यालय का नाम रोशन किया। पूरी पोस्ट देखें!"
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-pink-500"
          />
        </div>

        {/* Optional Poster / Screenshot Image Upload */}
        <div className="bg-slate-50 border border-dashed border-slate-300 rounded-xl p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-pink-600" />
              <span className="text-xs font-extrabold text-slate-800">
                पोस्टर / उपलब्धि फोटो जोड़ें (वैकल्पिक — तुरंत लोड होने वाला बैनर)
              </span>
            </div>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-pink-50 text-pink-700 border border-pink-300 rounded-lg text-xs font-bold cursor-pointer transition-colors">
              <Upload className="w-3.5 h-3.5" />
              {compressing ? 'अपलोड हो रहा है...' : 'फोटो चुनें'}
              <input
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                disabled={compressing}
                className="hidden"
              />
            </label>
          </div>

          {form.imageUrl ? (
            <div className="flex items-center gap-3 bg-white p-2 rounded-lg border border-slate-200">
              <img
                src={form.imageUrl}
                alt="Spotlight Poster Preview"
                className="w-20 h-14 object-cover rounded-md border border-slate-200 shrink-0"
              />
              <div className="flex-1 min-w-0">
                <div className="text-xs font-bold text-emerald-700">✅ कस्टम पोस्टर फोटो संलग्न है</div>
                <div className="text-[11px] text-slate-500">यह फोटो 3 सेकंड के फुल-पेज स्पॉटलाइट में बिना देरी दिखेगी।</div>
              </div>
              <button
                type="button"
                onClick={() => setForm((prev) => ({ ...prev, imageUrl: '' }))}
                className="px-2.5 py-1 text-xs font-bold bg-red-50 hover:bg-red-100 text-red-700 rounded-md cursor-pointer"
              >
                हटाएं
              </button>
            </div>
          ) : (
            <p className="text-[11px] text-slate-500 m-0">
              यदि आप फोटो नहीं जोड़ते हैं, तो Instagram/Facebook पोस्ट का लाइव प्रीव्यू या आकर्षक ब्रांडेड कार्ड अपने आप दिखेगा।
            </p>
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-pink-600 via-rose-600 to-orange-500 hover:brightness-105 text-white text-sm font-extrabold shadow-md cursor-pointer transition-all disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            {saving ? 'सेव हो रहा है...' : '💾 Firebase में लाइव पब्लिश करें'}
          </button>

          <button
            type="button"
            onClick={handlePreview}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold cursor-pointer transition-colors"
          >
            <Eye className="w-4 h-4 text-amber-300" />
            👁️ {form.durationSeconds || 3}-सेकंड फुल-पेज प्रीव्यू देखें
          </button>
        </div>
      </form>
    </div>
  );
}
