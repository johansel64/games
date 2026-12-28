import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Game } from '../types';
import { api, ApiError } from '../lib/api';
import { loadProfile, type LocalProfile } from '../lib/profile';
import { loadRecentGames, pushRecentGame } from '../lib/recent';
import { useSound } from '../contexts/SoundContext';
import { HomeHeader } from '../components/home/HomeHeader';
import { Hero } from '../components/home/Hero';
import { HowItWorks } from '../components/home/HowItWorks';
import { HomeCatalog } from '../components/home/HomeCatalog';
import { HomeShowcase } from '../components/home/HomeShowcase';
import { HomeRecent } from '../components/home/HomeRecent';
import { isInstantGame } from '../lib/gameModules';
import { CtaBand, HomeFooter } from '../components/home/HomeFooter';
import { CreateRoomModal } from '../components/CreateRoomModal';
import { ProfileModal } from '../components/ProfileModal';

export function HomePage() {
  const navigate = useNavigate();
  const { play } = useSound();
  const [games, setGames] = useState<Game[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [modal, setModal] = useState<{ open: boolean; game: Game | null }>({ open: false, game: null });
  const [profileOpen, setProfileOpen] = useState(false);
  const [profile, setProfile] = useState<LocalProfile>(() => loadProfile());
  const [recentSlugs, setRecentSlugs] = useState<string[]>(() => loadRecentGames());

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

  const recentGames = useMemo(() => {
    const bySlug = new Map(games.map((game) => [game.slug, game]));
    return recentSlugs
      .map((slug) => bySlug.get(slug))
      .filter((game): game is Game => Boolean(game) && game!.status === 'available')
      .slice(0, 4);
  }, [games, recentSlugs]);

  const recordRecentGame = useCallback((slug: string) => {
    setRecentSlugs(pushRecentGame(slug));
  }, []);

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

  const handlePlay = useCallback(
    (game: Game) => {
      if (isInstantGame(game)) {
        play('click');
        setRecentSlugs(pushRecentGame(game.slug));
        navigate(`/jugar/${game.slug}`);
        return;
      }
      openCreate(game);
    },
    [navigate, openCreate, play],
  );

  return (
    <div className="flex min-h-dvh flex-col">
      <HomeHeader
        profile={profile}
        onCreate={() => openCreate(null)}
        onOpenProfile={() => {
          play('click');
          setProfileOpen(true);
        }}
      />
      <main className="flex-1">
        <Hero onCreate={() => openCreate(null)} onJoin={openJoin} />
        <HomeShowcase games={games} recentSlugs={recentSlugs} onPlay={handlePlay} />
        <HomeCatalog
          games={games}
          loading={loading}
          error={error}
          onRetry={() => setReloadKey((key) => key + 1)}
          onPlay={handlePlay}
        />
        <HomeRecent games={recentGames} onPlay={handlePlay} />
        <HowItWorks />
        <CtaBand onCreate={() => openCreate(null)} />
      </main>
      <HomeFooter />

      <CreateRoomModal
        open={modal.open}
        games={games}
        initialGame={modal.game}
        loadingGames={loading}
        onClose={() => setModal({ open: false, game: null })}
        onGameCreated={recordRecentGame}
      />
      <ProfileModal
        open={profileOpen}
        recentGames={recentGames}
        onClose={() => setProfileOpen(false)}
        onSaved={(next) => {
          setProfile(next);
        }}
        onPlayGame={handlePlay}
      />
    </div>
  );
}
