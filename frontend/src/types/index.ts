export interface URLScan {
  id: string;
  url: string;
  is_phishing: boolean;
  confidence_score: number;
  features: Record<string, unknown>;
  scanned_at: string;
  ip_address?: string;
}

export interface ScanResult {
  isPhishing: boolean;
  confidence: number;
  features: Record<string, unknown>;
  scanId: string;
}

export interface DashboardStats {
  totalScans: number;
  phishingDetected: number;
  safeUrls: number;
  recentScans: URLScan[];
}
