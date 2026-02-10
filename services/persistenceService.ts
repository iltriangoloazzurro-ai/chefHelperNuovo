
import { DailyLog, AppConfig, Fridge } from '../types';

const STORAGE_KEYS = {
  CONFIG: 'chefhelper_config',
  LOGS: 'chefhelper_temp_logs',
};

export const getAppConfig = (): AppConfig => {
  const stored = localStorage.getItem(STORAGE_KEYS.CONFIG);
  if (stored) return JSON.parse(stored);
  return {
    fridges: [
      { id: '1', name: 'Frigo Carni' },
      { id: '2', name: 'Frigo Verdure' },
      { id: '3', name: 'Congelatore' }
    ],
    googleSheetsUrl: '',
  };
};

export const saveAppConfig = (config: AppConfig) => {
  localStorage.setItem(STORAGE_KEYS.CONFIG, JSON.stringify(config));
};

export const saveDailyLog = (log: DailyLog) => {
  const logs = getLogs();
  logs.push(log);
  localStorage.setItem(STORAGE_KEYS.LOGS, JSON.stringify(logs));
};

export const getLogs = (): DailyLog[] => {
  const stored = localStorage.getItem(STORAGE_KEYS.LOGS);
  if (stored) return JSON.parse(stored);
  return [];
};

export const syncToGoogleSheets = async (log: DailyLog, url: string) => {
  if (!url) return { success: false, message: 'URL Google Sheets non configurato' };
  
  try {
    /**
     * IMPORTANTE: Per evitare problemi di CORS (preflight OPTIONS request),
     * inviamo i dati come 'text/plain'. Google Apps Script leggerà comunque
     * correttamente il contenuto tramite JSON.parse(e.postData.contents).
     */
    await fetch(url, {
      method: 'POST',
      mode: 'no-cors', // Necessario per Apps Script
      headers: {
        'Content-Type': 'text/plain', 
      },
      body: JSON.stringify(log),
    });

    // Con 'no-cors' non possiamo leggere la risposta, ma se non lancia errore
    // consideriamo che la richiesta sia stata inviata correttamente.
    return { success: true, message: 'Dati inviati al server' };
  } catch (error) {
    console.error('Sync error:', error);
    return { success: false, message: 'Errore di rete o URL non valido' };
  }
};
