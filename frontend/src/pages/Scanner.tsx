import { useState } from 'react';
import { Search, AlertCircle, CheckCircle, Loader } from 'lucide-react';

import { extractFeatures, predictPhishing, type URLFeatures } from '../utils/phishingDetector';
import { supabase } from '../lib/supabase';

// const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
// const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;

interface ScanResult {
  isPhishing: boolean;
  confidence: number;
  features: URLFeatures;
  scanId: string;
  dbId?: string | null;
}

export default function Scanner() {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mlServiceError, setMlServiceError] = useState<string | null>(null);
  const [backendDebug, setBackendDebug] = useState<any | null>(null);
  const [explainContribs, setExplainContribs] = useState<any[] | null>(null);
  const [explaining, setExplaining] = useState(false);

  const ML_API_URL = (import.meta.env.VITE_ML_API_URL as string) || 'http://localhost:8000';
  const enableMlDebug = Boolean(import.meta.env.VITE_DEBUG && String(import.meta.env.VITE_DEBUG) !== 'false' && String(import.meta.env.VITE_DEBUG) !== '0');

  const handleScan = async () => {
    if (!url.trim()) {
      setError('Please enter a URL to scan');
      return;
    }

    setLoading(true);
    setError(null);
    setResult(null);

    try {
      // Try ML service first
      setMlServiceError(null);
      const debugSuffix = enableMlDebug ? '?debug=1' : '';
      const resp = await fetch(`${ML_API_URL.replace(/\/+$/,'')}/predict${debugSuffix}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      });

      if (!resp.ok) {
        setMlServiceError('ML service unavailable — using local heuristic fallback');
        throw new Error('ML service unavailable');
      }

      const body = await resp.json();
      // backend returns { prediction: 0|1, probability: 0..1 }
      // prefer backend-extracted features when debug is enabled
      let features = extractFeatures(url);
      if (body && body.extracted_features) {
        // assume backend provides same shape as `URLFeatures`
        // cast to the expected type
        features = body.extracted_features as unknown as URLFeatures;
        setBackendDebug(body);
      }

      const rawProb = Number(body.probability);
      const prob = Number.isFinite(rawProb) ? Math.max(0, Math.min(1, rawProb)) : 0;
      const isPhishing = Boolean(body.prediction);
      // Display confidence in the reported label: if `isPhishing` show phishing prob,
      // otherwise show probability of being safe (1 - prob).
      const displayedConfidence = isPhishing ? prob * 100 : (1 - prob) * 100;
      const result: ScanResult = {
        isPhishing,
        confidence: Number.isFinite(displayedConfidence) ? Math.max(0, Math.min(100, displayedConfidence)) : 0,
        features,
        scanId: crypto.randomUUID(),
        dbId: null,
      };

      setResult(result);

      // attempt to persist to Supabase and capture the DB id for linking feedback
      try {
        const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
        const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
        if (supabaseUrl && supabaseKey && supabase) {
          const insertResp = await supabase.from('url_scans').insert([
            {
              url,
              is_phishing: result.isPhishing,
              confidence_score: result.confidence,
              features: result.features,
            },
          ]).select('id').single();

          if (insertResp && insertResp.data && insertResp.data.id) {
            setResult((prev) => (prev ? { ...prev, dbId: insertResp.data.id } : prev));
          }
        }
      } catch (e) {
        // ignore persistence errors but log them
        // eslint-disable-next-line no-console
        console.warn('Failed to persist scan to Supabase', e);
      }
      // if backend returned debug payload, attach it to console for quick inspection in dev
      if (enableMlDebug && body) {
        // eslint-disable-next-line no-console
        console.debug('ML debug payload:', body);
      }
      // request explanation (top feature contributions)
      (async () => {
        try {
          setExplaining(true);
          const respExplain = await fetch(`${ML_API_URL.replace(/\/+$/,'')}/explain`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url }),
          });
          if (respExplain.ok) {
            const ex = await respExplain.json();
            setExplainContribs(Array.isArray(ex.contributions) ? ex.contributions.slice(0, 10) : null);
          }
        } catch (e) {
          // ignore explain failures
          // eslint-disable-next-line no-console
          console.debug('Explain request failed', e);
        } finally {
          setExplaining(false);
        }
      })();
      // try to save scan to Supabase if configured
      // (moved persistence above so we can capture DB id)
      // also save to localStorage as a fallback so History can show recent scans
      try {
        const local = JSON.parse(localStorage.getItem('local_scans') || '[]');
        const localRow = {
          id: `local-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
          url,
          is_phishing: result.isPhishing,
          confidence_score: result.confidence,
          scanned_at: new Date().toISOString(),
          features: result.features,
        };
        local.unshift(localRow);
        // keep last 200
        local.splice(200);
        localStorage.setItem('local_scans', JSON.stringify(local));
      } catch (e) {
        console.warn('Failed to save local scan', e);
      }
    } catch (err) {
      // fallback to client-side heuristic
      try {
        const features = extractFeatures(url);
        const { isPhishing, confidence } = predictPhishing(features);

        const result: ScanResult = {
          isPhishing,
          confidence,
          features,
          scanId: crypto.randomUUID(),
        };
        setResult(result);
      } catch (e) {
        setError(err instanceof Error ? err.message : 'An error occurred while scanning');
      }
    } finally {
      setLoading(false);
    }
  };

  const sendFeedback = async (reportedLabel: string, comment?: string) => {
    if (!result) return;
    try {
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
      const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
      if (supabaseUrl && supabaseKey && supabase) {
        await supabase.from('scan_feedback').insert([
          {
            scan_id: result.dbId || null,
            url,
            reported_label: reportedLabel,
            comment: comment || null,
            user_agent: navigator.userAgent,
          },
        ]);
      } else {
        // fallback: save feedback locally
        const fb = JSON.parse(localStorage.getItem('local_feedback') || '[]');
        fb.unshift({ id: `fb-${Date.now()}`, url, scan_db_id: result.dbId || null, reported_label: reportedLabel, comment, created_at: new Date().toISOString() });
        localStorage.setItem('local_feedback', JSON.stringify(fb));
      }
    } catch (e) {
      console.warn('Failed to send feedback', e);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !loading) {
      handleScan();
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 py-12">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold text-gray-900 mb-2">URL Scanner</h1>
          <p className="text-gray-600">Enter any URL to check if it's safe or potentially a phishing threat</p>
        </div>

        <div className="bg-white rounded-xl shadow-md p-8 border border-gray-200 mb-8">
          <div className="space-y-4">
            <div>
              <label htmlFor="url-input" className="block text-sm font-medium text-gray-700 mb-2">
                Website URL
              </label>
              <div className="flex gap-3">
                <input
                  id="url-input"
                  type="text"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  onKeyPress={handleKeyPress}
                  placeholder="https://example.com"
                  className="flex-1 px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-transparent"
                  disabled={loading}
                />
                <button
                  onClick={handleScan}
                  disabled={loading}
                  className="bg-red-600 text-white px-6 py-3 rounded-lg font-semibold hover:bg-red-700 transition-colors disabled:bg-gray-400 disabled:cursor-not-allowed flex items-center gap-2"
                >
                  {loading ? (
                    <>
                      <Loader className="w-5 h-5 animate-spin" />
                      Scanning...
                    </>
                  ) : (
                    <>
                      <Search className="w-5 h-5" />
                      Scan URL
                    </>
                  )}
                </button>
              </div>
            </div>

            {error && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                <p className="text-red-800 text-sm">{error}</p>
              </div>
            )}
            {mlServiceError && (
              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 flex items-start gap-3">
                <svg className="w-5 h-5 text-yellow-700 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M12 2a10 10 0 100 20 10 10 0 000-20z"></path></svg>
                <p className="text-yellow-800 text-sm">{mlServiceError}</p>
              </div>
            )}
          </div>
        </div>

        {result && (
          <div className="bg-white rounded-xl shadow-md border border-gray-200 overflow-hidden">
            <div
              className={`p-6 ${result.isPhishing
                ? 'bg-red-50 border-b border-red-200'
                : 'bg-green-50 border-b border-green-200'
                }`}
            >
              <div className="flex items-center gap-4">
                {result.isPhishing ? (
                  <div className="bg-red-600 p-3 rounded-full">
                    <AlertCircle className="w-8 h-8 text-white" />
                  </div>
                ) : (
                  <div className="bg-green-600 p-3 rounded-full">
                    <CheckCircle className="w-8 h-8 text-white" />
                  </div>
                )}
                <div>
                  <h2 className="text-2xl font-bold text-gray-900">
                    {result.isPhishing ? 'Phishing Detected!' : 'URL is Safe'}
                  </h2>
                  <p className={`text-sm ${result.isPhishing ? 'text-red-700' : 'text-green-700'}`}>
                    {result.isPhishing
                      ? 'This URL shows characteristics of a phishing website'
                      : 'No phishing indicators detected in this URL'}
                  </p>
                </div>
              </div>
            </div>

            {/* Confidence Board: shows a concise risk summary and recommendation */}
            <div className="p-6">
              {(() => {
                const c = Number(result.confidence || 0);
                const isPhish = Boolean(result.isPhishing);
                let title = '';
                let message = '';
                let colorClass = 'bg-gray-50 border-gray-200';

                if (isPhish) {
                  if (c >= 75) {
                    title = 'High Risk';
                    message = 'This site is very likely a phishing page. Do NOT visit or enter credentials.';
                    colorClass = 'bg-red-50 border-red-200';
                  } else if (c >= 40) {
                    title = 'Suspicious';
                    message = 'This site shows phishing indicators. Proceed with caution.';
                    colorClass = 'bg-yellow-50 border-yellow-200';
                  } else {
                    title = 'Low Suspicion';
                    message = 'Model flagged this URL but with low confidence.';
                    colorClass = 'bg-orange-50 border-orange-200';
                  }
                } else {
                  if (c >= 75) {
                    title = 'Very Likely Safe';
                    message = 'No phishing indicators detected. The model is confident this site is safe.';
                    colorClass = 'bg-green-50 border-green-200';
                  } else if (c >= 40) {
                    title = 'Possibly Safe';
                    message = 'No strong phishing indicators found, but confidence is moderate.';
                    colorClass = 'bg-yellow-50 border-yellow-200';
                  } else {
                    title = 'Uncertain';
                    message = 'Model is not confident. Consider manual checks before interacting.';
                    colorClass = 'bg-gray-50 border-gray-200';
                  }
                }

                return (
                  <div className={`rounded-lg border p-4 mb-4 ${colorClass}`}>
                    <div className="flex items-start gap-4">
                      <div className="flex-1">
                        <div className="flex items-center justify-between">
                          <h3 className="text-lg font-semibold text-gray-900">{title}</h3>
                          <div className="text-sm font-bold text-gray-900">{Number.isFinite(c) ? `${c.toFixed(1)}%` : 'N/A'}</div>
                        </div>
                        <p className="mt-2 text-sm text-gray-700">{message}</p>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>

            <div className="p-6 space-y-6">
              <div>
                <h3 className="text-lg font-semibold text-gray-900 mb-2">Scanned URL</h3>
                <p className="text-gray-700 bg-gray-50 p-3 rounded-lg break-all text-sm">{url}</p>
              </div>

              <div>
                <h3 className="text-lg font-semibold text-gray-900 mb-3">Confidence Score</h3>
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-gray-600">Detection Confidence</span>
                    <span className="text-lg font-bold text-gray-900">
                      {Number.isFinite(result.confidence) ? `${result.confidence.toFixed(1)}%` : 'N/A'}
                    </span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-3">
                    <div
                      className={`h-3 rounded-full transition-all ${result.isPhishing ? 'bg-red-600' : 'bg-green-600'}`}
                      style={{ width: `${Math.max(0, Math.min(100, Number(result.confidence) || 0))}%` }}
                    ></div>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-lg font-semibold text-gray-900 mb-3">Analysis Details</h3>
                <div className="bg-gray-50 rounded-lg p-4 space-y-2">
                  {Object.entries(result.features).map(([key, value]) => (
                    <div key={key} className="flex justify-between text-sm">
                      <span className="text-gray-600 capitalize">
                        {key.replace(/_/g, ' ')}
                      </span>
                      <span className="font-medium text-gray-900">{String(value)}</span>
                    </div>
                  ))}
                </div>
              </div>

                {/* Explainability: top contributing features */}
                <div>
                  <h3 className="text-lg font-semibold text-gray-900 mb-3">Top Feature Contributions</h3>
                  <div className="bg-gray-50 rounded-lg p-4">
                    {explaining ? (
                      <div className="flex items-center gap-2 text-sm text-gray-600">
                        <Loader className="w-4 h-4 animate-spin" /> Fetching explanations...
                      </div>
                    ) : explainContribs && explainContribs.length ? (
                      <div className="space-y-3">
                        {explainContribs.map((c: any) => {
                          const impact = Math.abs(Number(c.impact) || 0);
                          const width = Math.min(100, Math.round(impact));
                          return (
                            <div key={c.feature} className="space-y-1">
                              <div className="flex justify-between text-sm">
                                <span className="text-gray-700 capitalize">{c.feature.replace(/_/g, ' ')}</span>
                                <span className="text-xs text-gray-600">impact {Number(c.impact).toFixed(2)}</span>
                              </div>
                              <div className="w-full bg-gray-200 rounded-full h-3">
                                <div className={`h-3 rounded-full ${result.isPhishing ? 'bg-red-600' : 'bg-green-600'}`} style={{ width: `${width}%` }} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-sm text-gray-600">No explanation available.</p>
                    )}
                  </div>
                </div>

              {backendDebug && enableMlDebug && (
                <div className="pt-4">
                  <h3 className="text-sm font-semibold text-gray-900 mb-2">ML Debug (dev only)</h3>
                  <div className="bg-gray-900 text-gray-100 rounded-lg p-3 text-xs">
                    <pre className="whitespace-pre-wrap">{JSON.stringify(backendDebug, null, 2)}</pre>
                  </div>
                </div>
              )}

              {result.isPhishing && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                  <h4 className="font-semibold text-red-900 mb-2">Security Recommendation</h4>
                  <p className="text-red-800 text-sm">
                    Do not visit this website or enter any personal information. An alert has been
                    sent to security administrators.
                  </p>
                  <div className="mt-3 flex gap-2">
                    <button
                      onClick={() => sendFeedback('false_positive')}
                      className="px-3 py-2 bg-white border rounded text-sm text-gray-700 hover:bg-gray-50"
                    >
                      This is NOT a phishing site (False Positive)
                    </button>
                    <button
                      onClick={() => sendFeedback('correct')}
                      className="px-3 py-2 bg-red-600 text-white rounded text-sm hover:bg-red-700"
                    >
                      Confirm (Keep Alert)
                    </button>
                  </div>
                </div>
              )}
              {!result.isPhishing && (
                <div className="mt-4 flex gap-2">
                  <button
                    onClick={() => sendFeedback('false_negative')}
                    className="px-3 py-2 bg-yellow-50 border rounded text-sm text-gray-700 hover:bg-yellow-100"
                  >
                    Mark as Phishing (False Negative)
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
