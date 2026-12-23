import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Game } from '../types';
import { api, ApiError } from '../lib/api';
import { useSound } from '../contexts/SoundContext';
import { HomeHeader } from '../components/home/HomeHeader';
import { Hero } from '../components/home/Hero';
import { HowItWorks } from '../components/home/HowItWorks';
import { HomeCatalog } from '../components/home/HomeCatalog';
import { CtaBand, HomeFooter } from '../components/home/HomeFooter';
import { CreateRoomModal } from '../components/CreateRoomModal';

export function HomePage() {
  const navigate = useNavigate();
  const { play } = useSound();
  const [games, setGames] = useState<Game[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [modal, setModal] = useState<{ open: boolean; game: Game | null }>({ open: false, game: null });

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .getGames()
      .then((list) => {
        if (!active) return;
        setGames(list);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : 'Revisa tu conexión e inténtalo de nuevo.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const openCreate = useCallback(
    (game: Game | null = null) => {
      play('click');
      setModal({ open: true, game });
      if (!loading && games.length === 0) {
        setReloadKey((key) => key + 1);
      }
    },
    [games.length, loading, play],
  );

  const openJoin = useCallback(() => {
    play('click');
    navigate('/unirse');
  }, [navigate, play]);

  return (
    <div className="flex min-h-dvh flex-col">
      <HomeHeader onCreate={() => openCreate(null)} />
      <main className="flex-1">
        <Hero onCreate={() => openCreate(null)} onJoin={openJoin} />
        <HowItWorks />
        <HomeCatalog
          games={games}
          loading={loading}
          error={error}
          onRetry={() => setReloadKey((key) => key + 1)}
          onPlay={(game) => openCreate(game)}
        />
        <CtaBand onCreate={() => openCreate(null)} />
      </main>
      <HomeFooter />

      <CreateRoomModal
        open={modal.open}
        games={games}
        initialGame={modal.game}
        loadingGames={loading}
        onClose={() => setModal({ open: false, game: null })}
      />
    </div>
  );
}
