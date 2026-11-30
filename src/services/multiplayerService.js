import { supabase, isSupabaseConfigured } from './supabaseClient.js';
import { simulateMatch } from '../engine/simulationEngine.js';

/**
 * Gera um identificador temporário de sessão por navegador (sem necessidade de cadastro)
 */
export function getSessionPlayerId() {
  let id = sessionStorage.getItem('fl_session_id');
  if (!id) {
    id = 'usr_' + crypto.randomUUID().replace(/-/g, '').slice(0, 16);
    sessionStorage.setItem('fl_session_id', id);
  }
  return id;
}

/**
 * Gera código de sala exclusivo de 6 caracteres (sem caracteres ambíguos como O/0/I/1)
 */
function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  const arr = new Uint8Array(6);
  crypto.getRandomValues(arr);
  for (let i = 0; i < 6; i++) {
    code += chars[arr[i] % chars.length];
  }
  return code;
}

export class MultiplayerManager {
  constructor(allPlayersMap, callbacks) {
    this.allPlayersMap = allPlayersMap;
    this.callbacks = callbacks; // { onRoomUpdate, onConnectionChange, onError }
    this.sessionId = getSessionPlayerId();
    this.currentRoom = null;
    this.role = null; // 'host' | 'guest'
    this.channel = null;
    this.presenceState = {};
    this.simulatingLock = false;
  }

  /**
   * Etapa 1 — Criar Sala no Supabase
   */
  async createRoom(nickname) {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase não configurado no .env. Use o modo Jogar vs CPU ou configure as variáveis.');
    }

    await this.leaveRoom();

    const code = generateRoomCode();
    const { data, error } = await supabase
      .from('match_rooms')
      .insert({
        code,
        status: 'waiting',
        host_session_id: this.sessionId,
        host_name: nickname || 'Anfitrião',
        host_ready: false,
        guest_ready: false
      })
      .select()
      .single();

    if (error) {
      throw new Error(`Erro ao criar sala: ${error.message}`);
    }

    this.currentRoom = data;
    this.role = 'host';
    await this._subscribeToRoom(data.code);
    return data;
  }

  /**
   * Etapa 2 — Entrar na Sala pelo Código de 6 caracteres
   */
  async joinRoom(rawCode, nickname) {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase não configurado no .env.');
    }

    const code = rawCode.trim().toUpperCase();
    if (code.length !== 6) {
      throw new Error('O código da sala deve ter exatamente 6 caracteres.');
    }

    await this.leaveRoom();

    // Verifica sala existente
    const { data: existing, error: fetchErr } = await supabase
      .from('match_rooms')
      .select('*')
      .eq('code', code)
      .maybeSingle();

    if (fetchErr || !existing) {
      throw new Error('Sala não encontrada. Verifique o código informado.');
    }

    // Verifica expiração (salas inativas há mais de 2 horas)
    const createdAt = new Date(existing.created_at).getTime();
    if (Date.now() - createdAt > 2 * 60 * 60 * 1000) {
      throw new Error('Esta sala expirou por inatividade.');
    }

    // Reconexão caso o próprio participante tenha recarregado a página
    if (existing.host_session_id === this.sessionId) {
      this.currentRoom = existing;
      this.role = 'host';
      await this._subscribeToRoom(code);
      return existing;
    }

    if (existing.guest_session_id === this.sessionId) {
      this.currentRoom = existing;
      this.role = 'guest';
      await this._subscribeToRoom(code);
      return existing;
    }

    // Impede entrada de terceiros após início ou lotação
    if (existing.status !== 'waiting' && existing.status !== 'preparing') {
      throw new Error('Esta partida já foi iniciada ou encerrada.');
    }

    if (existing.guest_session_id) {
      throw new Error('Sala lotada! Já existem 2 participantes nesta partida.');
    }

    // Ocupa a vaga de visitante
    const { data: updated, error: updateErr } = await supabase
      .from('match_rooms')
      .update({
        guest_session_id: this.sessionId,
        guest_name: nickname || 'Visitante',
        status: 'preparing'
      })
      .eq('id', existing.id)
      .is('guest_session_id', null)
      .select()
      .single();

    if (updateErr || !updated) {
      throw new Error('Não foi possível entrar na sala (pode ter sido ocupada agora mesmo).');
    }

    this.currentRoom = updated;
    this.role = 'guest';
    await this._subscribeToRoom(code);
    return updated;
  }

  /**
   * Etapa 3 — Confirmar Escalação e Sincronizar Status
   */
  async confirmLineup(squadPayload) {
    if (!this.currentRoom || !this.role) return;

    const updateFields = this.role === 'host'
      ? { host_squad: squadPayload, host_ready: true }
      : { guest_squad: squadPayload, guest_ready: true };

    const { data, error } = await supabase
      .from('match_rooms')
      .update(updateFields)
      .eq('id', this.currentRoom.id)
      .select()
      .single();

    if (error) {
      throw new Error(`Falha ao confirmar escalação: ${error.message}`);
    }

    this.currentRoom = data;
    this._checkAndTriggerMatch(data);
    return data;
  }

  /**
   * Cancela prontidão caso o jogador queira alterar algo antes do outro confirmar
   */
  async unconfirmLineup() {
    if (!this.currentRoom || !this.role || this.currentRoom.status === 'finished') return;
    const updateFields = this.role === 'host'
      ? { host_ready: false }
      : { guest_ready: false };

    const { data } = await supabase
      .from('match_rooms')
      .update(updateFields)
      .eq('id', this.currentRoom.id)
      .select()
      .single();

    if (data) this.currentRoom = data;
  }

  /**
   * Revanche na mesma sala (reseta escalações e resultado)
   */
  async requestRematch() {
    if (!this.currentRoom) return;
    const { data, error } = await supabase
      .from('match_rooms')
      .update({
        status: 'preparing',
        host_ready: false,
        guest_ready: false,
        match_result: null,
        seed: null
      })
      .eq('id', this.currentRoom.id)
      .select()
      .single();

    if (!error && data) {
      this.currentRoom = data;
    }
  }

  /**
   * Etapa 4 — Quando ambos confirmam, executa simulação autoritativa no servidor (Edge Function)
   * com fallback controlado caso a Edge Function ainda não tenha sido implantada.
   */
  async _checkAndTriggerMatch(room) {
    if (
      room.host_ready &&
      room.guest_ready &&
      !room.match_result &&
      this.role === 'host' &&
      !this.simulatingLock
    ) {
      this.simulatingLock = true;
      try {
        // 1. Tenta invocar a Supabase Edge Function 'simulate-match' (execução segura no servidor)
        const { data: fnData, error: fnError } = await supabase.functions.invoke('simulate-match', {
          body: { roomId: room.id }
        });

        if (!fnError && fnData?.room) {
          this.currentRoom = fnData.room;
          return;
        }

        // 2. Fallback determinístico caso a Edge Function não esteja deployada no momento
        console.warn('Edge Function indisponível, executando validação autoritativa do host:', fnError?.message);
        const seed = Math.floor(Math.random() * 900000000) + 100000000;
        const result = simulateMatch(
          {
            seed,
            homeTeam: {
              name: room.host_name,
              ...room.host_squad
            },
            awayTeam: {
              name: room.guest_name,
              ...room.guest_squad
            }
          },
          this.allPlayersMap
        );

        const { data: savedRoom } = await supabase
          .from('match_rooms')
          .update({
            status: 'finished',
            seed,
            match_result: result
          })
          .eq('id', room.id)
          .is('match_result', null)
          .select()
          .single();

        if (savedRoom) {
          this.currentRoom = savedRoom;
        }
      } finally {
        this.simulatingLock = false;
      }
    }
  }

  /**
   * Inscreve-se em Postgres Changes + Realtime Presence para detectar desconexões
   */
  async _subscribeToRoom(code) {
    if (this.channel) {
      await supabase.removeChannel(this.channel);
    }

    this.channel = supabase.channel(`room:${code}`, {
      config: {
        presence: { key: this.sessionId }
      }
    });

    this.channel
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'match_rooms',
          filter: `code=eq.${code}`
        },
        (payload) => {
          this.currentRoom = payload.new;
          this.callbacks.onRoomUpdate?.(payload.new, this.role, this.presenceState);
          this._checkAndTriggerMatch(payload.new);
        }
      )
      .on('presence', { event: 'sync' }, () => {
        this.presenceState = this.channel.presenceState();
        if (this.currentRoom) {
          this.callbacks.onRoomUpdate?.(this.currentRoom, this.role, this.presenceState);
        }
      })
      .subscribe(async (status) => {
        const connected = status === 'SUBSCRIBED';
        this.callbacks.onConnectionChange?.(connected);
        if (connected) {
          await this.channel.track({
            sessionId: this.sessionId,
            role: this.role,
            onlineAt: new Date().toISOString()
          });
        }
      });
  }

  async leaveRoom() {
    if (this.channel && supabase) {
      await supabase.removeChannel(this.channel);
      this.channel = null;
    }
    this.currentRoom = null;
    this.role = null;
    this.presenceState = {};
    this.callbacks.onConnectionChange?.(false);
  }
}
