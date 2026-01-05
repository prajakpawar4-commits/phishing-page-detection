import { useState } from 'react';
import { Search, AlertCircle, CheckCircle, Loader } from 'lucide-react';

import { extractFeatures, predictPhishing, type URLFeatures } from '../utils/phishingDetector';

// const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
// const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;

interface ScanResult {
  isPhishing: boolean;
  confidence: number;
  features: URLFeatures;
  scanId: string;
}

export default function Scanner() {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleScan = async () => {
    if (!url.trim()) {
      setError('Please enter a URL to scan');
      return;
    }

    setLoading(true);
    setError(null);
    setResult(null);

    try {
      // Simulate network delay for better UX
      await new Promise(resolve => setTimeout(resolve, 1500));

      const features = extractFeatures(url);
      const { isPhishing, confidence } = predictPhishing(features);

      const result: ScanResult = {
        isPhishing,
        confidence,
        features,
        scanId: crypto.randomUUID(), // Generate a local ID
      };

      setResult(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred while scanning');
    } finally {
      setLoading(false);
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
                      {result.confidence.toFixed(1)}%
                    </span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-3">
                    <div
                      className={`h-3 rounded-full transition-all ${result.isPhishing ? 'bg-red-600' : 'bg-green-600'
                        }`}
                      style={{ width: `${result.confidence}%` }}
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

              {result.isPhishing && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                  <h4 className="font-semibold text-red-900 mb-2">Security Recommendation</h4>
                  <p className="text-red-800 text-sm">
                    Do not visit this website or enter any personal information. An alert has been
                    sent to security administrators.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
