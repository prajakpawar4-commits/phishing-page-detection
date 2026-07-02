import { useState, useEffect } from 'react';
import { Clock, AlertCircle, CheckCircle, Loader } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { URLScan } from '../types';

export default function History() {
  const [scans, setScans] = useState<URLScan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedbackMap, setFeedbackMap] = useState<Record<string, any[]>>({});
  const [filter, setFilter] = useState<'all' | 'phishing' | 'safe'>('all');

  useEffect(() => {
    fetchScans();
  }, []);

  const fetchScans = async () => {
    try {
      setLoading(true);
      let scansFromDb: any[] = [];
      try {
        const { data, error: fetchError } = await supabase
          .from('url_scans')
          .select('*')
          .order('scanned_at', { ascending: false })
          .limit(100);
        if (fetchError) throw fetchError;
        scansFromDb = data || [];
      } catch (dbErr) {
        // log but continue to try local storage
        // eslint-disable-next-line no-console
        console.warn('Supabase fetch failed', dbErr);
        scansFromDb = [];
      }

      // try to fetch feedbacks and build a map by scan_id
      const fbMap: Record<string, any[]> = {};
      try {
        const { data: fbData, error: fbErr } = await supabase
          .from('scan_feedback')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(100);
        if (!fbErr && fbData) {
          for (const fb of fbData) {
            const key = fb.scan_id || fb.url || 'unknown';
            if (!fbMap[key]) fbMap[key] = [];
            fbMap[key].push(fb);
          }
        }
      } catch (e) {
        console.warn('Failed to fetch feedbacks', e);
      }

      // load local scans fallback
      let localScans: any[] = [];
      try {
        const raw = localStorage.getItem('local_scans');
        if (raw) {
          localScans = JSON.parse(raw) as any[];
        }
      } catch (e) {
        console.warn('Failed to read local scans', e);
      }

      // Merge local scans (most recent first) with DB scans, avoiding id collisions
      const merged = [...localScans, ...scansFromDb];

      // include local feedbacks into the feedback map
      try {
        const rawFb = localStorage.getItem('local_feedback');
        if (rawFb) {
          const localFb = JSON.parse(rawFb) as any[];
          for (const fb of localFb) {
            const key = fb.scan_db_id || fb.url || 'unknown';
            if (!fbMap[key]) fbMap[key] = [];
            fbMap[key].push(fb);
          }
        }
      } catch (e) {
        console.warn('Failed to read local feedback', e);
      }

      setFeedbackMap(fbMap);
      setScans(merged as URLScan[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch scan history');
    } finally {
      setLoading(false);
    }
  };

  const filteredScans = scans.filter((scan) => {
    if (filter === 'phishing') return scan.is_phishing;
    if (filter === 'safe') return !scan.is_phishing;
    return true;
  });

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-8">
          <h1 className="text-4xl font-bold text-gray-900 mb-2">Scan History</h1>
          <p className="text-gray-600">View all previously scanned URLs and their results</p>
        </div>

        <div className="bg-white rounded-xl shadow-md p-6 border border-gray-200 mb-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="w-5 h-5 text-gray-500" />
              <span className="text-sm font-medium text-gray-700">Filter Results:</span>
            </div>
            <div className="flex gap-2">
              {[
                { value: 'all', label: 'All Scans' },
                { value: 'phishing', label: 'Phishing Only' },
                { value: 'safe', label: 'Safe Only' },
              ].map((option) => (
                <button
                  key={option.value}
                  onClick={() => setFilter(option.value as typeof filter)}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                    filter === option.value
                      ? 'bg-red-600 text-white'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {loading ? (
          <div className="bg-white rounded-xl shadow-md p-12 border border-gray-200 flex items-center justify-center">
            <div className="text-center">
              <Loader className="w-12 h-12 text-red-600 animate-spin mx-auto mb-4" />
              <p className="text-gray-600">Loading scan history...</p>
            </div>
          </div>
        ) : error ? (
          <div className="bg-white rounded-xl shadow-md p-12 border border-gray-200">
            <div className="text-center">
              <AlertCircle className="w-12 h-12 text-red-600 mx-auto mb-4" />
              <p className="text-gray-900 font-semibold mb-2">Error Loading History</p>
              <p className="text-gray-600">{error}</p>
            </div>
          </div>
        ) : filteredScans.length === 0 ? (
          <div className="bg-white rounded-xl shadow-md p-12 border border-gray-200">
            <div className="text-center">
              <Clock className="w-12 h-12 text-gray-400 mx-auto mb-4" />
              <p className="text-gray-900 font-semibold mb-2">No Scans Found</p>
              <p className="text-gray-600">
                {filter === 'all'
                  ? 'Start scanning URLs to see your history here'
                  : `No ${filter} URLs in history`}
              </p>
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-xl shadow-md border border-gray-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                      Status
                    </th>
                    <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                      URL
                    </th>
                    <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                      Confidence
                    </th>
                    <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                      Scanned At
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {filteredScans.map((scan) => (
                    <tr key={scan.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          {scan.is_phishing ? (
                            <>
                              <div className="bg-red-100 p-2 rounded-lg">
                                <AlertCircle className="w-5 h-5 text-red-600" />
                              </div>
                              <span className="text-sm font-medium text-red-700">Phishing</span>
                            </>
                          ) : (
                            <>
                              <div className="bg-green-100 p-2 rounded-lg">
                                <CheckCircle className="w-5 h-5 text-green-600" />
                              </div>
                              <span className="text-sm font-medium text-green-700">Safe</span>
                            </>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div>
                          <p className="text-sm text-gray-900 max-w-md truncate">{scan.url}</p>
                          {(() => {
                            const fbs = feedbackMap[scan.id] || feedbackMap[scan.url] || [];
                            if (!fbs || fbs.length === 0) return null;
                            return (
                              <div className="mt-1 flex items-center gap-2 text-xs text-gray-600">
                                <span className="px-2 py-1 bg-yellow-50 border border-yellow-100 rounded">{fbs.length} feedback</span>
                                <span className="text-gray-500">{fbs[0].reported_label}</span>
                              </div>
                            );
                          })()}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <div className="w-24 bg-gray-200 rounded-full h-2">
                            <div
                              className={`h-2 rounded-full ${
                                scan.is_phishing ? 'bg-red-600' : 'bg-green-600'
                              }`}
                              style={{
                                width: `${Math.max(0, Math.min(100, Number(scan.confidence_score) || 0))}%`,
                              }}
                            ></div>
                          </div>
                          <span className="text-sm font-medium text-gray-900">
                            {Number.isFinite(Number(scan.confidence_score))
                              ? `${Number(scan.confidence_score).toFixed(1)}%`
                              : 'N/A'}
                          </span>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                        {formatDate(scan.scanned_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="mt-6 text-center text-sm text-gray-600">
          Showing {filteredScans.length} of {scans.length} total scans
        </div>
      </div>
    </div>
  );
}
