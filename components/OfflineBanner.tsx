export function OfflineBanner() {
  return (
    <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
      Offline/dry-run demo — no live Arkiv writes yet. Rendering directly from the local Sourcify
      fixture. Run <code className="rounded bg-black/30 px-1 py-0.5">npm run migrate</code> with a
      funded <code className="rounded bg-black/30 px-1 py-0.5">PRIVATE_KEY</code> to write real
      entities to Braga and see this view backed by Arkiv instead.
    </div>
  );
}
