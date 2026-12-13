// Public privacy notice (no login needed). Google asks for one before a sign-in app
// such as "Connect Google Calendar" can be published.
export const metadata = { title: 'Privacy — High End Point' }

export default function PrivacyPage() {
  return (
    <main style={{ maxWidth: 720, margin: '40px auto', padding: '0 20px', lineHeight: 1.6 }}>
      <h1>Privacy notice</h1>
      <p>This is the private business dashboard of High End Point (HEP). It is used only by the owner and their staff.</p>
      <h2>Google Calendar</h2>
      <p>
        When the owner connects Google Calendar, the dashboard only creates, updates and removes the appointment events it
        made itself, so bookings show in the owner&apos;s calendar. It does not read, sell or share any other Google data.
        The access can be removed at any time from the dashboard or at myaccount.google.com/permissions.
      </p>
      <h2>Customer details</h2>
      <p>
        Names, emails and phone numbers that customers give us are kept only to serve them (appointments, reminders,
        receipts) and are never sold or shared with others.
      </p>
      <h2>Contact</h2>
      <p>For any privacy question, contact High End Point through our usual channels.</p>
    </main>
  )
}
