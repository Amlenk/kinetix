import { useRef, useState, type ChangeEvent } from 'react';
import { exportBackup, parseBackup } from '../lib/backup';
import { playChime } from '../lib/chime';
import { today } from '../lib/dates';
import { android } from '../lib/native';
import { clearEverything, data, REST_CHOICES, setSettings, useData } from '../state/data';
import { canKeepAwake, install, isApple, useDevice } from '../state/device';
import { toast, ui, useUi } from '../state/ui';
import { CloseIcon, ConfirmButton, Modal, Segmented, Toggle } from './ui';

const close = () => ui.set({ settings: false });
export function SettingsModal() {
  const open = useUi((s) => s.settings);
  return <Modal open={open} onClose={close} label="Settings"><Body /></Modal>;
}

function Body() {
  const settings = useData((s) => s.settings);
  const installed = useDevice((s) => s.installed);
  const offline = useDevice((s) => s.offline);
  const canPrompt = useDevice((s) => s.prompt !== null);
  const file = useRef<HTMLInputElement>(null);
  const [pasting, setPasting] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState('');

  const download = () => {
    if (android) return android.saveBackup(exportBackup(data.get()), `kinetix-backup-${today()}.json`);
    const url = URL.createObjectURL(new Blob([exportBackup(data.get())], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `kinetix-backup-${today()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const copy = async () => {
    try {
      if (android) android.copy(exportBackup(data.get()));
      else await navigator.clipboard.writeText(exportBackup(data.get()));
      toast('Backup copied');
    } catch {
      setError('Copying was blocked. Use Export JSON instead.');
    }
  };
  const restore = (raw: string) => {
    const result = parseBackup(raw);
    if (!result.ok) return setError(result.reason);
    const before = data.get();
    data.set(result.data);
    close();
    toast('Backup restored', () => data.set(before));
  };
  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const chosen = e.target.files?.[0];
    e.target.value = '';
    if (chosen) restore(await chosen.text());
  };

  return (
    <div className="max-h-[88dvh] overflow-y-auto">
      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-card py-3 pr-3 pl-5">
        <h2 className="text-xl font-semibold">Settings</h2>
        <button type="button" onClick={close} aria-label="Close" className="grid size-11 place-items-center rounded-full hover:bg-raised"><CloseIcon /></button>
      </div>
      <div className="divide-y divide-line px-5">
        <div className="flex flex-wrap items-center justify-between gap-3 py-4"><span className="font-medium">Units</span><Segmented label="Units" value={settings.unit} onChange={(unit) => setSettings({ unit })} options={[{ value: 'kg', label: 'kg and cm' }, { value: 'lbs', label: 'lbs and ft' }]} /></div>
        <div className="flex flex-wrap items-center justify-between gap-3 py-4"><span className="font-medium">Default rest</span><Segmented label="Default rest" value={settings.restSeconds} onChange={(restSeconds) => setSettings({ restSeconds })} options={REST_CHOICES.map((s) => ({ value: s, label: <span className="num">{s}s</span> }))} /></div>
        <div className="flex flex-wrap items-center justify-between gap-3 py-4"><span className="-ml-2"><Toggle label="Chime when rest ends" on={settings.sound} onChange={(sound) => setSettings({ sound })} /></span><button type="button" className="pill pill-line" onClick={() => { if (!playChime()) toast('Sound is blocked on this device'); }}>Test chime</button></div>
        {canKeepAwake && <div className="py-4"><span className="-ml-2"><Toggle label="Keep screen on during a workout" on={settings.keepAwake} onChange={(keepAwake) => setSettings({ keepAwake })} /></span></div>}
        {(offline || installed) && (
          <section className="flex flex-wrap items-center justify-between gap-3 py-5">
            <div className="min-w-0 flex-1 basis-64">
              <h3 className="font-semibold">{installed ? 'Installed' : 'Install on this device'}</h3>
              <p className="mt-1 text-sm text-muted">
                {installed ? 'KINETIX opens full screen and works without a connection.'
                  : canPrompt ? 'Opens full screen from your home screen and works without a connection.'
                    : isApple ? 'Works without a connection. For a full-screen icon, open the Share menu and choose Add to Home Screen. The icon keeps its own data, so move yours across with a backup.'
                      : 'Works without a connection. For a full-screen icon, open your browser menu and choose Add to Home Screen or Install.'}
              </p>
            </div>
            {canPrompt && !installed && <button type="button" className="pill pill-white" onClick={() => void install()}>Install</button>}
          </section>
        )}
        <section className="py-5">
          <h3 className="font-semibold">Backup</h3>
          <p className="mt-1 text-sm text-muted">{android ? 'Everything lives in this app only. Export a file before you uninstall it or change phones.' : 'Everything lives in this browser only. Export a file before you clear your browser data or change devices.'}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="pill pill-white" onClick={download}>Export JSON</button>
            <button type="button" className="pill pill-line" onClick={copy}>Copy to clipboard</button>
            <button type="button" className="pill pill-line" onClick={() => file.current?.click()}>Import JSON</button>
            <button type="button" className="pill pill-line" aria-expanded={pasting} onClick={() => setPasting(!pasting)}>Paste a backup</button>
            <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={onFile} aria-label="Backup file" />
          </div>
          {pasting && (
            <div className="rise mt-3">
              <textarea aria-label="Backup text" value={text} onChange={(e) => { setText(e.target.value); setError(''); }} rows={5} className="field num h-auto w-full p-3 text-sm" placeholder="Paste the whole backup here" />
              <button type="button" className="pill pill-white mt-2" disabled={!text.trim()} onClick={() => restore(text)}>Restore from text</button>
            </div>
          )}
          <p role="alert" className="mt-2 text-sm text-coral-text">{error}</p>
        </section>
        <section className="flex flex-wrap items-center justify-between gap-3 py-5">
          <div><h3 className="font-semibold">Erase everything</h3><p className="text-sm text-muted">Plan, workouts, targets and food log.</p></div>
          <ConfirmButton confirm="Erase it all" onConfirm={() => { const before = data.get(); clearEverything(); close(); toast('Everything erased', () => data.set(before)); }}>Erase</ConfirmButton>
        </section>
      </div>
    </div>
  );
}
