import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';

interface UpiQrCodeProps {
  upiUri: string;
  size?: number;
}

export function UpiQrCode({ upiUri, size = 220 }: UpiQrCodeProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setFailed(false);
    if (!canvasRef.current || !upiUri) return;

    QRCode.toCanvas(canvasRef.current, upiUri, {
      width: size,
      margin: 1,
      color: { dark: '#000000', light: '#ffffff' },
      errorCorrectionLevel: 'M',
    }).catch(() => {
      if (active) setFailed(true);
    });

    return () => {
      active = false;
    };
  }, [upiUri, size]);

  if (failed) {
    return (
      <div
        className="inline-block bg-white p-3 rounded-2xl my-2"
        aria-label="UPI payment QR code"
      >
        <img
          src={`https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(upiUri)}`}
          alt="UPI payment QR code"
          width={size}
          height={size}
          className="block rounded-lg"
        />
      </div>
    );
  }

  return (
    <div
      className="inline-block bg-white p-3 rounded-2xl my-2 shadow-lg"
      aria-label="UPI payment QR code"
    >
      <canvas ref={canvasRef} className="block max-w-full rounded-lg" />
    </div>
  );
}
