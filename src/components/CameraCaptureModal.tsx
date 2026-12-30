import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, RotateCcw, Upload, X } from 'lucide-react';

interface CameraCaptureModalProps {
  onCapture: (file: File) => void;
  onClose: () => void;
}

export function CameraCaptureModal({
  onCapture,
  onClose,
}: CameraCaptureModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const [facing, setFacing] = useState<'environment' | 'user'>('environment');

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setReady(false);
  }, []);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user') => {
      stopStream();
      setError('');

      if (!navigator.mediaDevices?.getUserMedia) {
        setError(
          'Live camera is not available in this browser. Use the Upload / Phone Camera button below.'
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1600 },
            height: { ideal: 1200 },
          },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setReady(true);
      } catch {
        setError(
          'Camera access was blocked or unavailable. You can still take or choose a photo below.'
        );
      }
    },
    [stopStream]
  );

  useEffect(() => {
    startCamera(facing);
    return () => {
      stopStream();
    };
  }, [facing, startCamera, stopStream]);

  const handleCapture = () => {
    const video = videoRef.current;
    if (!video || !ready) return;

    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 720;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, width, height);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `slip-${Date.now()}.jpg`, {
          type: 'image/jpeg',
        });
        stopStream();
        onCapture(file);
      },
      'image/jpeg',
      0.9
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Capture Slip Photo"
    >
      <div className="bg-white rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl border border-zinc-200">
        <div className="px-4 py-3 border-b border-zinc-100 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Camera className="w-4 h-4 text-zinc-900" />
            <h3
              className="text-sm font-bold text-zinc-900"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Capture Slip Image
            </h3>
          </div>
          <button
            type="button"
            onClick={() => {
              stopStream();
              onClose();
            }}
            aria-label="Close camera"
            className="w-8 h-8 flex items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          {error ? (
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-6 text-center space-y-3">
              <p className="text-sm text-zinc-700">{error}</p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[42px] px-4 rounded-lg bg-[#111111] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-zinc-800 cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                Open Phone Camera / Upload
              </button>
            </div>
          ) : (
            <div className="relative rounded-xl overflow-hidden bg-zinc-950 aspect-[4/3] flex items-center justify-center">
              <video
                ref={videoRef}
                playsInline
                muted
                className="w-full h-full object-cover"
              />
              {!ready && (
                <span className="absolute text-xs text-zinc-300">
                  Starting camera...
                </span>
              )}
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) {
                stopStream();
                onCapture(file);
              }
            }}
          />

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() =>
                setFacing((prev) =>
                  prev === 'environment' ? 'user' : 'environment'
                )
              }
              className="min-h-[40px] px-3 rounded-lg border border-zinc-200 bg-white text-xs font-semibold text-zinc-700 flex items-center gap-1.5 hover:bg-zinc-50 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Flip Camera
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  stopStream();
                  onClose();
                }}
                className="min-h-[40px] px-3.5 rounded-lg border border-zinc-200 bg-white text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
              >
                Cancel
              </button>
              {!error && (
                <button
                  type="button"
                  disabled={!ready}
                  onClick={handleCapture}
                  className="min-h-[40px] px-4 rounded-lg bg-[#111111] text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  Capture &amp; Read
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
