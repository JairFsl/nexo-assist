import { TopBar } from '@/components/shell/top-bar'

export default function AttendanceLoading() {
  return (
    <>
      <TopBar page="Atendimento" />
      <main aria-busy="true" className="flex flex-1 flex-col justify-end">
        <p className="sr-only">Carregando a conversa…</p>
        <div className="mx-auto flex w-full max-w-[856px] animate-pulse flex-col gap-5 px-6 pb-6">
          <div className="ml-auto h-11 w-80 rounded-xl bg-desk" />
          <div className="h-24 w-[600px] max-w-full rounded-xl bg-desk" />
          <div className="h-12 w-full rounded-xl bg-desk" />
        </div>
      </main>
    </>
  )
}
