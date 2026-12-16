export default function ConsoleLoading() {
  return (
    <main aria-busy="true" className="flex min-w-0 flex-1">
      <p className="sr-only">Carregando as conversas…</p>
      <div className="flex w-[380px] shrink-0 animate-pulse flex-col gap-3 border-r border-rule p-4">
        <div className="h-7 w-40 rounded-lg bg-desk" />
        <div className="h-9 rounded-full bg-desk" />
        {[0, 1, 2, 3].map((index) => (
          <div key={index} className="flex items-center gap-3 py-2">
            <div className="size-[46px] rounded-full bg-desk" />
            <div className="flex flex-1 flex-col gap-2">
              <div className="h-4 w-2/3 rounded bg-desk" />
              <div className="h-3 w-full rounded bg-desk" />
            </div>
          </div>
        ))}
      </div>
      <div className="flex-1 bg-canvas" />
    </main>
  )
}
