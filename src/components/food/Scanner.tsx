import { useEffect, useRef, useState, type FormEvent } from 'react';
import { cleanCode, isRealCode, lookupBarcode } from '../../lib/barcode';
import { readEan } from '../../lib/ean';
import { data } from '../../state/data';
import { ui, useUi } from '../../state/ui';
import { CloseIcon, Modal, TorchIcon } from '../ui';

interface Detected {
  rawValue: string;
  format: string;
}
interface Detector {
  detect: (source: HTMLVideoElement) => Promise<Detected[]>;
}
type DetectorClass = { new (options: { formats: string[] }): Detector; getSupportedFormats: () => Promise<string[]> };
const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];

/** The browser's own reader where there is one. Some browsers have the class but cannot read anything with it. */
async function nativeDetector(): Promise<Detector | null> {
  const Native = (globalThis as { BarcodeDetector?: DetectorClass }).BarcodeDetector;
  if (!Native) return null;
  try {
    const formats = (await Native.getSupportedFormats()).filter((f) => FORMATS.includes(f));
    return formats.includes('ean_13') ? new Native({ formats }) : null;
  } catch {
    return null;
  }
}

/** One clear pixel. Without it, Android shows a gray play button until the first picture. */
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

const close = () => ui.set({ scanner: false });

export function Scanner() {
  const open = useUi((s) => s.scanner);
  return <Modal open={open} onClose={close} label="Scan a barcode"><Camera /></Modal>;
}

type View = 'starting' | 'on' | 'paused' | 'blocked' | 'none';
type Search = { code: string; state: 'looking' | 'offline' | 'busy' };

const MESSAGE: Record<Exclude<View, 'on'>, string> = {
  starting: 'Starting the camera.',
  paused: 'The camera is off while you are away.',
  blocked: 'The camera is blocked. Allow it for KINETIX in your browser or phone settings, or type the number below.',
  none: 'No camera here. Type the number below.',
};

function Camera() {
  const video = useRef<HTMLVideoElement>(null);
  const [view, setView] = useState<View>('starting');
  const [session, setSession] = useState(0);
  const [torch, setTorch] = useState<boolean | null>(null);
  const [search, setSearch] = useState<Search | null>(null);
  const [typed, setTyped] = useState('');
  const [error, setError] = useState('');
  const track = useRef<MediaStreamTrack | null>(null);
  const here = useRef(true);

  const look = async (code: string) => {
    setError('');
    setSearch({ code, state: 'looking' });
    const result = await lookupBarcode(code, data.get().myFoods);
    if (!here.current) return;
    if (result.found) ui.set({ scanner: false, sheet: { kind: 'food', food: result.food } });
    else if (result.reason === 'missing') ui.set({ scanner: false, sheet: { kind: 'form', barcode: code } });
    else setSearch({ code, state: result.reason });
  };

  useEffect(() => {
    here.current = true;
    return () => { here.current = false; };
  }, []);

  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stream: MediaStream | undefined;
    const el = video.current!;
    /** Turns the camera off at once. Called on a scan, on close, and when the page is hidden. */
    const stop = () => {
      live = false;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
      track.current = null;
      el.onplaying = null;
      el.srcObject = null;
      setTorch(null);
    };
    const onHide = () => {
      if (!document.hidden) return;
      stop();
      setView('paused');
    };
    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) return setView('none');
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } } });
      } catch (e) {
        if (live) setView(e instanceof DOMException && (e.name === 'NotAllowedError' || e.name === 'SecurityError') ? 'blocked' : 'none');
        return;
      }
      // Closed while the permission question was open.
      if (!live) return stop();
      const [camera] = stream.getVideoTracks();
      track.current = camera ?? null;
      const can = (camera?.getCapabilities?.() ?? {}) as { torch?: boolean; focusMode?: string[] };
      if (can.torch) setTorch(false);
      if (can.focusMode?.includes('continuous')) void camera!.applyConstraints({ advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet] }).catch(() => {});
      el.srcObject = stream;
      // Shown once there is a picture. Reading starts straight away and does not wait for this.
      el.onplaying = () => live && setView('on');
      void el.play().catch(() => {});
      const canvas = document.createElement('canvas');
      const pen = canvas.getContext('2d', { willReadFrequently: true });
      let last = '';
      // Two readers run side by side, and neither waits for the other. Android's own one is stronger, but on a new
      // phone it first has to download a part from Google, and until then it can stay silent or never answer.
      let detector: Detector | null = null;
      let asking = false;
      let heard: string | null = null;
      void nativeDetector().then((d) => { detector = d; });

      const read = (): string | null => {
        if (detector && !asking) {
          asking = true;
          detector.detect(el).then(
            (hits) => {
              asking = false;
              heard = hits.map((d) => cleanCode(d.rawValue, d.format)).find(isRealCode) ?? null;
            },
            () => {
              asking = false;
              detector = null; // It exists but does not work on this device.
            },
          );
        }
        if (heard) return heard;
        if (!pen || !el.videoWidth) return null;
        // The part of the picture around the frame is enough, and quick to read.
        const w = el.videoWidth * 0.9;
        const h = el.videoHeight * 0.5;
        const k = Math.min(1, 960 / w);
        canvas.width = Math.round(w * k);
        canvas.height = Math.round(h * k);
        pen.drawImage(el, (el.videoWidth - w) / 2, (el.videoHeight - h) / 2, w, h, 0, 0, canvas.width, canvas.height);
        const code = readEan(pen.getImageData(0, 0, canvas.width, canvas.height));
        // Two pictures in a row have to agree, so a smudge cannot pick the wrong food.
        const sure = code !== null && code === last;
        last = code ?? last;
        return sure ? cleanCode(code) : null;
      };
      const loop = () => {
        if (!live) return;
        const code = el.readyState >= 2 ? read() : null;
        if (code) {
          stop();
          setView('paused');
          return void look(code);
        }
        timer = setTimeout(loop, 100);
      };
      loop();
    };
    document.addEventListener('visibilitychange', onHide);
    void start();
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      stop();
    };
  }, [session]);

  const again = () => {
    setSearch(null);
    setView('starting');
    setSession((n) => n + 1);
  };
  const light = async () => {
    const on = !torch;
    await track.current?.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] }).then(() => setTorch(on), () => setTorch(null));
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const code = cleanCode(typed);
    if (!/^(\d{8}|\d{13,14})$/.test(code)) return setError('A barcode has 8, 12 or 13 digits.');
    if (!isRealCode(code)) return setError('One digit is wrong. Compare it with the packet.');
    void look(code);
  };
  const waiting = search?.state === 'looking';

  return (
    <div className="max-h-[88dvh] overflow-y-auto">
      <div className="flex items-center justify-between gap-3 py-3 pr-3 pl-5">
        <h2 className="text-xl font-semibold">Scan a barcode</h2>
        <button type="button" onClick={close} aria-label="Close" className="grid size-11 place-items-center rounded-full hover:bg-raised"><CloseIcon /></button>
      </div>
      <div className="relative aspect-4/3 max-h-[46dvh] w-full overflow-hidden bg-canvas">
        <video ref={video} muted playsInline poster={BLANK} aria-hidden="true" className={`size-full object-cover ${view === 'on' ? '' : 'opacity-0'}`} />
        {view === 'on' && !search && (
          <>
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-[10%] top-1/2 h-[44%] -translate-y-1/2 rounded-xl border-2 border-ink shadow-[0_0_0_100vmax_rgb(0_0_0/0.45)]"><i className="absolute inset-x-3 top-1/2 h-px bg-coral" /></div>
            {torch !== null && <button type="button" aria-pressed={torch} aria-label="Light" onClick={() => void light()} className={`absolute right-3 bottom-3 grid size-12 place-items-center rounded-full ${torch ? 'bg-ink text-canvas' : 'bg-canvas/80 text-ink'}`}><TorchIcon /></button>}
          </>
        )}
        {(view !== 'on' || search) && (
          <div className="absolute inset-0 grid place-items-center p-6 text-center">
            <div>
              {search ? (
                <>
                  <p className="num text-lg">{search.code}</p>
                  <p className="mt-1 text-muted">{waiting ? 'Looking it up.' : search.state === 'offline' ? 'This packet is not stored on your device, and you are offline.' : 'This packet is not stored on your device, and the brand database is not answering.'}</p>
                  {!waiting && <div className="mt-4 flex flex-wrap justify-center gap-2"><button type="button" className="pill pill-white" onClick={() => void look(search.code)}>Try again</button><button type="button" className="pill pill-line" onClick={() => ui.set({ scanner: false, sheet: { kind: 'form', barcode: search.code } })}>Add it from the label</button></div>}
                </>
              ) : (
                <>
                  <p className="text-muted">{MESSAGE[view as Exclude<View, 'on'>]}</p>
                  {(view === 'paused' || view === 'blocked') && <button type="button" className="pill pill-line mt-4" onClick={again}>{view === 'paused' ? 'Start the camera' : 'Try again'}</button>}
                </>
              )}
            </div>
          </div>
        )}
      </div>
      <p role="status" className="sr-only">{waiting ? 'Looking it up' : view === 'on' ? 'Camera on. Hold the barcode inside the frame.' : ''}</p>
      <form onSubmit={submit} noValidate className="px-5 pt-4 pb-5">
        <label className="text-sm font-medium" htmlFor="barcode-number">Or enter the barcode number</label>
        <div className="mt-1.5 flex gap-2">
          <input id="barcode-number" value={typed} inputMode="numeric" autoComplete="off" maxLength={18} placeholder="8901234567894" onChange={(e) => { setError(''); setTyped(e.target.value.replace(/[^\d ]/g, '')); }} className="field num h-12 min-w-0 flex-1 px-3 placeholder:text-muted" />
          <button type="submit" disabled={waiting} className="pill pill-white min-h-12">Look up</button>
        </div>
        <p role="alert" className="mt-1 min-h-5 text-sm text-coral-text">{error}</p>
        <p className="text-sm text-muted">Pictures stay on your device. Only the number is sent, and only when the packet is not stored here.</p>
      </form>
    </div>
  );
}
