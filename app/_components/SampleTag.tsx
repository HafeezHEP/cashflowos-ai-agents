import { isSample, type Rec } from '@/lib/records'

// The small grey "Sample" tag on demo rows, so staff can tell them from real ones.
export default function SampleTag({ r }: { r: Pick<Rec, 'meta'> }) {
  if (!isSample(r)) return null
  return <span className="pill sample" title="Sample data — not a real record">Sample</span>
}
