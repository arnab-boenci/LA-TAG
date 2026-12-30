import { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';

interface BarcodeSvgProps {
  value: string;
  height?: number;
  width?: number;
  fontSize?: number;
  className?: string;
}

export function BarcodeSvg({
  value,
  height = 54,
  width = 2.1,
  fontSize = 15,
  className = '',
}: BarcodeSvgProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    const el = svgRef.current;
    if (!el || !value) return;
    try {
      JsBarcode(el, value, {
        format: 'CODE128',
        width,
        height,
        displayValue: true,
        font: 'IBM Plex Mono, monospace',
        fontOptions: 'bold',
        fontSize,
        textMargin: 3,
        margin: 0,
        background: '#FFFFFF',
        lineColor: '#000000',
      });
    } catch {
      // keep previous SVG state if transient invalid input occurs
    }
  }, [value, height, width, fontSize]);

  return (
    <svg
      ref={svgRef}
      role="img"
      aria-label={`Barcode ${value}`}
      className={`max-w-full h-auto block ${className}`}
      shapeRendering="crispEdges"
    />
  );
}
