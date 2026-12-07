import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Bell,
  Calendar,
  Check,
  CheckCheck,
  Code,
  Copy,
  Download,
  Dumbbell,
  ExternalLink,
  FileJson,
  FileText,
  Link2,
  LogOut,
  Map as MapIcon,
  Moon,
  Palette,
  Settings,
  Sparkles,
  Sun,
  Upload,
  X,
} from 'lucide-react';
import { AppSettings, PinItem, ThemeMode } from '../types/zihinex';
import { createBackupJson, migratePinItem } from '../lib/db';
import {
  UserProgram,
  programiDogrula as dogrulaUserProgram,
} from '../lib/userProgram';
import {
  WorkoutProgram,
  programiDogrula as dogrulaWorkoutProgram,
} from '../lib/workoutProgram';
import {
  YetkinlikDurumuState,
  yetkinlikDurumuDogrula,
} from '../lib/yetkinlikler';
import { WorkoutEditor } from './WorkoutEditor';
import { GoogleSignInButton } from './GoogleSignInButton';
import { ThemePicker } from './ThemePicker';
import { getThemeById } from '../lib/themes';
import { User } from 'firebase/auth';

export type BackupModalTab =
  | 'tema'
  | 'baglantilar'
  | 'antrenman'
  | 'yedekleme'
  | 'claude'
  | 'harita_poi';

interface BackupModalProps {
  isOpen: boolean;
  initialTab?: BackupModalTab;
  pins: PinItem[];
  settings: AppSettings;
  userProgram?: UserProgram | null;
  workoutProgram?: WorkoutProgram | null;
  yetkinlikDurumu?: YetkinlikDurumuState | null;
  onUpdateWorkoutProgram?: (next: WorkoutProgram) => Promise<void>;
  onImportPrograms?: (
    importedUserProgram?: UserProgram,
    importedWorkoutProgram?: WorkoutProgram,
    importedYetkinlikDurumu?: YetkinlikDurumuState
  ) => Promise<void>;
  googleUser?: User | null;
  needsAuth?: boolean;
  isLoggingIn?: boolean;
  onGoogleLogin?: () => Promise<void>;
  onGoogleLogout?: () => Promise<void>;
  onOpenGoogleCalendarModal?: () => void;
  onClose: () => void;
  onExportDone: () => Promise<void>;
  onImportPins: (
    importedPins: PinItem[],
    mode: 'birlestir' | 'uzerine_yaz'
  ) => Promise<void>;
  onExportIcs: () => void;
  onUpdateSettings?: (partial: Partial<AppSettings>) => Promise<void>;
}

export const BackupModal: React.FC<BackupModalProps> = ({
  isOpen,
  initialTab = 'tema',
  pins,
  settings,
  userProgram,
  workoutProgram,
  yetkinlikDurumu,
  onUpdateWorkoutProgram,
  onImportPrograms,
  googleUser,
  needsAuth,
  isLoggingIn,
  onGoogleLogin,
  onGoogleLogout,
  onOpenGoogleCalendarModal,
  onClose,
  onExportDone,
  onImportPins,
  onExportIcs,
  onUpdateSettings,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const bundleTextareaRef = useRef<HTMLTextAreaElement>(null);
  const [activeTab, setActiveTab] = useState<BackupModalTab>(initialTab);
  const [previewItems, setPreviewItems] = useState<PinItem[] | null>(null);
  const [previewPrograms, setPreviewPrograms] = useState<{
    userProgram?: UserProgram;
    workoutProgram?: WorkoutProgram;
    yetkinlikDurumu?: YetkinlikDurumuState;
  } | null>(null);
  const [previewDate, setPreviewDate] = useState<string | null>(null);
  const [importMode, setImportMode] = useState<'birlestir' | 'uzerine_yaz'>(
    'birlestir'
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isDownloadingBundle, setIsDownloadingBundle] = useState(false);
  const [copiedBundle, setCopiedBundle] = useState(false);
  const [showBundleViewer, setShowBundleViewer] = useState(false);
  const [bundleContent, setBundleContent] = useState('');

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  const fetchBundleText = async (): Promise<string> => {
    if (bundleContent) return bundleContent;
    const res = await fetch('/proje_kodlari.txt');
    const text = await res.text();
    setBundleContent(text);
    return text;
  };

  const handleDownloadBundle = async () => {
    setIsDownloadingBundle(true);
    setErrorMsg(null);
    try {
      const text = await fetchBundleText();
      const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'proje_kodlari.txt';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      setSuccessMsg('Dosya indirme komutu gönderildi. Eğer iframe güvenliği nedeniyle inmediyse, lütfen aşağıdaki "Panoya Kopyala" veya "Yeni Sekmede Aç" seçeneğini kullanın.');
    } catch (e: any) {
      setErrorMsg('İndirme hatası: ' + (e?.message || 'Lütfen kodları kopyalama seçeneğini kullanın.'));
    } finally {
      setIsDownloadingBundle(false);
    }
  };

  const handleCopyBundle = async () => {
    setErrorMsg(null);
    try {
      const text = await fetchBundleText();
      let ok = false;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        try {
          await navigator.clipboard.writeText(text);
          ok = true;
        } catch {
          ok = false;
        }
      }
      if (!ok) {
        // Fallback using invisible textarea
        const textArea = document.createElement('textarea');
        textArea.value = text;
        textArea.style.position = 'fixed';
        textArea.style.left = '-999999px';
        textArea.style.top = '-999999px';
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        try {
          ok = document.execCommand('copy');
        } catch {
          ok = false;
        }
        document.body.removeChild(textArea);
      }
      if (ok) {
        setCopiedBundle(true);
        setTimeout(() => setCopiedBundle(false), 4000);
        setSuccessMsg('Tüm proje kodları (710 KB) panoya kopyalandı! Şimdi doğrudan Claude sohbet kutusuna yapıştırabilirsiniz (Ctrl+V / Cmd+V).');
      } else {
        setShowBundleViewer(true);
      }
    } catch {
      setShowBundleViewer(true);
    }
  };

  if (!isOpen) return null;

  const totalPhotosCount = pins.reduce(
    (acc, p) => acc + (p.fotograflar?.length || 0),
    0
  );

  const handleDownloadJson = async () => {
    const jsonString = createBackupJson(
      pins,
      settings,
      userProgram,
      workoutProgram,
      yetkinlikDurumu
    );
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `zihinex-yedek-${dateStamp}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    await onExportDone();
    setSuccessMsg(
      `Yedek dosyası (${pins.length} kayıt, ${totalPhotosCount} fotoğraf + programlar) başarıyla indirildi.`
    );
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const raw = JSON.parse(String(reader.result));
        const rawArray = Array.isArray(raw)
          ? raw
          : Array.isArray(raw?.kayitlar)
          ? raw.kayitlar
          : null;

        if (!rawArray) {
          setErrorMsg(
            'Geçersiz yedek biçimi: Dosyada "kayitlar" dizisi bulunamadı.'
          );
          setPreviewItems(null);
          setPreviewPrograms(null);
          return;
        }

        const migrated = rawArray.map((item: any) => migratePinItem(item));
        setPreviewItems(migrated);
        setPreviewDate(raw?.disa_aktarma_tarihi || null);

        const nextPrograms: {
          userProgram?: UserProgram;
          workoutProgram?: WorkoutProgram;
          yetkinlikDurumu?: YetkinlikDurumuState;
        } = {};
        if (raw?.user_program && typeof raw.user_program === 'object') {
          nextPrograms.userProgram = dogrulaUserProgram(raw.user_program);
        }
        if (raw?.workout_program && typeof raw.workout_program === 'object') {
          nextPrograms.workoutProgram = dogrulaWorkoutProgram(raw.workout_program);
        }
        if (raw?.yetkinlik_durumu && typeof raw.yetkinlik_durumu === 'object') {
          nextPrograms.yetkinlikDurumu = yetkinlikDurumuDogrula(
            raw.yetkinlik_durumu
          );
        }
        setPreviewPrograms(
          nextPrograms.userProgram ||
            nextPrograms.workoutProgram ||
            nextPrograms.yetkinlikDurumu
            ? nextPrograms
            : null
        );
      } catch {
        setErrorMsg('JSON dosyası okunamadı. Lütfen geçerli bir dosya seçin.');
        setPreviewItems(null);
        setPreviewPrograms(null);
      }
    };
    reader.readAsText(file);
  };

  const handleConfirmImport = async () => {
    if (!previewItems) return;
    await onImportPins(previewItems, importMode);
    if (previewPrograms && onImportPrograms) {
      await onImportPrograms(
        previewPrograms.userProgram,
        previewPrograms.workoutProgram,
        previewPrograms.yetkinlikDurumu
      );
    }
    const importedPhotos = previewItems.reduce(
      (acc, p) => acc + (p.fotograflar?.length || 0),
      0
    );
    const extras: string[] = [];
    if (previewPrograms?.userProgram) extras.push('AI Eng. programı');
    if (previewPrograms?.workoutProgram) extras.push('Antrenman programı');
    if (previewPrograms?.yetkinlikDurumu) extras.push('Yetkinlik haritası');
    setSuccessMsg(
      `${previewItems.length} kayıt ve ${importedPhotos} fotoğraf${
        extras.length > 0 ? ` (+ ${extras.join(', ')})` : ''
      } (${
        importMode === 'birlestir' ? 'birleştirilerek' : 'üzerine yazılarak'
      }) başarıyla geri yüklendi.`
    );
    setPreviewItems(null);
    setPreviewPrograms(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl rounded-[6px] bg-[#FBFBFA] dark:bg-[#202020] border border-[#E9E9E7] dark:border-[#2F2F2F] shadow-xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#E9E9E7] dark:border-[#2F2F2F] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Settings className="w-4 h-4 text-[#787774]" />
            <h3 className="text-sm font-bold text-[#37352F] dark:text-[#EDEDEC]">
              Ayarlar, Bağlantılar ve Veri Yedekleme
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-[#787774] hover:text-[#37352F] dark:hover:text-[#EDEDEC]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-5 pt-2.5 border-b border-[#E9E9E7] dark:border-[#2F2F2F] flex flex-wrap items-center gap-1 sm:gap-2 bg-[#F7F7F5] dark:bg-[#191919]">
          <button
            type="button"
            onClick={() => setActiveTab('tema')}
            className={`px-3 py-2 text-xs font-medium border-b-2 transition-colors flex items-center gap-1.5 ${
              activeTab === 'tema'
                ? 'border-[#2383E2] text-[#2383E2] dark:text-[#6EB5FF]'
                : 'border-transparent text-[#787774] hover:text-[#37352F] dark:hover:text-[#EDEDEC]'
            }`}
          >
            <Palette className="w-3.5 h-3.5" />
            <span>Görünüm & Tema</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('baglantilar')}
            className={`px-3 py-2 text-xs font-medium border-b-2 transition-colors flex items-center gap-1.5 ${
              activeTab === 'baglantilar'
                ? 'border-[#2383E2] text-[#2383E2] dark:text-[#6EB5FF]'
                : 'border-transparent text-[#787774] hover:text-[#37352F] dark:hover:text-[#EDEDEC]'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>Bağlantılar & Bildirimler</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('antrenman')}
            className={`px-3 py-2 text-xs font-medium border-b-2 transition-colors flex items-center gap-1.5 ${
              activeTab === 'antrenman'
                ? 'border-[#D93025] text-[#D93025] dark:text-[#F28B82]'
                : 'border-transparent text-[#787774] hover:text-[#37352F] dark:hover:text-[#EDEDEC]'
            }`}
          >
            <Dumbbell className="w-3.5 h-3.5" />
            <span>Antrenman Programım</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('yedekleme')}
            className={`px-3 py-2 text-xs font-medium border-b-2 transition-colors flex items-center gap-1.5 ${
              activeTab === 'yedekleme'
                ? 'border-[#2383E2] text-[#2383E2] dark:text-[#6EB5FF]'
                : 'border-transparent text-[#787774] hover:text-[#37352F] dark:hover:text-[#EDEDEC]'
            }`}
          >
            <FileJson className="w-3.5 h-3.5" />
            <span>Veri Yedekle / İçe Aktar</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('claude')}
            className={`px-3 py-2 text-xs font-medium border-b-2 transition-colors flex items-center gap-1.5 ${
              activeTab === 'claude'
                ? 'border-[#2383E2] text-[#2383E2] dark:text-[#6EB5FF]'
                : 'border-transparent text-[#787774] hover:text-[#37352F] dark:hover:text-[#EDEDEC]'
            }`}
          >
            <Code className="w-3.5 h-3.5" />
            <span className="font-semibold text-[#2383E2] dark:text-[#6EB5FF]">🤖 Claude İçin Kodlar</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('harita_poi')}
            className={`px-3 py-2 text-xs font-medium border-b-2 transition-colors flex items-center gap-1.5 ${
              activeTab === 'harita_poi'
                ? 'border-[#2383E2] text-[#2383E2] dark:text-[#6EB5FF]'
                : 'border-transparent text-[#787774] hover:text-[#37352F] dark:hover:text-[#EDEDEC]'
            }`}
          >
            <MapIcon className="w-3.5 h-3.5" />
            <span>Harita & POI Ayarları</span>
          </button>
        </div>

        <div className="p-5 space-y-5 text-xs text-[#37352F] dark:text-[#EDEDEC] overflow-y-auto">
          {/* TAB 0: Görünüm & Tema Modu */}
          {activeTab === 'tema' && (
            <div className="space-y-4">
              <div>
                <h4 className="text-sm font-semibold text-[#37352F] dark:text-[#EDEDEC] mb-1">
                  Uygulama Teması
                </h4>
                <p className="text-[#787774] text-xs leading-relaxed">
                  Zihinex&apos;in renk modunu seçin. Otomatik modda yerel saatle gündüz beyaz, gece siyah temaya otomatik geçer.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* Aydınlık Mod */}
                <button
                  type="button"
                  onClick={() => onUpdateSettings?.({ tema: 'acik', tema_id: 'klasik' })}
                  className={`p-3.5 rounded-xl border text-left transition-all relative flex flex-col justify-between h-32 ${
                    settings.tema === 'acik' && !getThemeById(settings.tema_id)
                      ? 'border-[#2383E2] bg-[#F4F9FD] dark:bg-[#1A2633] ring-2 ring-[#2383E2]/30 shadow-xs'
                      : 'border-[#E9E9E7] dark:border-[#333332] bg-white dark:bg-[#202020] hover:border-[#2383E2]/50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="w-8 h-8 rounded-lg bg-[#FFF7ED] text-[#EA580C] flex items-center justify-center">
                      <Sun className="w-4 h-4" />
                    </div>
                    {settings.tema === 'acik' && !getThemeById(settings.tema_id) && (
                      <Check className="w-4 h-4 text-[#2383E2] stroke-[3]" />
                    )}
                  </div>
                  <div>
                    <span className="font-bold text-xs block text-[#37352F] dark:text-[#EDEDEC]">
                      Aydınlık mod
                    </span>
                    <span className="text-[11px] text-[#787774] block mt-0.5">
                      Her zaman beyaz tema
                    </span>
                  </div>
                </button>

                {/* Karanlık Mod */}
                <button
                  type="button"
                  onClick={() => onUpdateSettings?.({ tema: 'koyu', tema_id: 'klasik' })}
                  className={`p-3.5 rounded-xl border text-left transition-all relative flex flex-col justify-between h-32 ${
                    settings.tema === 'koyu' && !getThemeById(settings.tema_id)
                      ? 'border-[#2383E2] bg-[#F4F9FD] dark:bg-[#1A2633] ring-2 ring-[#2383E2]/30 shadow-xs'
                      : 'border-[#E9E9E7] dark:border-[#333332] bg-white dark:bg-[#202020] hover:border-[#2383E2]/50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="w-8 h-8 rounded-lg bg-[#2A2A2E] text-[#EDEDEC] flex items-center justify-center">
                      <Moon className="w-4 h-4" />
                    </div>
                    {settings.tema === 'koyu' && !getThemeById(settings.tema_id) && (
                      <Check className="w-4 h-4 text-[#2383E2] stroke-[3]" />
                    )}
                  </div>
                  <div>
                    <span className="font-bold text-xs block text-[#37352F] dark:text-[#EDEDEC]">
                      Karanlık mod
                    </span>
                    <span className="text-[11px] text-[#787774] block mt-0.5">
                      Her zaman siyah tema
                    </span>
                  </div>
                </button>

                {/* Otomatik Mod */}
                <button
                  type="button"
                  onClick={() => onUpdateSettings?.({ tema: 'otomatik', tema_id: 'klasik' })}
                  className={`p-3.5 rounded-xl border text-left transition-all relative flex flex-col justify-between h-32 ${
                    settings.tema === 'otomatik' && !getThemeById(settings.tema_id)
                      ? 'border-[#2383E2] bg-[#F4F9FD] dark:bg-[#1A2633] ring-2 ring-[#2383E2]/30 shadow-xs'
                      : 'border-[#E9E9E7] dark:border-[#333332] bg-white dark:bg-[#202020] hover:border-[#2383E2]/50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="w-8 h-8 rounded-lg bg-[#EEF2FF] dark:bg-[#2E3354] text-[#4F46E5] dark:text-[#818CF8] flex items-center justify-center">
                      <Sparkles className="w-4 h-4" />
                    </div>
                    {settings.tema === 'otomatik' && !getThemeById(settings.tema_id) && (
                      <Check className="w-4 h-4 text-[#2383E2] stroke-[3]" />
                    )}
                  </div>
                  <div>
                    <span className="font-bold text-xs block text-[#37352F] dark:text-[#EDEDEC]">
                      Otomatik mod
                    </span>
                    <span className="text-[11px] text-[#787774] block mt-0.5">
                      Gündüz beyaz, gece siyah
                    </span>
                  </div>
                </button>
              </div>

              {/* 30 temalık koleksiyon (Zihinex Tema Kataloğu) */}
              {onUpdateSettings && (
                <ThemePicker settings={settings} onChange={onUpdateSettings} />
              )}

              {/* Status and Information Box */}
              <div className="p-3.5 rounded-xl bg-[#F7F7F5] dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] space-y-2">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-xs text-[#37352F] dark:text-[#EDEDEC]">
                    Aktif Tema Durumu:
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#E7F3F8] dark:bg-[#1E3240] text-[#2383E2] dark:text-[#6EB5FF]">
                    {getThemeById(settings.tema_id)
                      ? `Koleksiyon: ${getThemeById(settings.tema_id)!.ad}`
                      : settings.tema === 'otomatik'
                      ? 'Otomatik (Gündüz 07:00–19:00 Beyaz / Gece 19:00–07:00 Siyah)'
                      : settings.tema === 'acik'
                      ? 'Sabit Aydınlık Mod (Beyaz)'
                      : 'Sabit Karanlık Mod (Siyah)'}
                  </span>
                </div>
                <p className="text-[11px] text-[#787774] leading-relaxed">
                  Otomatik mod seçildiğinde günün saatine göre arayüz kendiliğinden güncellenir. Gündüz vakti aydınlık, gece saatlerinde gözü yormayan koyu renkler kullanılır.
                </p>
              </div>
            </div>
          )}

          {/* TAB 1: Bağlantılar (Google Calendar) & Bildirimler (Aşama 2 #6 & Aşama 3 #9) */}
          {activeTab === 'baglantilar' && (
            <div className="space-y-4">
              <div className="p-4 rounded-[6px] bg-[#F7F7F5] dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-[#2383E2]" />
                    <span className="font-semibold text-sm">
                      Google Calendar Bağlantısı
                    </span>
                  </div>
                  {!needsAuth && googleUser ? (
                    <span className="px-2 py-0.5 rounded bg-[#DBEDDB] text-[#0F7B6C] dark:bg-[#1C3829] dark:text-[#4DAB9A] text-[11px] font-medium">
                      Bağlı ({googleUser.email})
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded bg-[#F1F1EF] dark:bg-[#333332] text-[#787774] text-[11px]">
                      Bağlı Değil
                    </span>
                  )}
                </div>

                <p className="text-[#787774] leading-relaxed">
                  Google Takvim etkinliklerinizi ve Gmail e-postalarınızı Zihinex ile
                  otomatik senkronize edin. Gelen kutusunda maillerinizi görüntüleyebilir ve
                  tek tıkla göreve dönüştürebilirsiniz.
                </p>

                {needsAuth || !googleUser ? (
                  <div className="pt-1 flex flex-wrap items-center gap-3">
                    {onGoogleLogin && (
                      <GoogleSignInButton
                        onClick={onGoogleLogin}
                        disabled={isLoggingIn}
                        label={
                          isLoggingIn
                            ? 'Bağlanıyor...'
                            : 'Google ile Giriş Yap (Takvim & Gmail)'
                        }
                      />
                    )}
                  </div>
                ) : (
                  <div className="pt-1 flex flex-wrap items-center gap-2">
                    {onOpenGoogleCalendarModal && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenGoogleCalendarModal();
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[6px] bg-[#2383E2] text-white font-medium hover:opacity-90 transition-opacity"
                      >
                        <Calendar className="w-3.5 h-3.5" />
                        <span>Senkronizasyon Ayarlarını Aç</span>
                      </button>
                    )}
                    {onGoogleLogout && (
                      <button
                        type="button"
                        onClick={onGoogleLogout}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] border border-[#E9E9E7] dark:border-[#3D3D3B] bg-white dark:bg-[#191919] text-[#787774] hover:text-[#D44C47]"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Bağlantıyı Kes</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Reminder Notification Browser Note (Aşama 2 — #6) */}
              <div className="p-4 rounded-[6px] bg-[#F7F7F5] dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] space-y-2">
                <div className="flex items-center gap-2 font-semibold">
                  <Bell className="w-4 h-4 text-[#D9730D]" />
                  <span>Tarayıcı Bildirimleri ve Hatırlatmalar</span>
                </div>
                <p className="text-[#787774] leading-relaxed">
                  Kayıtlara <strong>Zamanında</strong>, <strong>10 dk önce</strong>,{' '}
                  <strong>30 dk önce</strong> veya <strong>1 saat önce</strong>{' '}
                  hatırlatma ekleyebilirsiniz. Zamanı geldiğinde hem tarayıcı
                  bildirimi hem de uygulama içi bildirim (&ldquo;Ertele 10
                  dk&rdquo; ve &ldquo;Tamamla&rdquo; butonlarıyla) gösterilir.
                </p>
                <div className="px-3 py-2 rounded bg-[#FAEBDD] dark:bg-[#42301B] text-[#D9730D] dark:text-[#F6AD55] text-[11px]">
                  <strong>Not:</strong> Tarayıcı kısıtlamaları nedeniyle Zihinex
                  sekmesi tamamen kapalıyken bildirimler çalışmayabilir.
                  Hatırlatmaların zamanında tetiklenmesi için sekmenin açık
                  kalması önerilir.
                </div>
              </div>
            </div>
          )}

          {/* TAB: Antrenman Programım */}
          {activeTab === 'antrenman' && workoutProgram && onUpdateWorkoutProgram && (
            <WorkoutEditor
              workoutProgram={workoutProgram}
              onUpdateWorkoutProgram={onUpdateWorkoutProgram}
            />
          )}

          {/* TAB 2: Veri Yedekleme & İçe Aktarma (Aşama 5 — #12 fotoğraflar dahil) */}
          {activeTab === 'yedekleme' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-[6px] bg-[#F7F7F5] dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] space-y-2.5">
                <div className="font-semibold">
                  Dışa Aktar (JSON & Takvim .ics — Fotoğraflar Dahil)
                </div>
                <p className="text-[#787774]">
                  IndexedDB&apos;deki tüm Zihinex kayıtlarını ({pins.length}{' '}
                  kayıt ve {totalPhotosCount} sıkıştırılmış fotoğraf) tek bir
                  JSON dosyası olarak yedekleyin veya takvim olaylarını .ics
                  biçiminde indirin.
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleDownloadJson}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-[#37352F] dark:bg-[#EDEDEC] text-white dark:text-[#191919] font-medium hover:opacity-90 transition-opacity"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>
                      JSON Yedeği İndir ({pins.length} Kayıt, {totalPhotosCount}{' '}
                      Fotoğraf)
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={onExportIcs}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] border border-[#E9E9E7] dark:border-[#3D3D3B] bg-white dark:bg-[#191919] font-medium hover:bg-[#EFEFED] dark:hover:bg-[#2C2C2B] transition-colors"
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    <span>Takvimi .ics Olarak İndir</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('claude')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-[#2383E2] text-white font-medium hover:opacity-90 transition-opacity"
                  >
                    <Code className="w-3.5 h-3.5" />
                    <span>Claude İçin Kodları Paylaş / Kopyala (710 KB) →</span>
                  </button>
                </div>
              </div>

              <div className="p-3.5 rounded-[6px] bg-[#F7F7F5] dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] space-y-3">
                <div className="font-semibold">
                  JSON Yedeğinden Geri Yükle (İçe Aktar)
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] border border-[#E9E9E7] dark:border-[#3D3D3B] bg-white dark:bg-[#191919] font-medium hover:bg-[#EFEFED] dark:hover:bg-[#2C2C2B] transition-colors"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>JSON Yedek Dosyası Seç...</span>
                </button>

                {previewItems && (
                  <div className="p-3 rounded-[6px] bg-white dark:bg-[#191919] border border-[#E9E9E7] dark:border-[#3D3D3B] space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">
                        Önizleme: {previewItems.length} kayıt (
                        {previewItems.reduce(
                          (acc, p) => acc + (p.fotograflar?.length || 0),
                          0
                        )}{' '}
                        fotoğraf) bulundu
                      </span>
                      {previewDate && (
                        <span className="text-[11px] text-[#787774] tabular-nums">
                          Yedek tarihi: {previewDate.slice(0, 10)}
                        </span>
                      )}
                    </div>

                    <div className="max-h-28 overflow-y-auto space-y-1 border-y border-[#E9E9E7] dark:border-[#2F2F2F] py-1.5">
                      {previewItems.slice(0, 8).map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center gap-1.5 text-[11px] truncate"
                        >
                          <span>{p.emoji}</span>
                          <span className="font-medium truncate">
                            {p.baslik}
                          </span>
                        </div>
                      ))}
                      {previewItems.length > 8 && (
                        <div className="text-[11px] text-[#787774]">
                          + {previewItems.length - 8} kayıt daha...
                        </div>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-[11px] text-[#787774]">
                        İçe aktarma yöntemi:
                      </div>
                      <div className="flex items-center gap-3">
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="radio"
                            name="importMode"
                            checked={importMode === 'birlestir'}
                            onChange={() => setImportMode('birlestir')}
                          />
                          <span>Mevcut kayıtlarla birleştir</span>
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="radio"
                            name="importMode"
                            checked={importMode === 'uzerine_yaz'}
                            onChange={() => setImportMode('uzerine_yaz')}
                          />
                          <span>Tümünün üzerine yaz</span>
                        </label>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleConfirmImport}
                      className="w-full py-1.5 rounded-[6px] bg-[#2383E2] text-white font-medium hover:opacity-95"
                    >
                      İçe Aktarmayı Onayla
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: Claude Kod Paylaşımı */}
          {activeTab === 'claude' && (
            <div className="space-y-4">
              <div className="p-4 rounded-[8px] bg-[#E7F3F8] dark:bg-[#1E3240] border border-[#D3E7F2] dark:border-[#2C485C] space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#2383E2] dark:text-[#6EB5FF]">
                  <Code className="w-4 h-4" />
                  <span>Tüm Zihinex Proje Kodları (38 Dosya · ~710 KB)</span>
                </div>
                <p className="text-xs text-[#37352F] dark:text-[#EDEDEC] leading-relaxed">
                  Web önizleme penceresi güvenlik koruması (iframe sandbox) nedeniyle doğrudan bilgisayarınıza indirme işlemini engellemiş olabilir. Kodları Claude&apos;a eksiksiz aktarmak için aşağıdaki 3 garantili yöntemden dilediğinizi kullanabilirsiniz:
                </p>
              </div>

              {/* Yöntem 1: Panoya Kopyala */}
              <div className="p-4 rounded-[6px] bg-[#F7F7F5] dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] space-y-2.5">
                <div className="font-semibold flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-[#2383E2] text-white flex items-center justify-center text-[10px] font-bold">
                      1
                    </span>
                    <span className="text-sm">Tek Tıkla Panoya Kopyala (En Pratik)</span>
                  </div>
                  <span className="text-[11px] font-medium text-[#2383E2] bg-[#E7F3F8] dark:bg-[#1C2C38] px-2 py-0.5 rounded">
                    Tavsiye Edilen
                  </span>
                </div>
                <p className="text-[#787774] leading-relaxed">
                  Tüm proje dosyalarını (kodlar, bileşenler, tipler, stiller) tek seferde panonuza kopyalar. Kopyaladıktan sonra Claude sohbet kutusuna gidip <strong>Ctrl+V</strong> (Mac&apos;te Cmd+V) yapmanız yeterlidir.
                </p>
                <button
                  type="button"
                  onClick={handleCopyBundle}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-[6px] bg-[#2383E2] text-white font-medium hover:opacity-90 transition-opacity shadow-sm"
                >
                  {copiedBundle ? (
                    <Check className="w-4 h-4 text-white" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                  <span>
                    {copiedBundle
                      ? 'Tüm Kodlar Kopyalandı! (Claude\'a Ctrl+V yapın)'
                      : 'Tüm Kodları Panoya Kopyala (710 KB)'}
                  </span>
                </button>
              </div>

              {/* Yöntem 2: Yeni Sekmede Aç ve Farklı Kaydet */}
              <div className="p-4 rounded-[6px] bg-[#F7F7F5] dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] space-y-2.5">
                <div className="font-semibold flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-[#37352F] dark:bg-[#EDEDEC] text-white dark:text-[#191919] flex items-center justify-center text-[10px] font-bold">
                    2
                  </span>
                  <span className="text-sm">Yeni Sekmede Aç & Dosya Olarak Kaydet (Ctrl+S)</span>
                </div>
                <p className="text-[#787774] leading-relaxed">
                  Yeni sekmede açılan sayfa iframe dışında bağımsız çalıştığı için tarayıcınızın indirme engeline takılmaz. Sayfa açılınca klavyenizden <strong>Ctrl+S</strong> (Mac&apos;te Cmd+S) yaparak <code>proje_kodlari.txt</code> adıyla bilgisayarınıza kaydedebilir ve Claude&apos;a dosya olarak yükleyebilirsiniz.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href="/proje_kodlari.txt"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-[6px] bg-[#37352F] dark:bg-[#EDEDEC] text-white dark:text-[#191919] font-medium hover:opacity-90 transition-opacity"
                  >
                    <ExternalLink className="w-4 h-4" />
                    <span>Yeni Sekmede Aç (Ctrl+S ile Kaydet)</span>
                  </a>
                  <button
                    type="button"
                    onClick={handleDownloadBundle}
                    disabled={isDownloadingBundle}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[6px] border border-[#E9E9E7] dark:border-[#3D3D3B] bg-white dark:bg-[#191919] font-medium hover:bg-[#EFEFED] dark:hover:bg-[#2C2C2B] transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{isDownloadingBundle ? 'İndiriliyor...' : 'Doğrudan İndirmeyi Dene'}</span>
                  </button>
                </div>
              </div>

              {/* Yöntem 3: Kodları Ekranda Gör ve Seç */}
              <div className="p-4 rounded-[6px] bg-[#F7F7F5] dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] space-y-2.5">
                <div className="font-semibold flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-[#787774] text-white flex items-center justify-center text-[10px] font-bold">
                    3
                  </span>
                  <span className="text-sm">Kodları Ekranda Gör & Kendin Kopyala</span>
                </div>
                <p className="text-[#787774] leading-relaxed">
                  Tüm dosya içeriklerini ekranda açılan metin kutusunda görün, tek tıkla tümünü seçip panoya kopyalayın.
                </p>
                <button
                  type="button"
                  onClick={async () => {
                    await fetchBundleText();
                    setShowBundleViewer(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[6px] border border-[#E9E9E7] dark:border-[#3D3D3B] bg-white dark:bg-[#191919] font-medium hover:bg-[#EFEFED] dark:hover:bg-[#2C2C2B] transition-colors"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Kodları Ekranda Aç & Seç</span>
                </button>
              </div>
            </div>
          )}

          {/* TAB 3: Harita & POI Gizleme Rehberi (Aşama 1 — #2) */}
          {activeTab === 'harita_poi' && (
            <div className="p-4 rounded-[6px] bg-[#F7F7F5] dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] space-y-3">
              <div className="font-semibold text-sm flex items-center gap-2">
                <MapIcon className="w-4 h-4 text-[#2383E2]" />
                <span>
                  Haritada Mağaza, AVM ve Durak (POI) Etiketlerini Kapatma
                </span>
              </div>
              <p className="text-[#787774] leading-relaxed">
                Zihinex haritası özel emojili pinler için Google Maps{' '}
                <strong>AdvancedMarker</strong> ve <strong>mapId</strong>{' '}
                kullanmaktadır. Google Maps mimarisinde <code>mapId</code> aktif
                olduğunda istemci tarafındaki <code>styles</code> dizisi yerine
                Google Cloud Console üzerindeki harita stili uygulanır.
              </p>
              <div className="p-3 rounded bg-white dark:bg-[#191919] border border-[#E9E9E7] dark:border-[#3D3D3B] space-y-1.5">
                <div className="font-semibold text-[#37352F] dark:text-[#EDEDEC]">
                  Cloud Console&apos;da POI&apos;leri Kapatma Adımları:
                </div>
                <ol className="list-decimal list-inside space-y-1 text-[#787774]">
                  <li>
                    <strong>Google Cloud Console → Google Maps Platform → Map Styles</strong>{' '}
                    sayfasını açın ve yeni bir stil oluşturun.
                  </li>
                  <li>
                    <strong>Points of interest (POI)</strong> ve{' '}
                    <strong>Transit station</strong> katmanlarının görünürlüğünü{' '}
                    <strong>Off (Kapalı)</strong> yapıp kaydedin.
                  </li>
                  <li>
                    <strong>Map Management</strong> sekmesinden kullandığınız{' '}
                    <code>Map ID</code>&apos;ye bu stili bağlayın ve{' '}
                    <code>.env</code> dosyanıza{' '}
                    <code>VITE_GOOGLE_MAPS_MAP_ID</code> olarak ekleyin.
                  </li>
                </ol>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-[6px] bg-[#FDEBEC] text-[#D44C47]">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-[6px] bg-[#EDF3EC] text-[#448361]">
              <Check className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}
        </div>
      </div>

      {/* Claude Code Viewer Modal */}
      {showBundleViewer && (
        <div className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
          <div className="bg-white dark:bg-[#191919] border border-[#E9E9E7] dark:border-[#333332] rounded-lg max-w-4xl w-full h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E9E9E7] dark:border-[#333332] flex items-center justify-between shrink-0">
              <div>
                <h3 className="font-semibold text-sm text-[#37352F] dark:text-[#EDEDEC] flex items-center gap-2">
                  <Code className="w-4 h-4 text-[#2383E2]" />
                  <span>Zihinex Tüm Kodları (proje_kodlari.txt · ~710 KB)</span>
                </h3>
                <p className="text-xs text-[#787774] mt-0.5">
                  Bu kutudaki metni kopyalayıp Claude mesaj kutusuna doğrudan yapıştırabilirsiniz.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBundleViewer(false)}
                className="p-1 rounded text-[#787774] hover:text-[#37352F] dark:hover:text-[#EDEDEC]"
                title="Kapat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 flex-1 flex flex-col min-h-0 bg-[#F7F7F5] dark:bg-[#20201F]">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2 shrink-0">
                <span className="text-xs text-[#787774]">
                  İpucu: Kutuya tıklayıp <strong>Ctrl+A</strong> ardından <strong>Ctrl+C</strong> yapabilirsiniz.
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      if (bundleTextareaRef.current) {
                        bundleTextareaRef.current.focus();
                        bundleTextareaRef.current.select();
                        try {
                          await navigator.clipboard.writeText(bundleContent);
                          setCopiedBundle(true);
                          setTimeout(() => setCopiedBundle(false), 3000);
                        } catch {
                          try {
                            document.execCommand('copy');
                            setCopiedBundle(true);
                            setTimeout(() => setCopiedBundle(false), 3000);
                          } catch {
                            // user can press Ctrl+C
                          }
                        }
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-[#2383E2] text-white text-xs font-medium hover:opacity-90 shadow-sm"
                  >
                    {copiedBundle ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedBundle ? 'Kopyalandı!' : 'Hepsini Seç & Panoya Kopyala'}</span>
                  </button>
                  <a
                    href="/proje_kodlari.txt"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] border border-[#E9E9E7] dark:border-[#3D3D3B] bg-white dark:bg-[#191919] text-xs font-medium text-[#37352F] dark:text-[#EDEDEC] hover:bg-[#EFEFED] dark:hover:bg-[#2C2C2B]"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Yeni Sekmede Aç</span>
                  </a>
                </div>
              </div>
              <textarea
                ref={bundleTextareaRef}
                readOnly
                value={bundleContent}
                className="flex-1 w-full p-3 font-mono text-xs bg-white dark:bg-[#191919] border border-[#E9E9E7] dark:border-[#333332] rounded-[6px] resize-none focus:outline-none focus:ring-1 focus:ring-[#2383E2] text-[#37352F] dark:text-[#EDEDEC]"
              />
            </div>

            <div className="px-5 py-3 border-t border-[#E9E9E7] dark:border-[#333332] flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setShowBundleViewer(false)}
                className="px-4 py-1.5 rounded-[6px] bg-[#37352F] dark:bg-[#EDEDEC] text-white dark:text-[#191919] text-xs font-medium hover:opacity-90"
              >
                Kapat
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
