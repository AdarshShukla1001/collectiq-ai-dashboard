import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';
import { hasWebhookSecret } from '../_lib/auth.js';
import { readExtractions } from '../_lib/extractions.js';

if (!process.env.SUPABASE_URL) {
  const cwd = process.cwd();
  const candidates = [
    path.join(cwd, '.env.local'),
    path.join(cwd, '.env'),
    path.join(cwd, 'app', '.env.local'),
    path.join(cwd, 'app', '.env'),
  ];
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) {
        const content = fs.readFileSync(p, 'utf8');
        for (const line of content.split(/\r?\n/)) {
          const trimmed = line.trim();
          if (trimmed && !trimmed.startsWith('#')) {
            const parts = trimmed.split('=');
            if (parts.length >= 2) {
              const key = parts[0].trim();
              const val = parts.slice(1).join('=').trim().replace(/^['"]|['"]$/g, '');
              if (!process.env[key]) {
                process.env[key] = val;
              }
            }
          }
        }
        if (process.env.SUPABASE_URL) {
          break;
        }
      }
    } catch (_) {}
  }
}

const supabase = createClient(
  process.env.SUPABASE_URL || '',
  process.env.SUPABASE_SERVICE_ROLE_KEY || ''
);

import { NextApiRequest, NextApiResponse } from 'next';

const FINAL_STATUSES: Record<string, 'completed' | 'no_answer' | 'failed'> = {
  completed: 'completed',
  'no-answer': 'no_answer',
  busy: 'no_answer',
  failed: 'failed',
  canceled: 'failed',
  stopped: 'failed',
  error: 'failed',
  'balance-low': 'failed',
};

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({
      error: 'Method not allowed',
    });
  }

  if (!hasWebhookSecret(req.headers)) {
    return res.status(401).json({
      error: 'Invalid webhook secret',
    });
  }

  try {
    const body = req.body;

    console.log('Bolna webhook received:', body);

    // Bolna posts the same call several times as it progresses; only the final
    // delivery has the transcript and duration. `id` is the Bolna execution id.
    const callStatus = FINAL_STATUSES[body.status];
    if (!body.id || !callStatus) {
      return res.status(200).json({ success: true, ignored: true });
    }

    const { outcome, ptpDate, ptpAmount } = readExtractions(body.extracted_data);
    const duration = Math.round(Number(body.conversation_duration) || 0);

    const { error } = await supabase
      .from('calls')
      .update({
        call_status: callStatus,
        // Stays empty unless a recognised outcome is sent; never guessed.
        call_outcome: outcome ?? (callStatus === 'completed' ? null : callStatus),
        transcript: body.transcript || '',
        summary: body.summary || '',
        ptp_amount: ptpAmount,
        ptp_date: ptpDate,
        duration_seconds: duration,
      })
      .eq('bolna_call_id', body.id);

    if (error) throw new Error(error.message);

    return res.status(200).json({
      success: true,
    });

  } catch (error: unknown) {
    console.error('Webhook error:', error);

    return res.status(500).json({
      error: error instanceof Error ? error.message : 'An unknown error occurred',
    });
  }
}