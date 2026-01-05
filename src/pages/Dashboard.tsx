import { useState, useEffect } from 'react';
import { BarChart, Bar, PieChart, Pie, Cell, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { TrendingUp, Shield, AlertCircle, Activity, Loader } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { URLScan } from '../types';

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
  const [recentScans, setRecentScans] = useState<URLScan[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('url_scans')
        .select('*')
        .order('scanned_at', { ascending: false })
        .limit(50);

      if (error) throw error;

      const scans = data || [];
      const phishing = scans.filter((s) => s.is_phishing);
      const safe = scans.filter((s) => !s.is_phishing);
      const avgConf = scans.length > 0
        ? scans.reduce((sum, s) => sum + s.confidence_score, 0) / scans.length
        : 0;

      setStats({
        totalScans: scans.length,
        phishingDetected: phishing.length,
        safeUrls: safe.length,
        avgConfidence: avgConf,
      });
      setRecentScans(scans.slice(0, 10));
    } catch (err) {
      console.error('Error fetching dashboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  const pieData = [
    { name: 'Safe URLs', value: stats.safeUrls, color: '#16a34a' },
    { name: 'Phishing', value: stats.phishingDetected, color: '#dc2626' },
  ];

  const timeData = recentScans.slice(0, 7).reverse().map((scan, index) => ({
    name: `Scan ${index + 1}`,
    confidence: scan.confidence_score,
    type: scan.is_phishing ? 'Phishing' : 'Safe',
  }));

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
              <p className="text-gray-600">Loading dashboard...</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-8">
          <h1 className="text-4xl font-bold text-gray-900 mb-2">Analytics Dashboard</h1>
          <p className="text-gray-600">Real-time insights and statistics from URL scans</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          {statCards.map((card, index) => (
            <div
              key={index}
              className={`bg-white rounded-xl shadow-md p-6 border ${card.borderColor}`}
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-600 mb-1">{card.label}</p>
                  <p className="text-3xl font-bold text-gray-900">{card.value}</p>
                </div>
                <div className={`${card.color} p-3 rounded-lg`}>
                  <card.icon className="w-6 h-6" />
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
          <div className="bg-white rounded-xl shadow-md p-6 border border-gray-200">
            <h2 className="text-xl font-semibold text-gray-900 mb-4">Scan Distribution</h2>
            {stats.totalScans > 0 ? (
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie
                    data={pieData}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                    outerRadius={100}
                    fill="#8884d8"
                    dataKey="value"
                  >
                    {pieData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-64 text-gray-500">
                No data available
              </div>
            )}
          </div>

          <div className="bg-white rounded-xl shadow-md p-6 border border-gray-200">
            <h2 className="text-xl font-semibold text-gray-900 mb-4">Detection Comparison</h2>
            {stats.totalScans > 0 ? (
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={[{ safe: stats.safeUrls, phishing: stats.phishingDetected }]}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="safe" fill="#16a34a" name="Safe URLs" />
                  <Bar dataKey="phishing" fill="#dc2626" name="Phishing" />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-64 text-gray-500">
                No data available
              </div>
            )}
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-md p-6 border border-gray-200">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">Recent Scan Confidence</h2>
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
                  dot={{ fill: '#dc2626', r: 5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex items-center justify-center h-64 text-gray-500">
              No data available
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
