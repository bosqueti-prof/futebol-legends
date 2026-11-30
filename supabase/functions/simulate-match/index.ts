// Supabase Edge Function: simulate-match
// Valida as escalações dos dois jogadores no servidor, executa a simulação
// matemática com semente auditável e grava o resultado oficial na sala.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import playersData from '../../../src/data/players.json' assert { type: 'json' };
import { simulateMatch } from '../../../src/engine/simulationEngine.js';
import { validateLineup } from '../../../src/engine/ratingEngine.js';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type'
};

const ALL_PLAYERS_MAP = new Map(playersData.map((p: any) => [p.id, p]));

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { roomId } = await req.json();
    if (!roomId) {
      return new Response(JSON.stringify({ error: 'roomId obrigatório' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    // Usa service_role apenas dentro da Edge Function segura no servidor
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    const { data: room, error: fetchError } = await supabaseAdmin
      .from('match_rooms')
      .select('*')
      .eq('id', roomId)
      .single();

    if (fetchError || !room) {
      return new Response(JSON.stringify({ error: 'Sala não encontrada' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    // Se já foi simulada, retorna o mesmo resultado idempotente
    if (room.status === 'finished' && room.match_result) {
      return new Response(JSON.stringify({ room }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    if (!room.host_ready || !room.guest_ready || !room.host_squad || !room.guest_squad) {
      return new Response(JSON.stringify({ error: 'Ambos os jogadores precisam confirmar a escalação.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    // Validação rigorosa anti-trapaça no servidor
    const homeVal = validateLineup(room.host_squad.formation, room.host_squad.slots, ALL_PLAYERS_MAP);
    const awayVal = validateLineup(room.guest_squad.formation, room.guest_squad.slots, ALL_PLAYERS_MAP);

    if (!homeVal.valid || !awayVal.valid) {
      return new Response(
        JSON.stringify({ error: 'Escalação inválida detectada pelo servidor.', details: { homeVal, awayVal } }),
        { status: 422, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const seed = Math.floor(Math.random() * 900000000) + 100000000;
    const matchResult = simulateMatch(
      {
        seed,
        homeTeam: { name: room.host_name, ...room.host_squad },
        awayTeam: { name: room.guest_name, ...room.guest_squad }
      },
      ALL_PLAYERS_MAP
    );

    const { data: updatedRoom, error: updateError } = await supabaseAdmin
      .from('match_rooms')
      .update({
        status: 'finished',
        seed,
        match_result: matchResult
      })
      .eq('id', room.id)
      .select()
      .single();

    if (updateError) {
      throw updateError;
    }

    return new Response(JSON.stringify({ room: updatedRoom }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  }
});
