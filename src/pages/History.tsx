import { useState, useEffect } from 'react';
import { Clock, AlertCircle, CheckCircle, Loader } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { URLScan } from '../types';

export default function History() {
  const [scans, setScans] = useState<URLScan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'phishing' | 'safe'>('all');

  useEffect(() => {
    fetchScans();
  }, []);

  const fetchScans = async () => {
    try {
      setLoading(true);
      const { data, error: fetchError } = await supabase
        .from('url_scans')
        .select('*')
        .order('scanned_at', { ascending: false })
        .limit(100);

      if (fetchError) throw fetchError;
      setScans(data || []);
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
                        <p className="text-sm text-gray-900 max-w-md truncate">{scan.url}</p>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <div className="w-24 bg-gray-200 rounded-full h-2">
                            <div
                              className={`h-2 rounded-full ${
                                scan.is_phishing ? 'bg-red-600' : 'bg-green-600'
                              }`}
                              style={{ width: `${scan.confidence_score}%` }}
                            ></div>
                          </div>
                          <span className="text-sm font-medium text-gray-900">
                            {scan.confidence_score.toFixed(1)}%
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
