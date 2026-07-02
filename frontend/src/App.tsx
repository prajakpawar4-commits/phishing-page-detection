import { useState } from 'react';
import Header from './components/Header';
import Home from './pages/Home';
import Scanner from './pages/Scanner';
import History from './pages/History';
import Dashboard from './pages/Dashboard';
import About from './pages/About';

function App() {
  const [currentPage, setCurrentPage] = useState('home');

  const renderPage = () => {
    switch (currentPage) {
      case 'home':
        return <Home onNavigate={setCurrentPage} />;
      case 'scanner':
        return <Scanner />;
      case 'history':
        return <History />;
      case 'dashboard':
        return <Dashboard />;
      case 'about':
        return <About />;
      default:
        return <Home onNavigate={setCurrentPage} />;
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <Header currentPage={currentPage} onNavigate={setCurrentPage} />
      {renderPage()}
    </div>
  );
}

export default App;
