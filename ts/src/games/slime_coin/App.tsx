import { useState, useCallback, useEffect, useRef } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { GameShell } from '../../components';
import { useLuaCall, useGameLoop, useGameState } from '../../hooks';
import { navigateTo } from '../../arcade/routing';
import { Badge, EndStateScreen, MoreGamesByMe, StatBar } from '../../ui/components';
import { TitleScreen } from '../../ui/components/TitleScreen';
import { useOnboardingGate } from '../../ui/components/OnboardingGate';
import { loadSave, writeSave } from '../../engine/shared/persistence';
import { loadBestScore, recordRunScore } from './utils/bestScore';
import { loadBestCombo, recordBestCombo, recordShellScore } from './utils/bestCombo';
import { STANDALONE_BUILD_GAMES } from '../../games/registry';
import type { GameRendererProps } from '../../engine/types';
import type { SlimeCoinGameState, SlimeCoinInput, SlimeCoinRenderState } from './types';
import { sound } from './utils/sound';
import { exchangeCost } from './utils/exchangeCost';
import BoardCanvas from './components/BoardCanvas';
import ShopModal from './components/ShopModal';
import RoundRecap from './components/RoundRecap';
import { buildRoundRecap } from './utils/roundRecap';
import PocketPicker from './components/PocketPicker';
import CoinPrimer from './components/CoinPrimer';
import { SLIME_COIN_BLURB } from './blurb';
import { buyShopItem } from './shopItems';
import './styles.css';

function buildInitialState(session: unknown): SlimeCoinGameState {
  const data = (session as { files: { data: Record<string, unknown> } }).files.data;
  const roundConfig = data['round_config'] as Record<string, unknown>;
  
  return {
    phase: 'playing',
    round: 1,
    total_rounds: (roundConfig?.['total_rounds'] as number) ?? 15,
    score: 0,
    target_score: 100,
    score_rate: 1.0,
    hand_in: (roundConfig?.['base_hand_in'] as number) ?? 10,
    max_hand_in: (roundConfig?.['base_hand_in'] as number) ?? 10,
    pocket_coin_type: null,
    pusher_phase: 0.0,
    pusher_speed: 1.0,
    shelf_coins: [],
    floor_coins: [],
    obstacles: [],
    owned_chips: [],
    pocket_coins: {
      boom: 1,
      pull: 1,
      echo: 1,
      giga: 0,
    },
    active_modifiers: [],
    combo_count: 0,
    combo_timer: 0,
    last_score_time: 0,
    offered_cards: [],
    selected_card: null,
    tokens: 0,
    shot_queue: [],
    exchanges_used: 0,
  };
}

export default function App({ session }: GameRendererProps) {
  const { state, setState, isInitialized } = useGameState(session, buildInitialState);
  const { call } = useLuaCall(session);
  const env = import.meta.env as Record<string, string | undefined>;
  const mode = env.VITE_STANDALONE === 'true' ? 'standalone' : 'arcade';
  const arcadeBaseUrl = env.VITE_ARCADE_BASE_URL;
  const [showTitle, setShowTitle] = useState(true);
  const [soundMuted, setSoundMuted] = useState(!sound.isSoundEnabled());
  
  const [renderState, setRenderState] = useState<SlimeCoinRenderState | null>(null);
  const [input, setInput] = useState<SlimeCoinInput>({ fire: false, side: 'right' });
  const [showPocketPicker, setShowPocketPicker] = useState(false);

  // Last-fired side, for Space (repeats the last shot direction). A ref, not
  // state, so the keydown handler always reads the current value.
  const lastSideRef = useRef<'left' | 'right'>('right');

  // Fire one coin from the given side. Shared by arrow keys, Space and
  // clicks on the shooter circles.
  const fire = useCallback((side: 'left' | 'right') => {
    if (!state || state.phase !== 'playing') return;
    sound.unlock();
    sound.playFire();
    lastSideRef.current = side;
    setInput({ fire: true, side, pocket_coin_type: state.pocket_coin_type ?? undefined });
  }, [state]);

  // First-run pusher primer: fires only when the game has never been
  // completed-onboarded, via the shared OnboardingGate (boolean mode).
  const [hasOnboarded] = useState<boolean>(
    () => loadSave<boolean>('slime_coin_tutorial_seen') === true
  );
  const { shouldShow: showPrimer, handleComplete: completePrimer, trigger: triggerPrimer } =
    useOnboardingGate({ mode: 'boolean', initialShow: false });

  // Best score: read once, recorded when a run ends.
  const [bestScore, setBestScore] = useState<number>(() => loadBestScore());
  const [bestCombo, setBestCombo] = useState<number>(() => loadBestCombo());
  const peakComboRef = useRef(0);
  useEffect(() => {
    if (!state || state.phase !== 'run_end') return;
    setBestScore(recordRunScore(state.score).best);
    recordShellScore(state.score);
    setBestCombo(recordBestCombo(peakComboRef.current));
  }, [state]);

  const prevVatCountRef = useRef(0);
  const prevPhaseRef = useRef<string>('playing');
  
  // Initialize game once. Do NOT depend on `state` here: tick() calls
  // setState every frame, so a `state` dep would re-run this effect and
  // call init_game() every frame, resetting score/hand/shelf and making
  // every fired coin vanish before the player can see it.
  useEffect(() => {
    if (isInitialized) {
      call('init_game', {});
    }
  }, [isInitialized, call]);
  
  // Game loop
  const tick = useCallback((dt: number) => {
    if (!state || state.phase !== 'playing') return;

    const currentInput = input;

    // Reset fire immediately so it only fires once per keypress
    if (currentInput.fire) {
      setInput(prev => ({ ...prev, fire: false }));
    }

    const result = call('tick_game', dt, currentInput) as SlimeCoinRenderState;
    if (result) {
      setRenderState(result);

      // Sound: vat collects and phase transitions
      const vatCount = result.vat_coins?.length ?? prevVatCountRef.current;
      if (vatCount > prevVatCountRef.current) {
        sound.playCollect(result.combo_count ?? 0);
      }
      if ((result.combo_count ?? 0) > peakComboRef.current) {
        peakComboRef.current = result.combo_count ?? 0;
      }
      prevVatCountRef.current = vatCount;
      if (result.phase !== prevPhaseRef.current) {
        if (result.phase === 'card_select') sound.playCardOffer();
        prevPhaseRef.current = result.phase;
      }

      // Sync v0.3 fields into game state
      setState(prev => prev ? {
        ...prev,
        score: result.score,
        score_rate: result.score_rate,
        hand_in: result.hand_in,
        tokens: result.tokens ?? prev.tokens,
        shot_queue: result.shot_queue ?? prev.shot_queue,
        exchanges_used: result.exchanges_used ?? prev.exchanges_used,
      } : prev);

      // Check for phase transition
      if (result.phase === 'card_select') {
        setState(prev => prev ? { ...prev, phase: 'card_select', offered_cards: result.offered_cards ?? [], last_recap: buildRoundRecap(result) } : prev);
      } else if (result.phase === 'run_end') {
        sound.playRunEnd(result.score >= state.target_score);
        setState(prev => prev ? { ...prev, phase: 'run_end' } : prev);
      }
    }
  }, [state, input, call, setState]);
  
  useGameLoop(tick);
  
  // Keyboard input
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!state || state.phase !== 'playing') return;

      switch (e.key) {
        case 'ArrowLeft':
          e.preventDefault();
          // Left arrow fires from RIGHT shooter, coin travels LEFT
          fire('left');
          break;
        case 'ArrowRight':
          e.preventDefault();
          // Right arrow fires from LEFT shooter, coin travels RIGHT
          fire('right');
          break;
        case ' ':
          e.preventDefault();
          // Space repeats the last shot direction
          fire(lastSideRef.current);
          break;
        case 'p':
        case 'P':
          setShowPocketPicker(true);
          break;
        case 'Escape':
          setShowPocketPicker(false);
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [state, fire]);
  
  const handleSelectCard = useCallback((cardId: string) => {
    call('select_card', cardId);
    sound.playCardPick();
    // Lua advances the round (or ends the run) inside select_card — pull the
    // authoritative phase/round back so the tick loop resumes correctly.
    const summary = call('get_state_summary') as {
      phase: SlimeCoinGameState['phase'];
      round?: number;
      score?: number;
      target_score?: number;
      hand_in?: number;
    } | null;
    setState(prev => prev ? {
      ...prev,
      selected_card: cardId,
      phase: summary?.phase ?? 'playing',
      round: summary?.round ?? prev.round,
      score: summary?.score ?? prev.score,
      target_score: summary?.target_score ?? prev.target_score,
      hand_in: summary?.hand_in ?? prev.hand_in,
      offered_cards: [],
    } : prev);
    if (summary?.phase === 'run_end') {
      sound.playRunEnd((summary?.score ?? 0) >= (summary?.target_score ?? 0));
    }
    prevPhaseRef.current = summary?.phase ?? 'playing';
  }, [call, setState]);
  
  const handleSelectPocketCoin = useCallback((coinType: string) => {
    setState(prev => prev ? { ...prev, pocket_coin_type: coinType } : prev);
    setShowPocketPicker(false);
    sound.playUiConfirm();
  }, [setState]);
  
  const handleRestart = useCallback(() => {
    call('init_game', {});
    prevVatCountRef.current = 0;
    prevPhaseRef.current = 'playing';
    peakComboRef.current = 0;
    setState(buildInitialState(session));
    setRenderState(null);
    sound.playUiConfirm();
  }, [call, session, setState]);

  const handleNewGame = useCallback(() => {
    sound.unlock();
    sound.playUiConfirm();
    if (!hasOnboarded) triggerPrimer();
    setShowTitle(false);
  }, [hasOnboarded, triggerPrimer]);

  const handlePrimerBegin = useCallback(() => {
    writeSave('slime_coin_tutorial_seen', true);
    sound.unlock();
    sound.playUiConfirm();
    completePrimer();
  }, [completePrimer]);

  const toggleSound = useCallback(() => {
    const next = !soundMuted;
    setSoundMuted(next);
    sound.setEnabled(!next);
  }, [soundMuted]);
  
  if (showTitle) {
    return (
      <GameShell
        gameLabel="SLIME COIN"
        gameId="slime_coin"
        mode={mode}
        arcadeBaseUrl={arcadeBaseUrl}
        footer={
          <MoreGamesByMe
            mode={mode}
            currentGameId="slime_coin"
            games={STANDALONE_BUILD_GAMES}
            onSelectGame={navigateTo}
            arcadeBaseUrl={arcadeBaseUrl}
          />
        }
      >
        <TitleScreen
          title="SlimeCoin"
          tagline="Real-time coin pusher"
          pitch={SLIME_COIN_BLURB}
          menuItems={[
            { id: 'new-game', label: 'New Game', variant: 'primary', onClick: handleNewGame },
          ]}
        />
      </GameShell>
    );
  }

  if (!isInitialized || !state) {
    return (
      <GameShell
        gameLabel="SLIME COIN"
        gameId="slime_coin"
        mode={mode}
        arcadeBaseUrl={arcadeBaseUrl}
        footer={
          <MoreGamesByMe
            mode={mode}
            currentGameId="slime_coin"
            games={STANDALONE_BUILD_GAMES}
            onSelectGame={navigateTo}
            arcadeBaseUrl={arcadeBaseUrl}
          />
        }
      >
        <div className="game-loading sc-loading">Loading SlimeCoin…</div>
      </GameShell>
    );
  }
  
  return (
    <GameShell
      gameLabel="SLIME COIN"
      gameId="slime_coin"
      statusArea={
        <div className="sc-header">
          <Badge label={`Round ${state.round}/${state.total_rounds}`} variant="accent" />
          <div className="sc-score-track" title="Score toward this round's target">
            <StatBar
              label={`Score ${state.score}/${state.target_score}`}
              value={state.score}
              max={state.target_score}
              color="var(--green)"
              showValue={false}
            />
          </div>
          <Badge
            label={`Rate ×${state.score_rate.toFixed(1)}`}
            variant={state.score_rate > 1 ? 'amber' : 'muted'}
          />
          <Badge
            label={`Hand ${state.hand_in}`}
            variant={state.hand_in === 0 ? 'red' : 'green'}
          />
          <Badge label={`Tokens ${state.tokens}`} variant="green" />
          <button
            type="button"
            className="sc-mute-btn"
            onClick={toggleSound}
            title={soundMuted ? 'Unmute Audio' : 'Mute Audio'}
            aria-label={soundMuted ? 'Unmute Audio' : 'Mute Audio'}
          >
            {soundMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
          </button>
        </div>
      }
      footer={
        <>
          <div className="sc-footer">
            <span>← fire left · → fire right · P pocket coins</span>
          </div>
          <MoreGamesByMe
            mode={mode}
            currentGameId="slime_coin"
            games={STANDALONE_BUILD_GAMES}
            onSelectGame={navigateTo}
            arcadeBaseUrl={arcadeBaseUrl}
          />
        </>
      }
    >
      {showPrimer && <CoinPrimer onBegin={handlePrimerBegin} />}

      <div className="sc-main">
        <BoardCanvas
          renderState={renderState}
          onShoot={fire}
        />
      </div>

      {state.phase === 'playing' && state.hand_in === 0 && state.exchanges_used < 3 && (
        <div className="sc-exchange">
          <button
            className="btn-exchange"
            onClick={() => {
              const result = call('exchange') as {
                success?: boolean; error?: string;
                tokens: number; hand_in: number; exchanges_used: number;
              } | null;
              if (result?.success) {
                sound.playExchange();
                setState(prev => prev ? {
                  ...prev,
                  tokens: result.tokens,
                  hand_in: result.hand_in,
                  exchanges_used: result.exchanges_used,
                } : prev);
              }
            }}
          >
            Exchange ({state.exchanges_used ?? 0}/3) — Cost: {
              exchangeCost(state.exchanges_used ?? 0)
            } tokens
          </button>
        </div>
      )}

      {state.phase === 'card_select' && state.last_recap && (
        <RoundRecap recap={state.last_recap} />
      )}

      {state.phase === 'card_select' && state.offered_cards.length > 0 && (
        <ShopModal
          offeredCards={state.offered_cards}
          tokens={state.tokens ?? 0}
          onSelectCard={handleSelectCard}
          onPurchase={(itemId) => {
            const result = buyShopItem(call, itemId);
            if (result.ok) {
              sound.playExchange();
              setState(prev => prev ? {
                ...prev,
                tokens: result.tokens,
                pocket_coins: result.pocketCoins ?? prev.pocket_coins,
                max_hand_in: result.maxHandIn ?? prev.max_hand_in,
              } : prev);
            }
          }}
        />
      )}
      
      {showPocketPicker && (
        <PocketPicker
          pocketCoins={state.pocket_coins}
          onSelect={handleSelectPocketCoin}
          onClose={() => setShowPocketPicker(false)}
        />
      )}
      
      {state.phase === 'run_end' && (
        <div className="sc-modal-overlay">
          <EndStateScreen
            won={state.score >= state.target_score}
            headline={state.score >= state.target_score ? 'Vat Overflowing' : 'Run Complete'}
            flavorLine={
              state.score >= state.target_score
                ? 'The pusher paid out — final target cleared.'
                : 'The shelf went quiet before the final target fell.'
            }
            stats={[
              { label: 'Final Score', value: state.score },
              { label: 'Best Score', value: bestScore },
              { label: 'Best Combo', value: bestCombo },
              { label: 'Final Target', value: state.target_score },
              { label: 'Rounds', value: state.total_rounds },
              { label: 'Tokens Banked', value: state.tokens },
              { label: 'Chips Owned', value: state.owned_chips.length },
            ]}
            onRestart={handleRestart}
            restartLabel="New Run"
          />
        </div>
      )}
    </GameShell>
  );
}
