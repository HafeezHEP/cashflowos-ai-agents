'use server'

import { revalidatePath } from 'next/cache'
import { supabase } from '@/lib/supabase'
import { assertTab, Forbidden } from '@/lib/auth'

// Remove a wrongly filed file from the Vault (needs Vault edit rights).
// Deletes the private storage object and its vault_files row. Any money record
// it was linked to stays — edit or delete that on its own tab.
export async function removeVaultFile(id: number): Promise<{ ok: boolean; message: string }> {
  try {
    await assertTab('vault', 'edit')
  } catch (e) {
    if (e instanceof Forbidden) return { ok: false, message: "You don't have edit rights on the Vault." }
    throw e
  }
  const { data: row } = await supabase.from('vault_files').select('id, storage_path').eq('id', id).maybeSingle<{ id: number; storage_path: string | null }>()
  if (!row) return { ok: false, message: 'That file is already gone.' }
  if (row.storage_path) {
    const { error } = await supabase.storage.from('vault').remove([row.storage_path])
    if (error) return { ok: false, message: 'Could not remove the file from storage. Try again.' }
  }
  const { error } = await supabase.from('vault_files').delete().eq('id', id)
  if (error) return { ok: false, message: 'Could not remove the file. Try again.' }
  revalidatePath('/vault')
  return { ok: true, message: 'File removed.' }
}
