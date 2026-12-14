// Kroo, la mascota de KROOPY y la cara de KROO (bolita lima con orejas), dibujado con
// @bible-strong/avatar-react (MIT) a partir de src/assets/kroo.avatar.json.
import { createAvatar, type AvatarHandle } from '@bible-strong/avatar-react';
import { Component, forwardRef, useImperativeHandle, useRef, type CSSProperties, type ReactNode } from 'react';
import character from '../assets/kroo.avatar.json';

const Avatar = createAvatar(character);

/** Si la mascota fallara por cualquier motivo, se muestra una bolita lima en su lugar y la app sigue. */
class Safe extends Component<{ size: number; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    const s = this.props.size * 0.8;
    return <span style={{ width: s, height: s, borderRadius: '50%', background: '#d4f53c', border: '3px solid #0b0f14', display: 'block' }} />;
  }
}

export type MascotState =
  | 'idle'
  | 'listening'
  | 'streaming'
  | 'dictating'
  | 'failed'
  | 'confused'
  | 'searching'
  | 'happy'
  | 'excited'
  | 'celebrate'
  | 'proud'
  | 'working'
  | 'thinking'
  | 'waiting'
  | 'sleeping'
  | 'curious'
  | 'writing'
  | 'approving';

export interface MascotHandle {
  poke: (g?: 'nod' | 'bounce' | 'spin') => void;
}

interface Props {
  state?: MascotState;
  size?: number;
  followPointer?: boolean;
  settleAfterMs?: number;
  className?: string;
  style?: CSSProperties;
  label?: string;
}

export const Mascot = forwardRef<MascotHandle, Props>(function Mascot(
  { state = 'idle', size = 96, followPointer, settleAfterMs, className, style, label = 'KROO' },
  ref,
) {
  const handle = useRef<AvatarHandle>(null);
  useImperativeHandle(ref, () => ({ poke: (g = 'bounce') => handle.current?.poke(g) }), []);
  return (
    <button
      type="button"
      className={`mascot ${className ?? ''}`}
      style={{ width: size, height: size, ...style }}
      aria-label={label}
      title={label}
      onClick={() => handle.current?.poke('bounce')}
    >
      <Safe size={size}>
        <Avatar
          ref={handle}
          state={state}
          size={size}
          followPointer={followPointer}
          settleAfterMs={settleAfterMs}
          ariaLabel={label}
        />
      </Safe>
    </button>
  );
});
