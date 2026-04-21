import React, { useState, useCallback, useMemo } from 'react';
import { AnalysisStep, StepStatus, Opportunity } from './types';
import * as geminiService from './services/geminiService';
import { cn } from './lib/utils';
import geotargetsData from './geotargets.json';
import { 
  BarChart3, 
  Search, 
  Database, 
  Settings, 
  Play, 
  CheckCircle2, 
  AlertCircle, 
  Clock, 
  Info, 
  ChevronRight, 
  Layers, 
  ExternalLink, 
  TrendingUp, 
  Globe,
  PlusCircle,
  X,
  ChevronDown,
  ChevronUp,
  LayoutDashboard,
  Filter,
  MoreHorizontal,
  ArrowUpRight,
  MapPin,
  Target,
  Zap
} from 'lucide-react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  AreaChart,
  Area
} from 'recharts';

const initialSteps: AnalysisStep[] = [
  { id: 1, title: "Scouting di Mercato", description: "Identificazione nicchie di servizi locali ad alto ticket e urgenza.", status: StepStatus.PENDING },
  { id: 2, title: "Valutazione Economica", description: "Calcolo CPC stimato e rendimento potenziale mensile dell'affitto.", status: StepStatus.PENDING },
  { id: 3, title: "Analisi della Domanda", description: "Proiezioni storiche e future della domanda tramite market grounding.", status: StepStatus.PENDING },
  { id: 4, title: "Intelligenza SERP", description: "Identificazione concorrenti deboli e risultati locali a bassa autorità.", status: StepStatus.PENDING },
  { id: 5, title: "Raccomandazioni Strategiche", description: "Generazione delle 10 migliori opportunità di mercato azionabili.", status: StepStatus.PENDING },
];

const ITALIAN_CITIES = Array.from(new Set(geotargetsData.cities));

type View = 'INSIGHTS' | 'SCOUTING' | 'ASSETS';

const App: React.FC = () => {
  const [currentView, setCurrentView] = useState<View>('SCOUTING');
  const [steps, setSteps] = useState<AnalysisStep[]>(initialSteps);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [finalReport, setFinalReport] = useState<Opportunity[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [selectedCities, setSelectedCities] = useState<string[]>(["Milano", "Roma"]);
  const [citySearch, setCitySearch] = useState("");
  const [assets, setAssets] = useState<any[]>([]);
  const [isInitializing, setIsInitializing] = useState(false);
  
  // Mission Persistence
  const [savedMissions, setSavedMissions] = useState<any[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  // Opportunity Modal
  const [selectedOpportunity, setSelectedOpportunity] = useState<Opportunity | null>(null);

  // Assets Filter & Sort
  const [assetFilter, setAssetFilter] = useState({ city: '', service: '', status: '' });
  const [assetSort, setAssetSort] = useState<{ field: string, order: 'asc' | 'desc' }>({ field: 'createdAt', order: 'desc' });

  React.useEffect(() => {
    // Fetch Projects
    fetch('/api/projects')
      .then(res => res.json())
      .then(data => setAssets(data))
      .catch(err => console.error("Error fetching projects:", err));

    // Fetch Saved Missions
    fetch('/api/missions')
      .then(res => res.json())
      .then(data => setSavedMissions(data))
      .catch(err => console.error("Error fetching missions:", err));
  }, []);

  const updateStep = useCallback((id: number, status: StepStatus, result?: string) => {
    setSteps(prevSteps =>
      prevSteps.map(step =>
        step.id === id ? { ...step, status, result } : step
      )
    );
  }, []);

  const handleStartAnalysis = async () => {
    if (selectedCities.length === 0) {
        setError("Seleziona almeno una città dall'elenco o inseriscila manualmente.");
        return;
    }

    setIsAnalyzing(true);
    setError(null);
    setFinalReport([]);
    setSteps(initialSteps);

    try {
      updateStep(1, StepStatus.RUNNING);
      const services = await geminiService.brainstormServices();
      updateStep(1, StepStatus.COMPLETED, `Identificati ${services.length} servizi.`);

      updateStep(2, StepStatus.RUNNING);
      const servicesWithCpc = await geminiService.estimateCpc(services);
      updateStep(2, StepStatus.COMPLETED, `Calcolato il CPC per ${servicesWithCpc.length} settori.`);

      updateStep(3, StepStatus.RUNNING);
      const servicesWithTrend = await geminiService.analyzeDemand(servicesWithCpc);
      updateStep(3, StepStatus.COMPLETED, `Convalidate tendenze di domanda.`);
      
      updateStep(4, StepStatus.RUNNING);
      const serviceCpcMap = new Map(servicesWithCpc.map(s => [s.service, s.cpc]));
      const opportunities = await geminiService.analyzeCompetition(servicesWithTrend, serviceCpcMap, selectedCities);
      updateStep(4, StepStatus.COMPLETED, `Analizzate ${opportunities.length} opportunità.`);

      updateStep(5, StepStatus.RUNNING);
      const sortedOpportunities = opportunities
        .sort((a, b) => b.potentialRentValue - a.potentialRentValue)
        .slice(0, 10);
      setFinalReport(sortedOpportunities);
      updateStep(5, StepStatus.COMPLETED, "Report finale generato.");

    } catch (e: any) {
      console.error(e);
      setError(e.message || "Analisi fallita.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleInitProject = async (opp: Opportunity) => {
    setIsInitializing(true);
    try {
      const response = await fetch('/api/project/init', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ service: opp.service, city: opp.city })
      });
      const data = await response.json();
      if (data.error) throw new Error(data.error);
      
      setAssets(prev => [{ 
        ...opp, 
        ...data, 
        id: data.id, 
        status: data.status || 'Attivo',
        health: 'Optimal'
      }, ...prev]);
      
      setCurrentView('ASSETS');
    } catch (e: any) {
      console.error(e);
      setError(e.message || "Inizializzazione fallita.");
    } finally {
      setIsInitializing(false);
    }
  };

  const handleSaveMission = async () => {
    if (finalReport.length === 0) return;
    setIsSaving(true);
    try {
      const missionData = {
        cities: selectedCities,
        steps: steps,
        report: finalReport,
        title: `Missione ${new Date().toLocaleDateString('it-IT')} - ${selectedCities.slice(0, 2).join(', ')}${selectedCities.length > 2 ? '...' : ''}`
      };
      const res = await fetch('/api/missions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(missionData)
      });
      const data = await res.json();
      if (data.success) {
        setSavedMissions(prev => [data.mission, ...prev]);
      }
    } catch (err) {
      console.error(err);
      setError("Errore nel salvataggio della missione.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleLoadMission = (mission: any) => {
    setSelectedCities(mission.cities);
    setSteps(mission.steps);
    setFinalReport(mission.report);
    setCurrentView('SCOUTING');
  };

  const filteredAssets = useMemo(() => {
    let result = assets.filter(a => {
      const matchCity = assetFilter.city === '' || a.city.toLowerCase().includes(assetFilter.city.toLowerCase());
      const matchService = assetFilter.service === '' || a.service.toLowerCase().includes(assetFilter.service.toLowerCase());
      const matchStatus = assetFilter.status === '' || a.status === assetFilter.status;
      return matchCity && matchService && matchStatus;
    });

    result.sort((a, b) => {
      let valA = a[assetSort.field];
      let valB = b[assetSort.field];

      if (assetSort.field === 'potentialRentValue') {
        valA = Number(valA);
        valB = Number(valB);
      }

      if (valA < valB) return assetSort.order === 'asc' ? -1 : 1;
      if (valA > valB) return assetSort.order === 'asc' ? 1 : -1;
      return 0;
    });

    return result;
  }, [assets, assetFilter, assetSort]);

  const toggleSort = (field: string) => {
    setAssetSort(prev => ({
      field,
      order: prev.field === field && prev.order === 'desc' ? 'asc' : 'desc'
    }));
  };

  const menuItems = [
    { id: 'SCOUTING', label: 'AI Scouting', icon: Search },
    { id: 'INSIGHTS', label: 'Analisi Mercato', icon: BarChart3 },
    { id: 'ASSETS', label: 'Asset Portfolio', icon: Database },
  ];

  const filteredCities = useMemo(() => {
    return ITALIAN_CITIES.filter(c => c.toLowerCase().includes(citySearch.toLowerCase()));
  }, [citySearch]);

  const toggleCity = (city: string) => {
    setSelectedCities(prev => 
      prev.includes(city) ? prev.filter(c => c !== city) : [...prev, city]
    );
  };

  const chartData = useMemo(() => {
    return finalReport.slice(0, 5).map(opp => ({
      name: `${opp.service} (${opp.city})`,
      valore: opp.potentialRentValue,
      leads: opp.estimatedMonthlyLeads
    }));
  }, [finalReport]);

  return (
    <div className="flex h-screen bg-slate-50 overflow-hidden font-sans text-slate-900">
      {/* Sidebar */}
      <aside className="w-64 bg-[#0F172A] flex flex-col shrink-0">
        <div className="p-8 pb-4">
          <div className="flex items-center space-x-3 mb-8">
            <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-500/30">
              <Zap className="text-white h-6 w-6" />
            </div>
            <div>
              <span className="text-xl font-display font-bold text-white block leading-tight">Nexus AI</span>
              <span className="text-xs text-indigo-400 font-mono font-bold tracking-widest uppercase">Intelligence</span>
            </div>
          </div>

          <nav className="space-y-1">
            {menuItems.map((item) => (
              <button
                key={item.id}
                onClick={() => setCurrentView(item.id as View)}
                className={cn(
                  "w-full flex items-center space-x-3 px-4 py-3 rounded-xl transition-all duration-200 group text-sm",
                  currentView === item.id 
                    ? "bg-slate-800 text-white shadow-sm ring-1 ring-white/10" 
                    : "text-slate-400 hover:text-white hover:bg-slate-800/50"
                )}
              >
                <item.icon className={cn("h-5 w-5", currentView === item.id ? "text-indigo-400" : "text-slate-500 group-hover:text-slate-300")} />
                <span className="font-semibold">{item.label}</span>
              </button>
            ))}
          </nav>
        </div>

        <div className="mt-auto p-6 space-y-4">
          <div className="p-4 bg-slate-800/40 rounded-2xl border border-white/5">
            <div className="flex items-center space-x-2 text-indigo-400 mb-2">
              <TrendingUp className="h-4 w-4" />
              <span className="text-[10px] font-bold uppercase tracking-widest">Utilizzo Risorse</span>
            </div>
            <div className="h-1.5 w-full bg-slate-700 rounded-full overflow-hidden">
              <div className="h-full bg-indigo-500 w-[65%]"></div>
            </div>
            <span className="text-[10px] text-slate-500 mt-2 block">Quota Gemini: 65% utilizzata</span>
          </div>
          
          <div className="flex items-center space-x-3 px-4 py-2 text-slate-400 hover:text-white transition-colors cursor-pointer text-sm">
            <Settings className="h-5 w-5" />
            <span className="font-medium">Impostazioni</span>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col overflow-hidden">
        <header className="h-20 bg-white border-b border-slate-200 flex items-center justify-between px-10 shrink-0">
          <div className="flex items-center space-x-4">
            <div className="p-2 bg-slate-100 rounded-lg">
              <LayoutDashboard className="h-5 w-5 text-slate-600" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-slate-800">
              {menuItems.find(i => i.id === currentView)?.label}
            </h1>
          </div>
          <div className="flex items-center space-x-6">
             <div className="flex flex-col items-end">
               <div className="flex items-center space-x-2 bg-emerald-50 text-emerald-700 px-3 py-1 rounded-full text-[10px] font-bold border border-emerald-100 uppercase tracking-wider">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                  <span>Nexus Core Online</span>
               </div>
             </div>
             <div className="h-10 w-10 rounded-xl bg-gradient-to-tr from-slate-200 to-slate-100 border border-slate-200 flex items-center justify-center text-slate-600 font-bold text-sm shadow-sm">
               IS
             </div>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-10">
          {currentView === 'SCOUTING' && (
            <div className="max-w-6xl mx-auto">
              <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
                {/* Geotargeting Section */}
                <div className="lg:col-span-1 space-y-6">
                  <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm overflow-hidden flex flex-col h-[600px]">
                    <div className="flex items-center justify-between mb-6">
                      <h3 className="font-bold text-slate-800 flex items-center">
                        <MapPin className="h-4 w-4 mr-2 text-indigo-500" />
                        Geotargets
                      </h3>
                      <span className="text-[10px] bg-indigo-50 text-indigo-600 px-2 py-0.5 rounded-full font-bold">
                        {selectedCities.length} Selezionate
                      </span>
                    </div>

                    <div className="relative mb-4">
                      <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                      <input 
                        type="text" 
                        placeholder="Cerca città..."
                        value={citySearch}
                        onChange={(e) => setCitySearch(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500/20 transition-all"
                      />
                    </div>

                      <div className="flex-1 overflow-y-auto pr-2 space-y-1 custom-scrollbar">
                        {filteredCities.map(city => (
                          <button
                            key={city}
                            onClick={() => toggleCity(city)}
                            className={cn(
                              "w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm transition-all text-left",
                              selectedCities.includes(city) 
                                ? "bg-indigo-50 text-indigo-700 font-bold border border-indigo-100" 
                                : "text-slate-600 hover:bg-slate-50"
                            )}
                          >
                            {city}
                            {selectedCities.includes(city) && <CheckCircle2 className="h-4 w-4" />}
                          </button>
                        ))}
                      </div>

                      {savedMissions.length > 0 && (
                        <div className="mt-6 pt-6 border-t border-slate-100">
                          <h4 className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-3">Missioni Recenti</h4>
                          <div className="space-y-2 max-h-40 overflow-y-auto pr-1 custom-scrollbar">
                            {savedMissions.map(m => (
                              <button
                                key={m.id}
                                onClick={() => handleLoadMission(m)}
                                className="w-full text-left p-3 rounded-xl bg-slate-50 hover:bg-indigo-50 border border-slate-100 group transition-all"
                              >
                                <div className="text-[11px] font-bold text-slate-700 group-hover:text-indigo-700 truncate">{m.title}</div>
                                <div className="text-[9px] text-slate-400 mt-0.5">{new Date(m.timestamp).toLocaleString('it-IT')}</div>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                    <div className="mt-6 pt-6 border-t border-slate-100">
                      <p className="text-[10px] text-slate-400 font-medium leading-relaxed bg-slate-50 p-3 rounded-xl">
                        I geotarget caricati includono 2.500+ località italiane. L'IA analizzerà le SERP locali per trovare inefficienze competitive.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Analysis Section */}
                <div className="lg:col-span-3 space-y-8">
                  <div className="bg-white p-10 rounded-[2.5rem] border border-slate-200 shadow-sm relative overflow-hidden">
                    <div className="absolute top-0 right-0 p-8 opacity-5">
                      <Zap className="h-48 w-48 text-indigo-600" />
                    </div>

                    <div className="relative z-10">
                      <h2 className="text-3xl font-display font-bold text-slate-900 mb-2">Nexus Scoping Mission</h2>
                      <p className="text-slate-500 mb-10 max-w-xl">
                        Avvia un'analisi multi-step per identificare nicchie "Rank & Rent" ad alto margine basate su dati CPC reali e saturazione della SERP.
                      </p>
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-10">
                        <div className="space-y-6">
                           <h4 className="text-xs font-bold uppercase tracking-widest text-slate-400 flex items-center">
                             <Target className="h-4 w-4 mr-2" />
                             Parametri Analisi
                           </h4>
                           <div className="grid grid-cols-2 gap-4">
                              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                                <span className="text-[10px] text-slate-400 font-bold uppercase block mb-1">Modello AI</span>
                                <span className="text-sm font-semibold">Gemini 3.1 Pro</span>
                              </div>
                              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                                <span className="text-[10px] text-slate-400 font-bold uppercase block mb-1">Profondità</span>
                                <span className="text-sm font-semibold">Deep Scrape</span>
                              </div>
                           </div>
                        </div>

                        <div className="flex flex-col justify-end">
                          <button
                            onClick={handleStartAnalysis}
                            disabled={isAnalyzing || selectedCities.length === 0}
                            className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-5 px-8 rounded-2xl shadow-xl shadow-indigo-600/30 transition-all flex items-center justify-center space-x-3 disabled:bg-slate-300 disabled:shadow-none"
                          >
                            {isAnalyzing ? (
                              <>
                                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                                <span className="tracking-wide">Analisi in Corso...</span>
                              </>
                            ) : (
                              <>
                                <Zap className="h-5 w-5 fill-current" />
                                <span className="tracking-wide text-lg uppercase">Avvia Intelligence</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Steps Visualization */}
                      <div className="grid grid-cols-5 gap-4">
                        {steps.map((step, idx) => (
                           <div key={step.id} className="relative group">
                              <div className={cn(
                                "p-4 rounded-2xl border transition-all text-center h-full flex flex-col items-center justify-center space-y-2",
                                step.status === StepStatus.COMPLETED ? "bg-indigo-50 border-indigo-100" : 
                                step.status === StepStatus.RUNNING ? "bg-white border-indigo-500 shadow-lg shadow-indigo-500/10 ring-2 ring-indigo-500/10" : 
                                "bg-slate-50 border-slate-100"
                              )}>
                                <div className={cn(
                                  "w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold",
                                  step.status === StepStatus.COMPLETED ? "bg-indigo-600 text-white" : 
                                  step.status === StepStatus.RUNNING ? "bg-indigo-600 text-white animate-pulse" : "bg-slate-200 text-slate-500"
                                )}>
                                  {step.status === StepStatus.COMPLETED ? <CheckCircle2 className="h-4 w-4" /> : idx + 1}
                                </div>
                                <span className={cn(
                                  "text-[10px] font-bold uppercase tracking-widest leading-tight block",
                                  step.status === StepStatus.RUNNING ? "text-indigo-600" : "text-slate-600"
                                )}>
                                  {step.title}
                                </span>
                              </div>
                           </div>
                        ))}
                      </div>
                    </div>
                  </div>

                      {finalReport.length > 0 && !isAnalyzing && (
                        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-8 duration-700">
                          <div className="flex items-center justify-between px-2">
                            <div>
                              <h2 className="text-2xl font-bold">Opportunità Identificate</h2>
                              <p className="text-sm text-slate-500 mt-1">Algoritmo di scouting basato su facilità di ranking e valore CPC.</p>
                            </div>
                            <div className="flex items-center space-x-3">
                              <button 
                                onClick={handleSaveMission}
                                disabled={isSaving}
                                className="flex items-center space-x-2 px-4 py-2 rounded-xl border border-slate-200 text-sm font-bold text-slate-600 hover:bg-slate-50 transition-colors disabled:opacity-50"
                              >
                                {isSaving ? <Clock className="h-4 w-4 animate-spin" /> : <Clock className="h-4 w-4" />}
                                <span>Salva Missione</span>
                              </button>
                              <button className="flex items-center space-x-2 px-4 py-2 rounded-xl bg-white border border-slate-200 text-sm font-bold text-indigo-600 hover:text-indigo-700 transition-colors shadow-sm">
                                <Filter className="h-4 w-4" />
                                <span>Filtra Risultati</span>
                              </button>
                            </div>
                          </div>
                          
                          <div className="grid grid-cols-1 gap-4">
                            {finalReport.map((opp, idx) => (
                              <div key={`${opp.service}-${opp.city}`} className="group bg-white p-8 rounded-[2rem] border border-slate-200 hover:border-indigo-400 hover:shadow-xl hover:shadow-indigo-500/5 transition-all flex items-center justify-between">
                                <div className="flex items-center space-x-8">
                                   <div className="w-16 h-16 bg-slate-50 rounded-2xl flex items-center justify-center text-2xl font-bold text-slate-300 group-hover:bg-indigo-50 group-hover:text-indigo-500 transition-colors">
                                     {idx + 1}
                                   </div>
                                   <div 
                                     className="cursor-pointer"
                                     onClick={() => setSelectedOpportunity(opp)}
                                   >
                                      <div className="flex items-center space-x-3 mb-1">
                                        <h3 className="text-xl font-bold text-slate-900 group-hover:text-indigo-700 transition-colors">{opp.service}</h3>
                                        <div className="px-2 py-0.5 bg-emerald-50 text-emerald-600 text-[10px] font-bold rounded-md uppercase tracking-wider">
                                          High Profit
                                        </div>
                                      </div>
                                      <div className="flex items-center text-slate-400 text-sm font-medium">
                                        <MapPin className="h-3.5 w-3.5 mr-1.5 text-slate-300" />
                                        <span className="uppercase tracking-widest text-[11px] font-bold">{opp.city}</span>
                                      </div>
                                      <p className="text-sm text-slate-500 mt-3 max-w-lg leading-relaxed line-clamp-1">{opp.motivation}</p>
                                   </div>
                                </div>

                                <div className="flex items-center space-x-12">
                                   <div className="text-right">
                                      <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Rendimento Mensile</div>
                                      <div className="text-2xl font-bold text-emerald-600">€{opp.potentialRentValue}</div>
                                   </div>
                                   <div className="text-right">
                                      <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Opportunità</div>
                                      <div className="text-sm font-bold text-slate-700">{opp.competitionScore}/10 points</div>
                                   </div>
                                   <button 
                                     onClick={() => handleInitProject(opp)}
                                     disabled={isInitializing}
                                     className="px-6 py-3 bg-slate-900 text-white text-xs font-bold rounded-xl uppercase tracking-widest hover:bg-indigo-600 transition-all transform group-hover:translate-x-1"
                                   >
                                     {isInitializing ? 'Setup...' : 'Inizializza Asset'}
                                   </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                </div>
              </div>
            </div>
          )}

          {currentView === 'ASSETS' && (
            <div className="max-w-7xl mx-auto pb-10">
              <div className="flex items-center justify-between mb-10 px-2">
                <div>
                  <h2 className="text-3xl font-bold text-slate-900">Portfolio Asset</h2>
                  <p className="text-slate-500 mt-1">Monitoraggio infrastruttura Rank & Rent in tempo reale.</p>
                </div>
                <div className="flex items-center space-x-4">
                  <div className="flex -space-x-2">
                    {[1,2,3].map(i => (
                      <div key={i} className="w-8 h-8 rounded-full border-2 border-white bg-slate-200" />
                    ))}
                  </div>
                  <button onClick={() => setCurrentView('SCOUTING')} className="bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-3 rounded-2xl font-bold flex items-center space-x-2 transition-all shadow-lg shadow-indigo-600/20">
                    <PlusCircle className="h-5 w-5" />
                    <span>Nuova Missione</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 mb-8">
                 <div className="relative">
                   <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                   <input 
                     type="text" 
                     placeholder="Filtra per città..."
                     className="w-full pl-12 pr-4 py-3 bg-white border border-slate-200 rounded-2xl text-sm focus:ring-2 focus:ring-indigo-500/20 outline-none transition-all"
                     value={assetFilter.city}
                     onChange={(e) => setAssetFilter(prev => ({ ...prev, city: e.target.value }))}
                   />
                 </div>
                 <div className="relative">
                   <Filter className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                   <input 
                     type="text" 
                     placeholder="Filtra per servizio..."
                     className="w-full pl-12 pr-4 py-3 bg-white border border-slate-200 rounded-2xl text-sm focus:ring-2 focus:ring-indigo-500/20 outline-none transition-all"
                     value={assetFilter.service}
                     onChange={(e) => setAssetFilter(prev => ({ ...prev, service: e.target.value }))}
                   />
                 </div>
                 <select 
                   className="w-full px-4 py-3 bg-white border border-slate-200 rounded-2xl text-sm focus:ring-2 focus:ring-indigo-500/20 outline-none transition-all"
                   value={assetFilter.status}
                   onChange={(e) => setAssetFilter(prev => ({ ...prev, status: e.target.value }))}
                 >
                   <option value="">Tutti gli Status</option>
                   <option value="Attivo">Attivo</option>
                   <option value="Provisioning">Provisioning</option>
                 </select>
                 <div className="bg-indigo-50 p-3 rounded-2xl border border-indigo-100 flex items-center justify-between">
                    <span className="text-xs font-bold text-indigo-700 px-2 uppercase tracking-widest">Totali</span>
                    <span className="text-lg font-bold text-indigo-700 transition-all">{filteredAssets.length}</span>
                 </div>
              </div>

              {assets.length === 0 ? (
                <div className="bg-white border-2 border-dashed border-slate-200 rounded-[3rem] p-32 text-center shadow-sm">
                  <div className="w-24 h-24 bg-indigo-50 rounded-full flex items-center justify-center mx-auto mb-8 text-indigo-200">
                    <Database className="h-10 w-10" />
                  </div>
                  <h3 className="text-2xl font-bold text-slate-900 mb-3">Nessun Asset nel Portfolio</h3>
                  <p className="text-slate-500 max-w-sm mx-auto mb-10 leading-relaxed text-lg">
                    Inizia la missione di scouting e inizializza un'opportunità per costruire i tuoi asset digitali.
                  </p>
                  <button onClick={() => setCurrentView('SCOUTING')} className="text-indigo-600 font-bold hover:text-indigo-700 flex items-center justify-center mx-auto space-x-2 group text-lg">
                    <span>Avvia Scouting ora</span>
                    <ChevronRight className="h-5 w-5 group-hover:translate-x-1 transition-transform" />
                  </button>
                </div>
              ) : (
                <div className="bg-white rounded-[2.5rem] border border-slate-200 shadow-sm overflow-hidden">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50/50 border-b border-slate-100">
                        <th 
                          className="px-8 py-5 text-[10px] font-bold text-slate-400 uppercase tracking-widest cursor-pointer hover:text-indigo-600 transition-colors"
                          onClick={() => toggleSort('service')}
                        >
                          <div className="flex items-center space-x-1">
                            <span>Asset / Servizio</span>
                            {assetSort.field === 'service' && (assetSort.order === 'asc' ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />)}
                          </div>
                        </th>
                        <th 
                          className="px-8 py-5 text-[10px] font-bold text-slate-400 uppercase tracking-widest cursor-pointer hover:text-indigo-600 transition-colors"
                          onClick={() => toggleSort('city')}
                        >
                          <div className="flex items-center space-x-1">
                            <span>Località</span>
                            {assetSort.field === 'city' && (assetSort.order === 'asc' ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />)}
                          </div>
                        </th>
                        <th className="px-8 py-5 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Infrastruttura</th>
                        <th 
                          className="px-8 py-5 text-[10px] font-bold text-slate-400 uppercase tracking-widest cursor-pointer hover:text-indigo-600 transition-colors"
                          onClick={() => toggleSort('potentialRentValue')}
                        >
                          <div className="flex items-center space-x-1">
                            <span>Rendimento</span>
                            {assetSort.field === 'potentialRentValue' && (assetSort.order === 'asc' ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />)}
                          </div>
                        </th>
                        <th className="px-8 py-5 text-[10px] font-bold text-slate-400 uppercase tracking-widest text-right">Azioni</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredAssets.map((asset) => (
                        <tr key={asset.id} className="hover:bg-slate-50 transition-colors group">
                          <td className="px-8 py-6">
                             <div className="flex items-center space-x-3">
                               <div className="w-10 h-10 bg-indigo-50 rounded-xl flex items-center justify-center text-indigo-500 group-hover:bg-indigo-600 group-hover:text-white transition-colors">
                                 <Zap className="h-5 w-5 fill-current" />
                               </div>
                               <div>
                                 <span className="font-bold text-slate-900 block capitalize">{asset.service}</span>
                                 <span className="text-[10px] font-mono text-slate-400 uppercase">{asset.domain}</span>
                               </div>
                             </div>
                          </td>
                          <td className="px-8 py-6">
                             <div className="flex items-center text-slate-600 text-sm font-medium">
                               <MapPin className="h-3.5 w-3.5 mr-2 text-slate-400" />
                               {asset.city}
                             </div>
                          </td>
                          <td className="px-8 py-6 text-sm">
                             <div className="flex flex-col space-y-1">
                               <span className="font-mono text-xs text-slate-500 flex items-center">
                                 <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 mr-2"></div>
                                 GSC: {asset.gscStatus}
                               </span>
                               <span className="font-mono text-xs text-slate-500">GA4: {asset.ga4Id}</span>
                             </div>
                          </td>
                          <td className="px-8 py-6">
                             <div className="text-lg font-bold text-emerald-600">€{asset.potentialRentValue} <span className="text-[10px] text-slate-400">/mese</span></div>
                             <div className={cn(
                               "inline-flex items-center px-2 py-0.5 mt-1 rounded-md text-[9px] font-bold border",
                               asset.status === 'Provisioning' ? "bg-amber-50 text-amber-600 border-amber-100" : "bg-indigo-50 text-indigo-600 border-indigo-100"
                             )}>
                               {asset.status}
                             </div>
                          </td>
                          <td className="px-8 py-6 text-right">
                             <button className="p-2 text-slate-400 hover:text-indigo-600 transition-colors">
                               <MoreHorizontal className="h-5 w-5" />
                             </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {currentView === 'INSIGHTS' && (
             <div className="max-w-7xl mx-auto space-y-10">
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                   <div className="lg:col-span-2 bg-white p-10 rounded-[2.5rem] border border-slate-200 shadow-sm">
                      <div className="flex items-center justify-between mb-10">
                        <h3 className="text-xl font-bold">Trend di Mercato</h3>
                        <div className="flex items-center space-x-2 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                          <div className="w-2 h-2 rounded-full bg-indigo-500"></div>
                          <span>Rendimento Potenziale</span>
                        </div>
                      </div>
                      <div className="h-80 w-full">
                        {chartData.length > 0 ? (
                          <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={chartData}>
                              <defs>
                                <linearGradient id="colorVal" x1="0" y1="0" x2="0" y2="1">
                                  <stop offset="5%" stopColor="#6366f1" stopOpacity={0.1}/>
                                  <stop offset="95%" stopColor="#6366f1" stopOpacity={0}/>
                                </linearGradient>
                              </defs>
                              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                              <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fontSize: 10, fill: '#94a3b8'}} hide />
                              <YAxis axisLine={false} tickLine={false} tick={{fontSize: 10, fill: '#94a3b8'}} />
                              <Tooltip 
                                contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)', fontSize: '12px' }}
                              />
                              <Area type="monotone" dataKey="valore" stroke="#6366f1" strokeWidth={3} fillOpacity={1} fill="url(#colorVal)" />
                            </AreaChart>
                          </ResponsiveContainer>
                        ) : (
                          <div className="h-full w-full flex items-center justify-center bg-slate-50 rounded-3xl border-2 border-dashed border-slate-200 text-slate-400 font-bold italic text-sm">
                             Esegui uno scouting per visualizzare i dati
                          </div>
                        )}
                      </div>
                   </div>

                   <div className="bg-indigo-600 p-10 rounded-[2.5rem] text-white shadow-2xl shadow-indigo-600/30 flex flex-col justify-between overflow-hidden relative">
                     <div className="absolute top-0 right-0 p-4 opacity-10">
                        <TrendingUp className="h-64 w-64" />
                     </div>
                     <div className="relative z-10">
                        <h3 className="text-2xl font-bold mb-4">Opportunità Arbitraggio</h3>
                        <p className="text-indigo-100 text-sm leading-relaxed mb-8 opacity-80 transition-opacity hover:opacity-100">
                          Identifichiamo discrepanze tra volume di ricerca ed efficienza della concorrenza nelle SERP locali. 
                        </p>
                        <div className="space-y-4">
                           <div className="bg-white/10 p-4 rounded-2xl backdrop-blur-sm border border-white/10">
                              <div className="flex items-center justify-between mb-2">
                                <span className="text-[10px] font-bold uppercase tracking-widest text-indigo-200">CPC Medio</span>
                                <ArrowUpRight className="h-4 w-4 text-emerald-400" />
                              </div>
                              <div className="text-2xl font-bold">+18.5%</div>
                           </div>
                           <div className="bg-white/10 p-4 rounded-2xl backdrop-blur-sm border border-white/10">
                              <div className="flex items-center justify-between mb-2">
                                <span className="text-[10px] font-bold uppercase tracking-widest text-indigo-200">Saturazione SERP</span>
                                <div className="text-[10px] font-bold text-indigo-100">LOW</div>
                              </div>
                              <div className="text-2xl font-bold">24/100</div>
                           </div>
                        </div>
                     </div>
                     <button className="mt-8 bg-white text-indigo-600 font-bold py-4 rounded-2xl relative z-10 w-full hover:bg-slate-50 transition-colors uppercase tracking-widest text-xs">
                        Scarica Report Deep Dive
                     </button>
                   </div>
                </div>

                <div className="bg-white p-10 rounded-[2.5rem] border border-slate-200 shadow-sm">
                   <div className="flex items-center justify-between mb-10">
                      <div>
                         <h3 className="text-xl font-bold">Distribuzione Lead Prevista</h3>
                         <p className="text-sm text-slate-400 mt-1">Confronto tra i canali di acquisizione organica e le directory.</p>
                      </div>
                   </div>
                   <div className="h-80 w-full">
                     {chartData.length > 0 ? (
                       <ResponsiveContainer width="100%" height="100%">
                         <BarChart data={chartData}>
                           <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                           <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fontSize: 10, fill: '#94a3b8'}} hide />
                           <YAxis axisLine={false} tickLine={false} tick={{fontSize: 10, fill: '#94a3b8'}} />
                           <Tooltip cursor={{fill: '#f8fafc'}} contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)', fontSize: '12px' }} />
                           <Bar dataKey="leads" fill="#6366f1" radius={[8, 8, 0, 0]} barSize={40} />
                         </BarChart>
                       </ResponsiveContainer>
                     ) : (
                       <div className="h-full w-full flex items-center justify-center bg-slate-50 rounded-3xl border-2 border-dashed border-slate-200 text-slate-400 font-bold italic text-sm">
                          Dati non disponibili
                       </div>
                     )}
                   </div>
                </div>
             </div>
          )}
        </div>
      </main>

      {/* Opportunity Details Modal */}
      {selectedOpportunity && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-300">
           <div className="bg-white w-full max-w-2xl rounded-[2.5rem] shadow-2xl overflow-hidden relative animate-in zoom-in-95 duration-300">
              <button 
                onClick={() => setSelectedOpportunity(null)}
                className="absolute top-8 right-8 p-2 bg-slate-100 rounded-full text-slate-400 hover:text-slate-900 transition-colors"
              >
                <X className="h-5 w-5" />
              </button>

              <div className="p-12">
                 <div className="flex items-center space-x-4 mb-8">
                    <div className="w-14 h-14 bg-indigo-600 rounded-2xl flex items-center justify-center shadow-lg shadow-indigo-600/20">
                      <Target className="text-white h-7 w-7" />
                    </div>
                    <div>
                      <h2 className="text-2xl font-bold text-slate-900">{selectedOpportunity.service}</h2>
                      <div className="flex items-center text-slate-500 font-medium mt-1">
                        <MapPin className="h-4 w-4 mr-2" />
                        <span className="uppercase tracking-widest text-xs font-bold">{selectedOpportunity.city}</span>
                      </div>
                    </div>
                 </div>

                 <div className="grid grid-cols-3 gap-6 mb-10">
                    <div className="bg-slate-50 p-6 rounded-3xl border border-slate-100">
                       <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">Rendimento</span>
                       <div className="text-2xl font-bold text-emerald-600">€{selectedOpportunity.potentialRentValue}</div>
                    </div>
                    <div className="bg-slate-50 p-6 rounded-3xl border border-slate-100">
                       <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">CPC Medio</span>
                       <div className="text-2xl font-bold text-slate-900">€{selectedOpportunity.cpc}</div>
                    </div>
                    <div className="bg-slate-50 p-6 rounded-3xl border border-slate-100">
                       <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">Leads Stime</span>
                       <div className="text-2xl font-bold text-slate-900">{selectedOpportunity.estimatedMonthlyLeads} <span className="text-xs text-slate-400">/m</span></div>
                    </div>
                 </div>

                 <div className="space-y-6">
                    <div>
                       <h4 className="text-sm font-bold text-slate-900 mb-2 uppercase tracking-wide">Analisi Strategica Nexus</h4>
                       <p className="text-slate-600 leading-relaxed bg-slate-50 p-6 rounded-2xl border border-slate-100">
                          {selectedOpportunity.motivation}
                       </p>
                    </div>

                    <div className="flex items-center gap-4">
                       <button 
                         onClick={() => {
                           handleInitProject(selectedOpportunity);
                           setSelectedOpportunity(null);
                         }}
                         disabled={isInitializing}
                         className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-5 rounded-2xl shadow-xl shadow-indigo-600/20 transition-all flex items-center justify-center space-x-3 uppercase tracking-widest text-sm"
                       >
                         {isInitializing ? 'Setup in corso...' : 'Inizializza Asset ora'}
                       </button>
                       <button 
                         onClick={() => setSelectedOpportunity(null)}
                         className="px-10 bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold py-5 rounded-2xl transition-all uppercase tracking-widest text-sm"
                       >
                         Chiudi
                       </button>
                    </div>
                 </div>
              </div>
           </div>
        </div>
      )}

      {error && (
        <div className="fixed bottom-10 right-10 z-50 bg-white border-l-4 border-red-500 p-8 rounded-3xl shadow-2xl flex items-start space-x-5 max-w-md animate-in slide-in-from-right-10 overflow-hidden">
           <div className="absolute top-0 right-0 w-32 h-32 bg-red-50 rounded-full -mr-16 -mt-16 opacity-50 -z-10"></div>
           <AlertCircle className="h-8 w-8 text-red-500 shrink-0 mt-0.5" />
           <div className="relative z-10">
              <h3 className="font-bold text-slate-900 text-lg leading-tight uppercase tracking-tight">Anomalia Analitica</h3>
              <p className="text-sm text-slate-500 mt-2 leading-relaxed">{error}</p>
              <button 
                onClick={() => setError(null)}
                className="mt-6 text-xs font-bold text-indigo-600 hover:text-indigo-800 uppercase tracking-widest border-b-2 border-indigo-100 pb-1"
              >
                Reset Stato Sistema
              </button>
           </div>
        </div>
      )}
    </div>
  );
};

export default App;