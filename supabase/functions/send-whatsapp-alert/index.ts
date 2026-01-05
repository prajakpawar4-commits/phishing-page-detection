import { createClient } from 'npm:@supabase/supabase-js@2.57.4';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey',
};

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

    const { scanId, url, confidence } = await req.json();

    const twilioAccountSid = Deno.env.get('TWILIO_ACCOUNT_SID');
    const twilioAuthToken = Deno.env.get('TWILIO_AUTH_TOKEN');
    const twilioWhatsAppNumber = Deno.env.get('TWILIO_WHATSAPP_NUMBER');
    const adminWhatsAppNumber = Deno.env.get('ADMIN_WHATSAPP_NUMBER');

    let alertSent = false;
    let errorMessage = null;

    if (twilioAccountSid && twilioAuthToken && twilioWhatsAppNumber && adminWhatsAppNumber) {
      try {
        const message = `🚨 PHISHING ALERT\n\nA phishing URL has been detected!\n\nURL: ${url}\nConfidence: ${confidence.toFixed(2)}%\nTime: ${new Date().toLocaleString()}\n\nImmediate action may be required.`;

        const twilioResponse = await fetch(
          `https://api.twilio.com/2010-04-01/Accounts/${twilioAccountSid}/Messages.json`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/x-www-form-urlencoded',
              'Authorization': 'Basic ' + btoa(`${twilioAccountSid}:${twilioAuthToken}`),
            },
            body: new URLSearchParams({
              From: `whatsapp:${twilioWhatsAppNumber}`,
              To: `whatsapp:${adminWhatsAppNumber}`,
              Body: message,
            }),
          }
        );

        if (twilioResponse.ok) {
          alertSent = true;
        } else {
          const errorData = await twilioResponse.text();
          errorMessage = `Twilio API error: ${errorData}`;
        }
      } catch (twilioError) {
        errorMessage = `Failed to send WhatsApp alert: ${twilioError.message}`;
      }
    } else {
      errorMessage = 'Twilio credentials not configured';
    }

    await supabase.from('whatsapp_alerts').insert({
      scan_id: scanId,
      alert_sent: alertSent,
      error_message: errorMessage,
    });

    return new Response(
      JSON.stringify({
        alertSent,
        errorMessage,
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