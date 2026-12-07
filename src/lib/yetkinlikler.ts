export interface YetkinlikAlani {
  id: string;
  t: string; // alan adı
  w: string; // neden önemli
  i: [string, string, 0 | 1, string][]; // [id, konu, temel mi (1), açıklama]
}

export const YETKINLIKLER: YetkinlikAlani[] = [
 {id:'code',t:'Programlama temelleri',w:'Her şeyin üstüne kurulduğu zemin.',i:[
  ['py','Python',1,'Değişkenler, döngüler, fonksiyonlar, OOP, list/dict comprehension'],
  ['pyadv','İleri Python',0,'Decorator, generator, async/await, type hints, sanal ortam (venv, pip)'],
  ['dsa','Veri yapıları ve algoritmalar',1,'Liste, sözlük, ağaç, graf; Big-O; arama ve sıralama'],
  ['git','Git & GitHub',1,'commit, branch, merge, pull request, README yazmak'],
  ['linux','Linux & terminal',1,'bash komutları, dosya sistemi, ssh, izinler'],
  ['sql','SQL',1,'SELECT, JOIN, GROUP BY, alt sorgu, window fonksiyonları'],
  ['r','R',0,'İstatistiksel analiz, tidyverse, ggplot2'],
  ['test','Temiz kod & test',0,'pytest, hata yakalama, logging, kod okunabilirliği']]},
 {id:'math',t:'Matematik & istatistik',w:'Modellerin neden çalıştığını anlamak için.',i:[
  ['la','Lineer cebir',1,'Vektör, matris çarpımı, özdeğer, nokta çarpımı (embedding’lerin temeli)'],
  ['calc','Kalkülüs',1,'Türev, kısmi türev, zincir kuralı, gradyan'],
  ['prob','Olasılık',1,'Koşullu olasılık, Bayes, dağılımlar'],
  ['stat','İstatistik',1,'Ortalama/varyans, hipotez testi, güven aralığı, korelasyon'],
  ['opt','Optimizasyon',0,'Gradient descent, öğrenme oranı, kayıp fonksiyonları']]},
 {id:'ds',t:'Veri bilimi araçları',w:'Veriyi okuma, temizleme ve görselleştirme.',i:[
  ['np','NumPy',1,'Diziler, vektörel işlemler, broadcasting'],
  ['pd','Pandas',1,'DataFrame, filtreleme, groupby, merge, eksik veri'],
  ['viz','Matplotlib / Seaborn',1,'Grafik çizme, veri keşfi'],
  ['jup','Jupyter Notebook / Colab',1,'Deney ortamı'],
  ['eda','Keşifsel veri analizi (EDA)',1,'Veriyi anlamak, aykırı değerler, dağılımlar']]},
 {id:'ml',t:'Makine öğrenmesi',w:'Klasik modeller ve değerlendirme.',i:[
  ['skl','scikit-learn',1,'fit/predict, pipeline, train/test ayırma'],
  ['sup','Denetimli öğrenme',1,'Lineer/lojistik regresyon, karar ağacı, KNN, SVM'],
  ['unsup','Denetimsiz öğrenme',0,'K-means, PCA, kümeleme'],
  ['eval','Model değerlendirme',1,'Accuracy, precision/recall, F1, ROC-AUC, cross-validation'],
  ['fe','Feature engineering',1,'Ölçekleme, encoding, özellik seçimi'],
  ['ovf','Overfitting & regularization',1,'Bias-variance, L1/L2'],
  ['ens','Ensemble modeller',0,'Random Forest, XGBoost, LightGBM']]},
 {id:'dl',t:'Derin öğrenme',w:'Sinir ağları ve modern mimariler.',i:[
  ['nn','Sinir ağı temelleri',1,'Nöron, aktivasyon, backpropagation'],
  ['torch','PyTorch',1,'Tensor, model yazma, eğitim döngüsü'],
  ['cnn','CNN (görüntü)',0,'Konvolüsyon, görüntü sınıflandırma'],
  ['tr','Transformer mimarisi',1,'Attention, encoder/decoder, tokenizasyon'],
  ['tl','Transfer learning',0,'Hazır modeli kendi verine uyarlama'],
  ['gpu','GPU ile eğitim',0,'CUDA mantığı, Colab/Kaggle GPU']]},
 {id:'llm',t:'LLM & üretken AI',w:'Bugün AI Engineer ilanlarının merkezinde.',i:[
  ['prompt','Prompt engineering',1,'Sistem promptu, few-shot, yapılandırılmış çıktı (JSON)'],
  ['api','LLM API kullanımı',1,'Claude / OpenAI / Gemini API, token, maliyet, streaming'],
  ['emb','Embeddings & vektör veritabanı',1,'Benzerlik araması, FAISS, Chroma, pgvector'],
  ['rag','RAG',1,'Doküman bölme (chunking), retrieval, yeniden sıralama'],
  ['agent','Agent’lar & tool use',1,'Fonksiyon çağırma, MCP, çok adımlı görevler'],
  ['fw','LangChain / LlamaIndex',0,'Orkestrasyon kütüphaneleri'],
  ['hf','Hugging Face',0,'Transformers kütüphanesi, model hub'],
  ['ft','Fine-tuning',0,'LoRA / QLoRA, veri seti hazırlama'],
  ['evals','LLM değerlendirme (evals)',1,'Çıktı kalitesini ölçme, halüsinasyon kontrolü']]},
 {id:'de',t:'Veri mühendisliği',w:'Modelin beslendiği veri akışını kurmak.',i:[
  ['etl','ETL / ELT süreçleri',1,'Veri çekme, dönüştürme, yükleme'],
  ['model','Veri modelleme',0,'Normalizasyon, star schema'],
  ['wh','Data lake & data warehouse',1,'S3, BigQuery, Snowflake mantığı'],
  ['spark','Apache Spark',0,'Büyük veri işleme, PySpark'],
  ['air','Airflow',0,'İş akışı zamanlama (DAG)'],
  ['kafka','Kafka / streaming',0,'Gerçek zamanlı veri'],
  ['dbt','dbt',0,'SQL ile dönüşüm katmanı'],
  ['dq','Veri kalitesi',0,'Doğrulama, şema kontrolü']]},
 {id:'cloud',t:'Bulut',w:'Modeli ve veriyi gerçek ortamda çalıştırmak.',i:[
  ['aws','AWS temelleri',1,'EC2, S3, IAM, VPC'],
  ['srv','Serverless',0,'Lambda, API Gateway'],
  ['mlc','Bulut ML servisleri',0,'SageMaker, Bedrock, Vertex AI, Azure AI'],
  ['oth','Azure veya GCP',0,'İkinci bir bulutu tanımak'],
  ['cost','Maliyet & güvenlik',1,'Faturalandırma uyarıları, gizli anahtar yönetimi']]},
 {id:'ops',t:'MLOps & DevOps',w:'Modeli canlıya almak ve ayakta tutmak.',i:[
  ['docker','Docker',1,'Image, container, Dockerfile, docker-compose'],
  ['api2','FastAPI ile model servisleme',1,'Modeli REST API olarak sunmak'],
  ['ci','CI/CD',1,'GitHub Actions ile test ve dağıtım'],
  ['mlflow','MLflow / deney takibi',0,'Model versiyonlama, metrik kaydı'],
  ['k8s','Kubernetes',0,'Pod, deployment, ölçekleme'],
  ['iac','Terraform (IaC)',0,'Altyapıyı kodla kurmak'],
  ['mon','İzleme',0,'Loglama, drift tespiti, Prometheus/Grafana']]},
 {id:'sw',t:'Yazılım & sistem tasarımı',w:'AI’ı gerçek bir ürüne dönüştürmek.',i:[
  ['rest','REST API & HTTP',1,'GET/POST, JSON, durum kodları'],
  ['db','Veritabanları',1,'PostgreSQL, MongoDB, Redis'],
  ['fe2','Temel frontend',0,'HTML/CSS/JS veya Streamlit/Gradio ile demo'],
  ['sd','Sistem tasarımı',0,'Ölçeklenebilirlik, önbellek, kuyruk'],
  ['sec','Güvenlik temelleri',0,'Kimlik doğrulama, prompt injection']]},
 {id:'soft',t:'Portföy & yumuşak beceriler',w:'İşe alınmanı sağlayan kısım.',i:[
  ['gh','GitHub portföyü',1,'3–5 uçtan uca proje, iyi README'],
  ['kag','Kaggle',0,'Yarışmalar ve notebook’lar'],
  ['en','Teknik İngilizce',1,'Dokümantasyon okuma, mülakat'],
  ['blog','Teknik yazı / LinkedIn',0,'Öğrendiğini paylaşmak'],
  ['eth','AI etiği & sorumlu AI',0,'Önyargı, gizlilik, KVKK/GDPR'],
  ['int','Mülakat hazırlığı',0,'Kodlama soruları, ML soruları, proje anlatımı']]}
];

export type YetkinlikDurumu = 0 | 1 | 2; // 0 başlanmadı, 1 öğreniyorum, 2 tamam

export interface OzelYetkinlikKonu {
  id: string;
  t: string;
}

export interface YetkinlikDurumuState {
  durumlar: Record<string, YetkinlikDurumu>;
  notlar: Record<string, string>;
  ozel: Record<string, OzelYetkinlikKonu[]>;
}

export const konuIdOlustur = (alanId: string, konuId: string): string =>
  `${alanId}.${konuId}`;

export function varsayilanYetkinlikDurumu(): YetkinlikDurumuState {
  return {
    durumlar: {},
    notlar: {},
    ozel: {},
  };
}

export function yetkinlikDurumuDogrula(raw: any): YetkinlikDurumuState {
  if (!raw || typeof raw !== 'object') return varsayilanYetkinlikDurumu();

  const durumlar: Record<string, YetkinlikDurumu> = {};
  if (raw.durumlar && typeof raw.durumlar === 'object') {
    for (const [k, v] of Object.entries(raw.durumlar)) {
      if (v === 0 || v === 1 || v === 2) {
        durumlar[k] = v;
      }
    }
  }

  const notlar: Record<string, string> = {};
  if (raw.notlar && typeof raw.notlar === 'object') {
    for (const [k, v] of Object.entries(raw.notlar)) {
      if (typeof v === 'string' && v.trim()) {
        notlar[k] = v;
      }
    }
  }

  const ozel: Record<string, OzelYetkinlikKonu[]> = {};
  if (raw.ozel && typeof raw.ozel === 'object') {
    for (const [alanId, list] of Object.entries(raw.ozel)) {
      if (Array.isArray(list)) {
        const clean = list
          .filter(
            (item: any) =>
              item &&
              typeof item.id === 'string' &&
              item.id.trim() &&
              typeof item.t === 'string' &&
              item.t.trim()
          )
          .map((item: any) => ({
            id: item.id.trim(),
            t: item.t.trim(),
          }));
        if (clean.length > 0) {
          ozel[alanId] = clean;
        }
      }
    }
  }

  return { durumlar, notlar, ozel };
}

export interface YetkinlikIlerlemeOzeti {
  puan: number;
  toplam: number;
  yuzde: number;
  tamamSayisi: number;
  ogreniyorumSayisi: number;
}

export function yetkinlikAlanIlerleme(
  alan: YetkinlikAlani,
  state: YetkinlikDurumuState
): YetkinlikIlerlemeOzeti {
  const ozelList = state.ozel[alan.id] || [];
  const allIds = [
    ...alan.i.map(([id]) => konuIdOlustur(alan.id, id)),
    ...ozelList.map((o) => konuIdOlustur(alan.id, o.id)),
  ];
  let puan = 0;
  let tamamSayisi = 0;
  let ogreniyorumSayisi = 0;
  for (const fullId of allIds) {
    const d = state.durumlar[fullId] || 0;
    if (d === 2) {
      puan += 1;
      tamamSayisi += 1;
    } else if (d === 1) {
      puan += 0.5;
      ogreniyorumSayisi += 1;
    }
  }
  const toplam = allIds.length;
  const yuzde = toplam > 0 ? Math.round((puan / toplam) * 100) : 0;
  return { puan, toplam, yuzde, tamamSayisi, ogreniyorumSayisi };
}

export function yetkinlikGenelIlerleme(
  state: YetkinlikDurumuState
): YetkinlikIlerlemeOzeti {
  let puan = 0;
  let toplam = 0;
  let tamamSayisi = 0;
  let ogreniyorumSayisi = 0;
  for (const alan of YETKINLIKLER) {
    const a = yetkinlikAlanIlerleme(alan, state);
    puan += a.puan;
    toplam += a.toplam;
    tamamSayisi += a.tamamSayisi;
    ogreniyorumSayisi += a.ogreniyorumSayisi;
  }
  const yuzde = toplam > 0 ? Math.round((puan / toplam) * 100) : 0;
  return { puan, toplam, yuzde, tamamSayisi, ogreniyorumSayisi };
}

export interface YetkinlikKonuSecenek {
  konuId: string; // "<alanId>.<konuId>"
  alanId: string;
  alanBaslik: string;
  baslik: string;
  temel: boolean;
}

export function tumYetkinlikKonulari(
  state: YetkinlikDurumuState
): YetkinlikKonuSecenek[] {
  const result: YetkinlikKonuSecenek[] = [];
  for (const alan of YETKINLIKLER) {
    for (const [id, t, temel] of alan.i) {
      result.push({
        konuId: konuIdOlustur(alan.id, id),
        alanId: alan.id,
        alanBaslik: alan.t,
        baslik: t,
        temel: temel === 1,
      });
    }
    for (const o of state.ozel[alan.id] || []) {
      result.push({
        konuId: konuIdOlustur(alan.id, o.id),
        alanId: alan.id,
        alanBaslik: alan.t,
        baslik: o.t,
        temel: false,
      });
    }
  }
  return result;
}
