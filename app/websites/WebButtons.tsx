'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import Modal from '@/app/_components/Modal'
import { createSiteKey } from '@/app/_actions/websites'

// The Websites tab's browser pieces: the "Create / Replace key" button (with the
// show-once key window) and a code box with a Copy button.

/** Copy text to the clipboard; returns true when it worked. */
async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

/**
 * "Create key" / "Replace key" for one of a website's two keys. The full key is shown
 * ONCE, then never again. kind 'server' = secret key for the site's server (everything);
 * kind 'form' = public key for enquiry forms on web pages (enquiries only).
 */
export function KeyButton({ id, title, hasKey, kind }: { id: number; title: string; hasKey: boolean; kind: 'server' | 'form' }) {
  const isForm = kind === 'form'
  const name = isForm ? 'form key' : 'server key'
  const router = useRouter()
  const [pending, start] = useTransition()
  const [key, setKey] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const make = () => {
    if (hasKey && !confirm(`Replace the ${name} for ${title}? The old one stops working straight away, so the website must be updated with the new one.`)) return
    start(async () => {
      const r = await createSiteKey(id, kind)
      if (!r.ok) {
        alert(r.message)
        return
      }
      setCopied(false)
      setKey(r.key)
    })
  }

  const close = () => {
    setKey(null)
    router.refresh()
  }

  return (
    <>
      <button type="button" className="btn sm ghost" disabled={pending} onClick={make}>
        {pending ? 'Working…' : `${hasKey ? 'Replace' : 'Create'} ${name}`}
      </button>
      {key ? (
        <Modal title={`${isForm ? 'Form key' : 'Server key'} for ${title}`} onClose={close}>
          <p className="web-warn">
            <b>Copy this key now.</b> It is shown only this once. The dashboard keeps only a scrambled copy, so
            nobody (not even you) can see it again. If you lose it, make a new one.
          </p>
          <div className="web-keybox">
            <code>{key}</code>
          </div>
          {isForm ? (
            <p className="cap">
              This key can <b>only send enquiries</b> (sign-ups and contact forms), so it is fine to put inside a web
              page. It cannot record sales or visitors.
            </p>
          ) : (
            <p className="cap">
              <b>Keep this one secret.</b> It can record sales. Give it only to the person building the website; it goes
              in the website&apos;s server settings (e.g. as <code>HEP_API_KEY</code>), never inside a web page.
            </p>
          )}
          <div className="btnrow end">
            <button type="button" className="btn sm" onClick={async () => setCopied(await copy(key))}>
              {copied ? 'Copied ✓' : 'Copy key'}
            </button>
            <button type="button" className="btn sm ghost" onClick={close}>I have saved it</button>
          </div>
        </Modal>
      ) : null}
    </>
  )
}

/** A block of example code with a Copy button. */
export function CodeBox({ label, code }: { label: string; code: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="web-code">
      <div className="web-code-head">
        <span>{label}</span>
        <button type="button" className="btn sm ghost" onClick={async () => setCopied(await copy(code))}>
          {copied ? 'Copied ✓' : 'Copy'}
        </button>
      </div>
      <pre><code>{code}</code></pre>
    </div>
  )
}
