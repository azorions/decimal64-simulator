import { useEffect, useState, type KeyboardEvent } from 'react';
import { ArithmeticPanel } from './components/ArithmeticPanel';
import { ConverterPanel } from './components/ConverterPanel';
import { RoundingPanel } from './components/RoundingPanel';

type TabId = 'converter' | 'rounding' | 'arithmetic';

const TABS: { id: TabId; label: string }[] = [
  { id: 'converter', label: 'Converter' },
  { id: 'rounding', label: 'Rounding' },
  { id: 'arithmetic', label: 'Subtraction / Division' },
];

// get the current tab from the URL hash
function tabFromHash(): TabId {
  const id = window.location.hash.replace('#', '');
  return (TABS.find((t) => t.id === id)?.id ?? 'converter') as TabId;
}

// main page with the 3 tabs. All panels stay mounted so switching tabs doesn't clear the inputs.
export default function App() {
  const [tab, setTab] = useState<TabId>(tabFromHash);

  useEffect(() => {
    // back/forward buttons change the hash
    const onHash = () => setTab(tabFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // switch tab and update the URL
  function select(id: TabId) {
    setTab(id);
    history.replaceState(null, '', `#${id}`);
  }

  // left/right arrow keys switch tabs
  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const i = TABS.findIndex((t) => t.id === tab);
    const next = TABS[(i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length];
    select(next.id);
    document.getElementById(`tab-${next.id}`)?.focus();
  }

  return (
    <>
      <header className="masthead">
        <div className="masthead-inner">
          <h1 className="title">Machine 5: Decimal64 Floating-Point Machine</h1>
          <div className="tabs" role="tablist" aria-label="Machine features" onKeyDown={onKey}>
            {TABS.map((t) => (
              <button
                key={t.id}
                id={`tab-${t.id}`}
                type="button"
                role="tab"
                className="tab"
                aria-selected={tab === t.id}
                aria-controls={`panel-${t.id}`}
                tabIndex={tab === t.id ? 0 : -1}
                onClick={() => select(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main>
        <div id="panel-converter" role="tabpanel" aria-labelledby="tab-converter" hidden={tab !== 'converter'}>
          <ConverterPanel />
        </div>
        <div id="panel-rounding" role="tabpanel" aria-labelledby="tab-rounding" hidden={tab !== 'rounding'}>
          <RoundingPanel />
        </div>
        <div id="panel-arithmetic" role="tabpanel" aria-labelledby="tab-arithmetic" hidden={tab !== 'arithmetic'}>
          <ArithmeticPanel />
        </div>
      </main>

      <footer className="footer">
        <a href="https://github.com/azorions/decimal64-simulator">GitHub repo</a>
      </footer>
    </>
  );
}
