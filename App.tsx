
import React, { useState, useEffect } from 'react';
import { Fridge, DailyLog, HACCPLabel, AppConfig } from './types';
import { getAppConfig, saveAppConfig, saveDailyLog, getLogs, syncToGoogleSheets } from './services/persistenceService';
import { generateLabelPDF, generateMonthlyReport } from './services/pdfService';
import SignaturePad from './components/SignaturePad';

const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'labels' | 'temps' | 'config'>('labels');
  const [config, setConfig] = useState<AppConfig>(getAppConfig());
  const [logs, setLogs] = useState<DailyLog[]>(getLogs());

  // Form States - Labels
  const [labelForm, setLabelForm] = useState<HACCPLabel>({
    ingredient: '',
    ingredients: '',
    prepDate: new Date().toISOString().split('T')[0],
    expiryDate: '',
    operator: ''
  });

  // Form States - Temps
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  const [tempReadings, setTempReadings] = useState<Record<string, string>>({});
  const [operatorName, setOperatorName] = useState('');
  const [signature, setSignature] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Load config on mount
  useEffect(() => {
    const conf = getAppConfig();
    setConfig(conf);
    const initialTemps: Record<string, string> = {};
    conf.fridges.forEach(f => initialTemps[f.id] = '');
    setTempReadings(initialTemps);
    setLogs(getLogs());
  }, []);

  const handleSaveConfig = (newConfig: AppConfig) => {
    saveAppConfig(newConfig);
    setConfig(newConfig);
    alert('Configurazione salvata!');
  };

  const handlePrintLabel = (e: React.FormEvent) => {
    e.preventDefault();
    if (!labelForm.ingredient || !labelForm.expiryDate) {
      alert('Compila tutti i campi obbligatori');
      return;
    }
    generateLabelPDF(labelForm);
  };

  const isFreezer = (name: string) => {
    const n = name.toLowerCase();
    return n.includes('congelatore') || n.includes('freezer') || n.includes('surgelati') || n.includes('bt');
  };

  const toggleSign = (fridgeId: string) => {
    setTempReadings(prev => {
      let val = prev[fridgeId] || '';
      if (val.startsWith('-')) {
        val = val.substring(1);
      } else if (val !== '') {
        val = '-' + val;
      } else {
        val = '-';
      }
      return { ...prev, [fridgeId]: val };
    });
  };

  const handleTempChange = (id: string, value: string) => {
    const sanitized = value.replace(/[^0-9.,-]/g, '').replace(/(?!^)-/g, '');
    setTempReadings(prev => ({ ...prev, [id]: sanitized.replace(',', '.') }));
  };

  const handleSubmitTemps = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!operatorName || !signature) {
      alert('Inserisci il nome dell\'operatore e la firma');
      return;
    }

    const readings = config.fridges.map(f => {
      const val = parseFloat(tempReadings[f.id] || '0');
      return {
        fridgeId: f.id,
        fridgeName: f.name,
        temperature: isNaN(val) ? 0 : val
      };
    });

    const anomalies: string[] = [];
    readings.forEach(r => {
      if (isFreezer(r.fridgeName)) {
        if (r.temperature > -18) {
          anomalies.push(`${r.fridgeName}: ${r.temperature}°C (Limite: -18°C)`);
        }
      } else {
        if (r.temperature > 4) {
          anomalies.push(`${r.fridgeName}: ${r.temperature}°C (Limite: 4°C)`);
        }
      }
    });

    if (anomalies.length > 0) {
      const confirmSave = window.confirm(
        "ATTENZIONE: RILEVATE TEMPERATURE FUORI NORMA!\n\n" + 
        anomalies.join("\n") + 
        "\n\nVuoi procedere comunque con il salvataggio?"
      );
      if (!confirmSave) return;
    }

    const now = new Date();
    const dateParts = selectedDate.split('-');
    const formattedDate = `${dateParts[2]}/${dateParts[1]}/${dateParts[0]}`;
    
    const newLog: DailyLog = {
      id: Date.now().toString(),
      date: formattedDate,
      time: now.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }),
      readings,
      operator: operatorName,
      signature
    };

    setIsSubmitting(true);
    saveDailyLog(newLog);
    const updatedLogs = getLogs();
    setLogs(updatedLogs);

    if (config.googleSheetsUrl) {
      const result = await syncToGoogleSheets(newLog, config.googleSheetsUrl);
      if (!result.success) {
        alert('Dati salvati localmente. Errore sincronizzazione: ' + result.message);
      }
    } else {
      alert('Dati salvati localmente. (Configura URL per Cloud)');
    }
    
    setOperatorName('');
    const resetTemps: Record<string, string> = {};
    config.fridges.forEach(f => resetTemps[f.id] = '');
    setTempReadings(resetTemps);
    setSignature('');
    setIsSubmitting(false);
  };

  const handleGenerateReport = () => {
    const currentMonth = new Date().toLocaleString('it-IT', { month: 'long', year: 'numeric' });
    generateMonthlyReport(logs, currentMonth);
  };

  // Logic to show recent logs (last 48 hours or at least the last 10 entries)
  const getRecentLogs = () => {
    const now = Date.now();
    const fortyEightHours = 48 * 60 * 60 * 1000;
    
    // 1. Filter by time (last 48h)
    let filtered = logs.filter(log => (now - parseInt(log.id)) < fortyEightHours);
    
    // 2. If we have few logs in 48h, just take the last 10 in total
    if (filtered.length < 5) {
      filtered = [...logs].slice(-10);
    }
    
    // Sort descending by ID (timestamp)
    return filtered.sort((a, b) => parseInt(b.id) - parseInt(a.id));
  };

  const recentLogs = getRecentLogs();

  return (
    <div className="min-h-screen pb-20">
      <header className="bg-blue-900 text-white p-6 shadow-md">
        <h1 className="text-3xl font-bold text-center">ChefHelper HACCP</h1>
      </header>

      <nav className="flex justify-around bg-blue-800 text-white sticky top-0 z-10">
        <button onClick={() => setActiveTab('labels')} className={`py-4 flex-1 text-center font-semibold transition ${activeTab === 'labels' ? 'bg-blue-700 border-b-4 border-white' : ''}`}>Etichette</button>
        <button onClick={() => setActiveTab('temps')} className={`py-4 flex-1 text-center font-semibold transition ${activeTab === 'temps' ? 'bg-blue-700 border-b-4 border-white' : ''}`}>Temperature</button>
        <button onClick={() => setActiveTab('config')} className={`py-4 flex-1 text-center font-semibold transition ${activeTab === 'config' ? 'bg-blue-700 border-b-4 border-white' : ''}`}>Config</button>
      </nav>

      <main className="max-w-xl mx-auto p-4 md:p-8">
        {activeTab === 'labels' && (
          <section className="bg-white p-6 rounded-2xl shadow-xl space-y-6">
            <h2 className="text-2xl font-bold text-blue-900">Nuova Etichetta</h2>
            <form onSubmit={handlePrintLabel} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Preparazione / Prodotto</label>
                <input type="text" value={labelForm.ingredient} onChange={e => setLabelForm({...labelForm, ingredient: e.target.value})} className="w-full p-4 border border-slate-300 rounded-xl text-lg focus:ring-2 focus:ring-blue-500 outline-none" placeholder="Es. Sugo di pomodoro" required />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Lista Ingredienti e Allergeni</label>
                <textarea value={labelForm.ingredients} onChange={e => setLabelForm({...labelForm, ingredients: e.target.value})} className="w-full p-4 border border-slate-300 rounded-xl text-lg focus:ring-2 focus:ring-blue-500 outline-none h-32 resize-none" placeholder="Elenca ingredienti ed evidenzia allergeni..." />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Data Prep.</label>
                  <input type="date" value={labelForm.prepDate} onChange={e => setLabelForm({...labelForm, prepDate: e.target.value})} className="w-full p-4 border border-slate-300 rounded-xl text-lg focus:ring-2 focus:ring-blue-500 outline-none" required />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Scadenza</label>
                  <input type="date" value={labelForm.expiryDate} onChange={e => setLabelForm({...labelForm, expiryDate: e.target.value})} className="w-full p-4 border border-slate-300 rounded-xl text-lg focus:ring-2 focus:ring-blue-500 outline-none" required />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Operatore (Sigla)</label>
                <input type="text" value={labelForm.operator} onChange={e => setLabelForm({...labelForm, operator: e.target.value})} className="w-full p-4 border border-slate-300 rounded-xl text-lg focus:ring-2 focus:ring-blue-500 outline-none" placeholder="Es. AB" />
              </div>
              <button type="submit" className="w-full bg-blue-700 hover:bg-blue-800 text-white font-bold py-5 rounded-xl text-xl shadow-lg transition-transform active:scale-95">Genera PDF (60x40mm)</button>
            </form>
          </section>
        )}

        {activeTab === 'temps' && (
          <section className="space-y-8">
            <div className="bg-white p-6 rounded-2xl shadow-xl">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
                <h2 className="text-2xl font-bold text-blue-900">Nuova Rilevazione</h2>
                <div className="w-full sm:w-auto">
                  <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1 ml-1">Data Rilevazione</label>
                  <input type="date" value={selectedDate} onChange={(e) => setSelectedDate(e.target.value)} className="p-2 border border-slate-200 rounded-lg text-sm font-semibold text-blue-900 bg-slate-50 focus:ring-2 focus:ring-blue-500 outline-none" />
                </div>
              </div>
              
              <form onSubmit={handleSubmitTemps} className="space-y-6">
                <div className="space-y-4">
                  {config.fridges.map(fridge => {
                    const threshold = isFreezer(fridge.name) ? -18 : 4;
                    const valParsed = parseFloat(tempReadings[fridge.id] || "0");
                    const isError = tempReadings[fridge.id] && valParsed > threshold;

                    return (
                      <div key={fridge.id} className={`flex items-center justify-between p-4 rounded-xl border transition-colors ${isError ? 'bg-red-50 border-red-300' : 'bg-slate-50 border-slate-200'}`}>
                        <div className="flex flex-col flex-1">
                          <span className="font-semibold text-slate-700 leading-tight">{fridge.name}</span>
                          <span className="text-[10px] text-slate-400 font-bold uppercase">Limite: {threshold}°C</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button 
                            type="button"
                            onClick={() => toggleSign(fridge.id)}
                            className={`w-12 h-12 flex items-center justify-center rounded-lg font-bold text-xl shadow-sm transition-colors ${tempReadings[fridge.id]?.startsWith('-') ? 'bg-blue-900 text-white' : 'bg-white border-2 border-blue-900 text-blue-900'}`}
                          >
                            +/-
                          </button>
                          <div className="relative">
                            <input 
                              type="text" 
                              inputMode="decimal"
                              placeholder="0.0"
                              value={tempReadings[fridge.id] || ''}
                              onChange={e => handleTempChange(fridge.id, e.target.value)}
                              className={`w-24 p-3 border rounded-lg text-right text-lg font-bold ${isError ? 'border-red-500 text-red-600 bg-red-100' : 'border-slate-300'}`}
                            />
                            <span className={`absolute right-[-20px] top-1/2 -translate-y-1/2 text-sm font-bold ${isError ? 'text-red-500' : 'text-slate-500'}`}>°C</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="pt-4 border-t border-slate-100">
                  <label className="block text-sm font-medium text-slate-700 mb-1">Nome Operatore</label>
                  <input type="text" value={operatorName} onChange={e => setOperatorName(e.target.value)} className="w-full p-4 border border-slate-300 rounded-xl text-lg mb-4" placeholder="Tuo nome" required />
                  <label className="block text-sm font-medium text-slate-700 mb-1">Firma Touch</label>
                  <SignaturePad onSave={(sig) => setSignature(sig)} />
                </div>

                <button type="submit" disabled={isSubmitting} className={`w-full ${isSubmitting ? 'bg-slate-400' : 'bg-blue-700 hover:bg-blue-800'} text-white font-bold py-5 rounded-xl text-xl shadow-lg transition-transform active:scale-95`}>{isSubmitting ? 'Salvataggio...' : 'Invia e Firma'}</button>
              </form>
            </div>

            <div className="space-y-4">
              <h3 className="text-xl font-bold text-blue-900 px-2">Ultime Rilevazioni</h3>
              {recentLogs.length > 0 ? (
                recentLogs.map(log => (
                  <div key={log.id} className="bg-white rounded-xl shadow-md overflow-hidden border-l-4 border-blue-600">
                    <div className="bg-blue-50 px-4 py-2 flex justify-between items-center border-b border-blue-100">
                      <div className="flex flex-col">
                        <span className="font-bold text-blue-900 text-lg">{log.time}</span>
                        <span className="text-[10px] text-slate-400 uppercase font-bold">{log.date}</span>
                      </div>
                      <span className="text-slate-600 text-sm italic">Operatore: {log.operator}</span>
                    </div>
                    <div className="p-4 grid grid-cols-2 gap-2">
                      {log.readings.map(r => {
                        const threshold = isFreezer(r.fridgeName) ? -18 : 4;
                        const isCritical = r.temperature > threshold;
                        return (
                          <div key={r.fridgeId} className={`flex justify-between items-center p-2 rounded-lg border ${isCritical ? 'bg-red-50 border-red-200' : 'bg-slate-50 border-slate-100'}`}>
                            <span className="text-sm text-slate-600 truncate mr-2">{r.fridgeName}</span>
                            <span className={`font-bold ${isCritical ? 'text-red-600 underline' : 'text-green-700'}`}>{r.temperature.toFixed(1)}°C</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))
              ) : (
                <div className="bg-slate-100 p-8 rounded-2xl text-center text-slate-400 border-2 border-dashed border-slate-200">Nessuna rilevazione salvata nel database.</div>
              )}
            </div>

            <div className="bg-blue-50 p-6 rounded-2xl border border-blue-200 text-center">
              <h3 className="font-bold text-blue-900 mb-2">Report Mensile</h3>
              <p className="text-sm text-blue-700 mb-4">Scarica il riassunto di tutte le letture del mese corrente con le relative firme.</p>
              <button onClick={handleGenerateReport} className="w-full bg-white border-2 border-blue-700 text-blue-700 hover:bg-blue-700 hover:text-white font-bold py-3 rounded-xl transition shadow-sm">Genera Report Mensile PDF</button>
            </div>
          </section>
        )}

        {activeTab === 'config' && (
          <section className="bg-white p-6 rounded-2xl shadow-xl space-y-6">
            <h2 className="text-2xl font-bold text-blue-900">Impostazioni</h2>
            <div className="space-y-4">
              <h3 className="font-semibold text-slate-700 border-b pb-2">Gestione Frigoriferi</h3>
              <p className="text-xs text-slate-500 italic">Nota: Includi "congelatore" o "freezer" nel nome per impostare il limite a -18°C, altrimenti verrà usato il limite di 4°C.</p>
              {config.fridges.map((f, idx) => (
                <div key={f.id} className="flex gap-2">
                  <input type="text" value={f.name} onChange={(e) => {
                    const newFridges = [...config.fridges];
                    newFridges[idx].name = e.target.value;
                    setConfig({...config, fridges: newFridges});
                  }} className="flex-1 p-3 border border-slate-300 rounded-lg" placeholder="Nome frigo" />
                  <button onClick={() => {
                    const newFridges = config.fridges.filter((_, i) => i !== idx);
                    setConfig({...config, fridges: newFridges});
                  }} className="p-3 text-red-600 font-bold">×</button>
                </div>
              ))}
              <button onClick={() => setConfig({...config, fridges: [...config.fridges, { id: Date.now().toString(), name: 'Nuovo Frigo' }]})} className="w-full p-3 border-2 border-dashed border-slate-300 rounded-lg text-slate-500 font-medium hover:border-blue-500 hover:text-blue-500">+ Aggiungi Frigorifero</button>
            </div>
            <div className="space-y-4 pt-4 border-t border-slate-100">
              <h3 className="font-semibold text-slate-700">Integrazione Cloud (Google Sheets)</h3>
              <div>
                <label className="block text-xs text-slate-500 mb-1">WebApp URL (Google Apps Script)</label>
                <input type="url" value={config.googleSheetsUrl} onChange={(e) => setConfig({...config, googleSheetsUrl: e.target.value})} className="w-full p-3 border border-slate-300 rounded-lg text-sm" placeholder="https://script.google.com/macros/s/.../exec" />
              </div>
            </div>
            <button onClick={() => handleSaveConfig(config)} className="w-full bg-blue-900 text-white font-bold py-4 rounded-xl shadow-lg mt-4">Salva Configurazione</button>
          </section>
        )}
      </main>

      <footer className="text-center text-slate-400 py-4 text-xs italic">ChefHelper v1.0 • Professional HACCP Management Tool</footer>
    </div>
  );
};

export default App;
