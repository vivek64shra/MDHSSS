import React, { useEffect, useState } from 'react';
import {
  Clock,
  Eye,
  Flag,
  PartyPopper,
  Power,
  RefreshCw,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  deleteSettingFromCloud,
  fetchSettingFromCloud,
  saveSettingToCloud,
  usePortalStore,
} from '../../../firebase';
import {
  DEFAULT_NEW_YEAR_2027_CONFIG,
  FESTIVAL_PRESETS,
  FESTIVAL_THEMES,
  FestivalCelebrationConfig,
  FestivalIntensity,
  FestivalPresetDefinition,
  FestivalThemeKey,
  isValidActiveFestival,
} from '../../../types/portal';
import {
  clearFestivalOverlay,
  previewFestivalOverlay,
} from '../../../services/festivalOverlay';
import { ConfirmDialogState } from '../AdminUiHelpers';

interface Props {
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
  onConfirm: (dialog: ConfirmDialogState) => void;
}

export default function FestivalTab({ onToast, onConfirm }: Props) {
  const { festivalCelebration, ready } = usePortalStore();
  const [form, setForm] = useState<FestivalCelebrationConfig>(DEFAULT_NEW_YEAR_2027_CONFIG);
  const [saving, setSaving] = useState(false);
  const [turningOff, setTurningOff] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (festivalCelebration) {
      setForm({
        ...DEFAULT_NEW_YEAR_2027_CONFIG,
        ...festivalCelebration,
        badge: festivalCelebration.badge ?? DEFAULT_NEW_YEAR_2027_CONFIG.badge,
        showFlag:
          typeof festivalCelebration.showFlag === 'boolean'
            ? festivalCelebration.showFlag
            : festivalCelebration.preset === 'republic_day' ||
              festivalCelebration.preset === 'independence_day',
        splashDurationSeconds:
          typeof festivalCelebration.splashDurationSeconds === 'number'
            ? festivalCelebration.splashDurationSeconds
            : 3,
        autoCloseSeconds:
          typeof festivalCelebration.autoCloseSeconds === 'number'
            ? festivalCelebration.autoCloseSeconds
            : 20,
      });
    } else if (ready.festivalCelebration && !festivalCelebration) {
      setForm({
        ...DEFAULT_NEW_YEAR_2027_CONFIG,
        enabled: 'false',
      });
    }
  }, [festivalCelebration, ready.festivalCelebration]);

  const isLive = isValidActiveFestival(festivalCelebration);
  const activePresetMeta = FESTIVAL_PRESETS.find((p) => p.id === festivalCelebration?.preset);
  const selectedPresetMeta = FESTIVAL_PRESETS.find((p) => p.id === form.preset);
  const activeThemeMeta = festivalCelebration
    ? FESTIVAL_THEMES[festivalCelebration.theme]
    : undefined;

  const handleSelectPreset = (preset: FestivalPresetDefinition) => {
    setForm((prev) => ({
      ...prev,
      preset: preset.id,
      theme: preset.theme,
      emoji: preset.emoji,
      badge: preset.badge,
      title: preset.id === 'custom' ? prev.title : preset.title,
      message: preset.id === 'custom' ? prev.message : preset.message,
      showBalloons: preset.showBalloons,
      showJhalar: preset.showJhalar,
      showConfetti: preset.showConfetti,
      showFlag: preset.showFlag,
      splashDurationSeconds: prev.splashDurationSeconds ?? 3,
      autoCloseSeconds: prev.autoCloseSeconds ?? 20,
      enabled: 'true',
    }));
    onToast(
      'info',
      preset.showFlag
        ? `🇮🇳 '${preset.label}' चुना गया (लहराता तिरंगा + 3s बड़ा स्वागत बैनर) — नीचे टेक्स्ट बदल भी सकते हैं!`
        : `✨ '${preset.label}' चुना गया — नीचे टेक्स्ट में मनचाहा बदलाव करके सेव करें।`
    );
  };

  const handleResetPresetText = () => {
    if (!selectedPresetMeta || selectedPresetMeta.id === 'custom') {
      onToast('info', 'कस्टम त्यौहार के लिए आप सीधे ऊपर टेक्स्ट लिख सकते हैं।');
      return;
    }
    setForm((prev) => ({
      ...prev,
      emoji: selectedPresetMeta.emoji,
      badge: selectedPresetMeta.badge,
      title: selectedPresetMeta.title,
      message: selectedPresetMeta.message,
      showFlag: selectedPresetMeta.showFlag,
    }));
    onToast('info', `↺ '${selectedPresetMeta.label}' का मूल डिफ़ॉल्ट टेक्स्ट वापस आ गया।`);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      form.enabled === 'true' &&
      !form.showBalloons &&
      !form.showJhalar &&
      !form.showConfetti &&
      !form.showBanner &&
      !form.showFlag
    ) {
      onToast('error', 'कृपया कम से कम एक सजावट विकल्प (गुब्बारे, झालर, तिरंगा, कन्फेटी या शुभकामना पट्टी) चुनें।');
      return;
    }

    setSaving(true);
    try {
      const updatedAt = new Date().toISOString();
      const payload: FestivalCelebrationConfig = {
        enabled: form.enabled,
        preset: form.preset,
        theme: form.theme,
        emoji: form.emoji.trim() || (form.showFlag ? '🇮🇳' : '🎉'),
        badge: form.badge?.trim() || '',
        title: form.title.trim() || 'नव वर्ष 2027 की हार्दिक शुभकामनाएं!',
        message:
          form.message.trim() ||
          'माँ दुर्गा उच्चतर माध्यमिक विद्यालय, सेमरिया परिवार की ओर से हार्दिक शुभकामनाएं।',
        showBalloons: Boolean(form.showBalloons),
        showJhalar: Boolean(form.showJhalar),
        showConfetti: Boolean(form.showConfetti),
        showBanner: Boolean(form.showBanner),
        showFlag: Boolean(form.showFlag),
        splashDurationSeconds:
          typeof form.splashDurationSeconds === 'number' ? form.splashDurationSeconds : 3,
        autoCloseSeconds:
          typeof form.autoCloseSeconds === 'number' ? form.autoCloseSeconds : 20,
        intensity: form.intensity || 'medium',
        updatedAt,
      };

      // Clear seen/dismissal flags so freshly published celebration plays immediately
      try {
        sessionStorage.removeItem('mdhss_festival_dismissed_' + updatedAt);
        sessionStorage.removeItem('mdhss_festival_splash_seen_' + updatedAt);
      } catch {
        // ignore storage errors
      }

      clearFestivalOverlay();
      const ok = await saveSettingToCloud('festival_celebration', payload);
      if (ok) {
        onToast(
          'success',
          payload.enabled === 'true'
            ? `🎉 '${payload.title}' लाइव हो गया! (${payload.splashDurationSeconds ? `${payload.splashDurationSeconds}s बड़ा स्वागत + ` : ''}${payload.autoCloseSeconds || 20}s ऑटो-बंद)`
            : '🔴 उत्सव सजावट सभी विजिटर्स के लिए बंद कर दी गई है।'
        );
      } else {
        onToast('info', '⚠️ ऑफलाइन मोड: सेटिंग स्थानीय कैश में सुरक्षित है, नेटवर्क मिलते ही सिंक होगी।');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleTurnOff = async () => {
    setTurningOff(true);
    try {
      const payload: FestivalCelebrationConfig = {
        ...form,
        enabled: 'false',
        updatedAt: new Date().toISOString(),
      };
      clearFestivalOverlay();
      const ok = await saveSettingToCloud('festival_celebration', payload);
      setForm(payload);
      if (ok) {
        onToast('info', '🔴 उत्सव सजावट वेबसाइट पर बंद कर दी गई है। आप कभी भी फिर से लाइव कर सकते हैं।');
      } else {
        onToast('info', '⚠️ ऑफलाइन मोड: बंद स्थिति स्थानीय कैश में सुरक्षित हो गई।');
      }
    } finally {
      setTurningOff(false);
    }
  };

  const handleDelete = () => {
    onConfirm({
      title: 'उत्सव सजावट Firebase से हटाएं?',
      message:
        'क्या आप निश्चित हैं कि आप Firebase से वर्तमान उत्सव सजावट सेटिंग को हटाना चाहते हैं?\n\nहटाने के बाद वेबसाइट पर कोई गुब्बारे, झालर, तिरंगा या उत्सव पट्टी नहीं दिखेगी।',
      confirmLabel: '🗑️ हाँ, Firebase से हटाएं',
      danger: true,
      onConfirm: async () => {
        clearFestivalOverlay();
        const ok = await deleteSettingFromCloud('festival_celebration');
        setForm({ ...DEFAULT_NEW_YEAR_2027_CONFIG, enabled: 'false' });
        if (ok) {
          onToast('success', '🗑️ उत्सव सजावट Firebase से हटा दी गई है।');
        } else {
          onToast('error', 'हटाने में समस्या आई, कृपया पुनः प्रयास करें।');
        }
      },
    });
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await fetchSettingFromCloud('festival_celebration');
    setRefreshing(false);
    onToast('info', '🔄 नवीनतम उत्सव सजावट स्थिति रीफ्रेश हो गई।');
  };

  const handlePreview = () => {
    if (
      !form.showBalloons &&
      !form.showJhalar &&
      !form.showConfetti &&
      !form.showBanner &&
      !form.showFlag
    ) {
      onToast('error', 'प्रीव्यू देखने के लिए कम से कम एक सजावट विकल्प चुनें।');
      return;
    }
    previewFestivalOverlay({
      ...form,
      enabled: 'true',
      emoji: form.emoji.trim() || (form.showFlag ? '🇮🇳' : '🎉'),
      badge: form.badge?.trim() || '',
      title: form.title.trim() || 'नव वर्ष 2027 की हार्दिक शुभकामनाएं!',
      message:
        form.message.trim() ||
        'माँ दुर्गा उच्चतर माध्यमिक विद्यालय, सेमरिया परिवार की ओर से हार्दिक शुभकामनाएं।',
    });
  };

  const activeEffectsList = [
    (festivalCelebration?.showFlag ||
      festivalCelebration?.preset === 'republic_day' ||
      festivalCelebration?.preset === 'independence_day') &&
      '🇮🇳 तिरंगा ध्वज',
    festivalCelebration?.showBalloons && '🎈 गुब्बारे',
    festivalCelebration?.showJhalar && '✨ झालर / तोरण',
    festivalCelebration?.showConfetti && '🎊 कन्फेटी / फूल',
    festivalCelebration?.showBanner && '💌 शुभकामना पट्टी',
  ].filter(Boolean) as string[];

  return (
    <div className="space-y-5">
      {/* Live Status Card */}
      <div className="bg-white rounded-xl border border-amber-200 p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                isLive ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
              }`}
            />
            <h3 className="text-sm font-extrabold text-slate-900 m-0">
              लाइव उत्सव व त्यौहार सजावट स्थिति (New Year 2027 &amp; Festivals)
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg cursor-pointer transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              रीफ्रेश
            </button>
            {isLive && (
              <button
                type="button"
                onClick={handleTurnOff}
                disabled={turningOff}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 rounded-lg cursor-pointer transition-colors disabled:opacity-60"
              >
                <Power className="w-3.5 h-3.5 text-rose-600" />
                {turningOff ? 'बंद हो रहा...' : 'बंद करें (Turn Off)'}
              </button>
            )}
            {festivalCelebration && (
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

        {!ready.festivalCelebration ? (
          <div className="text-sm text-slate-500 py-2">☁️ नवीनतम उत्सव सजावट लोड हो रही है...</div>
        ) : !isLive ? (
          <div className="flex items-start gap-2.5 text-slate-600">
            <span className="text-lg">⚪</span>
            <div>
              <div className="text-sm font-bold text-slate-900">
                वर्तमान में कोई उत्सव सजावट सक्रिय नहीं है
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                नीचे नव वर्ष 2027, 26 जनवरी, 15 अगस्त या किसी भी त्यौहार का 1-क्लिक प्रीसेट चुनकर लाइव करें।
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <div className="text-[11px] font-bold text-slate-500">सक्रिय उत्सव संदेश</div>
              <div className="text-sm font-extrabold text-amber-800 mt-0.5">
                {festivalCelebration?.emoji || '🎉'} {festivalCelebration?.title}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                {festivalCelebration?.message}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-bold text-slate-500">प्रीसेट व समय</div>
              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                <span className="px-2 py-0.5 text-xs font-bold rounded-md bg-amber-100 text-amber-900">
                  {activePresetMeta?.label || festivalCelebration?.preset}
                </span>
                <span className="px-2 py-0.5 text-xs font-bold rounded-md bg-sky-100 text-sky-900">
                  ⏱️ {(festivalCelebration?.splashDurationSeconds ?? 3)}s बैनर • {(festivalCelebration?.autoCloseSeconds ?? 20)}s ऑटो-बंद
                </span>
                {activeThemeMeta && (
                  <span className="px-2 py-0.5 text-xs font-bold rounded-md bg-pink-100 text-pink-800">
                    {activeThemeMeta.label}
                  </span>
                )}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-bold text-slate-500">सक्रिय सजावट (Effects)</div>
              <div className="flex flex-wrap gap-1 mt-1">
                {activeEffectsList.map((eff) => (
                  <span
                    key={eff}
                    className="px-2 py-0.5 text-[11px] font-bold rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200"
                  >
                    {eff}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Editor Form */}
      <form
        onSubmit={handleSave}
        className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-5"
      >
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 flex-wrap">
          <div className="flex items-center gap-2">
            <PartyPopper className="w-5 h-5 text-amber-600" />
            <h4 className="text-base font-extrabold text-slate-900 m-0">
              त्यौहार चुनें, टेक्स्ट बदलें व लाइव नियंत्रित करें
            </h4>
          </div>
          <span className="text-xs font-bold text-amber-700 bg-amber-50 px-2.5 py-1 rounded-full border border-amber-200">
            ⚡ 3s बड़ा स्वागत • 20s ऑटो-बंद • लैग-फ्री
          </span>
        </div>

        {/* 1-Click Festival Presets */}
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-2">
            1-क्लिक त्यौहार प्रीसेट चुनें (चुनने के बाद नीचे कोई भी टेक्स्ट आसानी से बदल सकते हैं)
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
            {FESTIVAL_PRESETS.map((preset) => {
              const selected = form.preset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectPreset(preset)}
                  className={`flex items-center gap-1.5 px-2.5 py-2 rounded-xl border text-left text-xs font-bold cursor-pointer transition-all ${
                    selected
                      ? 'bg-gradient-to-r from-amber-500 to-rose-500 text-white border-amber-600 shadow-sm'
                      : 'bg-slate-50 hover:bg-amber-50 text-slate-800 border-slate-200 hover:border-amber-300'
                  }`}
                >
                  <span className="text-base leading-none shrink-0">{preset.emoji}</span>
                  <span className="truncate">{preset.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Editable Greeting Texts Section (Easy Replace & Tweak) */}
        <div className="bg-amber-50/50 border border-amber-200 rounded-xl p-3.5 sm:p-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-amber-900">
              ✏️ उत्सव टेक्स्ट संपादित करें (बड़े अक्षरों वाले 3s स्वागत व पट्टी में यही दिखेगा)
            </span>
            {selectedPresetMeta && selectedPresetMeta.id !== 'custom' && (
              <button
                type="button"
                onClick={handleResetPresetText}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold bg-white hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-lg cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3 h-3" />
                मूल टेक्स्ट वापस लाएं
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                आइकन / इमोजी
              </label>
              <input
                type="text"
                value={form.emoji}
                onChange={(e) => setForm({ ...form, emoji: e.target.value })}
                placeholder="🎉"
                maxLength={8}
                className="w-full px-3 py-2 text-lg text-center border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                छोटा टैग / बैज (Title के ऊपर दिखने वाली लाइन)
              </label>
              <input
                type="text"
                value={form.badge || ''}
                onChange={(e) => setForm({ ...form, badge: e.target.value })}
                placeholder="उदा: 🇮🇳 राष्ट्रीय पर्व • 26 जनवरी या 🎊 स्वागत है 2027"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              मुख्य शुभकामना शीर्षक (बड़े अक्षर में दिखेगा — इसे अपनी इच्छा अनुसार बदलें)
            </label>
            <input
              type="text"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="उदा: नव वर्ष 2027 की हार्दिक शुभकामनाएं!"
              className="w-full px-3 py-2.5 text-sm font-bold border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              विद्यालय शुभकामना संदेश (Greeting Message)
            </label>
            <textarea
              rows={2}
              value={form.message}
              onChange={(e) => setForm({ ...form, message: e.target.value })}
              placeholder="उदा: माँ दुर्गा उच्चतर माध्यमिक विद्यालय, सेमरिया परिवार की ओर से आप सभी को खुशियों भरा नया साल।"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>
        </div>

        {/* Status, Theme & Intensity */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              प्रदर्शन स्थिति (Display Status)
            </label>
            <select
              value={form.enabled}
              onChange={(e) => setForm({ ...form, enabled: e.target.value as 'true' | 'false' })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
            >
              <option value="true">🟢 लाइव (होम पेज पर दिखाएं)</option>
              <option value="false">🔴 बंद (अस्थायी रूप से छुपाएं)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              रंग थीम (Color Theme)
            </label>
            <select
              value={form.theme}
              onChange={(e) => setForm({ ...form, theme: e.target.value as FestivalThemeKey })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
            >
              {(Object.keys(FESTIVAL_THEMES) as FestivalThemeKey[]).map((key) => (
                <option key={key} value={key}>
                  {FESTIVAL_THEMES[key].label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              सजावट की मात्रा (Animation Intensity)
            </label>
            <select
              value={form.intensity}
              onChange={(e) => setForm({ ...form, intensity: e.target.value as FestivalIntensity })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
            >
              <option value="light">हल्की (Light — सबसे तेज़)</option>
              <option value="medium">संतुलित (Medium — अनुशंसित)</option>
              <option value="festive">उत्सवमय (Festive — अधिक गुब्बारे व झालर)</option>
            </select>
          </div>
        </div>

        {/* Timers Row: 3s Big Splash & 20s Auto-Close */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-amber-600" />
              खुलते ही बड़े अक्षर वाला स्वागत बैनर (Big Splash Timer)
            </label>
            <select
              value={form.splashDurationSeconds ?? 3}
              onChange={(e) =>
                setForm({ ...form, splashDurationSeconds: Number(e.target.value) })
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
            >
              <option value={3}>⏱️ 3 सेकंड (अनुशंसित — तेज़ व आकर्षक)</option>
              <option value={4}>⏱️ 4 सेकंड</option>
              <option value={5}>⏱️ 5 सेकंड</option>
              <option value={0}>⚪ बंद रखें (केवल सजावट दिखाएं)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-rose-600" />
              सजावट अपने आप बंद होने का समय (Auto-Stop on Home)
            </label>
            <select
              value={form.autoCloseSeconds ?? 20}
              onChange={(e) =>
                setForm({ ...form, autoCloseSeconds: Number(e.target.value) || 20 })
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
            >
              <option value={15}>⏱️ 15 सेकंड बाद ऑटो-बंद</option>
              <option value={20}>⏱️ 20 सेकंड बाद ऑटो-बंद (अनुशंसित)</option>
              <option value={30}>⏱️ 30 सेकंड बाद ऑटो-बंद</option>
            </select>
          </div>
        </div>

        {/* Effect Toggles */}
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-2 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-amber-600" />
            कौन-कौन सी सजावट दिखेगी? (Effects ON/OFF)
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            <label className="flex items-center gap-2.5 p-3 rounded-xl border border-orange-300 bg-gradient-to-r from-orange-50 via-white to-green-50 hover:brightness-98 cursor-pointer transition-all">
              <input
                type="checkbox"
                checked={Boolean(form.showFlag)}
                onChange={(e) => setForm({ ...form, showFlag: e.target.checked })}
                className="w-4 h-4 accent-orange-600 cursor-pointer"
              />
              <Flag className="w-4 h-4 text-orange-600 shrink-0" />
              <div>
                <div className="text-xs font-extrabold text-slate-900">🇮🇳 भारतीय तिरंगा ध्वज</div>
                <div className="text-[11px] text-slate-600">26 जनवरी व 15 अगस्त हेतु लहराता ध्वज</div>
              </div>
            </label>

            <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-amber-50/60 cursor-pointer transition-colors">
              <input
                type="checkbox"
                checked={form.showBalloons}
                onChange={(e) => setForm({ ...form, showBalloons: e.target.checked })}
                className="w-4 h-4 accent-amber-600 cursor-pointer"
              />
              <div>
                <div className="text-xs font-extrabold text-slate-900">🎈 छोटे गुब्बारे</div>
                <div className="text-[11px] text-slate-500">किनारों से ऊपर उड़ते हुए</div>
              </div>
            </label>

            <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-amber-50/60 cursor-pointer transition-colors">
              <input
                type="checkbox"
                checked={form.showJhalar}
                onChange={(e) => setForm({ ...form, showJhalar: e.target.checked })}
                className="w-4 h-4 accent-amber-600 cursor-pointer"
              />
              <div>
                <div className="text-xs font-extrabold text-slate-900">✨ ऊपर झालर / तोरण</div>
                <div className="text-[11px] text-slate-500">आकर्षक रंगीन तोरण पट्टी</div>
              </div>
            </label>

            <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-amber-50/60 cursor-pointer transition-colors">
              <input
                type="checkbox"
                checked={form.showConfetti}
                onChange={(e) => setForm({ ...form, showConfetti: e.target.checked })}
                className="w-4 h-4 accent-amber-600 cursor-pointer"
              />
              <div>
                <div className="text-xs font-extrabold text-slate-900">🎊 कन्फेटी / पंखुड़ियाँ</div>
                <div className="text-[11px] text-slate-500">ऊपर से धीरे-धीरे गिरते हुए</div>
              </div>
            </label>

            <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-amber-50/60 cursor-pointer transition-colors">
              <input
                type="checkbox"
                checked={form.showBanner}
                onChange={(e) => setForm({ ...form, showBanner: e.target.checked })}
                className="w-4 h-4 accent-amber-600 cursor-pointer"
              />
              <div>
                <div className="text-xs font-extrabold text-slate-900">💌 शुभकामना पट्टी</div>
                <div className="text-[11px] text-slate-500">नीचे (20s टाइमर व × बंद बटन)</div>
              </div>
            </label>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 via-orange-500 to-rose-600 hover:brightness-105 text-white text-sm font-extrabold shadow-md cursor-pointer transition-all disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            {saving ? 'सेव हो रहा है...' : '💾 लाइव पब्लिश करें (Save Live)'}
          </button>

          <button
            type="button"
            onClick={handlePreview}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold cursor-pointer transition-colors"
          >
            <Eye className="w-4 h-4 text-amber-300" />
            👁️ {form.splashDurationSeconds ?? 3}s स्वागत + सजावट प्रीव्यू
          </button>

          <button
            type="button"
            onClick={handleTurnOff}
            disabled={turningOff}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 text-sm font-bold cursor-pointer transition-colors disabled:opacity-60"
          >
            <Power className="w-4 h-4 text-rose-600" />
            बंद करें (Turn Off)
          </button>
        </div>

        <p className="text-[11px] text-slate-500 m-0">
          नोट: होम पेज खुलते ही बड़े अक्षरों वाला स्वागत बैनर <strong>{form.splashDurationSeconds ?? 3} सेकंड</strong> में अपने आप बंद होता है, और उसके बाद की सजावट <strong>{form.autoCloseSeconds ?? 20} सेकंड</strong> बाद या होम पेज छोड़ते ही तुरंत अपने आप बंद हो जाती है — जिससे वेबसाइट बिना किसी लैग के तेज़ी से चलती है।
        </p>
      </form>
    </div>
  );
}
