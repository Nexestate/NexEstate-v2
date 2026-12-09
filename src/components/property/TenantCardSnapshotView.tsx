import { tenantCardRows, type TenantCardSnapshot } from '../../lib/tenantCardSnapshot';

type TenantCardSnapshotViewProps = {
  snapshot: TenantCardSnapshot;
  compact?: boolean;
};

export function TenantCardSnapshotView({ snapshot, compact }: TenantCardSnapshotViewProps) {
  const sections = tenantCardRows(snapshot);
  return (
    <div className={compact ? 'space-y-3 text-xs' : 'space-y-4 text-sm'} data-testid="tenant-card-snapshot">
      <h3 className={compact ? 'text-sm font-bold' : 'text-xl font-bold'}>{snapshot.display_name}</h3>
      {sections.map((sec) => (
        <section key={sec.title} className="rounded-xl border border-border/80 bg-card/50">
          <h4 className="border-b border-border/60 px-3 py-2 font-semibold text-primary">{sec.title}</h4>
          <dl className="divide-y divide-border/50">
            {sec.rows.map(([k, v], i) => (
              <div key={`${k}-${i}`} className="flex gap-3 px-3 py-1.5">
                {k ? <dt className="w-1/3 shrink-0 text-muted-foreground">{k}</dt> : null}
                <dd className={k ? 'flex-1' : 'flex-1 whitespace-pre-wrap'}>{v}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}
