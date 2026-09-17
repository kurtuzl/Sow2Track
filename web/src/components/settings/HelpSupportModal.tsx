import { Book, Mail, Phone } from 'lucide-react'
import { Modal } from '../ui/Modal'

interface HelpSupportModalProps {
  onClose: () => void
}

// Figma Make `HelpSupportModal`, restored to match its sectioned layout —
// Contact Methods, Resources, support hours — without inventing the
// prototype's placeholder email/phone: those rows point to "Contact your
// system administrator" instead, and the Resources row is informational
// only (no real User Guide destination exists in the project, so it isn't a
// clickable action).
export function HelpSupportModal({ onClose }: HelpSupportModalProps) {
  return (
    <Modal open onClose={onClose} title="Help & Support">
      <div className="space-y-6 p-6">
        <div className="rounded-xl bg-emerald-50 p-4">
          <p className="text-sm text-emerald-900">
            Need help with Sow2Track? We are here to assist you with any
            questions or issues you may have.
          </p>
        </div>

        <div className="space-y-4">
          <h3 className="font-semibold text-neutral-900">Contact Methods</h3>

          <div className="flex items-center gap-4 rounded-xl border border-neutral-200 bg-white p-4">
            <div className="flex size-12 flex-shrink-0 items-center justify-center rounded-full bg-blue-50">
              <Mail className="size-6 text-blue-600" />
            </div>
            <div className="flex-1">
              <div className="font-medium text-neutral-900">Email Support</div>
              <div className="text-sm text-neutral-600">
                Contact your system administrator
              </div>
            </div>
          </div>

          <div className="flex items-center gap-4 rounded-xl border border-neutral-200 bg-white p-4">
            <div className="flex size-12 flex-shrink-0 items-center justify-center rounded-full bg-emerald-50">
              <Phone className="size-6 text-emerald-600" />
            </div>
            <div className="flex-1">
              <div className="font-medium text-neutral-900">Phone Support</div>
              <div className="text-sm text-neutral-600">
                Contact your system administrator
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <h3 className="font-semibold text-neutral-900">Resources</h3>

          <div className="flex items-center gap-4 rounded-xl border border-neutral-200 bg-white p-4">
            <div className="flex size-12 flex-shrink-0 items-center justify-center rounded-full bg-amber-50">
              <Book className="size-6 text-amber-600" />
            </div>
            <div className="flex-1">
              <div className="font-medium text-neutral-900">User Guide</div>
              <div className="text-sm text-neutral-600">
                Documentation is not yet available
              </div>
            </div>
          </div>
        </div>

        <div className="border-t border-neutral-200 pt-4">
          <p className="text-center text-xs text-neutral-500">
            Support hours: Monday - Friday, 9:00 AM - 6:00 PM (PH Time)
          </p>
        </div>
      </div>
    </Modal>
  )
}
