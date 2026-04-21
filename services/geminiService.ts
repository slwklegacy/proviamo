
import { GoogleGenAI, Type } from "@google/genai";
import { ServiceCpc, ServiceTrend, Opportunity } from "../types";

// Always use process.env.GEMINI_API_KEY for the Gemini API.
const API_KEY = process.env.GEMINI_API_KEY;

const ai = new GoogleGenAI({ apiKey: API_KEY });

const SYSTEM_INSTRUCTION = `Sei Nexus AI, un sofisticato motore di Market Intelligence specializzato in SEO per servizi locali e nel modello di business "rank and rent".
Il tuo obiettivo è identificare nicchie locali ad alto valore e poco servite.
Fornisci insight basati sui dati su CPC, domanda di mercato e debolezze della concorrenza.
Mantieni un tono preciso, analitico e professionale.`;

export async function brainstormServices(): Promise<string[]> {
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: `Genera una lista di 50 servizi locali italiani ad "alta urgenza" e alto valore percepito (high ticket o emergenza). Esempi: "pronto intervento idraulico", "avvocato penalista h24", "installazione impianti fotovoltaici".`,
    config: {
      systemInstruction: SYSTEM_INSTRUCTION,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          services: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: ["services"],
      },
    },
  });

  const data = JSON.parse(response.text);
  return data.services;
}

export async function estimateCpc(services: string[]): Promise<ServiceCpc[]> {
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: `Per ognuno dei seguenti ${services.length} servizi, stima il CPC (Costo Per Clic) medio in Italia. Concentrati sui 20 servizi con il potenziale di rendita più alto. I servizi sono: ${services.join(', ')}`,
    config: {
      systemInstruction: SYSTEM_INSTRUCTION,
      tools: [{ googleSearch: {} }],
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          top_services: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                service: { type: Type.STRING },
                cpc: { type: Type.NUMBER, description: "Costo per clic stimato in Euro" }
              },
              required: ["service", "cpc"]
            }
          }
        },
        required: ["top_services"]
      }
    }
  });

  const data = JSON.parse(response.text);
  return data.top_services;
}

export async function analyzeDemand(services: ServiceCpc[]): Promise<ServiceTrend[]> {
  const serviceNames = services.map(s => s.service);
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: `Analizza la domanda storica e futura per questi servizi in Italia. Identifica trend di crescita (es: pompe di calore) o stabilità (es: fabbro). Elimina rami secchi. Servizi: ${serviceNames.join(', ')}`,
    config: {
      systemInstruction: SYSTEM_INSTRUCTION,
      tools: [{ googleSearch: {} }],
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          service_trends: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                service: { type: Type.STRING },
                trend: { type: Type.STRING, enum: ['stable', 'growing', 'declining'] }
              },
              required: ["service", "trend"]
            }
          }
        },
        required: ["service_trends"]
      }
    }
  });

  const data = JSON.parse(response.text);
  return data.service_trends.filter((s: ServiceTrend) => s.trend !== 'declining');
}

export async function analyzeCompetition(services: ServiceTrend[], serviceCpcMap: Map<string, number>, cities: string[]): Promise<Opportunity[]> {
  const serviceNames = services.map(s => s.service);
  const response = await ai.models.generateContent({
    model: "gemini-3.1-pro-preview", // Complex reasoning for SERP analysis
    contents: `ESECUZIONE LEAD SCOUT: Analizza la SERP reale per i servizi: ${serviceNames.join(', ')} nelle città: ${cities.join(', ')}. 
    Cerca "Segnali di Debolezza": 
    1. Presenza di directory (PagineGialle, ProntoPro) nei primi 3 posti.
    2. Siti locali lenti o non ottimizzati.
    3. Punteggio medio GMB basso.
    Fornisci ranking di opportunità da 1 a 10.`,
    config: {
      systemInstruction: SYSTEM_INSTRUCTION,
      tools: [{ googleSearch: {} }],
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          opportunities: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                service: { type: Type.STRING },
                city: { type: Type.STRING },
                competitionScore: { type: Type.INTEGER, description: "Punteggio di opportunità (10 = Massima facilità/profitto)" },
                motivation: { type: Type.STRING, description: "Breve analisi del perché questa è una nicchia Pura Luce" },
                estimatedMonthlyLeads: { type: Type.NUMBER, description: "Stima conversioni mensili" },
                potentialRentValue: { type: Type.NUMBER, description: "Valore di affitto mensile stimato in Euro" }
              },
              required: ["service", "city", "competitionScore", "motivation", "estimatedMonthlyLeads", "potentialRentValue"]
            }
          }
        },
        required: ["opportunities"]
      }
    }
  });

  const data = JSON.parse(response.text);
  const opportunitiesWithCpc = data.opportunities.map((opp: Omit<Opportunity, 'cpc'>) => ({
    ...opp,
    cpc: serviceCpcMap.get(opp.service) || 0
  }));
  return opportunitiesWithCpc;
}
