import { useEffect } from 'react';
import { FoodSheet } from './components/food/FoodSheet';
import { Scanner } from './components/food/Scanner';
import { BackupReminder } from './components/BackupReminder';
import { CommandPalette } from './components/CommandPalette';
import { RestTimer } from './components/RestTimer';
import { SettingsModal } from './components/SettingsModal';
import { SplitGenerator } from './components/SplitGenerator';
import { Toasts } from './components/Toasts';
import { TopBar } from './components/TopBar';
import { whenSaveFails } from './state/data';
import { useKeepAwake } from './state/device';
import { followHash, goBack, toast, ui, useLive, useUi } from './state/ui';
import { Atlas } from './views/Atlas';
import { Calories } from './views/Calories';
import { Meals } from './views/Meals';
import { Progress } from './views/Progress';
import { Week } from './views/Week';
import { Workout } from './views/Workout';

export function App() {
  const tab = useUi((s) => s.tab);
  const workout = useLive((s) => (s.open ? s.workout : null));

  useKeepAwake();

  useEffect(() => {
    whenSaveFails(() => toast('Your data is not being saved. Export a backup in Settings.'));
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        ui.set((s) => ({ palette: s.palette ? null : { mode: 'go' } }));
      }
    };
    const onHash = () => followHash(location.hash);
    onHash();
    window.kinetixBack = goBack;
    window.addEventListener('keydown', onKey);
    window.addEventListener('hashchange', onHash);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('hashchange', onHash);
    };
  }, []);

  return (
    <>
      <TopBar />
      {(tab === 'progress' || (tab === 'week' && !workout)) && <BackupReminder />}
      <main>
        {tab === 'atlas' && <Atlas />}
        {tab === 'week' && (workout ? <Workout workout={workout} /> : <Week />)}
        {tab === 'progress' && <Progress />}
        {tab === 'calories' && <Calories />}
        {tab === 'meals' && <Meals />}
      </main>
      <RestTimer />
      <Toasts />
      <CommandPalette />
      <FoodSheet />
      <Scanner />
      <SplitGenerator />
      <SettingsModal />
    </>
  );
}
