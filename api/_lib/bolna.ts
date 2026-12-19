type PlacedCall =
  | { ok: true; callId: string }
  // `unsure` means Bolna never replied, so the phone may still ring.
  | { ok: false; unsure: boolean; error: string }

/** Asks Bolna to ring someone. `userData` fills the variables in the agent's prompt. */
export async function placeBolnaCall(
  agentId: string | undefined,
  phone: string,
  userData: Record<string, unknown>
): Promise<PlacedCall> {
  if (!agentId || !process.env.BOLNA_API_KEY) {
    return { ok: false, unsure: false, error: 'The calling agent is not set up yet' }
  }

  try {
    const response = await fetch('https://api.bolna.ai/call', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.BOLNA_API_KEY}`,
      },
      body: JSON.stringify({
        agent_id: agentId,
        recipient_phone_number: phone,
        user_data: userData,
      }),
      signal: AbortSignal.timeout(20_000),
    })
    const data = (await response.json().catch(() => ({}))) as { execution_id?: string; message?: unknown }
    // Bolna returns the ID of a placed call as execution_id
    if (response.ok && data.execution_id) return { ok: true, callId: data.execution_id }
    return {
      ok: false,
      unsure: response.ok || response.status >= 500,
      error: typeof data.message === 'string' ? data.message : 'Bolna could not place the call',
    }
  } catch (error) {
    console.error('Bolna did not reply:', error)
    return { ok: false, unsure: true, error: 'Bolna did not confirm the call' }
  }
}
