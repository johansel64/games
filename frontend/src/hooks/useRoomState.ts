import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError, isTerminalRoomError } from '../lib/api';
import type { Reaction, Snapshot } from '../types';

interface UseRoomStateResult {
  snapshot: Snapshot | null;
  loading: boolean;
  terminalError: ApiError | null;
  reconnecting: boolean;
  clockOffset: number;
  applySnapshot: (snapshot: Snapshot) => void;
  emitReaction: (reaction: Reaction) => void;
  refresh: () => void;
}

function pollDelay(snapshot: Snapshot, clockOffset: number): number {
  if (snapshot.room.status === 'lobby') return 1700;
  if (snapshot.room.status === 'finished') return 2000;
  const state = snapshot.session?.state;
  if (!state) return 1400;
  if (state.phase === 'resolve') return 450;
  if (typeof state.deadline_at === 'number') {
    const remaining = state.deadline_at - (Date.now() + clockOffset);
    if (remaining <= 0) return 300;
    if (remaining < 1500) return 400;
    if (state.phase === 'reveal') return 650;
    return 1000;
  }
  return 1100;
}

/**
 * Estado de sala con sondeo AJAX y protección contra respuestas obsoletas:
 * - Las mutaciones (acciones, iniciar, expulsar…) tienen prioridad y aplican su snapshot al instante.
 * - Cualquier sondeo que hubiera empezado antes de una mutación se descarta.
 * - Las reacciones se acumulan por ID y se deduplican.
 */
export function useRoomState(code: string, onReactions: (reactions: Reaction[]) => void): UseRoomStateResult {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [terminalError, setTerminalError] = useState<ApiError | null>(null);
  const [reconnecting, setReconnecting] = useState(false);
  const [clockOffset, setClockOffset] = useState(0);

  const snapshotRef = useRef<Snapshot | null>(null);
  const clockOffsetRef = useRef(0);
  const lastReactionIdRef = useRef<number | null>(null);
  const seenReactionsRef = useRef<Set<number>>(new Set());
  const generationRef = useRef(0);
  const onReactionsRef = useRef(onReactions);
  onReactionsRef.current = onReactions;

  const applyData = useCallback((data: Snapshot, mode: 'initial' | 'poll' | 'mutation') => {
    const offset = data.server_time - Date.now();
    clockOffsetRef.current = offset;
    setClockOffset(offset);

    if (lastReactionIdRef.current === null) {
      // Primera carga: no se reproducen reacciones antiguas.
      lastReactionIdRef.current = data.last_reaction_id;
    } else {
      const incoming = Array.isArray(data.reactions) ? data.reactions : [];
      if (incoming.length > 0) {
        const fresh = incoming.filter((reaction) => !seenReactionsRef.current.has(reaction.id));
        for (const reaction of fresh) seenReactionsRef.current.add(reaction.id);
        if (fresh.length > 0) onReactionsRef.current(fresh);
        const maxReturned = incoming.reduce((max, reaction) => Math.max(max, reaction.id), 0);
        // Si el lote vino lleno (30), avanzamos solo hasta el último recibido para no saltar reacciones.
        lastReactionIdRef.current =
          incoming.length >= 30 ? maxReturned : Math.max(lastReactionIdRef.current, data.last_reaction_id);
        if (seenReactionsRef.current.size > 400) {
          seenReactionsRef.current = new Set(Array.from(seenReactionsRef.current).slice(-200));
        }
      } else if (mode === 'poll') {
        // Solo los sondeos (que piden todas las reacciones posteriores al cursor) pueden avanzar el cursor.
        lastReactionIdRef.current = Math.max(lastReactionIdRef.current, data.last_reaction_id);
      }
    }

    snapshotRef.current = data;
    setSnapshot(data);
  }, []);

  const refreshRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    let cancelled = false;
    let timer: number | null = null;
    let inFlight = false;
    let stopped = false;
    let terminalReached = false;
    let pendingRefresh = false;
    let delay = 1600;

    snapshotRef.current = null;
    lastReactionIdRef.current = null;
    seenReactionsRef.current = new Set();
    clockOffsetRef.current = 0;
    generationRef.current += 1;

    setSnapshot(null);
    setLoading(true);
    setTerminalError(null);
    setReconnecting(false);
    setClockOffset(0);

    const schedule = (ms: number) => {
      if (cancelled || stopped || terminalReached) return;
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        timer = null;
        void poll(false);
      }, ms);
    };

    const poll = async (initial: boolean): Promise<void> => {
      if (cancelled || stopped || terminalReached) return;
      if (inFlight) {
        if (initial) pendingRefresh = true;
        return;
      }
      if (timer !== null) {
        window.clearTimeout(timer);
        timer = null;
      }
      inFlight = true;
      const gen = generationRef.current;
      try {
        const after = initial ? null : (lastReactionIdRef.current ?? 0);
        const data = await api.getRoomState(code, after);
        if (cancelled || stopped) return;
        if (gen === generationRef.current) {
          applyData(data, initial ? 'initial' : 'poll');
          delay = pollDelay(data, clockOffsetRef.current);
        } else {
          // Una mutación aplicó un snapshot más reciente mientras este sondeo estaba en vuelo.
          delay = snapshotRef.current ? pollDelay(snapshotRef.current, clockOffsetRef.current) : 1200;
        }
        setReconnecting(false);
        setLoading(false);
      } catch (error) {
        if (cancelled || stopped) return;
        if (isTerminalRoomError(error) && error instanceof ApiError) {
          terminalReached = true;
          setTerminalError(error);
          setLoading(false);
          return;
        }
        setReconnecting(true);
        setLoading(false);
        delay = 2200;
      } finally {
        inFlight = false;
      }
      if (cancelled || stopped || terminalReached) return;
      if (pendingRefresh) {
        pendingRefresh = false;
        schedule(0);
      } else {
        schedule(delay);
      }
    };

    refreshRef.current = () => {
      if (cancelled || stopped || terminalReached) return;
      if (inFlight) {
        pendingRefresh = true;
        return;
      }
      if (timer !== null) {
        window.clearTimeout(timer);
        timer = null;
      }
      void poll(false);
    };

    void poll(true);

    return () => {
      cancelled = true;
      stopped = true;
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [code, applyData]);

  const applySnapshot = useCallback(
    (data: Snapshot) => {
      // Invalida cualquier sondeo en vuelo anterior a esta mutación.
      generationRef.current += 1;
      const offset = data.server_time - Date.now();
      clockOffsetRef.current = offset;
      setClockOffset(offset);
      applyData(data, 'mutation');
      setReconnecting(false);
      setTerminalError(null);
      // El bucle de sondeo retomará con el retardo correspondiente al nuevo estado.
      refreshRef.current();
    },
    [applyData],
  );

  const emitReaction = useCallback((reaction: Reaction) => {
    seenReactionsRef.current.add(reaction.id);
    onReactionsRef.current([reaction]);
  }, []);

  const refresh = useCallback(() => {
    refreshRef.current();
  }, []);

  return {
    snapshot,
    loading,
    terminalError,
    reconnecting,
    clockOffset,
    applySnapshot,
    emitReaction,
    refresh,
  };
}
