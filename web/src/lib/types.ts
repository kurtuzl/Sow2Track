/** Roles recognised by the backend (backend/src/controllers/userController.js). */
export type UserRole = 'Owner' | 'Caretaker' | 'Admin'

/** Profile document stored by the backend in Firestore `users/{uid}`. */
export interface UserProfile {
  uid: string
  email: string
  displayName: string
  role: UserRole
}

/**
 * Lifecycle status shown as a badge on each sow card in the Figma prototype.
 * Slice 1 treats it as a label only — there is no gestation logic behind it and
 * every newly registered sow starts as "Open".
 */
export type SowStatus = 'Open' | 'In Gestation'

/**
 * A registered sow. Shape follows the Figma Make prototype's Sow Management
 * screen: tag ID, breed, weight, status. Gestation / farrowing fields belong to
 * later slices.
 */
export interface Sow {
  id: string
  tagId: string
  breed: string
  /** Weight in kg, entered as free text. May be empty. */
  weight: string
  status: SowStatus
  notes: string
  createdAt: string
  /** Archived sows are hidden from active Sow Management but keep their records. */
  archived?: boolean
  archivedAt?: string | null
}

/** Fields captured by the Add Sow form (Figma `AddSowModal`, single mode). */
export interface SowRegistrationInput {
  tagId: string
  breed: string
  weight: string
  notes: string
}

/** Partial sow edit — used by the Edit Sow modal and the Archive/Restore actions. */
export interface SowUpdateInput {
  tagId?: string
  breed?: string
  weight?: string
  notes?: string
  archived?: boolean
}

// ── Slice 2: Gestation Tracking ────────────────────────────────────────────

/**
 * Where a breeding sits in the confirm/rebreed flow (Figma prototype):
 * `pending` after recording, `confirmed` once pregnancy is verified (starts the
 * gestation countdown), `unsuccessful` if it failed (can then be rebred).
 */
export type PregnancyStatus = 'pending' | 'confirmed' | 'unsuccessful'

/** One insemination attempt within a breeding record. */
export interface BreedingAttempt {
  date: string
  boarId: string
  result: PregnancyStatus
}

/**
 * A breeding / mating record for a sow. `expectedFarrowingDate` is
 * breedingDate + gestationDays and is authoritative from the backend; the web
 * app recomputes it locally only for the live form preview.
 */
export interface Breeding {
  id: string
  sowId: string
  sowNumber: string
  breed: string
  breedingDate: string
  gestationDays: number
  expectedFarrowingDate: string
  boarId: string
  notes: string
  pregnancyStatus: PregnancyStatus
  breedingAttempts: BreedingAttempt[]
  /** True once a farrowing result has been recorded — ends the gestation. */
  completed: boolean
  /** Farrowing result — populated only while `completed` is true. */
  farrowingDate?: string | null
  totalBorn?: number | null
  bornAlive?: number | null
  stillborn?: number | null
  mummified?: number | null
  farrowingNotes?: string
  createdAt: string
}

/** Fields captured by the "Create Breeding" form. */
export interface BreedingInput {
  sowId: string
  sowNumber: string
  breed: string
  breedingDate: string
  gestationDays: number
  boarId: string
  notes: string
}
