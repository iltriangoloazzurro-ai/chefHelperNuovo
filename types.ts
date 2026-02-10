
export interface Fridge {
  id: string;
  name: string;
}

export interface TempReading {
  fridgeId: string;
  fridgeName: string;
  temperature: number;
}

export interface DailyLog {
  id: string;
  date: string;
  time: string; // Ora della rilevazione
  readings: TempReading[];
  signature: string; // Base64 image
  operator: string;
}

export interface HACCPLabel {
  ingredient: string;
  ingredients: string; // Lista ingredienti e allergeni
  prepDate: string;
  expiryDate: string;
  operator: string;
}

export interface AppConfig {
  fridges: Fridge[];
  googleSheetsUrl: string;
}
