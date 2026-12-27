export function PageHeader({
  title,
  sub,
  action,
}: {
  title: string;
  sub?: string;
  action?: React.ReactNode;
}) {
  return (
    <header className="rise flex min-h-11 flex-wrap items-end justify-between gap-4 in-data-portal:max-lg:pr-32">
      <div className="min-w-0">
        <h1 className="font-display text-[34px] font-bold leading-[1.05] tracking-[-0.035em] md:text-[48px]">{title}</h1>
        {sub ? <p className="mt-2 text-[16px] text-fog">{sub}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </header>
  );
}
