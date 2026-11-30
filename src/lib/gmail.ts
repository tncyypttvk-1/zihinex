import { getAccessToken } from './googleCalendar';
import { PinItem } from '../types/zihinex';

export interface GmailMessageItem {
  id: string;
  threadId: string;
  subject: string;
  fromRaw: string;
  fromName: string;
  fromEmail: string;
  dateStr: string;
  timestampMs: number;
  snippet: string;
  isUnread: boolean;
  labels: string[];
  link: string;
}

export interface GmailProfile {
  emailAddress: string;
  messagesTotal: number;
  threadsTotal: number;
  historyId: string;
}

/**
 * Parses sender info like "Ahmet Yılmaz <ahmet@example.com>" or "support@github.com"
 */
export function parseSender(fromHeader = ''): { name: string; email: string } {
  if (!fromHeader) return { name: 'Bilinmeyen Gönderen', email: '' };

  const match = fromHeader.match(/^(.*?)\s*<(.+?)>$/);
  if (match) {
    let name = match[1].trim().replace(/^["']|["']$/g, '');
    const email = match[2].trim();
    if (!name) name = email.split('@')[0];
    return { name, email };
  }

  const emailMatch = fromHeader.match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
  if (emailMatch) {
    const email = emailMatch[1];
    return { name: email.split('@')[0], email };
  }

  return { name: fromHeader.trim(), email: '' };
}

/**
 * Fetches current user's Gmail profile information (e.g. emailAddress)
 */
export async function fetchGmailProfile(tokenOverride?: string): Promise<GmailProfile | null> {
  const token = tokenOverride || (await getAccessToken());
  if (!token) return null;

  try {
    const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/profile', {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (!res.ok) {
      if (res.status === 401) {
        throw new Error('UNAUTHORIZED');
      }
      const errText = await res.text();
      console.error('fetchGmailProfile failed:', res.status, errText);
      return null;
    }

    return await res.json();
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'UNAUTHORIZED') {
      throw err;
    }
    console.error('fetchGmailProfile error:', err);
    return null;
  }
}

/**
 * Fetches recent inbox emails from Gmail using Gmail REST API.
 */
export async function fetchGmailInboxMessages(
  maxResults = 25,
  query = 'in:inbox',
  tokenOverride?: string
): Promise<GmailMessageItem[]> {
  const token = tokenOverride || (await getAccessToken());
  if (!token) {
    throw new Error('Google oturumu açık değil veya erişim belirteci bulunamadı.');
  }

  const listUrl = `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=${maxResults}&q=${encodeURIComponent(
    query
  )}`;

  const listRes = await fetch(listUrl, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!listRes.ok) {
    if (listRes.status === 401) {
      throw new Error('UNAUTHORIZED');
    }
    const errText = await listRes.text();
    throw new Error(`Gmail iletileri alınamadı (${listRes.status}): ${errText}`);
  }

  const listData = await listRes.json();
  const rawList: Array<{ id: string; threadId: string }> = listData.messages || [];

  if (rawList.length === 0) {
    return [];
  }

  // Fetch metadata details for each message in parallel
  const detailPromises = rawList.map(async (msg) => {
    try {
      const detailUrl = `https://gmail.googleapis.com/gmail/v1/users/me/messages/${msg.id}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`;
      const detailRes = await fetch(detailUrl, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!detailRes.ok) return null;

      const d = await detailRes.json();
      const headers: Array<{ name: string; value: string }> = d.payload?.headers || [];

      const getHeader = (name: string) =>
        headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || '';

      const subject = getHeader('Subject') || '(Konusuz E-posta)';
      const fromRaw = getHeader('From');
      const dateHeader = getHeader('Date');
      const { name: fromName, email: fromEmail } = parseSender(fromRaw);

      let timestampMs = parseInt(d.internalDate, 10);
      if (Number.isNaN(timestampMs) || timestampMs <= 0) {
        timestampMs = dateHeader ? new Date(dateHeader).getTime() : Date.now();
      }

      const isUnread = Array.isArray(d.labelIds) && d.labelIds.includes('UNREAD');
      const link = `https://mail.google.com/mail/u/0/#inbox/${d.threadId || d.id}`;

      // Clean HTML entities from snippet
      const snippet = decodeHtmlEntities(d.snippet || '');

      const item: GmailMessageItem = {
        id: d.id,
        threadId: d.threadId || d.id,
        subject,
        fromRaw,
        fromName,
        fromEmail,
        dateStr: dateHeader,
        timestampMs,
        snippet,
        isUnread,
        labels: d.labelIds || [],
        link,
      };

      return item;
    } catch (itemErr) {
      console.warn(`Message detail fetch failed for ${msg.id}:`, itemErr);
      return null;
    }
  });

  const results = await Promise.all(detailPromises);
  const items = results.filter((item): item is GmailMessageItem => item !== null);

  // Sort newest first
  items.sort((a, b) => b.timestampMs - a.timestampMs);
  return items;
}

/**
 * Converts a Gmail message into a Zihinex PinItem placed directly in Gelen Kutusu (`durum: 'gelen_kutusu'`).
 */
export function convertGmailMessageToPinItem(email: GmailMessageItem): PinItem {
  const nowIso = new Date().toISOString();
  const id = `pin-gmail-${email.id}`;

  const noteContent = [
    `📨 **Gönderen:** ${email.fromName} <${email.fromEmail}>`,
    `📅 **Tarih:** ${email.dateStr || new Date(email.timestampMs).toLocaleString('tr-TR')}`,
    `🔗 **Gmail Bağlantısı:** ${email.link}`,
    '',
    '---',
    '**İleti Özeti:**',
    email.snippet || '(İçerik özeti yok)',
  ].join('\n');

  return {
    id,
    tip: 'gorev',
    typeSource: 'user',
    color: 'mavi',
    colorSource: 'auto',
    emoji: '✉️',
    baslik: email.subject,
    durum: 'gelen_kutusu',
    olusturma: nowIso,
    guncelleme: nowIso,
    tamamlanma: null,
    zaman: {
      baslangic: new Date(email.timestampMs).toISOString(),
      bitis: null,
      tum_gun: false,
    },
    konum: {
      tur: 'cevrimici',
      metin: 'Gmail',
      baglanti_url: email.link,
    },
    kisiler: email.fromName ? [email.fromName] : [],
    etiketler: ['email', 'gmail'],
    oncelik: email.isUnread ? 'P2' : 'P3',
    prioritySource: 'auto',
    dataVersion: 2,
    not: noteContent,
    not_bloklari: [
      {
        id: `blk-${Date.now()}-1`,
        tip: 'baslik',
        icerik: email.subject,
      },
      {
        id: `blk-${Date.now()}-2`,
        tip: 'paragraf',
        icerik: `Kimden: ${email.fromName} <${email.fromEmail}>`,
      },
      {
        id: `blk-${Date.now()}-3`,
        tip: 'yapilacak',
        icerik: `E-postayı yanıtla veya incele: ${email.link}`,
        tamamlandi: false,
      },
      {
        id: `blk-${Date.now()}-4`,
        tip: 'paragraf',
        icerik: email.snippet,
      },
    ],
    geri_sayim: {
      goster: false,
      baslangic: null,
    },
    countdown: {
      enabled: false,
      startedAt: null,
      morningTime: '08:00',
      reminders: {
        week: false,
        threeDays: false,
        oneDay: false,
        morning: false,
        oneHour: false,
        dailyLast7: false,
      },
    },
    hatirlatma_dk: null,
    tekrar: null,
    rrule: null,
    tekrar_istisnalari: {},
    ham_metin: `E-posta: ${email.subject} (${email.fromEmail})`,
    kaynak: 'gmail',
  };
}

/**
 * Formats a message timestamp into clean, friendly Turkish relative / date string.
 */
export function formatEmailTimestamp(timestampMs: number): string {
  if (!timestampMs) return '';
  const now = new Date();
  const msgDate = new Date(timestampMs);

  const isToday =
    now.getFullYear() === msgDate.getFullYear() &&
    now.getMonth() === msgDate.getMonth() &&
    now.getDate() === msgDate.getDate();

  const pad = (n: number) => String(n).padStart(2, '0');
  const timeStr = `${pad(msgDate.getHours())}:${pad(msgDate.getMinutes())}`;

  if (isToday) {
    return timeStr;
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    yesterday.getFullYear() === msgDate.getFullYear() &&
    yesterday.getMonth() === msgDate.getMonth() &&
    yesterday.getDate() === msgDate.getDate();

  if (isYesterday) {
    return `Dün ${timeStr}`;
  }

  const TURKISH_MONTHS = [
    'Oca',
    'Şub',
    'Mar',
    'Nis',
    'May',
    'Haz',
    'Tem',
    'Ağu',
    'Eyl',
    'Eki',
    'Kas',
    'Ara',
  ];

  if (now.getFullYear() === msgDate.getFullYear()) {
    return `${msgDate.getDate()} ${TURKISH_MONTHS[msgDate.getMonth()]}`;
  }

  return `${msgDate.getDate()} ${TURKISH_MONTHS[msgDate.getMonth()]} ${msgDate.getFullYear()}`;
}

function decodeHtmlEntities(str: string): string {
  if (!str) return '';
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
}
