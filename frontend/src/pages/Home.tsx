import { Shield, Zap, Bell, Database, TrendingUp, Lock } from 'lucide-react';

interface HomeProps {
  onNavigate: (page: string) => void;
}

export default function Home({ onNavigate }: HomeProps) {
  const features = [
    {
      icon: Shield,
      title: 'ML-Powered Detection',
      description: 'Advanced machine learning algorithms analyze URL patterns to identify phishing threats in real-time.',
    },
    {
      icon: Zap,
      title: 'Instant Analysis',
      description: 'Get immediate results with confidence scores for every URL you scan.',
    },
    {
      icon: Bell,
      title: 'WhatsApp Alerts',
      description: 'Automatic notifications sent via WhatsApp when phishing threats are detected.',
    },
    {
      icon: Database,
      title: 'Scan History',
      description: 'Complete history of all scanned URLs with detailed classification results.',
    },
    {
      icon: TrendingUp,
      title: 'Analytics Dashboard',
      description: 'Visual insights and statistics about detected threats and scanning patterns.',
    },
    {
      icon: Lock,
      title: 'Secure & Private',
      description: 'Your data is encrypted and securely stored with industry-standard practices.',
    },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="text-center mb-16">
          <div className="flex justify-center mb-6">
            <div className="bg-red-600 p-4 rounded-2xl shadow-lg">
              <Shield className="w-16 h-16 text-white" />
            </div>
          </div>
          <h1 className="text-5xl font-bold text-gray-900 mb-4">
            Real-Time Phishing Detection
          </h1>
          <p className="text-xl text-gray-600 mb-8 max-w-3xl mx-auto">
            Protect yourself from phishing attacks with our AI-powered URL analysis system.
            Get instant security assessments and automated alerts for suspicious websites.
          </p>
          <button
            onClick={() => onNavigate('scanner')}
            className="bg-red-600 text-white px-8 py-4 rounded-lg text-lg font-semibold hover:bg-red-700 transition-colors shadow-lg hover:shadow-xl"
          >
            Scan URL Now
          </button>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8 mb-16">
          {features.map((feature, index) => (
            <div
              key={index}
              className="bg-white p-6 rounded-xl shadow-md hover:shadow-lg transition-shadow border border-gray-200"
            >
              <div className="bg-red-50 w-12 h-12 rounded-lg flex items-center justify-center mb-4">
                <feature.icon className="w-6 h-6 text-red-600" />
              </div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                {feature.title}
              </h3>
              <p className="text-gray-600 text-sm leading-relaxed">
                {feature.description}
              </p>
            </div>
          ))}
        </div>

        <div className="bg-white rounded-xl shadow-md p-8 border border-gray-200">
          <h2 className="text-2xl font-bold text-gray-900 mb-4">
            How It Works
          </h2>
          <div className="grid md:grid-cols-4 gap-6">
            {[
              { step: '1', title: 'Enter URL', desc: 'Paste any suspicious URL into the scanner' },
              { step: '2', title: 'AI Analysis', desc: 'ML model extracts and analyzes URL features' },
              { step: '3', title: 'Get Results', desc: 'Receive instant classification and confidence score' },
              { step: '4', title: 'Stay Protected', desc: 'Automatic alerts sent for detected threats' },
            ].map((item, index) => (
              <div key={index} className="text-center">
                <div className="bg-red-600 text-white w-12 h-12 rounded-full flex items-center justify-center text-xl font-bold mx-auto mb-3">
                  {item.step}
                </div>
                <h4 className="font-semibold text-gray-900 mb-2">{item.title}</h4>
                <p className="text-sm text-gray-600">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
