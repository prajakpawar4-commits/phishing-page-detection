import { useState, useEffect } from 'react';
import {
  Clock,
  AlertCircle,
  CheckCircle,
  Loader,
  RefreshCw,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { URLScan } from '../types';

export default function History() {
  const [scans, setScans] = useState<URLScan[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedbackMap, setFeedbackMap] = useState<Record<string, any[]>>({});
  const [filter, setFilter] = useState<'all' | 'phishing' | 'safe'>('all');

  useEffect(() => {
    fetchScans();
  }, []);

  // =========================================
  // FETCH SCAN HISTORY
  // =========================================

  const fetchScans = async () => {
    try {
      setLoading(true);
      setError(null);

      // ---------------------------------------
      // Get scans from the SAME table used by
      // FastAPI: scan_history
      // ---------------------------------------

      const { data, error: fetchError } = await supabase
        .from('scan_history')
        .select('*')
        .order('id', { ascending: false })
        .limit(100);

      if (fetchError) {
        console.error('Supabase history error:', fetchError);
        throw fetchError;
      }

      console.log('Scan history from Supabase:', data);

      // ---------------------------------------
      // Convert backend format to frontend format
      // ---------------------------------------

      const formattedScans: URLScan[] = (data || []).map((scan: any) => {
        const prediction = Number(scan.prediction) || 0;

        const probability = Number(scan.probability) || 0;

        // Backend probability is probability of phishing.
        const confidence =
          prediction === 1
            ? probability * 100
            : (1 - probability) * 100;

        return {
          ...scan,

          id: String(scan.id),

          url: scan.url || '',

          is_phishing: prediction === 1,

          confidence_score: confidence,

          // Backend currently may return NULL scanned_at.
          scanned_at:
            scan.scanned_at ||
            scan.created_at ||
            new Date().toISOString(),
        };
      });

      // ---------------------------------------
      // Feedback
      // ---------------------------------------

      const fbMap: Record<string, any[]> = {};

      try {
        const { data: fbData, error: fbError } = await supabase
          .from('scan_feedback')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(100);

        if (!fbError && fbData) {
          for (const fb of fbData) {
            const key = String(fb.scan_id || fb.url || 'unknown');

            if (!fbMap[key]) {
              fbMap[key] = [];
            }

            fbMap[key].push(fb);
          }
        }
      } catch (feedbackError) {
        console.warn(
          'Failed to fetch feedback:',
          feedbackError
        );
      }

      setFeedbackMap(fbMap);

      setScans(formattedScans);

    } catch (err) {
      console.error('Failed to fetch scan history:', err);

      setError(
        err instanceof Error
          ? err.message
          : 'Failed to fetch scan history'
      );

      setScans([]);

    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // =========================================
  // REFRESH
  // =========================================

  const handleRefresh = async () => {
    setRefreshing(true);
    await fetchScans();
  };

  // =========================================
  // FILTER
  // =========================================

  const filteredScans = scans.filter((scan) => {
    if (filter === 'phishing') {
      return scan.is_phishing;
    }

    if (filter === 'safe') {
      return !scan.is_phishing;
    }

    return true;
  });

  // =========================================
  // DATE FORMAT
  // =========================================

  const formatDate = (dateString: string) => {
    if (!dateString) {
      return 'Unknown';
    }

    const date = new Date(dateString);

    if (isNaN(date.getTime())) {
      return 'Unknown';
    }

    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  };

  // =========================================
  // UI
  // =========================================

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 py-12">

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

        {/* =====================================
            HEADER
        ===================================== */}

        <div className="mb-8 flex items-start justify-between">

          <div>
            <h1 className="text-4xl font-bold text-gray-900 mb-2">
              Scan History
            </h1>

            <p className="text-gray-600">
              View all previously scanned URLs and their results
            </p>
          </div>

          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-white border border-gray-200 shadow-sm hover:bg-gray-50 transition"
          >
            <RefreshCw
              className={`w-4 h-4 ${
                refreshing ? 'animate-spin' : ''
              }`}
            />

            {refreshing ? 'Refreshing...' : 'Refresh'}
          </button>

        </div>

        {/* =====================================
            FILTERS
        ===================================== */}

        <div className="bg-white rounded-xl shadow-md p-6 border border-gray-200 mb-6">

          <div className="flex items-center justify-between">

            <div className="flex items-center gap-2">

              <Clock className="w-5 h-5 text-gray-500" />

              <span className="text-sm font-medium text-gray-700">
                Filter Results:
              </span>

            </div>

            <div className="flex gap-2">

              {[
                {
                  value: 'all',
                  label: 'All Scans',
                },
                {
                  value: 'phishing',
                  label: 'Phishing Only',
                },
                {
                  value: 'safe',
                  label: 'Safe Only',
                },
              ].map((option) => (

                <button
                  key={option.value}
                  onClick={() =>
                    setFilter(
                      option.value as typeof filter
                    )
                  }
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

        {/* =====================================
            LOADING
        ===================================== */}

        {loading ? (

          <div className="bg-white rounded-xl shadow-md p-12 border border-gray-200 flex items-center justify-center">

            <div className="text-center">

              <Loader className="w-12 h-12 text-red-600 animate-spin mx-auto mb-4" />

              <p className="text-gray-600">
                Loading scan history...
              </p>

            </div>

          </div>

        ) : error ? (

          /* ===================================
             ERROR
          =================================== */

          <div className="bg-white rounded-xl shadow-md p-12 border border-gray-200">

            <div className="text-center">

              <AlertCircle className="w-12 h-12 text-red-600 mx-auto mb-4" />

              <p className="text-gray-900 font-semibold mb-2">
                Error Loading History
              </p>

              <p className="text-gray-600 mb-4">
                {error}
              </p>

              <button
                onClick={handleRefresh}
                className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
              >
                Try Again
              </button>

            </div>

          </div>

        ) : filteredScans.length === 0 ? (

          /* ===================================
             NO SCANS
          =================================== */

          <div className="bg-white rounded-xl shadow-md p-12 border border-gray-200">

            <div className="text-center">

              <Clock className="w-12 h-12 text-gray-400 mx-auto mb-4" />

              <p className="text-gray-900 font-semibold mb-2">
                No Scans Found
              </p>

              <p className="text-gray-600">
                {filter === 'all'
                  ? 'Start scanning URLs to see your history here'
                  : `No ${filter} URLs in history`}
              </p>

            </div>

          </div>

        ) : (

          /* ===================================
             TABLE
          =================================== */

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

                  {filteredScans.map((scan) => {

                    const confidence = Math.max(
                      0,
                      Math.min(
                        100,
                        Number(scan.confidence_score) || 0
                      )
                    );

                    const feedback =
                      feedbackMap[String(scan.id)] ||
                      feedbackMap[scan.url] ||
                      [];

                    return (

                      <tr
                        key={scan.id}
                        className="hover:bg-gray-50 transition-colors"
                      >

                        {/* STATUS */}

                        <td className="px-6 py-4 whitespace-nowrap">

                          <div className="flex items-center gap-2">

                            {scan.is_phishing ? (

                              <>
                                <div className="bg-red-100 p-2 rounded-lg">

                                  <AlertCircle className="w-5 h-5 text-red-600" />

                                </div>

                                <span className="text-sm font-medium text-red-700">
                                  Phishing
                                </span>
                              </>

                            ) : (

                              <>
                                <div className="bg-green-100 p-2 rounded-lg">

                                  <CheckCircle className="w-5 h-5 text-green-600" />

                                </div>

                                <span className="text-sm font-medium text-green-700">
                                  Safe
                                </span>
                              </>

                            )}

                          </div>

                        </td>

                        {/* URL */}

                        <td className="px-6 py-4">

                          <div>

                            <p className="text-sm text-gray-900 max-w-md truncate">
                              {scan.url}
                            </p>

                            {feedback.length > 0 && (

                              <div className="mt-1 flex items-center gap-2 text-xs text-gray-600">

                                <span className="px-2 py-1 bg-yellow-50 border border-yellow-100 rounded">
                                  {feedback.length} feedback
                                </span>

                                <span className="text-gray-500">
                                  {feedback[0].reported_label}
                                </span>

                              </div>

                            )}

                          </div>

                        </td>

                        {/* CONFIDENCE */}

                        <td className="px-6 py-4 whitespace-nowrap">

                          <div className="flex items-center gap-2">

                            <div className="w-24 bg-gray-200 rounded-full h-2">

                              <div
                                className={`h-2 rounded-full ${
                                  scan.is_phishing
                                    ? 'bg-red-600'
                                    : 'bg-green-600'
                                }`}
                                style={{
                                  width: `${confidence}%`,
                                }}
                              />

                            </div>

                            <span className="text-sm font-medium text-gray-900">
                              {confidence.toFixed(1)}%
                            </span>

                          </div>

                        </td>

                        {/* DATE */}

                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">

                          {formatDate(scan.scanned_at)}

                        </td>

                      </tr>

                    );

                  })}

                </tbody>

              </table>

            </div>

          </div>

        )}

        {/* =====================================
            FOOTER COUNT
        ===================================== */}

        <div className="mt-6 text-center text-sm text-gray-600">

          Showing {filteredScans.length} of {scans.length} total scans

        </div>

      </div>

    </div>
  );
}