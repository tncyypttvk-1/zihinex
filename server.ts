import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import {
  AI_SCHEDULE_ASSISTANT_RESPONSE_SCHEMA,
  GEMINI_PARSER_MODEL,
  NOTEBOOK_SCAN_RESPONSE_SCHEMA,
  PARSER_RESPONSE_SCHEMA,
  buildAiScheduleAssistantSystemInstruction,
  buildNotebookScanSystemInstruction,
  buildParserSystemInstruction,
} from './src/lib/parserSchema.ts';
import { deterministicScheduleFallback } from './src/lib/aiAssistant.ts';
import {
  MENTOR_DAILY_PLAN_SCHEMA,
  MENTOR_PROGRAM_SCHEMA,
  USER_PROGRAM_REVISION_SCHEMA,
  buildMentorDailyInstruction,
  buildMentorProgramInstruction,
  buildMentorProgramRevisionInstruction,
  buildUserProgramRevisionInstruction,
} from './src/lib/mentorSchema.ts';
import {
  deterministicParseTurkishCommand,
  matchFallbackIstanbulPlace,
  validateParsedCommand,
} from './src/lib/parser.ts';
import { RRule } from './src/lib/recurrence.ts';
import { ParsedCommandRaw, PlaceMatchResult } from './src/types/zihinex.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

// Per-IP rate limiter for /api/parse-command (20 requests per minute)
const rateLimitWindowMs = 60 * 1000;
const maxRequestsPerWindow = 20;
const ipRequestTimestamps = new Map<string, number[]>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const timestamps = ipRequestTimestamps.get(ip) || [];
  const validTimestamps = timestamps.filter((t) => now - t < rateLimitWindowMs);
  if (validTimestamps.length >= maxRequestsPerWindow) {
    ipRequestTimestamps.set(ip, validTimestamps);
    return false;
  }
  validTimestamps.push(now);
  ipRequestTimestamps.set(ip, validTimestamps);
  return true;
}

/**
 * Resolves physical place queries (Istanbul or anywhere) using Google Maps Platform Places API (New) Text Search.
 * Returns up to 6 matching places so the map search bar can show rich suggestions.
 */
async function searchPlacesList(query: string): Promise<{
  places: PlaceMatchResult[];
  quotaExceeded?: boolean;
}> {
  if (!query || !query.trim()) {
    return { places: [] };
  }

  const trimmed = query.trim();
  const mapsApiKey =
    process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '';

  if (mapsApiKey) {
    try {
      const response = await fetch(
        'https://places.googleapis.com/v1/places:searchText',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': mapsApiKey,
            'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
            'X-Goog-FieldMask':
              'places.id,places.displayName,places.formattedAddress,places.location',
          },
          body: JSON.stringify({
            textQuery: trimmed,
            languageCode: 'tr',
            regionCode: 'TR',
            pageSize: 6,
            locationBias: {
              circle: {
                center: {
                  latitude: 41.0082,
                  longitude: 28.9784,
                },
                radius: 50000.0,
              },
            },
          }),
        }
      );

      if (response.status === 429) {
        const fb = matchFallbackIstanbulPlace(trimmed);
        return {
          places: fb ? [{ ...fb, quotaExceeded: true }] : [],
          quotaExceeded: true,
        };
      }

      if (response.ok) {
        const data = await response.json();
        if (data?.error?.status === 'RESOURCE_EXHAUSTED') {
          const fb = matchFallbackIstanbulPlace(trimmed);
          return {
            places: fb ? [{ ...fb, quotaExceeded: true }] : [],
            quotaExceeded: true,
          };
        }

        const rawPlaces = Array.isArray(data?.places) ? data.places : [];
        const mapped: PlaceMatchResult[] = rawPlaces
          .filter(
            (p: any) =>
              p?.location &&
              typeof p.location.latitude === 'number' &&
              typeof p.location.longitude === 'number'
          )
          .map((p: any) => ({
            matched: true,
            displayName:
              p.displayName?.text || p.formattedAddress || trimmed,
            formattedAddress: p.formattedAddress || trimmed,
            placeId: p.id,
            location: {
              lat: p.location.latitude,
              lng: p.location.longitude,
            },
          }));

        if (mapped.length > 0) {
          return { places: mapped };
        }
      }
    } catch (err) {
      console.error('Places API (New) Text Search error:', err);
    }
  }

  // Fallback to known Istanbul places if Places API returned no hit or key wasn't available
  const fallback = matchFallbackIstanbulPlace(trimmed);
  if (fallback && fallback.matched) {
    return { places: [fallback] };
  }

  return { places: [] };
}

async function searchIstanbulPlace(query: string): Promise<PlaceMatchResult> {
  const result = await searchPlacesList(query);
  if (result.places.length > 0) {
    return result.places[0];
  }
  return { matched: false, quotaExceeded: result.quotaExceeded };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.post('/api/parse-command', async (req, res) => {
    try {
      const clientIp =
        (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
        req.socket.remoteAddress ||
        'local';

      if (!checkRateLimit(clientIp)) {
        return res.status(429).json({
          error:
            'Dakikada en fazla 20 ayrıştırma isteği gönderebilirsiniz. Lütfen biraz bekleyin.',
        });
      }

      const {
        metin,
        simdi,
        gun_adi = 'Pazar',
        saat_dilimi = 'Europe/Istanbul',
      } = req.body || {};

      if (!metin || typeof metin !== 'string' || !metin.trim()) {
        return res.status(400).json({ error: 'Lütfen bir komut metni girin.' });
      }

      if (metin.length > 300) {
        return res.status(400).json({
          error: 'Komut metni en fazla 300 karakter olabilir.',
        });
      }

      const refSimdi =
        typeof simdi === 'string' && simdi
          ? simdi
          : new Date().toISOString();

      let parsed: ParsedCommandRaw;

      const geminiApiKey = process.env.GEMINI_API_KEY;
      if (geminiApiKey && geminiApiKey !== 'MY_GEMINI_API_KEY') {
        try {
          const ai = new GoogleGenAI({
            apiKey: geminiApiKey,
            httpOptions: {
              headers: {
                'User-Agent': 'aistudio-build',
              },
            },
          });

          const systemInstruction = buildParserSystemInstruction(
            refSimdi,
            gun_adi,
            saat_dilimi
          );

          const response = await ai.models.generateContent({
            model: GEMINI_PARSER_MODEL,
            contents: metin.trim(),
            config: {
              systemInstruction,
              responseMimeType: 'application/json',
              responseSchema: PARSER_RESPONSE_SCHEMA,
              temperature: 0.1,
            },
          });

          const rawText = response.text?.trim();
          if (!rawText) {
            throw new Error('Gemini boş yanıt döndürdü.');
          }
          const rawJson = JSON.parse(rawText);
          let geminiRRule: string | null = null;
          const belirsizliklerList: string[] = Array.isArray(rawJson.belirsizlikler)
            ? rawJson.belirsizlikler
            : [];

          if (typeof rawJson.rrule === 'string') {
            const cleanedRrule = rawJson.rrule.replace(/^RRULE:/i, '').trim();
            if (cleanedRrule.startsWith('FREQ=')) {
              try {
                RRule.parseString(cleanedRrule);
                geminiRRule = cleanedRrule;
              } catch {
                geminiRRule = null;
                belirsizliklerList.push('Tekrar kuralı anlaşılamadı');
              }
            } else {
              geminiRRule = null;
              belirsizliklerList.push('Tekrar kuralı anlaşılamadı');
            }
          }

          parsed = {
            tip: ['gorev', 'toplanti', 'mekan'].includes(rawJson.tip)
              ? rawJson.tip
              : 'gorev',
            baslik: rawJson.baslik || metin.trim(),
            baslangic: rawJson.baslangic || null,
            bitis: rawJson.bitis || null,
            tum_gun: Boolean(rawJson.tum_gun),
            konum_metni: rawJson.konum_metni || '',
            konum_turu: ['fiziksel', 'cevrimici', 'yok'].includes(
              rawJson.konum_turu
            )
              ? rawJson.konum_turu
              : 'yok',
            baglanti_url: rawJson.baglanti_url || '',
            kisiler: Array.isArray(rawJson.kisiler) ? rawJson.kisiler : [],
            etiketler: Array.isArray(rawJson.etiketler)
              ? rawJson.etiketler.map((t: string) => t.replace(/^#/, ''))
              : [],
            oncelik: ['P1', 'P2', 'P3'].includes(rawJson.oncelik)
              ? rawJson.oncelik
              : 'P3',
            belirsizlikler: belirsizliklerList,
            rrule: geminiRRule,
          };
        } catch (geminiErr) {
          console.error(
            'Gemini ayrıştırma hatası, yerel NLP ayrıştırıcıya geçiliyor:',
            geminiErr
          );
          parsed = deterministicParseTurkishCommand(metin, refSimdi);
        }
      } else {
        parsed = deterministicParseTurkishCommand(metin, refSimdi);
      }

      let place: PlaceMatchResult | null = null;
      if (parsed.konum_turu === 'fiziksel' && parsed.konum_metni.trim()) {
        place = await searchIstanbulPlace(parsed.konum_metni.trim());
      }

      const validation = validateParsedCommand(parsed, place, refSimdi);

      return res.json({
        parsed,
        place,
        ...validation,
      });
    } catch (error: any) {
      console.error('/api/parse-command error:', error);
      return res.status(500).json({
        error: error?.message || 'Komut ayrıştırılırken bir hata oluştu.',
      });
    }
  });

  app.post('/api/places-search', async (req, res) => {
    try {
      const { query } = req.body || {};
      if (!query || typeof query !== 'string') {
        return res.status(400).json({ error: 'Konum sorgusu gerekli.' });
      }
      const result = await searchPlacesList(query.slice(0, 160));
      return res.json({
        place: result.places[0] || { matched: false },
        places: result.places,
        quotaExceeded: result.quotaExceeded,
      });
    } catch (error: any) {
      return res.status(500).json({ error: 'Konum araması başarısız oldu.' });
    }
  });

  app.post('/api/ai-schedule-assistant', async (req, res) => {
    try {
      const clientIp =
        (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
        req.socket.remoteAddress ||
        'local';

      if (!checkRateLimit(clientIp)) {
        return res.status(429).json({
          error:
            'Dakikada en fazla 20 istek gönderebilirsiniz. Lütfen biraz bekleyin.',
        });
      }

      const { prompt, simdi, secili_tarih, saat_dilimi = 'Europe/Istanbul' } = req.body || {};

      if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
        return res.status(400).json({ error: 'Lütfen planlanacak bir metin girin.' });
      }

      const refSimdi = typeof simdi === 'string' && simdi ? simdi : new Date().toISOString();
      const refDate = new Date(refSimdi);
      const days = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
      const gunAdi = days[refDate.getDay()] || 'Salı';

      const geminiApiKey = process.env.GEMINI_API_KEY;
      if (geminiApiKey && geminiApiKey !== 'MY_GEMINI_API_KEY') {
        try {
          const ai = new GoogleGenAI({
            apiKey: geminiApiKey,
            httpOptions: {
              headers: {
                'User-Agent': 'aistudio-build',
              },
            },
          });

          const systemInstruction = buildAiScheduleAssistantSystemInstruction(
            refSimdi,
            gunAdi,
            secili_tarih,
            saat_dilimi
          );

          const geminiPromise = ai.models.generateContent({
            model: GEMINI_PARSER_MODEL,
            contents: prompt.trim(),
            config: {
              systemInstruction,
              responseMimeType: 'application/json',
              responseSchema: AI_SCHEDULE_ASSISTANT_RESPONSE_SCHEMA,
              temperature: 0.2,
            },
          });

          const timeoutPromise = new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('Gemini API timeout')), 4000)
          );

          const response = await Promise.race([geminiPromise, timeoutPromise]);

          const rawText = response.text?.trim();
          if (rawText) {
            const parsed = JSON.parse(rawText);
            if (typeof parsed.mesaj === 'string' && Array.isArray(parsed.items) && parsed.items.length > 0) {
              return res.json(parsed);
            }
          }
        } catch (geminiErr) {
          console.error('Gemini AI schedule assistant error, using local fallback:', geminiErr);
        }
      }

      // Local fallback
      const fallbackResult = deterministicScheduleFallback(prompt, refSimdi);
      return res.json(fallbackResult);
    } catch (error: any) {
      console.error('/api/ai-schedule-assistant error:', error);
      const fallback = deterministicScheduleFallback(req.body?.prompt || 'Program', new Date().toISOString());
      return res.json(fallback);
    }
  });

  // Mentor (AI engineer koçu): Bugün ekranı için günlük plan ve yol haritası revizyonu.
  // Gemini yoksa ya da hata verirse 204 döner; istemci yerel planı kullanır.
  const runMentorGemini = async (
    systemInstruction: string,
    contents: string,
    responseSchema: any
  ): Promise<any | null> => {
    const geminiApiKey = process.env.GEMINI_API_KEY;
    if (!geminiApiKey || geminiApiKey === 'MY_GEMINI_API_KEY') return null;
    try {
      const ai = new GoogleGenAI({
        apiKey: geminiApiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      const geminiPromise = ai.models.generateContent({
        model: GEMINI_PARSER_MODEL,
        contents,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema,
          temperature: 0.5,
        },
      });
      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Gemini API timeout')), 20000)
      );
      const response = await Promise.race([geminiPromise, timeoutPromise]);
      const rawText = response.text?.trim();
      return rawText ? JSON.parse(rawText) : null;
    } catch (err) {
      console.error('Mentor Gemini error:', err);
      return null;
    }
  };

  const mentorClientIp = (req: express.Request) =>
    (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
    req.socket.remoteAddress ||
    'local';

  app.post('/api/mentor/daily-plan', async (req, res) => {
    if (!checkRateLimit(mentorClientIp(req))) {
      return res.status(429).json({ error: 'Çok fazla istek. Lütfen biraz bekleyin.' });
    }
    const body = req.body || {};
    if (typeof body.tarih !== 'string' || !body.state) {
      return res.status(400).json({ error: 'Eksik mentor isteği.' });
    }
    const result = await runMentorGemini(
      buildMentorDailyInstruction({
        ...body,
        acik_maddeler: Array.isArray(body.acik_maddeler) ? body.acik_maddeler : [],
        dolu_saatler: Array.isArray(body.dolu_saatler) ? body.dolu_saatler : [],
        dunku_gorevler: Array.isArray(body.dunku_gorevler) ? body.dunku_gorevler : [],
        state: { ...body.state, hayat_notlari: Array.isArray(body.state.hayat_notlari) ? body.state.hayat_notlari : [] },
      }),
      'Bugünün çalışma planını hazırla.',
      MENTOR_DAILY_PLAN_SCHEMA
    );
    if (!result) return res.status(204).end();
    return res.json({ ...result, kaynak: 'gemini' });
  });

  app.post('/api/mentor/revise-user-program', async (req, res) => {
    if (!checkRateLimit(mentorClientIp(req))) {
      return res.status(429).json({ error: 'Çok fazla istek. Lütfen biraz bekleyin.' });
    }
    const body = req.body || {};
    if (typeof body.istek !== 'string' || !body.istek.trim() || !body.program) {
      return res.status(400).json({ error: 'Eksik program revizyon isteği.' });
    }
    const result = await runMentorGemini(
      buildUserProgramRevisionInstruction({
        istek: body.istek.trim().slice(0, 2000),
        tarih: typeof body.tarih === 'string' ? body.tarih : new Date().toISOString().slice(0, 10),
        hafta: Number(body.hafta) || 1,
        program: body.program,
        profil: typeof body.profil === 'string' ? body.profil : '',
        hayat_notlari: Array.isArray(body.hayat_notlari) ? body.hayat_notlari : [],
      }),
      body.istek.trim().slice(0, 2000),
      USER_PROGRAM_REVISION_SCHEMA
    );
    if (!result) return res.status(204).end();
    return res.json(result);
  });

  app.post('/api/mentor/generate-program', async (req, res) => {
    if (!checkRateLimit(mentorClientIp(req))) {
      return res.status(429).json({ error: 'Çok fazla istek. Lütfen biraz bekleyin.' });
    }
    const body = req.body || {};
    if (typeof body.planMetni !== 'string' || !body.planMetni.trim()) {
      return res.status(400).json({ error: 'Plan metni eksik.' });
    }
    const result = await runMentorGemini(
      buildMentorProgramInstruction({
        planMetni: body.planMetni.trim().slice(0, 3000),
        gunSayisi: Math.max(1, Math.min(21, Number(body.gunSayisi) || 5)),
        gunlukDakika: Math.max(30, Math.min(480, Number(body.gunlukDakika) || 180)),
        baslangicTarihi: typeof body.baslangicTarihi === 'string' ? body.baslangicTarihi : new Date().toISOString().slice(0, 10),
        simdiSaat: typeof body.simdiSaat === 'string' ? body.simdiSaat : '09:00',
        busyByDay: body.busyByDay && typeof body.busyByDay === 'object' ? body.busyByDay : {},
        profil: typeof body.profil === 'string' ? body.profil : '',
        haftaBilgisi: typeof body.haftaBilgisi === 'string' ? body.haftaBilgisi : '',
        acikMaddeler: Array.isArray(body.acikMaddeler) ? body.acikMaddeler : [],
      }),
      body.planMetni.trim().slice(0, 3000),
      MENTOR_PROGRAM_SCHEMA
    );
    if (!result) return res.status(204).end();
    return res.json(result);
  });

  app.post('/api/mentor/revise-program', async (req, res) => {
    if (!checkRateLimit(mentorClientIp(req))) {
      return res.status(429).json({ error: 'Çok fazla istek. Lütfen biraz bekleyin.' });
    }
    const body = req.body || {};
    if (!body.program || typeof body.eventDescription !== 'string') {
      return res.status(400).json({ error: 'Program revizyon verisi eksik.' });
    }
    const result = await runMentorGemini(
      buildMentorProgramRevisionInstruction({
        program: body.program,
        eventDescription: body.eventDescription.slice(0, 2000),
        bugun: typeof body.bugun === 'string' ? body.bugun : new Date().toISOString().slice(0, 10),
        simdiSaat: typeof body.simdiSaat === 'string' ? body.simdiSaat : '09:00',
        busyByDay: body.busyByDay && typeof body.busyByDay === 'object' ? body.busyByDay : {},
        profil: typeof body.profil === 'string' ? body.profil : '',
      }),
      body.eventDescription.slice(0, 2000),
      MENTOR_PROGRAM_SCHEMA
    );
    if (!result) return res.status(204).end();
    return res.json(result);
  });

  // Aşama 5 Madde 13: "Defter sayfası tara" (Handwritten Turkish notebook OCR & task extraction)
  app.post('/api/scan-notebook', async (req, res) => {
    try {
      const { imageDataUrl, simdi, gun_adi = 'Pazar' } = req.body || {};
      if (!imageDataUrl || typeof imageDataUrl !== 'string') {
        return res.status(400).json({ error: 'Taranacak görsel verisi eksik.' });
      }

      const match = imageDataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      const mimeType = match ? match[1] : 'image/jpeg';
      const base64Data = match ? match[2] : imageDataUrl;

      const geminiApiKey = process.env.GEMINI_API_KEY;
      if (!geminiApiKey || geminiApiKey === 'MY_GEMINI_API_KEY') {
        return res.json({
          transcript: 'El yazısı sayfası yüklendi.',
          items: [
            {
              title: 'Defterden okunan görev',
              date: new Date().toISOString().slice(0, 10),
              time: '14:00',
              location: '',
              tags: ['not'],
              priority: 'P2',
            },
          ],
        });
      }

      const ai = new GoogleGenAI({
        apiKey: geminiApiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const refSimdi =
        typeof simdi === 'string' && simdi ? simdi : new Date().toISOString();

      const response = await ai.models.generateContent({
        model: GEMINI_PARSER_MODEL,
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: base64Data,
              },
            },
            {
              text: 'Bu defter/plan sayfasındaki Türkçe el yazısını oku, tamamını transcript olarak çıkar ve içindeki görev/toplantı maddelerini items dizisi olarak ayrıştır.',
            },
          ],
        },
        config: {
          systemInstruction: buildNotebookScanSystemInstruction(
            refSimdi,
            gun_adi
          ),
          responseMimeType: 'application/json',
          responseSchema: NOTEBOOK_SCAN_RESPONSE_SCHEMA,
          temperature: 0.1,
        },
      });

      const rawText = response.text?.trim() || '{"transcript":"","items":[]}';
      const parsed = JSON.parse(rawText);

      return res.json({
        transcript: typeof parsed.transcript === 'string' ? parsed.transcript : '',
        items: Array.isArray(parsed.items)
          ? parsed.items.map((it: any) => ({
              title: typeof it.title === 'string' ? it.title : 'Yeni Görev',
              date: typeof it.date === 'string' ? it.date : '',
              time: typeof it.time === 'string' ? it.time : '',
              location: typeof it.location === 'string' ? it.location : '',
              tags: Array.isArray(it.tags)
                ? it.tags.map((t: string) => String(t).replace(/^#/, ''))
                : [],
              priority: ['P1', 'P2', 'P3'].includes(it.priority)
                ? it.priority
                : 'P3',
            }))
          : [],
      });
    } catch (err: any) {
      console.error('/api/scan-notebook error:', err);
      return res.status(500).json({
        error:
          err?.message || 'Defter sayfası taranırken bir hata meydana geldi.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    app.get('/proje_kodlari.txt', (_req, res) => {
      const file = path.resolve(__dirname, 'proje_kodlari.txt');
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="proje_kodlari.txt"'
      );
      res.sendFile(file);
    });
  }

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Zihinex sunucusu çalışıyor: http://0.0.0.0:${PORT}`);
  });
}

startServer();
