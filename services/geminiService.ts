
import { GoogleGenAI, Type } from "@google/genai";
import { MODELS, SYSTEM_PROMPTS } from "../constants";
import { ProductContent, AspectRatio, ImageSize } from "../types";

const getAI = () => new GoogleGenAI({ apiKey: process.env.API_KEY });

const GEMINI_4_MODEL_RE = /^gemini-4(?:-|$)/i;
export const IMAGE_MODEL_RE = /image|nano-banana/i;

type Gemini4ThinkingLevel = 'LOW' | 'MEDIUM' | 'HIGH';

function stripDeprecatedSamplingParams(
  model: string,
  config: Record<string, any> = {},
  defaultThinkingLevel: Gemini4ThinkingLevel = 'MEDIUM',
  minOutputTokens: number = 8192
): Record<string, any> {
  const nextConfig: Record<string, any> = { ...config };
  if (!GEMINI_4_MODEL_RE.test(model)) {
    return nextConfig;
  }

  delete nextConfig.temperature;
  delete nextConfig.topP;
  delete nextConfig.top_p;
  delete nextConfig.topK;
  delete nextConfig.top_k;

  const currentMax = typeof nextConfig.maxOutputTokens === 'number' ? nextConfig.maxOutputTokens : 0;
  nextConfig.maxOutputTokens = Math.max(currentMax, minOutputTokens, 8192);

  const existingThinking = nextConfig.thinkingConfig ? { ...nextConfig.thinkingConfig } : {};
  delete existingThinking.thinkingBudget;
  delete existingThinking.thinking_budget;
  const rawLevel = String(existingThinking.thinkingLevel || defaultThinkingLevel).toUpperCase();
  existingThinking.thinkingLevel = rawLevel === 'MINIMAL' ? 'LOW' : rawLevel;
  nextConfig.thinkingConfig = existingThinking;

  return nextConfig;
}

function shouldFallbackModel(error: any): boolean {
  const status = error?.status || error?.statusCode || error?.code;
  const msg = String(error?.message || '').toLowerCase();
  return (
    status === 403 ||
    status === 404 ||
    status === 429 ||
    msg.includes('403') ||
    msg.includes('404') ||
    msg.includes('429') ||
    msg.includes('quota') ||
    msg.includes('permission') ||
    msg.includes('billing') ||
    msg.includes('tier') ||
    msg.includes('not found') ||
    msg.includes('unavailable')
  );
}

function cleanJsonResponse(text: string): string {
  return text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
}

async function generateImageWithFallback(
  ai: GoogleGenAI,
  primaryModel: string,
  fallbackModel: string,
  contents: any,
  config?: Record<string, any>
) {
  if (!IMAGE_MODEL_RE.test(primaryModel)) {
    throw new Error(`Invalid image model: ${primaryModel}`);
  }
  try {
    return await ai.models.generateContent({
      model: primaryModel,
      contents,
      ...(config ? { config } : {})
    });
  } catch (error: any) {
    if (primaryModel !== fallbackModel && IMAGE_MODEL_RE.test(fallbackModel) && shouldFallbackModel(error)) {
      console.warn(`Primary image model ${primaryModel} failed, falling back to ${fallbackModel}:`, error?.message || error);
      return await ai.models.generateContent({
        model: fallbackModel,
        contents,
        ...(config ? { config } : {})
      });
    }
    throw error;
  }
}

// Analyze product using thinking model and search grounding
export const analyzeProductWithThinking = async (
  images: { data: string; mimeType: string }[], 
  catalogs: { data: string; mimeType: string }[] = [],
  lang: string = 'tr',
  additionalContext?: string
): Promise<ProductContent> => {
  const ai = getAI();
  
  const imageParts = images.map(img => ({
    inlineData: { data: img.data, mimeType: img.mimeType }
  }));

  const catalogParts = catalogs.map(cat => ({
    inlineData: { data: cat.data, mimeType: cat.mimeType }
  }));

  const response = await ai.models.generateContent({
    model: MODELS.COMPLEX_TEXT,
    contents: {
      parts: [
        ...imageParts,
        ...catalogParts,
        { text: `Bu ürünü derinlemesine analiz et. Pazar araştırması yap, benzer ürünlerin fiyatlarını bul. Teknik detayları çıkar. Özellikle eklenen katalog belgelerini (varsa) referans alarak teknik özellikler (barkod, boyutlar, ağırlık vb.) bölümlerini doldur. ${additionalContext || ""}` }
      ]
    },
    config: stripDeprecatedSamplingParams(
      MODELS.COMPLEX_TEXT,
      {
        systemInstruction: SYSTEM_PROMPTS.PRODUCT_ANALYZER(lang),
        tools: [{ googleSearch: {} }],
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            description: { type: Type.STRING },
            features: { type: Type.ARRAY, items: { type: Type.STRING } },
            suggestedPrice: { type: Type.STRING },
            category: { type: Type.STRING },
            tags: { type: Type.ARRAY, items: { type: Type.STRING } },
            barcode: { type: Type.STRING },
            productCode: { type: Type.STRING },
            brand: { type: Type.STRING },
            production: { type: Type.STRING },
            weight: { type: Type.STRING },
            productDimensions: { type: Type.STRING },
            boxDimensions: { type: Type.STRING },
            ageRange: { type: Type.STRING },
            gender: { type: Type.STRING },
            marketTrends: { type: Type.ARRAY, items: { type: Type.STRING } }
          },
          required: ["title", "description", "features", "suggestedPrice", "category", "tags", "barcode", "productCode", "brand", "production", "weight", "productDimensions", "boxDimensions", "ageRange", "gender"]
        }
      },
      'MEDIUM',
      16384
    )
  });

  const productData: ProductContent = JSON.parse(cleanJsonResponse(response.text || "{}"));
  
  const groundingChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (groundingChunks) {
    productData.groundingUrls = groundingChunks
      .map((chunk: any) => chunk.web)
      .filter((web: any) => web && web.uri);
  }

  return productData;
};

export const generateProfessionalImage = async (
  prompt: string, 
  aspectRatio: AspectRatio = '1:1',
  imageSize: ImageSize = '1K'
): Promise<string> => {
  const ai = getAI();
  const primaryModel = imageSize === '4K' ? MODELS.IMAGE_PRO : MODELS.IMAGE_GEN;
  const fallbackModel = primaryModel === MODELS.IMAGE_PRO ? MODELS.IMAGE_GEN : MODELS.IMAGE_PRO;

  const response = await generateImageWithFallback(
    ai,
    primaryModel,
    fallbackModel,
    {
      parts: [{ text: `High-end professional e-commerce studio photography: ${prompt}. Clean minimalist background, 8k resolution, cinematic lighting.` }]
    },
    {
      imageConfig: { aspectRatio, imageSize },
      tools: [{ googleSearch: {} }]
    }
  );

  for (const part of response.candidates?.[0]?.content?.parts || []) {
    if (part.inlineData) return `data:image/png;base64,${part.inlineData.data}`;
  }
  throw new Error("Resim oluşturulamadı.");
};

export const editImagePrompt = async (
  imageBase64: string, 
  mimeType: string, 
  prompt: string
): Promise<string> => {
  const ai = getAI();
  const response = await generateImageWithFallback(
    ai,
    MODELS.IMAGE_EDIT,
    MODELS.IMAGE_PRO,
    {
      parts: [
        { inlineData: { data: imageBase64, mimeType } },
        { text: `Modify this product image: ${prompt}. Keep product details intact but change surroundings/style.` }
      ]
    }
  );

  for (const part of response.candidates?.[0]?.content?.parts || []) {
    if (part.inlineData) return `data:image/png;base64,${part.inlineData.data}`;
  }
  throw new Error("Düzenleme başarısız.");
};

export const generateVeoVideo = async (
  prompt: string,
  aspectRatio: '16:9' | '9:16' = '16:9',
  image?: { data: string; mimeType: string }
): Promise<string> => {
  const ai = getAI();
  let operation = await ai.models.generateVideos({
    model: MODELS.VIDEO_GEN,
    prompt: `Professional cinematic product reveal video: ${prompt}. Slow motion, high production value.`,
    image: image ? { imageBytes: image.data, mimeType: image.mimeType } : undefined,
    config: {
      numberOfVideos: 1,
      resolution: '720p',
      aspectRatio
    }
  });

  while (!operation.done) {
    await new Promise(resolve => setTimeout(resolve, 10000));
    operation = await ai.operations.getVideosOperation({ operation });
  }

  const downloadLink = operation.response?.generatedVideos?.[0]?.video?.uri;
  const response = await fetch(`${downloadLink}&key=${process.env.API_KEY}`);
  const videoBlob = await response.blob();
  return URL.createObjectURL(videoBlob as any);
};
