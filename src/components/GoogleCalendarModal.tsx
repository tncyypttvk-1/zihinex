import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  Calendar,
  CheckCircle2,
  ExternalLink,
  LogOut,
  MapPin,
  RefreshCw,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { PinItem } from '../types/zihinex';
import {
  createEventInGoogleCalendar,
  deleteEventFromGoogleCalendar,
  fetchGoogleCalendarEventsAsPins,
  updateEventInGoogleCalendar,
} from '../lib/googleCalendar';
import { GoogleSignInButton } from './GoogleSignInButton';
import { formatTurkishDateTime } from '../lib/formatters';

interface GoogleCalendarModalProps {
  isOpen: boolean;
  onClose: () => void;
  googleUser: User | null;
  needsAuth: boolean;
  isLoggingIn: boolean;
  onGoogleLogin: () => Promise<void>;
  onGoogleLogout: () => Promise<void>;
  pins: PinItem[];
  onMergeSyncedPins: (syncedPins: PinItem[]) => Promise<void>;
  onUpdateSinglePin: (updated: PinItem) => Promise<void>;
  onRequireReauth: () => void;
}

type PendingConfirmationAction =
  | {
      type: 'push_multiple';
      pinsToPush: PinItem[];
    }
  | {
      type: 'update_single';
      pin: PinItem;
      eventId: string;
    }
  | {
      type: 'delete_single';
      pin: PinItem;
      eventId: string;
    };

export const GoogleCalendarModal: React.FC<GoogleCalendarModalProps> = ({
  isOpen,
  onClose,
  googleUser,
  needsAuth,
  isLoggingIn,
  onGoogleLogin,
  onGoogleLogout,
  pins,
  onMergeSyncedPins,
  onUpdateSinglePin,
  onRequireReauth,
}) => {
  const [rangeOption, setRangeOption] = useState<'7_30' | 'bu_hafta' | '30_90'>(
    '7_30'
  );
  const [isSyncingPull, setIsSyncingPull] = useState(false);
  const [isExecutingMutate, setIsExecutingMutate] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Mandatory User Confirmation Dialog state before mutating/updating/deleting Google Calendar data
  const [pendingConfirmation, setPendingConfirmation] =
    useState<PendingConfirmationAction | null>(null);

  const syncedPins = useMemo(
    () =>
      pins.filter(
        (p) => p.durum !== 'arsiv' && Boolean(p.google_calendar_event_id)
      ),
    [pins]
  );

  const unsyncedDatedPins = useMemo(
    () =>
      pins.filter(
        (p) =>
          p.durum !== 'arsiv' &&
          Boolean(p.zaman.baslangic) &&
          !p.google_calendar_event_id
      ),
    [pins]
  );

  if (!isOpen) return null;

  const computeTimeRange = () => {
    const now = Date.now();
    if (rangeOption === 'bu_hafta') {
      return {
        timeMin: new Date(now - 2 * 24 * 60 * 60 * 1000).toISOString(),
        timeMax: new Date(now + 7 * 24 * 60 * 60 * 1000).toISOString(),
      };
    }
    if (rangeOption === '30_90') {
      return {
        timeMin: new Date(now - 30 * 24 * 60 * 60 * 1000).toISOString(),
        timeMax: new Date(now + 90 * 24 * 60 * 60 * 1000).toISOString(),
      };
    }
    return {
      timeMin: new Date(now - 7 * 24 * 60 * 60 * 1000).toISOString(),
      timeMax: new Date(now + 30 * 24 * 60 * 60 * 1000).toISOString(),
    };
  };

  const handlePullFromGoogleCalendar = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    setIsSyncingPull(true);

    try {
      const { timeMin, timeMax } = computeTimeRange();
      const fetchedPins = await fetchGoogleCalendarEventsAsPins(
        timeMin,
        timeMax
      );
      await onMergeSyncedPins(fetchedPins);

      const withCoordsCount = fetchedPins.filter(
        (p) => p.konum.tur === 'fiziksel' && p.konum.koordinat
      ).length;
      const withCountdownCount = fetchedPins.filter(
        (p) => p.geri_sayim.goster
      ).length;

      setStatusMessage(
        `${fetchedPins.length} Google Calendar etkinliği senkronize edildi (${withCoordsCount} fiziksel konum haritaya eşleştirildi, ${withCountdownCount} yaklaşan etkinlik canlı geri sayıma eklendi).`
      );
    } catch (err: unknown) {
      if (err instanceof Error && err.message === 'NEED_AUTH') {
        onRequireReauth();
        setErrorMessage(
          'Google Calendar oturumunuzun süresi doldu. Lütfen tekrar Google ile giriş yapın.'
        );
      } else {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Google Calendar verileri alınırken bir hata oluştu.'
        );
      }
    } finally {
      setIsSyncingPull(false);
    }
  };

  const handleExecuteConfirmedAction = async () => {
    if (!pendingConfirmation) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setIsExecutingMutate(true);

    try {
      if (pendingConfirmation.type === 'push_multiple') {
        let createdCount = 0;
        const nowIso = new Date().toISOString();
        for (const pin of pendingConfirmation.pinsToPush) {
          const res = await createEventInGoogleCalendar(pin);
          await onUpdateSinglePin({
            ...pin,
            google_calendar_event_id: res.eventId,
            google_calendar_html_link: res.htmlLink,
            google_calendar_senkron_zamani: nowIso,
          });
          createdCount++;
        }
        setStatusMessage(
          `${createdCount} Zihinex kaydı Google Calendar hesabınıza başarıyla eklendi.`
        );
      } else if (pendingConfirmation.type === 'update_single') {
        const nowIso = new Date().toISOString();
        const res = await updateEventInGoogleCalendar(
          pendingConfirmation.eventId,
          pendingConfirmation.pin
        );
        await onUpdateSinglePin({
          ...pendingConfirmation.pin,
          google_calendar_event_id: res.eventId,
          google_calendar_html_link: res.htmlLink,
          google_calendar_senkron_zamani: nowIso,
        });
        setStatusMessage(
          `“${pendingConfirmation.pin.baslik}” etkinliği Google Calendar üzerinde güncellendi.`
        );
      } else if (pendingConfirmation.type === 'delete_single') {
        await deleteEventFromGoogleCalendar(pendingConfirmation.eventId);
        await onUpdateSinglePin({
          ...pendingConfirmation.pin,
          google_calendar_event_id: null,
          google_calendar_html_link: null,
          google_calendar_senkron_zamani: null,
        });
        setStatusMessage(
          `“${pendingConfirmation.pin.baslik}” etkinliği Google Calendar üzerinden silindi.`
        );
      }
      setPendingConfirmation(null);
    } catch (err: unknown) {
      if (err instanceof Error && err.message === 'NEED_AUTH') {
        onRequireReauth();
        setErrorMessage(
          'Google Calendar oturumunuzun süresi doldu. Lütfen tekrar Google ile giriş yapın.'
        );
      } else {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Google Calendar işlemi sırasında bir hata oluştu.'
        );
      }
    } finally {
      setIsExecutingMutate(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[1px] p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-[6px] bg-[#FBFBFA] dark:bg-[#202020] border border-[#E9E9E7] dark:border-[#2F2F2F] shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#E9E9E7] dark:border-[#2F2F2F] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Calendar className="w-4 h-4 text-[#2383E2]" />
            <div>
              <h2 className="text-sm font-bold text-[#37352F] dark:text-[#EDEDEC]">
                Google Calendar Optimizasyonu & Senkronizasyon
              </h2>
              <p className="text-[11px] text-[#787774]">
                Mevcut Google Takvim etkinliklerinizi İstanbul haritası ve canlı geri sayım ile birleştirin
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-[6px] text-[#787774] hover:text-[#37352F] dark:hover:text-[#EDEDEC] hover:bg-[#EFEFED] dark:hover:bg-[#2C2C2B]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs text-[#37352F] dark:text-[#EDEDEC]">
          {/* Account Connection Section */}
          <div className="p-4 rounded-[6px] bg-[#F7F7F5] dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] flex flex-wrap items-center justify-between gap-3">
            {needsAuth || !googleUser ? (
              <div className="space-y-1">
                <div className="font-semibold text-xs">
                  Google Hesabınızı Bağlayın
                </div>
                <p className="text-[11px] text-[#787774]">
                  Kullandığınız Google Calendar etkinliklerini Zihinex haritasına, takvimine ve canlı geri sayım penceresine aktarmak için giriş yapın.
                </p>
              </div>
            ) : (
              <div className="flex items-center gap-3">
                {googleUser.photoURL ? (
                  <img
                    src={googleUser.photoURL}
                    alt={googleUser.displayName || 'Kullanıcı'}
                    className="w-8 h-8 rounded-full border border-[#E9E9E7] dark:border-[#3D3D3B]"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-[#E7F3F8] text-[#2383E2] flex items-center justify-center font-bold text-xs">
                    {(googleUser.displayName || googleUser.email || 'G')[0].toUpperCase()}
                  </div>
                )}
                <div>
                  <div className="font-semibold text-xs flex items-center gap-1.5">
                    <span>{googleUser.displayName || 'Google Kullanıcısı'}</span>
                    <span className="px-1.5 py-0.5 rounded-[4px] bg-[#DBEDDB] text-[#0F7B6C] dark:bg-[#1C3829] dark:text-[#4DAB9A] text-[10px] font-medium">
                      Bağlı
                    </span>
                  </div>
                  <div className="text-[11px] text-[#787774]">
                    {googleUser.email}
                  </div>
                </div>
              </div>
            )}

            <div>
              {needsAuth || !googleUser ? (
                <GoogleSignInButton
                  onClick={onGoogleLogin}
                  disabled={isLoggingIn}
                  label={
                    isLoggingIn ? 'Bağlanıyor...' : 'Sign in with Google'
                  }
                />
              ) : (
                <button
                  type="button"
                  onClick={onGoogleLogout}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] border border-[#E9E9E7] dark:border-[#3D3D3B] text-[#787774] hover:text-[#E03E3E] hover:bg-white dark:hover:bg-[#191919] transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Bağlantıyı Kes</span>
                </button>
              )}
            </div>
          </div>

          {/* Status & Error Alerts */}
          {statusMessage && (
            <div className="p-3 rounded-[6px] bg-[#DBEDDB]/70 dark:bg-[#1C3829] border border-[#0F7B6C]/30 text-[#0F7B6C] dark:text-[#4DAB9A] flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{statusMessage}</span>
            </div>
          )}

          {errorMessage && (
            <div className="p-3 rounded-[6px] bg-[#FBE4E4] dark:bg-[#492222] border border-[#E03E3E]/30 text-[#E03E3E] dark:text-[#FF7369] flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Mandatory Confirmation Modal Box (when mutating Google Calendar) */}
          {pendingConfirmation && (
            <div className="p-4 rounded-[6px] bg-[#FAEBDD] dark:bg-[#42301B] border border-[#D9730D]/40 text-[#37352F] dark:text-[#EDEDEC] space-y-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-[#D9730D] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-bold text-xs text-[#D9730D] dark:text-[#F6AD55]">
                    Google Calendar Değişiklik Onayı Gerekiyor
                  </div>
                  {pendingConfirmation.type === 'push_multiple' && (
                    <p className="text-xs">
                      Seçilen{' '}
                      <strong>
                        {pendingConfirmation.pinsToPush.length} adet Zihinex kaydı
                      </strong>{' '}
                      birincil Google Calendar hesabınıza yeni etkinlik olarak eklenecektir:
                      <span className="block mt-1 font-medium text-[11px]">
                        {pendingConfirmation.pinsToPush
                          .slice(0, 5)
                          .map((p) => `• ${p.emoji} ${p.baslik}`)
                          .join('  ')}
                        {pendingConfirmation.pinsToPush.length > 5
                          ? ` (+${pendingConfirmation.pinsToPush.length - 5} diğer)`
                          : ''}
                      </span>
                    </p>
                  )}
                  {pendingConfirmation.type === 'update_single' && (
                    <p className="text-xs">
                      Google Calendar üzerindeki{' '}
                      <strong>
                        “{pendingConfirmation.pin.baslik}”
                      </strong>{' '}
                      etkinliğinin tarih, saat, konum ve açıklama bilgileri Zihinex'teki güncel verilerle değiştirilecektir. Onaylıyor musunuz?
                    </p>
                  )}
                  {pendingConfirmation.type === 'delete_single' && (
                    <p className="text-xs">
                      <strong>
                        “{pendingConfirmation.pin.baslik}”
                      </strong>{' '}
                      etkinliği birincil Google Calendar hesabınızdan kalıcı olarak silinecektir (Zihinex üzerindeki yerel kaydınız korunur). Onaylıyor musunuz?
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={isExecutingMutate}
                  onClick={() => setPendingConfirmation(null)}
                  className="px-3 py-1.5 rounded-[6px] border border-[#E9E9E7] dark:border-[#3D3D3B] bg-white dark:bg-[#191919] text-[#787774] hover:text-[#37352F]"
                >
                  İptal
                </button>
                <button
                  type="button"
                  disabled={isExecutingMutate}
                  onClick={handleExecuteConfirmedAction}
                  className={`px-3.5 py-1.5 rounded-[6px] font-semibold text-white ${
                    pendingConfirmation.type === 'delete_single'
                      ? 'bg-[#E03E3E] hover:bg-[#c83232]'
                      : 'bg-[#2383E2] hover:bg-[#1b6ec2]'
                  }`}
                >
                  {isExecutingMutate
                    ? 'İşleniyor...'
                    : pendingConfirmation.type === 'delete_single'
                    ? 'Evet, Google Takvim’den Sil'
                    : 'Onayla ve Uygula'}
                </button>
              </div>
            </div>
          )}

          {/* 1. Pull & Optimize Events from Google Calendar */}
          {!needsAuth && googleUser && (
            <div className="p-4 rounded-[6px] bg-white dark:bg-[#191919] border border-[#E9E9E7] dark:border-[#2F2F2F] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold">
                  <ArrowDownToLine className="w-4 h-4 text-[#2383E2]" />
                  <span>
                    1. Google Calendar’dan Etkinlikleri Çek ve Optimize Et
                  </span>
                </div>
                <span className="text-[11px] text-[#787774]">
                  {syncedPins.length} senkronize kayıt
                </span>
              </div>

              <p className="text-[11px] text-[#787774] leading-relaxed">
                Google Calendar etkinliklerinizdeki fiziksel adresler otomatik olarak İstanbul haritasındaki gerçek koordinatlara yerleştirilir, Google Meet bağlantıları ayrıştırılır ve yaklaşan etkinlikler canlı geri sayım sayacına bağlanır.
              </p>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      { id: 'bu_hafta', label: 'Bu Hafta (±7 Gün)' },
                      { id: '7_30', label: 'Son 7 + Gelecek 30 Gün' },
                      { id: '30_90', label: 'Geniş Aralık (90 Gün)' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setRangeOption(opt.id)}
                      className={`px-2.5 py-1 rounded-[6px] border text-[11px] transition-colors ${
                        rangeOption === opt.id
                          ? 'bg-[#E7F3F8] text-[#2383E2] border-[#D3E7F2] dark:bg-[#1E3240] dark:text-[#6EB5FF] font-medium'
                          : 'border-[#E9E9E7] dark:border-[#333332] text-[#787774]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={isSyncingPull}
                  onClick={handlePullFromGoogleCalendar}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[6px] bg-[#2383E2] text-white font-semibold hover:opacity-95 disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${
                      isSyncingPull ? 'animate-spin' : ''
                    }`}
                  />
                  <span>
                    {isSyncingPull
                      ? 'Senkronize Ediliyor...'
                      : 'Google Calendar ile Senkronize Et'}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* 2. Push Local Zihinex Dated Records to Google Calendar */}
          {!needsAuth && googleUser && (
            <div className="p-4 rounded-[6px] bg-white dark:bg-[#191919] border border-[#E9E9E7] dark:border-[#2F2F2F] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold">
                  <ArrowUpFromLine className="w-4 h-4 text-[#0F7B6C]" />
                  <span>
                    2. Zihinex Kayıtlarını Google Calendar’a Gönder ({unsyncedDatedPins.length})
                  </span>
                </div>
                {unsyncedDatedPins.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setPendingConfirmation({
                        type: 'push_multiple',
                        pinsToPush: unsyncedDatedPins,
                      })
                    }
                    className="px-2.5 py-1 rounded-[6px] bg-[#DBEDDB] text-[#0F7B6C] dark:bg-[#1C3829] dark:text-[#4DAB9A] font-semibold text-[11px] hover:opacity-90"
                  >
                    Tümünü Google Calendar’a Aktar ({unsyncedDatedPins.length})
                  </button>
                )}
              </div>

              {unsyncedDatedPins.length === 0 ? (
                <div className="text-[11px] text-[#787774] py-2">
                  Tarihli tüm Zihinex kayıtlarınız zaten Google Calendar ile eşleştirilmiş durumda.
                </div>
              ) : (
                <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                  {unsyncedDatedPins.map((pin) => (
                    <div
                      key={pin.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-[6px] bg-[#F7F7F5] dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-medium truncate">
                          {pin.emoji} {pin.baslik}
                        </div>
                        <div className="text-[11px] text-[#787774] flex items-center gap-2 mt-0.5">
                          <span>
                            📅 {formatTurkishDateTime(pin.zaman.baslangic)}
                          </span>
                          {pin.konum.metin && (
                            <span className="truncate">
                              · 📍 {pin.konum.metin}
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setPendingConfirmation({
                            type: 'push_multiple',
                            pinsToPush: [pin],
                          })
                        }
                        className="shrink-0 px-2.5 py-1 rounded-[6px] bg-white dark:bg-[#191919] border border-[#E9E9E7] dark:border-[#3D3D3B] text-[#2383E2] font-medium text-[11px] hover:bg-[#E7F3F8] dark:hover:bg-[#1E3240]"
                      >
                        Takvime Ekle
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 3. Already Synced Events List */}
          {!needsAuth && googleUser && syncedPins.length > 0 && (
            <div className="p-4 rounded-[6px] bg-white dark:bg-[#191919] border border-[#E9E9E7] dark:border-[#2F2F2F] space-y-2.5">
              <div className="font-semibold flex items-center justify-between">
                <span>Senkronize Edilmiş Etkinlikler ({syncedPins.length})</span>
                <span className="text-[11px] font-normal text-[#787774]">
                  Harita + Geri Sayım Aktif
                </span>
              </div>
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                {syncedPins.map((pin) => (
                  <div
                    key={pin.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-[6px] bg-[#F7F7F5] dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-medium truncate flex items-center gap-1.5">
                        <span>{pin.emoji}</span>
                        <span className="truncate">{pin.baslik}</span>
                        {pin.konum.koordinat && (
                          <span
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-[#DBEDDB] text-[#0F7B6C] dark:bg-[#1C3829] dark:text-[#4DAB9A] text-[10px]"
                            title="Haritada konumlandırıldı"
                          >
                            <MapPin className="w-2.5 h-2.5" />
                            Harita
                          </span>
                        )}
                        {pin.geri_sayim.goster && (
                          <span
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-[#E7F3F8] text-[#2383E2] dark:bg-[#1E3240] dark:text-[#6EB5FF] text-[10px]"
                            title="Canlı geri sayım açık"
                          >
                            <Timer className="w-2.5 h-2.5" />
                            Sayaç
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#787774] mt-0.5">
                        {formatTurkishDateTime(pin.zaman.baslangic)}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {pin.google_calendar_html_link && (
                        <a
                          href={pin.google_calendar_html_link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 rounded-[6px] text-[#787774] hover:text-[#2383E2] hover:bg-white dark:hover:bg-[#191919]"
                          title="Google Calendar'da Aç"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setPendingConfirmation({
                            type: 'update_single',
                            pin,
                            eventId: pin.google_calendar_event_id!,
                          })
                        }
                        className="px-2 py-1 rounded-[6px] text-[11px] text-[#787774] hover:text-[#37352F] dark:hover:text-[#EDEDEC] hover:bg-white dark:hover:bg-[#191919]"
                        title="Değişiklikleri Google Calendar'a yaz"
                      >
                        Güncelle
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setPendingConfirmation({
                            type: 'delete_single',
                            pin,
                            eventId: pin.google_calendar_event_id!,
                          })
                        }
                        className="p-1.5 rounded-[6px] text-[#787774] hover:text-[#E03E3E] hover:bg-white dark:hover:bg-[#191919]"
                        title="Google Calendar'dan Sil"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
