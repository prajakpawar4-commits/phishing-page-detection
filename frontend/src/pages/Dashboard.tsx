import { useEffect, useState } from 'react';
import {
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import {
  TrendingUp,
  Shield,
  AlertCircle,
  Activity,
  Loader,
  RefreshCw,
} from 'lucide-react';
import { supabase } from '../lib/supabase';

interface ScanHistory {
  id: number;
  url: string;
  prediction: number;
  probability: number;
  threshold: number;
  scanned_at: string | null;
}

interface Stats {
  totalScans: number;
  phishingDetected: number;
  safeUrls: number;
  avgConfidence: number;
}

export default function Dashboard() {
  const [stats, setStats] = useState<Stats>({
    totalScans: 0,
    phishingDetected: 0,
    safeUrls: 0,
    avgConfidence: 0,
  });

  const [recentScans, setRecentScans] = useState<ScanHistory[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);

      const { data, error } = await supabase
        .from('scan_history')
        .select(
          'id, url, prediction, probability, threshold, scanned_at'
        )
        .order('id', { ascending: false })
        .limit(100);

      if (error) {
        console.error('Supabase dashboard error:', error);
        return;
      }

      const scans: ScanHistory[] = data || [];

      // prediction:
      // 0 = Safe
      // 1 = Phishing

      const phishing = scans.filter(
        (scan) => Number(scan.prediction) === 1
      );

      const safe = scans.filter(
        (scan) => Number(scan.prediction) === 0
      );

      /*
       * probability is the phishing probability.
       *
       * For phishing:
       *   confidence = probability
       *
       * For safe:
       *   confidence = 1 - probability
       */
      const avgConfidence =
        scans.length > 0
          ? scans.reduce((sum, scan) => {
              const probability = Number(scan.probability) || 0;

              const confidence =
                Number(scan.prediction) === 1
                  ? probability
                  : 1 - probability;

              return sum + confidence;
            }, 0) / scans.length
          : 0;

      setStats({
        totalScans: scans.length,
        phishingDetected: phishing.length,
        safeUrls: safe.length,
        avgConfidence: avgConfidence * 100,
      });

      setRecentScans(scans.slice(0, 10));
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();

    // Automatically refresh dashboard every 5 seconds.
    // This allows Chrome-extension scans to appear automatically.
    const interval = setInterval(() => {
      fetchDashboardData();
    }, 5000);

    return () => clearInterval(interval);
  }, []);

  const pieData = [
    {
      name: 'Safe URLs',
      value: stats.safeUrls,
      color: '#16a34a',
    },
    {
      name: 'Phishing',
      value: stats.phishingDetected,
      color: '#dc2626',
    },
  ];

  const timeData = [...recentScans]
    .reverse()
    .map((scan, index) => {
      const probability = Number(scan.probability) || 0;

      const confidence =
        Number(scan.prediction) === 1
          ? probability
          : 1 - probability;

      return {
        name: `Scan ${index + 1}`,
        confidence: Number((confidence * 100).toFixed(2)),
        type:
          Number(scan.prediction) === 1
            ? 'Phishing'
            : 'Safe',
      };
    });

  const statCards = [
    {
      icon: Activity,
      label: 'Total Scans',
      value: stats.totalScans,
      color: 'bg-blue-50 text-blue-600',
      borderColor: 'border-blue-200',
    },
    {
      icon: AlertCircle,
      label: 'Phishing Detected',
      value: stats.phishingDetected,
      color: 'bg-red-50 text-red-600',
      borderColor: 'border-red-200',
    },
    {
      icon: Shield,
      label: 'Safe URLs',
      value: stats.safeUrls,
      color: 'bg-green-50 text-green-600',
      borderColor: 'border-green-200',
    },
    {
      icon: TrendingUp,
      label: 'Avg Confidence',
      value: `${stats.avgConfidence.toFixed(1)}%`,
      color: 'bg-orange-50 text-orange-600',
      borderColor: 'border-orange-200',
    },
  ];

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="bg-white rounded-xl shadow-md p-12 border border-gray-200 flex items-center justify-center">
            <div className="text-center">
              <Loader className="w-12 h-12 text-red-600 animate-spin mx-auto mb-4" />
              <p className="text-gray-600">
                Loading dashboard...
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between">

            <div>
              <h1 className="text-4xl font-bold text-gray-900 mb-2">
                Analytics Dashboard
              </h1>

              <p className="text-gray-600">
                Real-time insights and statistics from URL scans
              </p>
            </div>

            <button
              onClick={fetchDashboardData}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white border border-gray-200 shadow-sm hover:bg-gray-50"
            >
              <RefreshCw className="w-4 h-4" />
              Refresh
            </button>

          </div>
        </div>

        {/* Overview */}
        <div className="mb-4">
          <h2 className="text-lg font-medium text-gray-700">
            Overview
          </h2>

          <p className="text-sm text-gray-500">
            Data from Supabase scan_history
          </p>
        </div>

        {/* Statistics */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">

          {statCards.map((card, index) => (
            <div
              key={index}
              className={`bg-white rounded-xl shadow-md p-6 border ${card.borderColor}`}
            >
              <div className="flex items-center justify-between">

                <div>
                  <p className="text-sm text-gray-600 mb-1">
                    {card.label}
                  </p>

                  <p className="text-3xl font-bold text-gray-900">
                    {card.value}
                  </p>
                </div>

                <div className={`${card.color} p-3 rounded-lg`}>
                  <card.icon className="w-6 h-6" />
                </div>

              </div>
            </div>
          ))}

        </div>

        {/* Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">

          {/* Pie Chart */}
          <div className="bg-white rounded-xl shadow-md p-6 border border-gray-200">

            <h2 className="text-xl font-semibold text-gray-900 mb-4">
              Scan Distribution
            </h2>

            {stats.totalScans > 0 ? (
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>

                  <Pie
                    data={pieData}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    label={({ name, percent }) =>
                      `${name}: ${((percent || 0) * 100).toFixed(0)}%`
                    }
                    outerRadius={100}
                    dataKey="value"
                  >

                    {pieData.map((entry, index) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={entry.color}
                      />
                    ))}

                  </Pie>

                  <Tooltip />

                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-64 text-gray-500">
                No scan data available
              </div>
            )}

          </div>

          {/* Bar Chart */}
          <div className="bg-white rounded-xl shadow-md p-6 border border-gray-200">

            <h2 className="text-xl font-semibold text-gray-900 mb-4">
              Detection Comparison
            </h2>

            {stats.totalScans > 0 ? (
              <ResponsiveContainer width="100%" height={300}>

                <BarChart
                  data={[
                    {
                      name: 'Scans',
                      safe: stats.safeUrls,
                      phishing: stats.phishingDetected,
                    },
                  ]}
                >

                  <CartesianGrid strokeDasharray="3 3" />

                  <XAxis dataKey="name" />

                  <YAxis />

                  <Tooltip />

                  <Legend />

                  <Bar
                    dataKey="safe"
                    fill="#16a34a"
                    name="Safe URLs"
                  />

                  <Bar
                    dataKey="phishing"
                    fill="#dc2626"
                    name="Phishing"
                  />

                </BarChart>

              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-64 text-gray-500">
                No scan data available
              </div>
            )}

          </div>

        </div>

        {/* Confidence Chart */}
        <div className="bg-white rounded-xl shadow-md p-6 border border-gray-200 mb-8">

          <h2 className="text-xl font-semibold text-gray-900 mb-4">
            Recent Scan Confidence
          </h2>

          {timeData.length > 0 ? (
            <ResponsiveContainer width="100%" height={300}>

              <LineChart data={timeData}>

                <CartesianGrid strokeDasharray="3 3" />

                <XAxis dataKey="name" />

                <YAxis domain={[0, 100]} />

                <Tooltip />

                <Legend />

                <Line
                  type="monotone"
                  dataKey="confidence"
                  stroke="#dc2626"
                  strokeWidth={2}
                  dot={{
                    fill: '#dc2626',
                    r: 5,
                  }}
                  name="Confidence %"
                />

              </LineChart>

            </ResponsiveContainer>
          ) : (
            <div className="flex items-center justify-center h-64 text-gray-500">
              No scan data available
            </div>
          )}

        </div>

        {/* Recent Scans */}
        <div className="bg-white rounded-xl shadow-md p-6 border border-gray-200 mb-8">

          <h2 className="text-xl font-semibold text-gray-900 mb-4">
            Recent Scans
          </h2>

          {recentScans.length === 0 ? (
            <div className="text-gray-500 text-center py-8">
              No scans found
            </div>
          ) : (

            <div className="overflow-x-auto">

              <table className="w-full">

                <thead>
                  <tr className="border-b text-left">

                    <th className="py-3 px-2 text-sm font-semibold text-gray-600">
                      Status
                    </th>

                    <th className="py-3 px-2 text-sm font-semibold text-gray-600">
                      URL
                    </th>

                    <th className="py-3 px-2 text-sm font-semibold text-gray-600">
                      Confidence
                    </th>

                    <th className="py-3 px-2 text-sm font-semibold text-gray-600">
                      Scanned At
                    </th>

                  </tr>
                </thead>

                <tbody>

                  {recentScans.map((scan) => {

                    const isPhishing =
                      Number(scan.prediction) === 1;

                    const probability =
                      Number(scan.probability) || 0;

                    const confidence =
                      isPhishing
                        ? probability
                        : 1 - probability;

                    return (
                      <tr
                        key={scan.id}
                        className="border-b hover:bg-gray-50"
                      >

                        <td className="py-3 px-2">

                          {isPhishing ? (
                            <span className="inline-flex items-center gap-2 text-red-600 font-medium">
                              <AlertCircle className="w-4 h-4" />
                              Phishing
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-2 text-green-600 font-medium">
                              <Shield className="w-4 h-4" />
                              Safe
                            </span>
                          )}

                        </td>

                        <td className="py-3 px-2 max-w-md">

                          <div
                            className="truncate text-sm text-gray-700"
                            title={scan.url}
                          >
                            {scan.url}
                          </div>

                        </td>

                        <td className="py-3 px-2">

                          <div className="flex items-center gap-2">

                            <div className="w-24 bg-gray-200 rounded-full h-2">

                              <div
                                className={`h-2 rounded-full ${
                                  isPhishing
                                    ? 'bg-red-500'
                                    : 'bg-green-500'
                                }`}
                                style={{
                                  width: `${Math.min(
                                    confidence * 100,
                                    100
                                  )}%`,
                                }}
                              />

                            </div>

                            <span className="text-sm text-gray-700">
                              {(confidence * 100).toFixed(1)}%
                            </span>

                          </div>

                        </td>

                        <td className="py-3 px-2 text-sm text-gray-500">

                          {scan.scanned_at
                            ? new Date(
                                scan.scanned_at
                              ).toLocaleString()
                            : 'Not available'}

                        </td>

                      </tr>
                    );
                  })}

                </tbody>

              </table>

            </div>

          )}

        </div>

        {/* Suspicious Domains */}
        <div className="bg-white rounded-xl shadow-md p-6 border border-gray-200">

          <h2 className="text-xl font-semibold text-gray-900 mb-4">
            Top Suspicious Domains
          </h2>

          {(() => {

            const phishingOnly = recentScans.filter(
              (scan) => Number(scan.prediction) === 1
            );

            const counts = new Map<string, number>();

            phishingOnly.forEach((scan) => {

              try {

                const host = new URL(scan.url)
                  .hostname
                  .replace(/^www\./, '');

                counts.set(
                  host,
                  (counts.get(host) || 0) + 1
                );

              } catch {
                // Ignore invalid URLs
              }

            });

            const items = Array.from(
              counts.entries()
            )
              .sort((a, b) => b[1] - a[1])
              .slice(0, 10);

            if (items.length === 0) {
              return (
                <div className="text-gray-500">
                  No suspicious domains in recent scans
                </div>
              );
            }

            return (
              <ul className="divide-y">

                {items.map(([host, count]) => (
                  <li
                    key={host}
                    className="py-3 flex items-center justify-between"
                  >

                    <div className="text-sm text-gray-800">
                      {host}
                    </div>

                    <div className="text-sm text-gray-600">
                      {count} hits
                    </div>

                  </li>
                ))}

              </ul>
            );

          })()}

        </div>

      </div>
    </div>
  );
}