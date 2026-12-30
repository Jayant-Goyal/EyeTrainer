import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface Props {
  value: string;
  size?: number;
  className?: string;
}

export const QrCodeBox: React.FC<Props> = ({ value, size = 180, className = '' }) => {
  const [dataUrl, setDataUrl] = useState<string>('');
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    setError(false);
    QRCode.toDataURL(value, {
      width: size * 2,
      margin: 1,
      color: { dark: '#000000', light: '#ffffff' },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) {
          setDataUrl('');
          setError(true);
        }
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  if (error) {
    return (
      <div
        style={{ width: size, height: size }}
        className={`border border-black dark:border-white bg-neutral-100 dark:bg-neutral-900 flex items-center justify-center text-[11px] font-mono uppercase tracking-wider p-4 text-center ${className}`}
      >
        QR unavailable — use code
      </div>
    );
  }

  if (!dataUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className={`bg-neutral-200 dark:bg-neutral-800 border border-black dark:border-white animate-pulse ${className}`}
      />
    );
  }

  return (
    <div className={`inline-block p-2 bg-white border border-black dark:border-white corner-ticks ${className}`}>
      <img src={dataUrl} width={size} height={size} alt="QR pairing code" className="block" />
    </div>
  );
};
