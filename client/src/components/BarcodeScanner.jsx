import { useEffect, useRef, useState } from 'react';
import Modal from './Modal';

export default function BarcodeScanner({ open, onClose, onScan }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const loopRef = useRef(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return undefined;

    let cancelled = false;

    async function start() {
      setError('');

      if (!('BarcodeDetector' in window)) {
        setError('Camera scanning needs Chrome or Edge. You can also scan into the search bar with a USB scanner.');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        const video = videoRef.current;
        video.srcObject = stream;
        await video.play();

        const detector = new BarcodeDetector({
          formats: ['code_128', 'ean_13', 'ean_8', 'code_39', 'qr_code'],
        });

        const tick = async () => {
          if (cancelled || !videoRef.current) return;
          try {
            const codes = await detector.detect(videoRef.current);
            if (codes.length > 0) {
              onScan(codes[0].rawValue);
              onClose();
              return;
            }
          } catch {
            // ignore per-frame detection errors
          }
          loopRef.current = requestAnimationFrame(tick);
        };

        loopRef.current = requestAnimationFrame(tick);
      } catch (err) {
        setError(err.message || 'Could not access camera');
      }
    }

    start();

    return () => {
      cancelled = true;
      if (loopRef.current) cancelAnimationFrame(loopRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [open, onClose, onScan]);

  return (
    <Modal open={open} onClose={onClose} title="Scan barcode">
      <div className="space-y-4">
        <p className="text-sm text-on-surface-variant">
          Point the camera at a product barcode label.
        </p>
        <div className="aspect-[4/3] bg-black rounded-xl overflow-hidden">
          <video ref={videoRef} className="w-full h-full object-cover" playsInline muted />
        </div>
        {error && (
          <p className="text-sm text-error">{error}</p>
        )}
      </div>
    </Modal>
  );
}
