'use client';

import { type CSSProperties, useEffect, useRef } from 'react';
import { CARD_HEIGHT, CARD_WIDTH } from './card-layer';
import { paintCard, paintWithFont } from './paint-card';
import { saveById } from './saves';

/** One sample save as a flat picture: the same cards the landing page flies through. */
export function SaveCard({
  id,
  className,
  style,
}: {
  id: number;
  className?: string;
  style?: CSSProperties;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext('2d');
    if (!element || !context) return;
    return paintWithFont(element, (font) => {
      context.clearRect(0, 0, element.width, element.height);
      paintCard(context, saveById(id), 0, 0, element.width, element.height, font);
    });
  }, [id]);

  return (
    <canvas
      ref={canvas}
      width={440}
      height={(440 * CARD_HEIGHT) / CARD_WIDTH}
      className={className}
      style={style}
      aria-hidden
    />
  );
}
