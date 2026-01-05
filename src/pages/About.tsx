import { Shield, Brain, Zap, Database, Bell, Lock, Users, Target, AlertCircle } from 'lucide-react';

export default function About() {
  const features = [
    {
      icon: Brain,
      title: 'Machine Learning Detection',
      description: 'Advanced ML algorithms analyze 15+ URL features including length, special characters, domain patterns, and suspicious keywords to identify phishing threats.',
    },
    {
      icon: Zap,
      title: 'Real-Time Processing',
      description: 'Instant URL analysis with confidence scores returned in milliseconds, enabling immediate threat detection and response.',
    },
    {
      icon: Database,
      title: 'Comprehensive History',
      description: 'All scans are securely stored in a cloud database, allowing you to track patterns and review historical threat data.',
    },
    {
      icon: Bell,
      title: 'WhatsApp Alerts',
      description: 'Automated notifications via WhatsApp when phishing URLs are detected, ensuring security teams can respond immediately.',
    },
  ];

  const phishingIndicators = [
    'URLs using IP addresses instead of domain names',
    'Excessive hyphens, underscores, or special characters',
    'Suspicious keywords like "verify", "account", "secure"',
    'Non-HTTPS connections for sensitive operations',
    'Unusually long URLs or domain names',
    'Multiple subdomains or redirections',
  ];

  const techStack = [
    { category: 'Frontend', tech: 'React + TypeScript + Tailwind CSS' },
    { category: 'Backend', tech: 'Supabase Edge Functions' },
    { category: 'Database', tech: 'PostgreSQL (Supabase)' },
    { category: 'ML Model', tech: 'Rule-based Feature Analysis' },
    { category: 'Alerts', tech: 'Twilio WhatsApp API' },
    { category: 'Charts', tech: 'Recharts' },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 py-12">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-12">
          <div className="flex justify-center mb-6">
            <div className="bg-red-600 p-4 rounded-2xl shadow-lg">
              <Shield className="w-12 h-12 text-white" />
            </div>
          </div>
          <h1 className="text-4xl font-bold text-gray-900 mb-4">About PhishGuard</h1>
          <p className="text-xl text-gray-600 max-w-3xl mx-auto">
            A real-time phishing detection system powered by machine learning, designed to protect users from malicious websites through intelligent URL analysis.
          </p>
        </div>

        <div className="bg-white rounded-xl shadow-md p-8 border border-gray-200 mb-8">
          <h2 className="text-2xl font-bold text-gray-900 mb-4 flex items-center gap-3">
            <Target className="w-6 h-6 text-red-600" />
            Project Overview
          </h2>
          <p className="text-gray-700 leading-relaxed mb-4">
            Phishing attacks are one of the most common cyber threats, where attackers create fake websites that impersonate legitimate services to steal user credentials, financial information, and personal data. Traditional blacklist-based approaches fail to detect newly created phishing sites.
          </p>
          <p className="text-gray-700 leading-relaxed">
            PhishGuard addresses this challenge by analyzing URL characteristics in real-time using machine learning techniques. The system examines multiple features including URL structure, domain patterns, and suspicious keywords to provide instant threat assessments with confidence scores.
          </p>
        </div>

        <div className="bg-white rounded-xl shadow-md p-8 border border-gray-200 mb-8">
          <h2 className="text-2xl font-bold text-gray-900 mb-6">Key Features</h2>
          <div className="grid md:grid-cols-2 gap-6">
            {features.map((feature, index) => (
              <div key={index} className="flex gap-4">
                <div className="bg-red-50 p-3 rounded-lg h-fit">
                  <feature.icon className="w-6 h-6 text-red-600" />
                </div>
                <div>
                  <h3 className="font-semibold text-gray-900 mb-2">{feature.title}</h3>
                  <p className="text-sm text-gray-600 leading-relaxed">{feature.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-md p-8 border border-gray-200 mb-8">
          <h2 className="text-2xl font-bold text-gray-900 mb-4">What Makes a URL Suspicious?</h2>
          <p className="text-gray-700 mb-4">
            Our system analyzes multiple indicators to determine if a URL is potentially malicious:
          </p>
          <ul className="space-y-2">
            {phishingIndicators.map((indicator, index) => (
              <li key={index} className="flex items-start gap-3">
                <div className="bg-red-100 p-1 rounded mt-1">
                  <AlertCircle className="w-4 h-4 text-red-600" />
                </div>
                <span className="text-gray-700">{indicator}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="bg-white rounded-xl shadow-md p-8 border border-gray-200 mb-8">
          <h2 className="text-2xl font-bold text-gray-900 mb-4 flex items-center gap-3">
            <Lock className="w-6 h-6 text-red-600" />
            Technology Stack
          </h2>
          <div className="grid md:grid-cols-2 gap-4">
            {techStack.map((item, index) => (
              <div key={index} className="flex justify-between items-center p-3 bg-gray-50 rounded-lg">
                <span className="font-semibold text-gray-900">{item.category}</span>
                <span className="text-sm text-gray-600">{item.tech}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-md p-8 border border-gray-200">
          <h2 className="text-2xl font-bold text-gray-900 mb-4 flex items-center gap-3">
            <Users className="w-6 h-6 text-red-600" />
            Use Cases
          </h2>
          <div className="space-y-4">
            <div>
              <h3 className="font-semibold text-gray-900 mb-2">Individual Users</h3>
              <p className="text-gray-600 text-sm">
                Verify suspicious links received via email, SMS, or social media before clicking.
              </p>
            </div>
            <div>
              <h3 className="font-semibold text-gray-900 mb-2">Organizations</h3>
              <p className="text-gray-600 text-sm">
                Deploy as a security tool to scan URLs accessed by employees and receive immediate alerts.
              </p>
            </div>
            <div>
              <h3 className="font-semibold text-gray-900 mb-2">Security Teams</h3>
              <p className="text-gray-600 text-sm">
                Monitor phishing campaigns, track threat patterns, and respond to incidents with real-time data.
              </p>
            </div>
            <div>
              <h3 className="font-semibold text-gray-900 mb-2">Educational Institutions</h3>
              <p className="text-gray-600 text-sm">
                Demonstrate cybersecurity concepts and train students on phishing awareness.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-8 text-center text-sm text-gray-600">
          <p>Built for academic and professional demonstration purposes</p>
          <p className="mt-2">For WhatsApp alerts, configure Twilio credentials in environment variables</p>
        </div>
      </div>
    </div>
  );
}
