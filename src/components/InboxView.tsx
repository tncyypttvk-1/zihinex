import React, { useState, useMemo } from 'react';
import { User } from 'firebase/auth';
import {
  Inbox,
  Mail,
  BookOpen,
  Plus,
  RefreshCw,
  ExternalLink,
  Check,
  Calendar as CalendarIcon,
  MapPin,
  Clock,
  Sparkles,
  AlertCircle,
  ChevronRight,
  Filter,
} from 'lucide-react';
import { GmailMessageItem, formatEmailTimestamp } from '../lib/gmail';
import { PinItem, PinPhoto } from '../types/zihinex';
import {
  getPinTypeMeta,
  getPriorityMeta,
  formatPinLocationDisplay,
  formatTurkishDateTime,
} from '../lib/formatters';
import { GoogleSignInButton } from './GoogleSignInButton';

export interface InboxViewProps {
  inboxPins: PinItem[];
  emails: GmailMessageItem[];
  isLoadingEmails: boolean;
  emailError: string | null;
  googleUser: User | null;
  needsAuth: boolean;
  isLoggingIn: boolean;
  userEmail: string | null;
  onLogin: () => void;
  onRefreshEmails: () => void;
  onConvertEmailToPin: (email: GmailMessageItem) => void;
  onSelectPin: (pinId: string) => void;
  onUpdatePin: (pin: PinItem) => void;
  onOpenScanner: (photo?: PinPhoto | null, sourcePinId?: string | null) => void;
  onOpenPalette: () => void;
  onShowPinOnMap: (pin: PinItem) => void;
  convertedEmailIds?: Set<string>;
}

export type InboxFilterTab = 'hepsi' | 'mailler' | 'notlar';

export const InboxView: React.FC<InboxViewProps> = ({
  inboxPins,
  emails,
  isLoadingEmails,
  emailError,
  googleUser,
  needsAuth,
  isLoggingIn,
  userEmail,
  onLogin,
  onRefreshEmails,
  onConvertEmailToPin,
  onSelectPin,
  onUpdatePin,
  onOpenScanner,
  onOpenPalette,
  onShowPinOnMap,
  convertedEmailIds = new Set(),
}) => {
  const [activeTab, setActiveTab] = useState<InboxFilterTab>('hepsi');
  const [searchFilter, setSearchFilter] = useState('');

  const isGoogleConnected = !needsAuth && Boolean(googleUser);
  const displayEmail = userEmail || googleUser?.email || null;

  const unreadEmailCount = useMemo(
    () => emails.filter((m) => m.isUnread).length,
    [emails]
  );

  // Filtered emails by search
  const filteredEmails = useMemo(() => {
    if (!searchFilter.trim()) return emails;
    const q = searchFilter.trim().toLowerCase();
    return emails.filter(
      (m) =>
        m.subject.toLowerCase().includes(q) ||
        m.fromName.toLowerCase().includes(q) ||
        m.fromEmail.toLowerCase().includes(q) ||
        m.snippet.toLowerCase().includes(q)
    );
  }, [emails, searchFilter]);

  // Filtered pins by search
  const filteredPins = useMemo(() => {
    if (!searchFilter.trim()) return inboxPins;
    const q = searchFilter.trim().toLowerCase();
    return inboxPins.filter(
      (p) =>
        p.baslik.toLowerCase().includes(q) ||
        p.not.toLowerCase().includes(q) ||
        p.konum.metin.toLowerCase().includes(q)
    );
  }, [inboxPins, searchFilter]);

  const totalItemsCount = emails.length + inboxPins.length;

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6 max-w-5xl mx-auto w-full space-y-6">
      {/* ━━━ Header & Top Actions ━━━ */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E9E9E7] dark:border-[#2F2F2F] pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-bold text-[#37352F] dark:text-[#EDEDEC] tracking-tight">
              Gelen Kutusu
            </h1>
            <span className="px-2 py-0.5 rounded-full bg-[#EFEFEF] dark:bg-[#2C2C2B] text-xs font-semibold text-[#787774] dark:text-[#9AA0A6] tabular-nums">
              {totalItemsCount}
            </span>
          </div>
          <p className="text-xs text-[#787774] dark:text-[#9AA0A6] mt-1">
            Entegre Gmail e-postaları, gözden geçirilmeyi bekleyen notlar ve taranmamış defter sayfaları.
          </p>

          {/* Connected User Badge */}
          {isGoogleConnected && displayEmail && (
            <div className="inline-flex items-center gap-2 mt-2 px-2.5 py-1 rounded-full bg-[#EDF3EC] dark:bg-[#1E3224] text-[11px] font-medium text-[#448361] dark:text-[#7CC39B] border border-[#D5E5D3] dark:border-[#2C4834]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#448361] dark:bg-[#7CC39B] animate-pulse" />
              <span>Bağlı: {displayEmail}</span>
              {unreadEmailCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-[#448361] text-white text-[10px] font-bold">
                  {unreadEmailCount} yeni
                </span>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Refresh Emails Button (if connected) */}
          {isGoogleConnected && (
            <button
              type="button"
              onClick={onRefreshEmails}
              disabled={isLoadingEmails}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DADCE0] dark:border-[#3C3C3E] bg-white dark:bg-[#242426] text-xs font-medium text-[#3C4043] dark:text-[#E8EAED] hover:bg-[#F1F3F4] dark:hover:bg-[#2C2C2E] transition-colors disabled:opacity-50"
              title="Gmail maillerini yenile"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isLoadingEmails ? 'animate-spin text-[#1A73E8]' : ''}`}
              />
              <span className="hidden sm:inline">Mailleri Yenile</span>
            </button>
          )}

          {/* Scan Notebook Button */}
          <button
            type="button"
            onClick={() => onOpenScanner(null, null)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#E7F3F8] dark:bg-[#1E3240] text-[#2383E2] dark:text-[#6EB5FF] text-xs font-medium hover:brightness-95 transition-all"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Defter Sayfası Tara</span>
          </button>

          {/* New Record Button */}
          <button
            type="button"
            onClick={onOpenPalette}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#37352F] dark:bg-[#EDEDEC] text-white dark:text-[#191919] text-xs font-semibold hover:opacity-90 transition-opacity"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>+ Yeni Kayıt</span>
          </button>
        </div>
      </div>

      {/* ━━━ Google Account Connection Banner (when not connected) ━━━ */}
      {!isGoogleConnected && (
        <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-[#F0F4F9] to-[#E8F0FE] dark:from-[#1E222B] dark:to-[#171D27] border border-[#D2E3FC] dark:border-[#2B3950] shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-lg">📬</span>
              <h3 className="text-sm font-bold text-[#1F1F1F] dark:text-[#E3E3E3]">
                Gmail & Google Takvim Otomatik Entegrasyonu
              </h3>
            </div>
            <p className="text-xs text-[#5F6368] dark:text-[#9AA0A6] max-w-xl leading-relaxed">
              Google hesabınızla giriş yaptığınızda gelen kutusu e-postalarınız ve takvim etkinlikleriniz otomatik olarak bağlanır. E-postalarınızı tek dokunuşla göreve dönüştürebilirsiniz.
            </p>
          </div>
          <div className="shrink-0">
            <GoogleSignInButton
              onClick={onLogin}
              disabled={isLoggingIn}
              label={isLoggingIn ? 'Bağlanıyor...' : 'Google ile Bağlan'}
            />
          </div>
        </div>
      )}

      {/* ━━━ Filter Tabs & Search Bar ━━━ */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        {/* Segmented Filter Tabs */}
        <div className="inline-flex p-1 rounded-xl bg-[#F1F3F4] dark:bg-[#202124] border border-[#DADCE0] dark:border-[#303134]">
          <button
            type="button"
            onClick={() => setActiveTab('hepsi')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              activeTab === 'hepsi'
                ? 'bg-white dark:bg-[#303134] text-[#1A73E8] dark:text-[#8AB4F8] shadow-xs'
                : 'text-[#5F6368] dark:text-[#9AA0A6] hover:text-[#202124] dark:hover:text-[#E8EAED]'
            }`}
          >
            Tümü ({totalItemsCount})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('mailler')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              activeTab === 'mailler'
                ? 'bg-white dark:bg-[#303134] text-[#1A73E8] dark:text-[#8AB4F8] shadow-xs'
                : 'text-[#5F6368] dark:text-[#9AA0A6] hover:text-[#202124] dark:hover:text-[#E8EAED]'
            }`}
          >
            <Mail className="w-3.5 h-3.5" />
            <span>Mailler ({emails.length})</span>
            {unreadEmailCount > 0 && (
              <span className="w-2 h-2 rounded-full bg-[#1A73E8]" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('notlar')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              activeTab === 'notlar'
                ? 'bg-white dark:bg-[#303134] text-[#1A73E8] dark:text-[#8AB4F8] shadow-xs'
                : 'text-[#5F6368] dark:text-[#9AA0A6] hover:text-[#202124] dark:hover:text-[#E8EAED]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Not & Defterler ({inboxPins.length})</span>
          </button>
        </div>

        {/* Search within Inbox */}
        <div className="relative w-full sm:w-64">
          <input
            type="text"
            value={searchFilter}
            onChange={(e) => setSearchFilter(e.target.value)}
            placeholder="Gelen kutusunda ara..."
            className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-white dark:bg-[#202124] border border-[#DADCE0] dark:border-[#3C3C3E] text-xs text-[#202124] dark:text-[#E8EAED] placeholder-[#80868B] focus:border-[#1A73E8] dark:focus:border-[#8AB4F8] focus:outline-none"
          />
          <Filter className="w-3.5 h-3.5 text-[#80868B] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>
      </div>

      {/* ━━━ Email Error Banner (if any) ━━━ */}
      {isGoogleConnected && emailError && (
        <div className="p-3.5 rounded-xl bg-[#FCE8E6] dark:bg-[#3C1F1E] border border-[#F5C2C7] dark:border-[#5C2B29] text-xs text-[#C5221F] dark:text-[#F28B82] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{emailError}</span>
          </div>
          <button
            type="button"
            onClick={onRefreshEmails}
            className="px-2.5 py-1 rounded-md bg-white dark:bg-[#202124] border border-[#F5C2C7] dark:border-[#5C2B29] font-medium text-xs hover:bg-[#F8F9FA] transition-colors"
          >
            Tekrar Dene
          </button>
        </div>
      )}

      {/* ━━━ SECTION 1: Gmail Emails List ━━━ */}
      {(activeTab === 'hepsi' || activeTab === 'mailler') && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#1A73E8] dark:text-[#8AB4F8]" />
              <h2 className="text-sm font-bold text-[#202124] dark:text-[#E8EAED]">
                Gmail Gelen İletileri
              </h2>
              <span className="text-xs text-[#70757A] dark:text-[#9AA0A6]">
                ({filteredEmails.length})
              </span>
            </div>

            {isGoogleConnected && (
              <a
                href="https://mail.google.com"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs text-[#1A73E8] dark:text-[#8AB4F8] hover:underline"
              >
                <span>Gmail&apos;e git</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>

          {isLoadingEmails && emails.length === 0 ? (
            <div className="p-8 text-center rounded-2xl bg-white dark:bg-[#1E1E1E] border border-[#DADCE0] dark:border-[#2C2C2E] space-y-2">
              <RefreshCw className="w-6 h-6 animate-spin text-[#1A73E8] mx-auto opacity-75" />
              <p className="text-xs text-[#70757A] dark:text-[#9AA0A6]">
                Gmail mailleri senkronize ediliyor...
              </p>
            </div>
          ) : !isGoogleConnected ? (
            <div className="p-6 text-center rounded-2xl bg-white dark:bg-[#1E1E1E] border border-dashed border-[#DADCE0] dark:border-[#2C2C2E] space-y-2">
              <Mail className="w-6 h-6 text-[#70757A] dark:text-[#9AA0A6] mx-auto opacity-50" />
              <p className="text-xs font-medium text-[#202124] dark:text-[#E8EAED]">
                Mailler henüz bağlı değil
              </p>
              <p className="text-xs text-[#70757A] dark:text-[#9AA0A6]">
                Yukarıdaki Google ile Bağlan butonuna tıklayarak maillerinizi buraya aktarabilirsiniz.
              </p>
            </div>
          ) : filteredEmails.length === 0 ? (
            <div className="p-6 text-center rounded-2xl bg-white dark:bg-[#1E1E1E] border border-dashed border-[#DADCE0] dark:border-[#2C2C2E] space-y-1">
              <Check className="w-6 h-6 text-[#1E8E3E] mx-auto opacity-75" />
              <p className="text-xs font-semibold text-[#202124] dark:text-[#E8EAED]">
                Gelen kutunuzda okunacak yeni e-posta yok!
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {filteredEmails.map((email) => {
                const isConverted = convertedEmailIds.has(email.id);
                const senderInitial = (email.fromName || email.fromEmail || 'M')
                  .charAt(0)
                  .toUpperCase();

                return (
                  <div
                    key={email.id}
                    className={`group relative p-3.5 sm:p-4 rounded-xl border transition-all ${
                      email.isUnread
                        ? 'bg-[#F8FAFD] dark:bg-[#1E2430] border-[#C2E7FF] dark:border-[#2C384E] shadow-xs'
                        : 'bg-white dark:bg-[#1E1E1E] border-[#E0E0E0] dark:border-[#2C2C2E] hover:border-[#1A73E8]/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      {/* Left: Avatar + Sender + Subject + Snippet */}
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        {/* Sender Initial Avatar */}
                        <div
                          className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs shrink-0 select-none ${
                            email.isUnread
                              ? 'bg-[#1A73E8] text-white'
                              : 'bg-[#E8EAED] dark:bg-[#323639] text-[#3C4043] dark:text-[#E8EAED]'
                          }`}
                        >
                          {senderInitial}
                        </div>

                        <div className="min-w-0 flex-1 space-y-1">
                          {/* Sender & Timestamp */}
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 truncate">
                              <span
                                className={`text-xs truncate ${
                                  email.isUnread
                                    ? 'font-bold text-[#1F1F1F] dark:text-white'
                                    : 'font-medium text-[#3C4043] dark:text-[#E8EAED]'
                                }`}
                              >
                                {email.fromName || email.fromEmail}
                              </span>
                              {email.fromEmail && email.fromName !== email.fromEmail && (
                                <span className="text-[11px] text-[#70757A] dark:text-[#9AA0A6] truncate hidden md:inline">
                                  &lt;{email.fromEmail}&gt;
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] font-mono tabular-nums text-[#70757A] dark:text-[#9AA0A6] shrink-0">
                              {formatEmailTimestamp(email.timestampMs)}
                            </span>
                          </div>

                          {/* Subject */}
                          <div className="flex items-center gap-1.5">
                            {email.isUnread && (
                              <span
                                className="w-2 h-2 rounded-full bg-[#1A73E8] shrink-0"
                                title="Okunmadı"
                              />
                            )}
                            <h3
                              className={`text-xs sm:text-sm truncate ${
                                email.isUnread
                                  ? 'font-bold text-[#1F1F1F] dark:text-white'
                                  : 'font-medium text-[#3C4043] dark:text-[#E8EAED]'
                              }`}
                            >
                              {email.subject}
                            </h3>
                          </div>

                          {/* Snippet Preview */}
                          <p className="text-xs text-[#5F6368] dark:text-[#9AA0A6] line-clamp-2 leading-relaxed">
                            {email.snippet}
                          </p>
                        </div>
                      </div>

                      {/* Right: Actions */}
                      <div className="flex items-center gap-1.5 shrink-0 self-start sm:self-center">
                        {isConverted ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#EDF3EC] dark:bg-[#1E3224] text-[11px] font-semibold text-[#1E8E3E] dark:text-[#7CC39B]">
                            <Check className="w-3 h-3" />
                            <span className="hidden sm:inline">Göreve Eklendi</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onConvertEmailToPin(email)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#E8F0FE] dark:bg-[#1A273C] text-[#1A73E8] dark:text-[#8AB4F8] hover:bg-[#D2E3FC] text-xs font-semibold transition-colors"
                            title="Bu e-postayı Zihinex görevine dönüştür"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Göreve Dönüştür</span>
                          </button>
                        )}

                        <a
                          href={email.link}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 rounded-md hover:bg-[#F1F3F4] dark:hover:bg-[#2C2C2E] text-[#5F6368] dark:text-[#9AA0A6] hover:text-[#1F1F1F] dark:hover:text-white transition-colors"
                          title="Gmail'de aç"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ━━━ SECTION 2: Unprocessed Pins & Notebook Pages ━━━ */}
      {(activeTab === 'hepsi' || activeTab === 'notlar') && (
        <div className="space-y-3 pt-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#2383E2] dark:text-[#6EB5FF]" />
              <h2 className="text-sm font-bold text-[#202124] dark:text-[#E8EAED]">
                İşlenmemiş Kayıtlar & Defter Sayfaları
              </h2>
              <span className="text-xs text-[#70757A] dark:text-[#9AA0A6]">
                ({filteredPins.length})
              </span>
            </div>
          </div>

          {filteredPins.length === 0 ? (
            <div className="py-12 text-center space-y-2 border border-dashed border-[#E0E0E0] dark:border-[#2C2C2E] rounded-2xl bg-white dark:bg-[#1E1E1E]">
              <Inbox className="w-6 h-6 text-[#70757A] dark:text-[#9AA0A6] mx-auto opacity-50" />
              <p className="text-xs font-medium text-[#202124] dark:text-[#E8EAED]">
                Gelen kutusunda bekleyen not veya defter sayfası yok!
              </p>
              <p className="text-xs text-[#70757A] dark:text-[#9AA0A6]">
                Hızlı Ekle&apos;de <strong>Shift+Enter</strong> ile kayıtları veya <strong>Defter sayfası tara</strong> ile sayfaları buraya bırakabilirsiniz.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredPins.map((pin) => {
                const typeMeta = getPinTypeMeta(pin.tip);
                const prioMeta = getPriorityMeta(pin.oncelik);
                const firstPhoto = pin.fotograflar?.[0];
                const locDisplay = formatPinLocationDisplay(pin);

                return (
                  <div
                    key={pin.id}
                    onClick={() => onSelectPin(pin.id)}
                    className="p-4 rounded-xl bg-white dark:bg-[#1E1E1E] border border-[#E0E0E0] dark:border-[#2C2C2E] hover:border-[#2383E2] cursor-pointer transition-colors space-y-2.5 shadow-xs"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        {firstPhoto && (
                          <img
                            src={firstPhoto.veri_url}
                            alt={pin.baslik}
                            className="w-14 h-14 rounded-lg object-cover border border-[#E0E0E0] dark:border-[#333332] shrink-0"
                          />
                        )}
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-base">{pin.emoji}</span>
                            <span className="text-sm font-semibold text-[#202124] dark:text-[#E8EAED] truncate">
                              {pin.baslik}
                            </span>
                            {pin.islenmemis_sayfa && (
                              <span className="px-2 py-0.5 rounded bg-[#FAEBDD] dark:bg-[#42301B] text-[#D9730D] dark:text-[#F6AD55] text-[11px] font-medium">
                                İşlenmemiş sayfa
                              </span>
                            )}
                          </div>
                          {pin.ham_metin && (
                            <div className="text-xs text-[#70757A] dark:text-[#9AA0A6] truncate">
                              Ham cümle: “{pin.ham_metin}”
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {firstPhoto && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenScanner(firstPhoto, pin.id);
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#E7F3F8] dark:bg-[#1E3240] text-[#2383E2] dark:text-[#6EB5FF] text-xs font-medium hover:opacity-90"
                          >
                            <BookOpen className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Sayfayı Tara & Görev Çıkar</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onUpdatePin({
                              ...pin,
                              durum: 'aktif',
                              islenmemis_sayfa: false,
                            });
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EDF3EC] dark:bg-[#223527] text-[#448361] dark:text-[#7CC39B] text-xs font-semibold hover:opacity-90 transition-opacity"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Düzenlendi</span>
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`px-2 py-0.5 rounded-md border ${typeMeta.bgLight} ${typeMeta.textLight} ${typeMeta.borderLight}`}
                      >
                        {typeMeta.label}
                      </span>
                      {pin.zaman.baslangic && (
                        <span className="px-2 py-0.5 rounded-md bg-[#F1F3F4] dark:bg-[#2C2C2B] text-[#3C4043] dark:text-[#EDEDEC] tabular-nums flex items-center gap-1">
                          <Clock className="w-3 h-3 text-[#70757A]" />
                          <span>
                            {formatTurkishDateTime(
                              pin.zaman.baslangic,
                              pin.zaman.tum_gun,
                              pin.zaman.bitis
                            )}
                          </span>
                        </span>
                      )}
                      {locDisplay && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onShowPinOnMap(pin);
                          }}
                          className="px-2 py-0.5 rounded-md bg-[#F1F3F4] dark:bg-[#2C2C2B] text-[#2383E2] dark:text-[#6EB5FF] hover:underline flex items-center gap-1"
                        >
                          <MapPin className="w-3 h-3" />
                          <span>{locDisplay}</span>
                        </button>
                      )}
                      {prioMeta && (
                        <span
                          className={`px-2 py-0.5 rounded-md border ${prioMeta.bgClass} ${prioMeta.textClass} ${prioMeta.borderClass}`}
                        >
                          {prioMeta.label}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
