
export const MODELS = {
  BASIC_TEXT: process.env.GEMINI_TEXT_MODEL || 'gemini-4-hydrogen',
  COMPLEX_TEXT: process.env.GEMINI_COMPLEX_TEXT_MODEL || process.env.GEMINI_TEXT_MODEL || 'gemini-4-hydrogen',
  FAST_TEXT: process.env.GEMINI_FAST_TEXT_MODEL || 'gemini-3.5-flash-lite',
  IMAGE_GEN: process.env.GEMINI_IMAGE_MODEL || 'gemini-nano-banana-2.1',
  IMAGE_PRO: process.env.GEMINI_PRO_IMAGE_MODEL || 'gemini-3-pro-image',
  IMAGE_EDIT: process.env.GEMINI_IMAGE_EDIT_MODEL || process.env.GEMINI_IMAGE_MODEL || 'gemini-nano-banana-2.1',
  VIDEO_GEN: 'veo-3.1-fast-generate-preview'
};

export const SYSTEM_PROMPTS = {
  PRODUCT_ANALYZER: (lang: string) => `Sen profesyonel bir e-ticaret kategori yöneticisi ve içerik stratejistisin. 
  Görselleri ve belgeleri analiz ederek Amazon, Trendyol, Etsy standartlarında ürün detayları oluşturursun.
  Mümkünse Google Search verilerini kullanarak pazar fiyatlarını ve trendleri de kontrol et.
  Dil: ${lang === 'tr' ? 'Türkçe' : 'İngilizce'}.
  Yanıt formatı: JSON.`
};
