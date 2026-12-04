import type { JSX } from 'preact';
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { ControlAction, PrivacyMode } from '../types';

interface TelltaleControlProps {
  mode: PrivacyMode;
  onControl: (action: ControlAction) => Promise<void>;
}

const HOLD_DURATION_MS = 2000;

interface HoldState {
  isHolding: boolean;
  progress: number;
  begin: () => void;
  cancel: () => void;
}

/** Shared 2-second press-and-hold timer for in-car privacy state changes. */
function useHoldAction(onComplete: () => void, disabled = false): HoldState {
  const [progress, setProgress] = useState<number>(0);
  const [isHolding, setIsHolding] = useState<boolean>(false);
  const holdStartRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const triggeredRef = useRef<boolean>(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const cancel = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    holdStartRef.current = null;
    triggeredRef.current = false;
    setIsHolding(false);
    setProgress(0);
  }, []);

  useEffect(() => cancel, [cancel]);

  useEffect(() => {
    if (disabled) cancel();
  }, [disabled, cancel]);

  const begin = useCallback(() => {
    if (disabled || holdStartRef.current !== null) return;
    triggeredRef.current = false;
    holdStartRef.current = performance.now();
    setIsHolding(true);

    const step = (now: number) => {
      if (holdStartRef.current === null) return;
      const elapsed = now - holdStartRef.current;
      const ratio = Math.min(1, elapsed / HOLD_DURATION_MS);
      setProgress(ratio);
      if (ratio >= 1 && !triggeredRef.current) {
        triggeredRef.current = true;
        cancel();
        onCompleteRef.current();
        return;
      }
      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
  }, [disabled, cancel]);

  return { isHolding, progress, begin, cancel };
}

function holdInputHandlers(hold: HoldState) {
  return {
    onPointerDown: (e: JSX.TargetedPointerEvent<HTMLButtonElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      hold.begin();
    },
    onPointerUp: hold.cancel,
    onPointerCancel: hold.cancel,
    onLostPointerCapture: hold.cancel,
    onKeyDown: (e: JSX.TargetedKeyboardEvent<HTMLButtonElement>) => {
      if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
        e.preventDefault();
        hold.begin();
      }
    },
    onKeyUp: (e: JSX.TargetedKeyboardEvent<HTMLButtonElement>) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        hold.cancel();
      }
    },
  };
}

export function TelltaleControl({ mode, onControl }: TelltaleControlProps) {
  // Pre-selected privacy style when engaging Unfollow (full cut-off vs discreet city-level).
  const [preferDiscreet, setPreferDiscreet] = useState<boolean>(mode === 'discreet');
  // In-car confirmation prompt when loosening from full Unfollow to Discreet city-level.
  const [confirmLoosenDiscreet, setConfirmLoosenDiscreet] = useState<boolean>(false);

  useEffect(() => {
    if (mode === 'discreet') {
      setPreferDiscreet(true);
      setConfirmLoosenDiscreet(false);
    } else if (mode === 'unfollow') {
      setPreferDiscreet(false);
    } else {
      setConfirmLoosenDiscreet(false);
    }
  }, [mode]);

  const isPrivacyActive = mode === 'unfollow' || mode === 'discreet';

  const activateHold = useHoldAction(
    () => void onControl(preferDiscreet ? 'unfollow_discreet' : 'unfollow_on'),
    isPrivacyActive,
  );
  const resumeHold = useHoldAction(
    () => void onControl('unfollow_off'),
    !isPrivacyActive,
  );
  const loosenHold = useHoldAction(() => {
    setConfirmLoosenDiscreet(false);
    setPreferDiscreet(true);
    void onControl('unfollow_discreet');
  }, !confirmLoosenDiscreet);

  const handleDiscreetToggle = (checked: boolean) => {
    if (mode === 'unfollow' && checked) {
      // Loosening from full cut-off to city-level sharing requires in-car confirmation.
      setConfirmLoosenDiscreet(true);
      return;
    }
    setConfirmLoosenDiscreet(false);
    setPreferDiscreet(checked);
    // Tightening (discreet -> unfollow) applies immediately when protection is active.
    if (isPrivacyActive && !checked) {
      void onControl('unfollow_on');
    }
  };

  const radius = 23;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - (isPrivacyActive ? 1 : activateHold.progress));

  const smallR = 8;
  const smallC = 2 * Math.PI * smallR;

  return (
    <section class="panel control-panel" aria-label="Telltale Privacy Control">
      <header class="panel-header compact-header">
        <div class="panel-title-group">
          <span class="panel-eyebrow">DRIVER CONTROL (UID 200)</span>
          <h2 class="panel-title">Telltale Cut-Off</h2>
        </div>
        <span class={`status-pill ${isPrivacyActive ? 'pill-accent' : 'pill-neutral'}`}>
          {mode === 'unfollow'
            ? 'UNFOLLOW ON'
            : mode === 'discreet'
              ? 'DISCREET ON'
              : 'SHARING'}
        </span>
      </header>

      <div class="telltale-action-row">
        {!isPrivacyActive ? (
          <button
            type="button"
            class={`hold-unfollow-btn ${activateHold.isHolding ? 'is-holding' : ''}`}
            data-testid="hold-activate-unfollow-btn"
            {...holdInputHandlers(activateHold)}
            aria-label="Hold for 2 seconds to activate Unfollow privacy cut-off"
          >
            <svg class="hold-ring-svg" viewBox="0 0 56 56" aria-hidden="true">
              <circle cx="28" cy="28" r={radius} stroke="#1E293B" stroke-width="3.5" fill="none" />
              <circle
                cx="28"
                cy="28"
                r={radius}
                stroke="#38BDF8"
                stroke-width="3.5"
                fill="none"
                stroke-linecap="round"
                stroke-dasharray={circumference}
                stroke-dashoffset={dashOffset}
                transform="rotate(-90 28 28)"
              />
              {/* Telltale lamp icon */}
              <path
                d="M28 21C23.5 21 19.8 23.8 18.4 28C19.8 32.2 23.5 35 28 35C32.5 35 36.2 32.2 37.6 28C36.2 23.8 32.5 21 28 21Z"
                stroke="#E2E8F0"
                stroke-width="1.6"
                fill="none"
              />
              <line
                x1="20"
                y1="36"
                x2="36"
                y2="20"
                stroke="#38BDF8"
                stroke-width="1.8"
                stroke-linecap="round"
              />
            </svg>
            <div class="hold-btn-copy">
              <span class="hold-btn-title">
                {activateHold.isHolding
                  ? `Hold… ${((1 - activateHold.progress) * 2).toFixed(1)}s`
                  : preferDiscreet
                    ? 'Hold 2s for Discreet Unfollow'
                    : 'Hold 2s to Activate Unfollow'}
              </span>
              <span class="hold-btn-sub">
                Revokes open cloud handles at /dev/location · Keeps SOS &amp; in-car nav
              </span>
            </div>
          </button>
        ) : (
          <div class="active-unfollow-card">
            <div class="active-unfollow-status">
              <span class="telltale-lamp-dot" aria-hidden="true" />
              <div>
                <div class="active-unfollow-title">
                  {mode === 'discreet'
                    ? 'Discreet Mode Active (City Precision)'
                    : 'Unfollow Active (Cloud Cut Off)'}
                </div>
                <div class="active-unfollow-sub">
                  {mode === 'discreet'
                    ? 'Owner app sees ~11 km city area · Navigation stays exact · SOS armed'
                    : "Zero coordinates leave to a carmaker's cloud · Navigation stays exact · SOS armed"}
                </div>
              </div>
            </div>
            <button
              type="button"
              class={`hold-resume-btn ${resumeHold.isHolding ? 'is-holding' : ''}`}
              data-testid="hold-resume-sharing-btn"
              title="In-car confirmation: hold 2s to re-enable location sharing"
              aria-label="Hold for 2 seconds to confirm in-car and resume sharing"
              {...holdInputHandlers(resumeHold)}
            >
              <svg class="hold-mini-ring" viewBox="0 0 22 22" aria-hidden="true">
                <circle cx="11" cy="11" r={smallR} stroke="#1E293B" stroke-width="2.4" fill="none" />
                <circle
                  cx="11"
                  cy="11"
                  r={smallR}
                  stroke="#38BDF8"
                  stroke-width="2.4"
                  fill="none"
                  stroke-linecap="round"
                  stroke-dasharray={smallC}
                  stroke-dashoffset={smallC * (1 - resumeHold.progress)}
                  transform="rotate(-90 11 11)"
                />
              </svg>
              <span>
                {resumeHold.isHolding
                  ? `Hold ${((1 - resumeHold.progress) * 2).toFixed(1)}s`
                  : 'Hold 2s to Resume'}
              </span>
            </button>
          </div>
        )}
      </div>

      <div class="discreet-toggle-row">
        <label class="toggle-label" for="discreet-mode-switch">
          <span class="toggle-title">Discreet mode (city-level only)</span>
          <span class="toggle-desc">
            Shares coarse ~11 km city coordinates instead of freezing updates abruptly
          </span>
        </label>
        <button
          id="discreet-mode-switch"
          type="button"
          role="switch"
          aria-checked={preferDiscreet}
          class={`switch-control ${preferDiscreet ? 'is-on' : ''}`}
          onClick={() => handleDiscreetToggle(!preferDiscreet)}
        >
          <span class="switch-thumb" />
        </button>
      </div>

      {confirmLoosenDiscreet && mode === 'unfollow' && (
        <div class="in-car-confirm-bar" role="region" aria-label="Confirm loosening privacy mode">
          <span class="in-car-confirm-text">
            In-car confirm: loosen Unfollow to Discreet (~11 km city)?
          </span>
          <div class="in-car-confirm-actions">
            <button
              type="button"
              class={`hold-resume-btn ${loosenHold.isHolding ? 'is-holding' : ''}`}
              data-testid="hold-confirm-discreet-btn"
              {...holdInputHandlers(loosenHold)}
            >
              <span>
                {loosenHold.isHolding
                  ? `Hold ${((1 - loosenHold.progress) * 2).toFixed(1)}s`
                  : 'Hold 2s to Switch'}
              </span>
            </button>
            <button
              type="button"
              class="compact-action-btn btn-subtle"
              onClick={() => setConfirmLoosenDiscreet(false)}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
