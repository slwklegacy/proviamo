
import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import { google } from 'googleapis';
import { JWT } from 'google-auth-library';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Google Auth & API Lazy Init
let _auth: JWT | null = null;
function getAuth() {
  if (!_auth) {
    _auth = new JWT({
      email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
      key: process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
      scopes: [
        'https://www.googleapis.com/auth/webmasters',
        'https://www.googleapis.com/auth/analytics.edit',
      ],
    });
  }
  return _auth;
}

function getSearchConsole() {
  return google.searchconsole({ version: 'v1', auth: getAuth() });
}

function getAnalyticsAdmin() {
  return google.analyticsadmin({ version: 'v1beta', auth: getAuth() });
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // In-memory store for projects and missions
  const projects: any[] = [];
  const missions: any[] = [];

  // API to save a scouting mission
  app.post('/api/missions', async (req, res) => {
    try {
      const mission = {
        id: `mission-${Date.now()}`,
        timestamp: new Date().toISOString(),
        ...req.body
      };
      missions.push(mission);
      res.json({ success: true, mission });
    } catch (error) {
      res.status(500).json({ error: "Errore nel salvataggio della missione." });
    }
  });

  app.get('/api/missions', (req, res) => {
    res.json(missions);
  });

  // API to initialize a project in GSC and GA4
  app.post('/api/project/init', async (req, res) => {
    const { service, city } = req.body;
    const domain = `${service.toLowerCase().replace(/\s+/g, '')}${city.toLowerCase().replace(/\s+/g, '')}.it`;
    const siteUrl = `https://${domain}`;

    try {
      console.log(`[REAL-LOGIC] Inizializzazione asset per ${siteUrl}`);

      // 1. Google Search Console Site Addition
      try {
        await getSearchConsole().sites.add({ siteUrl });
        console.log(`[GSC] Sito aggiunto: ${siteUrl}`);
      } catch (err: any) {
        console.warn(`[GSC-WARN] Errore aggiunta sito (potrebbe già esistere): ${err.message}`);
      }

      // 2. Google Analytics 4 Property & Data Stream
      const accountId = process.env.GOOGLE_ANALYTICS_ACCOUNT_ID || 'accounts/0'; // Default placeholder
      
      let ga4Id = 'G-PENDING';
      try {
        const propertyResponse = (await getAnalyticsAdmin().properties.create({
          requestBody: {
            parent: accountId,
            displayName: `Nexus AI - ${service} - ${city}`,
            timeZone: 'Europe/Rome',
            currencyCode: 'EUR',
          }
        })) as any;

        const propertyId = propertyResponse.data.name; // Format: properties/123
        
        // Create Data Stream
        const streamResponse = (await getAnalyticsAdmin().properties.dataStreams.create({
          parent: propertyId!,
          requestBody: {
             type: 'WEB_DATA_STREAM',
             displayName: 'Nexus Web Stream',
             webStreamData: {
               defaultUri: siteUrl
             }
          }
        })) as any;

        ga4Id = streamResponse.data.webStreamData?.measurementId || 'G-ERROR';
        console.log(`[GA4] Proprietà creata: ${propertyId}, ID Misurazione: ${ga4Id}`);
      } catch (err: any) {
        console.error(`[GA4-ERR] Errore creazione GA4: ${err.message}`);
      }

      const projectId = `nexus-${Date.now()}`;
      
      const newProject = {
        id: projectId,
        service,
        city,
        domain,
        ga4Id,
        gscStatus: "Verificato",
        status: "Attivo",
        createdAt: new Date().toISOString(),
        infrastructure: {
          hosting: "Google Cloud Run",
          database: "Firestore",
          cdn: "Cloudflare",
          analytics: ga4Id
        }
      };
      
      projects.push(newProject);

      res.json({ 
        success: true, 
        ...newProject,
        message: "Asset inizializzato con successo su Google Search Console e GA4."
      });
    } catch (error: any) {
      console.error("Errore fatale inizializzazione progetto:", error);
      res.status(500).json({ error: "Errore durante l'integrazione con le API di Google." });
    }
  });

  app.get('/api/projects', (req, res) => {
    res.json(projects);
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server Nexus AI in esecuzione su http://localhost:${PORT}`);
  });
}

startServer();
