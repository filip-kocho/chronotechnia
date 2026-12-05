import { Music, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useState } from 'react';
import { isMusicOn, setMusicOn } from './music';
import { AUDIO_CHANGE_EVENT, isMuted, playCoin, setMuted } from './sound';

/** Designer request 2026-12-04: one button for the ambient music, one for the table sounds. */
export function AudioToggles({ className = '' }: { className?: string }) {
  const [music, setMusic] = useState(isMusicOn);
  const [muted, setMutedState] = useState(isMuted);
  // Another set of these buttons may change the setting: follow it.
  useEffect(() => {
    const sync = () => {
      setMusic(isMusicOn());
      setMutedState(isMuted());
    };
    window.addEventListener(AUDIO_CHANGE_EVENT, sync);
    return () => window.removeEventListener(AUDIO_CHANGE_EVENT, sync);
  }, []);
  return (
    <div className={`flex items-center gap-2 ${className}`} role="group" aria-label="Audio">
      <button
        className={`btn-icon relative ${music ? 'btn-sm-on' : ''}`}
        onClick={() => {
          setMusicOn(!music);
          setMusic(!music);
        }}
        aria-pressed={music}
        title={music ? 'Music: on' : 'Music: off'}
        aria-label="Music"
      >
        <Music size={15} className={music ? '' : 'opacity-50'} />
        {!music && <span aria-hidden className="audio-off-slash" />}
      </button>
      <button
        className={`btn-icon ${muted ? '' : 'btn-sm-on'}`}
        onClick={() => {
          setMuted(!muted);
          setMutedState(!muted);
          if (muted) playCoin();
        }}
        aria-pressed={!muted}
        title={muted ? 'Sound effects: off' : 'Sound effects: on'}
        aria-label="Sound effects"
      >
        {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
      </button>
    </div>
  );
}
