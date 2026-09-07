import { createClient } from 'npm:@supabase/supabase-js@2.57.4';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey',
};

interface URLFeatures {
  url_length: number;
  num_dots: number;
  num_hyphens: number;
  num_underscores: number;
  num_slashes: number;
  num_questionmarks: number;
  num_equals: number;
  num_at: number;
  has_at_symbol: number;
  num_ampersand: number;
  num_hash: number;
  num_digits: number;
  has_ip_address: number;
  has_http: number;
  has_https: number;
  domain_length: number;
  has_suspicious_words: number;
  has_port?: number;
  subdomain_count?: number;
}

function extractFeatures(url: string): URLFeatures {
  const suspiciousWords = ['login', 'verify', 'account', 'secure', 'update', 'banking', 'signin', 'confirm'];
  
  let domain = '';
  try {
    const urlObj = new URL(url.startsWith('http') ? url : 'http://' + url);
    domain = urlObj.hostname;
    var port = urlObj.port;
  } catch {
    domain = url.split('/')[0];
  }

  const ipPattern = /\b(?:\d{1,3}\.){3}\d{1,3}\b/;
  const hasSuspiciousWords = suspiciousWords.some(word => url.toLowerCase().includes(word)) ? 1 : 0;

  const hasPort = typeof port !== 'undefined' && port !== '' ? 1 : 0;
  const subdomainCount = Math.max(0, domain.split('.').length - 2);

  return {
    url_length: url.length,
    num_dots: (url.match(/\./g) || []).length,
    num_hyphens: (url.match(/-/g) || []).length,
    num_underscores: (url.match(/_/g) || []).length,
    num_slashes: (url.match(/\//g) || []).length,
    num_questionmarks: (url.match(/\?/g) || []).length,
    num_equals: (url.match(/=/g) || []).length,
    num_at: (url.match(/@/g) || []).length,
    has_at_symbol: (url.match(/@/g) || []).length > 0 ? 1 : 0,
    num_ampersand: (url.match(/&/g) || []).length,
    num_hash: (url.match(/#/g) || []).length,
    num_digits: (url.match(/\d/g) || []).length,
    has_ip_address: ipPattern.test(url) ? 1 : 0,
    has_http: url.includes('http://') ? 1 : 0,
    has_https: url.includes('https://') ? 1 : 0,
    domain_length: domain.length,
    has_suspicious_words: hasSuspiciousWords,
    has_port: hasPort,
    subdomain_count: subdomainCount,
  };
}

function predictPhishing(features: URLFeatures): { isPhishing: boolean; confidence: number } {
  let riskScore = 0;
  
  if (features.url_length > 75) riskScore += 15;
  if (features.num_dots > 4) riskScore += 10;
  if (features.num_hyphens > 3) riskScore += 10;
  if (features.has_ip_address === 1) riskScore += 20;
  if (features.has_http === 1 && features.has_https === 0) riskScore += 15;
  if (features.num_at > 0) riskScore += 15;
  if ((features.has_at_symbol ?? (features.num_at > 0 ? 1 : 0)) === 1) riskScore += 15;
  if (features.has_suspicious_words === 1) riskScore += 10;
  if (features.domain_length > 30) riskScore += 5;
  if (features.num_slashes > 5) riskScore += 5;
  
  const confidence = Math.min(riskScore, 100);
  const isPhishing = riskScore > 40;
  
  return { isPhishing, confidence: isPhishing ? confidence : 100 - confidence };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 200,
      headers: corsHeaders,
    });
  }

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    const { url } = await req.json();

    if (!url) {
      return new Response(
        JSON.stringify({ error: 'URL is required' }),
        {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    const features = extractFeatures(url);
    const { isPhishing, confidence } = predictPhishing(features);

    const { data: scanData, error: scanError } = await supabase
      .from('url_scans')
      .insert({
        url,
        is_phishing: isPhishing,
        confidence_score: confidence,
        features,
      })
      .select()
      .single();

    if (scanError) {
      throw scanError;
    }

    if (isPhishing) {
      try {
        await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/send-whatsapp-alert`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`,
          },
          body: JSON.stringify({
            scanId: scanData.id,
            url,
            confidence,
          }),
        });
      } catch (alertError) {
        console.error('Failed to send alert:', alertError);
      }
    }

    return new Response(
      JSON.stringify({
        isPhishing,
        confidence,
        features,
        scanId: scanData.id,
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  } catch (error) {
    console.error('Error:', error);
    return new Response(
      JSON.stringify({ error: error.message || 'Internal server error' }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});