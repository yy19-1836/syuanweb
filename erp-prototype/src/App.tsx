import { AppShell } from '@/components/layout/AppShell'
import { DocumentEditor } from '@/components/documents/DocumentEditor'
import { DocumentList } from '@/components/documents/DocumentList'
import { JournalDrawer } from '@/components/documents/JournalDrawer'
import { Toaster } from '@/components/ui/toaster'
import { ConfirmHost } from '@/components/ui/confirm'
import { useUiStore } from '@/store/erpStore'

export default function App() {
  const view = useUiStore((s) => s.view)
  const activeType = useUiStore((s) => s.activeType)

  return (
    <AppShell>
      {view.mode === 'list' ? <DocumentList type={activeType} /> : <DocumentEditor target={view} />}
      <JournalDrawer />
      <Toaster />
      <ConfirmHost />
    </AppShell>
  )
}
