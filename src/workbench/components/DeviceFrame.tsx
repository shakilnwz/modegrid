import type { ReactNode } from 'react';
import { type FrameStyle, getFrameChromeDimensions } from '../../shared/devices';

interface DeviceFrameProps {
  frameStyle: FrameStyle;
  showFrames: boolean;
  width: number;
  height: number;
  children: ReactNode;
}

export function DeviceFrame({
  frameStyle,
  showFrames,
  width,
  height,
  children,
}: DeviceFrameProps) {
  const chrome = getFrameChromeDimensions(frameStyle, showFrames);
  const outerWidth = width + chrome.left + chrome.right;
  const screenOuterHeight = height + chrome.top + chrome.bottom;

  if (!showFrames) {
    return (
      <div
        className="relative overflow-hidden"
        style={{
          width: outerWidth,
          height: screenOuterHeight,
          padding: `${chrome.top}px ${chrome.right}px ${chrome.bottom}px ${chrome.left}px`,
          borderRadius: chrome.outerRadius,
          background: 'var(--mg-border-strong)',
          boxShadow: 'var(--mg-shadow-device)',
        }}
      >
        <div
          className="relative overflow-hidden bg-white"
          style={{
            width,
            height,
            borderRadius: chrome.innerRadius,
          }}
        >
          {children}
        </div>
      </div>
    );
  }

  return (
    <div
      className="relative flex flex-col items-center select-none"
      style={{
        width: outerWidth,
        height: screenOuterHeight + chrome.chinHeight,
      }}
    >
      {/* Display shell */}
      <div
        className="relative"
        style={{
          width: outerWidth,
          height: screenOuterHeight,
          padding: `${chrome.top}px ${chrome.right}px ${chrome.bottom}px ${chrome.left}px`,
          borderRadius:
            frameStyle === 'laptop'
              ? `${chrome.outerRadius}px ${chrome.outerRadius}px 6px 6px`
              : chrome.outerRadius,
          background: 'linear-gradient(165deg, #2c2c32 0%, #1a1a1e 55%, #131316 100%)',
          boxShadow:
            frameStyle === 'laptop' || frameStyle === 'desktop'
              ? 'var(--mg-shadow-device), inset 0 0 0 1px rgba(255,255,255,0.14)'
              : 'var(--mg-shadow-device), inset 0 0 0 1px rgba(255,255,255,0.16), inset 0 1px 1px rgba(255,255,255,0.18)',
        }}
      >
        {/* Dynamic Island pill */}
        {frameStyle === 'phone-island' && (
          <div
            className="pointer-events-none absolute left-1/2 z-20 flex -translate-x-1/2 items-center justify-end px-2"
            style={{
              top: chrome.top + 8,
              width: 78,
              height: 20,
              borderRadius: 999,
              background: '#0b0b0d',
              boxShadow: '0 0 0 0.5px rgba(255,255,255,0.08)',
            }}
          >
            <span
              className="block rounded-full"
              style={{
                width: 7,
                height: 7,
                background: 'radial-gradient(circle at 35% 35%, #2f3b54 0%, #0e1320 65%, #050507 100%)',
                boxShadow: 'inset 0 0 0 0.5px rgba(255,255,255,0.18)',
              }}
            />
          </div>
        )}

        {/* Classic phone top speaker + bottom home ring */}
        {frameStyle === 'phone-classic' && (
          <>
            <div
              className="pointer-events-none absolute left-1/2 z-20 flex -translate-x-1/2 items-center gap-2"
              style={{ top: 18 }}
            >
              <span
                className="block rounded-full"
                style={{ width: 6, height: 6, background: '#0e1320', border: '0.5px solid rgba(255,255,255,0.15)' }}
              />
              <span
                className="block rounded-full"
                style={{ width: 42, height: 4, background: 'rgba(255,255,255,0.16)' }}
              />
            </div>
            <div
              className="pointer-events-none absolute left-1/2 z-20 -translate-x-1/2 rounded-full"
              style={{
                bottom: 10,
                width: 28,
                height: 28,
                border: '1.5px solid rgba(255,255,255,0.18)',
                background: 'rgba(0,0,0,0.25)',
              }}
            />
          </>
        )}

        {/* Tablet camera dot */}
        {frameStyle === 'tablet' && (
          <div
            className="pointer-events-none absolute left-1/2 z-20 -translate-x-1/2 rounded-full"
            style={{
              top: 7,
              width: 6,
              height: 6,
              background: '#0f141e',
              boxShadow: '0 0 0 0.5px rgba(255,255,255,0.16)',
            }}
          />
        )}

        {/* Laptop webcam + subtle indicator */}
        {frameStyle === 'laptop' && (
          <div
            className="pointer-events-none absolute left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5"
            style={{ top: 7 }}
          >
            <span
              className="block rounded-full"
              style={{
                width: 7,
                height: 7,
                background: 'radial-gradient(circle at 35% 35%, #2b3446, #0a0c10)',
                boxShadow: '0 0 0 0.5px rgba(255,255,255,0.15)',
              }}
            />
          </div>
        )}

        {/* Viewport cutout */}
        <div
          className="relative overflow-hidden bg-white"
          style={{
            width,
            height,
            borderRadius: chrome.innerRadius,
            boxShadow: 'inset 0 0 0 0.5px rgba(255,255,255,0.08)',
          }}
        >
          {children}
        </div>
      </div>

      {/* MacBook unibody chin */}
      {frameStyle === 'laptop' && chrome.chinHeight > 0 && (
        <div
          className="relative flex items-start justify-center"
          style={{
            width: outerWidth,
            height: chrome.chinHeight,
            borderRadius: '0 0 14px 14px',
            background: 'linear-gradient(180deg, #4b4b53 0%, #34343a 45%, #222227 100%)',
            boxShadow:
              '0 14px 28px -8px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.28), inset 0 -1px 0 rgba(0,0,0,0.45)',
          }}
        >
          <div
            style={{
              width: Math.max(84, Math.round(outerWidth * 0.14)),
              height: 7,
              borderRadius: '0 0 6px 6px',
              background: 'linear-gradient(180deg, #1d1d21 0%, #2a2a30 100%)',
              boxShadow: 'inset 0 -0.5px 0 rgba(255,255,255,0.18)',
            }}
          />
        </div>
      )}

      {/* Desktop Studio Display stand */}
      {frameStyle === 'desktop' && chrome.chinHeight > 0 && (
        <div
          className="relative flex flex-col items-center"
          style={{ width: outerWidth, height: chrome.chinHeight }}
        >
          <div
            style={{
              width: Math.max(96, Math.round(outerWidth * 0.1)),
              height: 22,
              background: 'linear-gradient(180deg, #3c3c42 0%, #52525a 65%, #37373d 100%)',
              boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.4)',
            }}
          />
          <div
            style={{
              width: Math.max(180, Math.round(outerWidth * 0.2)),
              height: 6,
              borderRadius: '4px 4px 2px 2px',
              background: 'linear-gradient(180deg, #5a5a63 0%, #313137 100%)',
              boxShadow: '0 8px 18px rgba(0,0,0,0.3)',
            }}
          />
        </div>
      )}
    </div>
  );
}
