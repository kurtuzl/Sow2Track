import type { IdType } from './identification'
/** Roles recognised by the backend (backend/src/controllers/userController.js). */
export type UserRole = 'Owner' | 'Caretaker' | 'Admin'

/** Profile document stored by the backend in Firestore `users/{uid}`. */
export interface UserProfile {
  uid: string
  email: string
  displayName: string
  role: UserRole
}

// ── Multiple Farms ────────────────────────────────────────────────────────
/**
 * A farm owned by the signed-in Owner. Storage uses the approved Firestore
 * schema (`farmName`/`address`/`phone`); the API maps those to
 * `name`/`location`/`contactNumber` for the UI. Farms are archived, never
 * deleted. Every farm-owned record carries the owning `farmId`.
 */
export interface Farm {
  id: string
  name: string
  location: string
  contactNumber: string
  description: string
  status: 'active' | 'archived'
  /** Derived: `status === 'archived'`. */
  archived: boolean
  ownerId: string
  createdAt: string | null
  updatedAt: string | null
}

/** Fields captured by the Add / Edit Farm forms. */
export interface FarmInput {
  name: string
  location?: string
  contactNumber?: string
  description?: string
}

/** Partial farm edit — also carries `status` for archive/restore. */
export interface FarmUpdateInput extends Partial<FarmInput> {
  status?: 'active' | 'archived'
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
  /** How she's identified — ear tag, ear notch or name; null/absent = not
   *  set yet (registered before this was asked). */
  idType?: IdType | null
  /** How she looks (with a name). */
  looks?: string
  /** Where she is now (not an ID — it changes when she moves). */
  pen?: string
  breed: string
  /** Weight in kg, entered as free text. May be empty. */
  weight: string
  status: SowStatus
  notes: string
  /**
   * This sow's own previously-recorded gestation length in days, if any —
   * offered as a second Gestation Days option (alongside the 114-day
   * standard) when creating a breeding for this specific sow. `null` when the
   * sow has no previous record, in which case only 114 days is offered.
   */
  previousGestationDays: number | null
  createdAt: string
  /** The farm this sow belongs to. */
  farmId?: string
  /** Archived sows are hidden from active Sow Management but keep their records. */
  archived?: boolean
  archivedAt?: string | null
  /** Why she left the farm — null when not archived, or archived before
   *  this was asked. */
  archiveReason?: ArchiveReason | null
  /** Archived: a note in the farmer's words (required for "Other"). */
  archiveNote?: string | null
  /** The day she died / was sold / culled / left (YYYY-MM-DD) — null when
   *  archived before this was asked (then `archivedAt` is that day). */
  leftOn?: string | null
  /** What happened (Died / Culled only), optional. */
  archiveWhy?: ArchiveWhy | null
  /** A `Caretaker.id` this sow is assigned to, or null/absent when unassigned.
   *  Mirrors `Task.assignedTo`. Only an active caretaker may hold this. */
  assignedTo?: string | null
}

/** Fields captured by the Add Sow form (Figma `AddSowModal`, single mode). */
export interface SowRegistrationInput {
  tagId: string
  idType?: IdType | null
  looks?: string
  pen?: string
  breed: string
  weight: string
  notes: string
  /** Omit, or pass `null`, when the sow has no previous gestation record. */
  previousGestationDays?: number | null
}

/** Partial sow edit — used by the Edit Sow modal and the Archive/Restore actions. */
/** Why a sow left the farm (asked when she's archived). */
export type ArchiveReason = 'sold' | 'culled' | 'died' | 'other'
/** What happened, when she died or was culled (optional). */
export type ArchiveWhy = 'sick' | 'birth' | 'injured' | 'heat' | 'unknown' | 'old' | 'small-litters' | 'not-pregnant' | 'legs' | 'other'

export interface SowUpdateInput {
  tagId?: string
  idType?: IdType | null
  looks?: string
  pen?: string
  breed?: string
  weight?: string
  notes?: string
  /** Pass `null` to clear a previously-set value. */
  previousGestationDays?: number | null
  archived?: boolean
  /** With `archived: true` — why she's leaving. */
  archiveReason?: ArchiveReason
  /** With `archived: true` — a note (up to 120 letters; required for "other"). */
  archiveNote?: string
  /** With `archived: true` — the day she left (today when left out). */
  leftOn?: string
  /** With `archived: true` — what happened (Died / Culled), optional. */
  archiveWhy?: ArchiveWhy
  /** Pass a `Caretaker.id` to assign, or `null` to unassign. */
  assignedTo?: string | null
}

/**
 * A registered boar (Figma `AddBoarModal` / `BoarDetails`). Owner-scoped, stored
 * in Firestore `boars`. A breeding links to a boar through `Breeding.boarId`
 * (the boar's document id).
 */
export interface Boar {
  id: string
  boarNumber: string
  /** How he's identified; null/absent = not set yet. */
  idType?: IdType | null
  looks?: string
  /** Where he is now. */
  pen?: string
  breed: string
  /** Weight in kg, entered as free text. May be empty. */
  weight: string
  notes: string
  /** YYYY-MM-DD. Defaults to today at registration; editable. */
  registrationDate: string
  createdAt: string
  /** The farm this boar belongs to. */
  farmId?: string
  /** Archived boars are hidden from active management but keep their records. */
  archived?: boolean
  archivedAt?: string | null
}

/** Fields captured by the Add Boar form (Figma `AddBoarModal`, single mode). */
export interface BoarRegistrationInput {
  boarNumber: string
  idType?: IdType | null
  looks?: string
  pen?: string
  breed: string
  weight: string
  notes: string
  registrationDate: string
}

/** Partial boar edit — used by the Edit Boar modal and Archive/Restore actions. */
export interface BoarUpdateInput {
  boarNumber?: string
  idType?: IdType | null
  looks?: string
  pen?: string
  breed?: string
  weight?: string
  notes?: string
  registrationDate?: string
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
/** Why a confirmed pregnancy ended before farrowing ('sow-archived' is set
 *  by the system when the sow is archived). */
export type LostReason =
  | 'returned-to-heat'
  | 'aborted'
  | 'negative-scan'
  | 'not-farrowed'
  | 'other'
  | 'sow-archived'

export interface BreedingAttempt {
  date: string
  boarId: string
  result: PregnancyStatus
  /** Set when this pregnancy was lost (or ended by archiving the sow). */
  lostDate?: string
  lostReason?: LostReason
  /** "Other": what happened, in the Owner's words. */
  lostNote?: string
  /** Why she was marked not pregnant (before being confirmed). */
  reason?: 'heat-seen' | 'other'
}

/** Who recorded a farrowing — derived and stored server-side, never client input. */
export interface FarrowedBy {
  role: 'Owner' | 'Caretaker'
  userId: string
  name: string
}

/**
 * A breeding / mating record for a sow. `expectedFarrowingDate` is
 * breedingDate + gestationDays and is authoritative from the backend; the web
 * app recomputes it locally only for the live form preview.
 */
/** What moved with an edit (only on an edit's response). */
export interface BreedingEditMoved {
  plans: number
  heatTasks: number
  days: number
}

export interface Breeding {
  /** Only on an edit's response: what moved with it. */
  moved?: BreedingEditMoved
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
  /** Who recorded the farrowing — null for legacy records recorded before this field existed. */
  farrowedBy?: FarrowedBy | null
  /** Who records this pregnancy's farrowing: null = the Owner; else the
   *  caretaker it was handed over to on the gestation card. */
  farrowingCaretakerId?: string | null
  /** The day her litter was weaned (or her piglets died / were moved); null
   *  = not yet. Weaning ends her After Farrowing stage. */
  weanedOn?: string | null
  /** Why her litter ended that day: weaned, all died, gone early, or (older
   *  records) moved to another sow. */
  litterEndReason?: LitterEndReason | null
  /** How many piglets were weaned (null = not said). */
  weanedCount?: number | null
  /** Taken from her: where the piglets went, the other sow (id + tag), why. */
  litterTakenTo?: LitterTakenTo | null
  litterTakenSowId?: string | null
  litterTakenSowTag?: string | null
  litterEndWhy?: LitterEndWhy | null
  /** What the farmer typed: the "Other" reason (all died) or what happened (gone early). */
  litterEndNote?: string | null
  /** Her pen moves in this cycle (null = not moved): to the farrowing pen
   *  (penMovedTo, from penBeforeMove) and back (penBackTo). Dates YYYY-MM-DD. */
  penMovedTo?: string | null
  penMovedOn?: string | null
  penBeforeMove?: string | null
  penBackTo?: string | null
  penBackOn?: string | null
  /** Who confirmed the pregnancy / marked the breeding unsuccessful (null:
   *  not decided yet, or decided before this was recorded). */
  decidedBy?: { role: 'Owner' | 'Caretaker'; userId: string | null; name: string; at: string | null } | null
  /** Whole days from breedingDate to farrowingDate, computed by the backend. Null while not completed. */
  actualGestationDays?: number | null
  createdAt: string
  /** The farm this breeding belongs to. */
  farmId?: string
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

// ── Slice 3: Calendar & Tasks ──────────────────────────────────────────────

/** Task categories, matching the Figma Make prototype and its color coding. */
export type TaskCategory =
  | 'general'
  | 'feeding'
  | 'cleaning'
  | 'health-monitoring'
  | 'farrowing'
  /** Vaccination, Medication & Practice — always a task for one planned
   *  record of a sow (action 'vaccination_record'). */
  | 'vaccination'
  /** Heat Check — completed by recording the heat check for its sow
   *  (action 'heat_check'). */
  | 'heat-check'

/** A caretaking task, optionally tied to a sow. Owner-only in this slice. */
/** Explicit task subtype. 'health_assessment' = a Health Monitoring task
 *  whose completion IS the Health Risk Assessment of its related sow (the
 *  caretaker completes it by submitting the assessment, never by ticking).
 *  'vaccination_record' = a Health Monitoring task for one planned vaccine /
 *  medication / practice of its sow: completing or undoing it completes or
 *  undoes that plan too, and its due date is the plan's date. */
export type TaskAction = 'health_assessment' | 'vaccination_record' | 'heat_check'

/** The plan a 'vaccination_record' task is for — sent with the task. */
export interface TaskVaccinationRecordSummary {
  id: string
  name: string
  category: VaccinationCategory
  type: VaccinationRecordType
  timingKey: string | null
  scheduledDate: string | null
  completed: boolean
  completedDate: string | null
}

export interface Task {
  id: string
  title: string
  description: string
  category: TaskCategory
  sowId: string | null
  dueDate: string
  dueTime: string
  completed: boolean
  completedAt: string | null
  createdAt: string
  /** The farm this task belongs to. */
  farmId?: string
  /** The `Caretaker.id` (relationship doc id) this task is assigned to, or
   *  `null` when unassigned. Not gated to "active" caretakers — see
   *  `Caretaker` doc comment. */
  assignedTo: string | null
  /** The Firebase Auth uid that completed this task — the caller's own uid
   *  when a Caretaker completes it via `/api/tasks/mine/:id/complete`, or
   *  `null` when completed by the Owner (the Owner's own `/complete` route
   *  never sets it) or not yet completed. Already sent by the backend; only
   *  used by the Caretaker Detail view's "Completed by Owner/Caretaker"
   *  label. */
  completedBy?: string | null
  /** Optional note the Caretaker attached when completing this task via the
   *  completion-notes sheet. Already sent by the backend
   *  (`taskController.serializeTask`); `null` for an Owner-completed or
   *  not-yet-completed task. */
  completionNotes?: string | null
  /** Display name of whoever actually completed the task, resolved
   *  server-side from `completedBy` (or `ownerId` when null) — NEVER a proxy
   *  via `assignedTo`. `null` while not completed, or when the account behind
   *  that uid can't be resolved (fall back to `completedByRole`-based generic
   *  copy in that case, never guess a name). */
  completedByName?: string | null
  /** `'owner' | 'caretaker' | null` — who completed the task, independent of
   *  whether a name could be resolved. `null` while not completed. */
  completedByRole?: 'owner' | 'caretaker' | null
  /** The uid of whoever created this task — the Owner's own uid for a task
   *  created via the Owner's own `POST /api/tasks`, or a Caretaker's own uid
   *  for one created via `POST /api/tasks/mine`. `null` for tasks created
   *  before this field existed. */
  createdBy?: string | null
  /** Who created the task, resolved server-side from `createdBy` alone —
   *  NEVER a proxy via `assignedTo` (the Owner may reassign a Caretaker's own
   *  task). `'owner'` also covers a legacy null `createdBy`. */
  createdByRole?: 'owner' | 'caretaker' | null
  /** The Caretaker creator's display name; `null` for an Owner-created task
   *  or when the account can't be resolved. */
  createdByName?: string | null
  /** Explicit subtype — see `TaskAction`. null/absent = a normal task. */
  action?: TaskAction | null
  /** The planned record a 'vaccination_record' task is for. */
  vaccinationRecordId?: string | null
  vaccinationRecord?: TaskVaccinationRecordSummary | null
}

/** Fields captured by the "Create Task" form. */
export interface TaskInput {
  title: string
  description: string
  category: TaskCategory
  sowId?: string | null
  dueDate: string
  dueTime: string
  /** A `Caretaker.id` to assign on creation, or omit/`null` to leave unassigned. */
  assignedTo?: string | null
  /** 'health_assessment' to create a Health Assessment task (Health
   *  Monitoring + related sow + that sow's caretaker); 'vaccination_record'
   *  (with `vaccinationRecordId`) for a planned vaccine / medication /
   *  practice; omit for a normal task. */
  action?: TaskAction | null
  vaccinationRecordId?: string | null
}

/** Partial task edit — used by the Edit Task modal. */
export interface TaskUpdateInput {
  title?: string
  description?: string
  category?: TaskCategory
  sowId?: string | null
  dueDate?: string
  dueTime?: string
  /** Pass a `Caretaker.id` to (re)assign, or `null`/`""` to unassign. */
  assignedTo?: string | null
}

// ── Caretaker Management (Owner-side only) ──────────────────────────────────

/**
 * Caretaker relationship status: `pending` until the invited Caretaker
 * accepts or declines, `active` once accepted. (`declined` also exists on
 * the backend but is never surfaced in this list — a declined invitation is
 * simply not shown.)
 */
export type CaretakerStatus = 'pending' | 'active'

/** A caretaker's outstanding request to leave the farm — present only while
 *  `status === 'pending'`. Cleared by the Owner (approve, via the existing
 *  `remove`, or decline) or by the caretaker cancelling it themselves. */
export interface CaretakerLeaveRequest {
  status: 'pending'
  requestedAt: string | null
}

/**
 * An Owner's invited caretaker for a farm (Firestore `caretakers`). `id` is
 * the stable relationship document id used to assign tasks
 * (`Task.assignedTo`) — it exists from the moment of invitation, independent
 * of whether the invited person has ever signed in.
 */
export interface Caretaker {
  id: string
  farmId: string
  ownerId: string
  email: string
  /** The caretaker's own account display name once linked (falls back to
   *  `email` server-side — see `serializeCaretaker` — so this is never
   *  empty). Always equal to `email` for a still-pending invitation, since
   *  there is no linked account yet to read a name from. */
  name: string
  status: CaretakerStatus
  /** The email they log in with (null until they join). */
  loginEmail?: string | null
  /** Whether that email is verified (null: unknown). */
  emailVerified?: boolean | null
  /** Their phone, if they added one (contact only). */
  phone?: string | null
  leaveRequest: CaretakerLeaveRequest | null
  invitedAt: string | null
  joinedAt: string | null
  createdAt: string | null
  // No sow assignment: every caretaker sees the whole farm. A farrowing is
  // theirs only when the Owner gives it to them (Breeding.farrowingCaretakerId).
  /** Care Planning (Responsibilities): may also plan, change and remove
   *  vaccination / medication / practice care for assigned sows. */
  canManageCare?: boolean
  /** May Confirm Pregnant / mark Unsuccessful on their own sows. */
  canDecidePregnancy?: boolean
}

// ── Slice 4: Sow Condition / Health Assessment ─────────────────────────────

/** The six daily-condition checklist answers (Figma `assessmentUtils.ts`). */
export type AppetiteValue = 'normal' | 'reduced' | 'no-appetite'
export type ActivityLevelValue = 'normal' | 'less-active' | 'very-inactive'
export type MovementValue = 'normal' | 'difficulty-walking' | 'cannot-stand'
export type PhysicalConditionValue = 'no-concern' | 'swelling' | 'wound-or-injury'
/** 'unusual': the original form; restless / isolating / aggressive: v2. */
export type BehaviorValue = 'normal' | 'unusual' | 'restless' | 'isolating' | 'aggressive'
export type OtherSignsValue = 'none' | 'unusual-discharge' | 'other-concern'

/** Overall risk band derived from the checklist answers. */
export type RiskLevel = 'low' | 'medium' | 'high'

// Health Assessment v2 (the stage-aware checklist).
export type AssessmentStage = 'gestation' | 'lactating' | 'open' | 'bred'
export type WaterIntakeValue = 'normal' | 'less' | 'unsure'
export type BodyConditionValue = 'thin' | 'good' | 'fat'
export type ManureValue = 'normal' | 'hard' | 'watery' | 'bloody'
export type BreathingSign = 'coughing' | 'heavy-breathing'
export type BodySign = 'swelling' | 'wound' | 'sores' | 'vulva-injury' | 'skin-redness'
/** 'discharge' | 'bloody-discharge' | 'straining' | 'abortion-signs': the
 *  earlier options, only on assessments saved with them. */
export type PregnancySign =
  | 'pus-discharge'
  | 'bleeding'
  | 'early-farrowing'
  | 'discharge'
  | 'bloody-discharge'
  | 'straining'
  | 'abortion-signs'
export type UdderSign = 'hard-hot-red' | 'refuses-nursing' | 'piglets-hungry' | 'bad-discharge'

/** What the apps show to explain a result: practical tips (translation
 *  codes, most urgent first), signs that can be normal for her stage, and
 *  whether she's close to farrowing / just farrowed. */
export interface AssessmentAdvice {
  tips: string[]
  softCodes: string[]
  nearFarrowing: boolean
  earlyPostpartum: boolean
}

/**
 * A daily health / condition assessment recorded against an active (confirmed,
 * not completed) gestation. `sowId`, `sowNumber`, `gestationDay`,
 * `assessmentDate`, and the risk result are all derived by the backend.
 */
export interface HealthAssessment {
  id: string
  /** The cycle it belongs to — null only for an Open-stage assessment of a
   *  never-bred sow. */
  breedingId: string | null
  sowId: string
  sowNumber: string
  assessmentDate: string
  gestationDay: number
  appetite: AppetiteValue
  activityLevel: ActivityLevelValue
  movement: MovementValue
  /** The original (v1) form only. */
  physicalCondition?: PhysicalConditionValue | null
  behavior: BehaviorValue
  /** The original (v1) form only. */
  otherSigns?: OtherSignsValue | null
  notes: string
  /** Base64 image data URLs, at most 5. */
  photos: string[]
  /** How many photos it has — lists send only this (photos load on view). */
  photoCount?: number
  riskLevel: RiskLevel
  riskIndicators: string[]
  recommendation: string
  /** Optional freeform note on what was done for the sow — unrelated to riskLevel. */
  actionTaken: string
  /** "Name • Role" credit line, server-stamped whenever actionTaken is saved. */
  actionTakenBy: string
  /** When Action Taken was last saved — null/absent if never recorded (or
   *  saved before this was tracked). */
  actionTakenAt?: string | null
  /** The account that saved Action Taken (null for older entries) — for
   *  "Recorded by You". */
  actionTakenByUid?: string | null
  /** Assessed after farrowing (until weaning): her day of lactation then;
   *  null for an assessment in gestation. */
  daysAfterFarrowing?: number | null
  submittedBy: string
  submittedByName: string
  /** The farm owner's uid — `submittedBy === ownerId` means the Owner assessed it. */
  ownerId?: string
  createdAt: string
  /** The farm this assessment belongs to (always equal to its breeding's farm). */
  farmId?: string
  /** The Health Assessment task this assessment completed, if any. */
  taskId?: string | null
  /** True once undone (only ever seen in History — current-state lists
   *  exclude undone assessments). */
  undone?: boolean
  undoneAt?: string | null
  undoneByName?: string | null
  /** 1 = the original six questions; 2 = the stage-aware checklist. */
  formVersion?: 1 | 2
  /** Her stage when assessed. */
  stage?: AssessmentStage
  // Water, breathing, manure and temperature: no longer asked; still shown
  // on assessments saved with them.
  waterIntake?: WaterIntakeValue | null
  breathing?: BreathingSign[]
  bodyCondition?: BodyConditionValue | null
  bodySigns?: BodySign[]
  pregnancySigns?: PregnancySign[]
  udderSigns?: UdderSign[]
  manure?: ManureValue | null
  temperatureC?: number | null
  /** The same warning sign as at her previous check (raised one level). */
  notImproving?: boolean
  /** Warning-sign codes (translated by the app); `riskIndicators` holds
   *  their English labels. */
  indicatorCodes?: string[]
  advice?: AssessmentAdvice
}

/** One Condition History entry (`GET /api/health-assessments/history`):
 *  the assessment — including an undone one — plus the task it completed and
 *  its audit trail. */
export interface HealthAssessmentHistoryEntry extends HealthAssessment {
  /** When it was actually submitted (= the task's completion time). */
  completedAt: string
  completedByName: string
  task: {
    id: string
    title: string
    createdAt: string | null
    createdByName: string
    assignedToName: string
    /** null: the Owner's own task (a recheck they took). */
    assignedTo?: string | null
    /** The assignee's account — to tell whether they did it themselves. */
    assignedToUid?: string | null
    dueDate: string | null
    dueTime: string | null
  } | null
  /** 'action_updated': an edit that changed only Action Taken. */
  activities: { action: 'completed' | 'updated' | 'action_updated' | 'undone'; actorName: string; at: string }[]
}

/** Fields sent when recording a new assessment. */
export interface HealthAssessmentInput {
  breedingId: string
  appetite: AppetiteValue
  activityLevel: ActivityLevelValue
  movement: MovementValue
  physicalCondition: PhysicalConditionValue
  behavior: BehaviorValue
  otherSigns: OtherSignsValue
  notes?: string
  photos?: string[]
  actionTaken?: string
  /** A Health Assessment task this assessment completes ("Do Assessment"). */
  taskId?: string
}

/** v2 answers — sent with `formVersion: 2` and the sow; the server decides
 *  her stage, the cycle and the result. */
export interface HealthAssessmentInputV2 {
  formVersion: 2
  sowId: string
  appetite: AppetiteValue
  activityLevel: ActivityLevelValue
  movement: MovementValue
  bodyCondition: BodyConditionValue
  bodySigns: BodySign[]
  pregnancySigns: PregnancySign[]
  udderSigns: UdderSign[]
  behavior: BehaviorValue
  notes?: string
  photos?: string[]
  taskId?: string
}

/** Partial assessment edit — used by the Condition History modal (v2 rows
 *  send the v2 answers). */
export interface HealthAssessmentUpdateInput extends Partial<Omit<HealthAssessmentInputV2, 'formVersion' | 'sowId' | 'taskId'>> {
  appetite?: AppetiteValue
  activityLevel?: ActivityLevelValue
  movement?: MovementValue
  physicalCondition?: PhysicalConditionValue
  behavior?: BehaviorValue
  otherSigns?: OtherSignsValue
  notes?: string
  photos?: string[]
  actionTaken?: string
}

// ── Vaccination & Medication (Health tab #2) ─────────────────────────────────
/** Ported from the Figma Make prototype's `VaxRecord`, now a real
 *  PostgreSQL-backed record (`/api/vaccination-records`) instead of
 *  localStorage. */
export type VaccinationRecordType = 'sow' | 'piglet'
export type VaccinationCategory = 'vaccine' | 'medication' | 'practice'

/** Why a plan that was never done isn't needed any more (same as the server). */
export type NotNeededReason =
  | 'pregnancy-lost'
  | 'sow-archived'
  | 'sow-died'
  | 'piglets-sold'
  | 'piglets-gone'
  | 'piglets-died'
  | 'no-piglets'
  | 'foster-litter'

/**
 * A single vaccination, medication, or health-practice entry. `breedingId` is
 * null for a `type: 'sow'` record that stands outside any gestation cycle
 * (a pre-breeding gilt, or an "Open" sow between cycles) — a `type: 'piglet'`
 * record always has one (it belongs to that litter's breeding/farrowing row).
 */
export interface VaccinationRecord {
  id: string
  farmId: string
  ownerId: string
  sowId: string
  breedingId: string | null
  type: VaccinationRecordType
  name: string
  category: VaccinationCategory
  notes: string
  /** Timeline slot key (e.g. "2w-bf"), if created from one. Purely
   *  informational — display grouping is recomputed client-side from
   *  `scheduledDate`/`completedDate` against the breeding's farrowing date. */
  timingKey: string | null
  scheduledDate: string | null
  completed: boolean
  completedDate: string | null
  completedBy: string | null
  completionNotes: string | null
  isAdHoc: boolean
  /** Never done, and not needed any more — why (kept in her history). */
  notNeededReason?: NotNeededReason | null
  /** Who added it / marked it done (null = unknown, before 2026-10-11). */
  createdByUid?: string | null
  completedByUid?: string | null
  /** Set when a caretaker added it — "Added by Kurtaker". */
  createdByCaretakerName?: string | null
  createdAt: string
  updatedAt: string
  /** The caretaker task the Owner made for this plan, if any. */
  task?: VaccinationRecordTask | null
}

/** A plan's caretaker task, as shown on the plan ("Assigned to …"). */
export interface VaccinationRecordTask {
  id: string
  assignedTo: string | null
  assigneeName: string | null
  completed: boolean
  dueDate: string | null
  title: string
}

/** Fields sent when creating a new record. Exactly one of
 *  `{ breedingId, sowId }` is required by the backend: `breedingId` alone for
 *  a cycle-scoped record (sowId is derived from it), or `sowId` alone for a
 *  `type: 'sow'` record with no cycle. */
/** One plan from a sow's last farrowed cycle, offered again on her new
 *  pregnancy ("Use last cycle's plan"). scheduledDate is already moved to
 *  this cycle; null = dated when she farrows. */
export interface PreviousPlanItem {
  type: VaccinationRecordType
  name: string
  category: VaccinationCategory
  notes: string
  timingKey: string
  scheduledDate: string | null
}

export interface PreviousPlan {
  breedingId: string
  sowId: string
  previousFarrowingDate: string
  items: PreviousPlanItem[]
}

export interface VaccinationRecordInput {
  breedingId?: string
  sowId?: string
  type: VaccinationRecordType
  category: VaccinationCategory
  name: string
  notes?: string
  timingKey?: string
  scheduledDate?: string
  /** Already-completed when created, instead of scheduled. */
  isAdHoc?: boolean
  completedDate?: string
  completedBy?: string
  completionNotes?: string
}

/** Partial record edit — name/category/notes always editable; the
 *  completion fields only take effect while the record is already completed
 *  (the backend ignores them otherwise). */
export interface VaccinationRecordUpdateInput {
  name?: string
  category?: VaccinationCategory
  notes?: string
  scheduledDate?: string | null
  completedDate?: string
  completedBy?: string
  completionNotes?: string
}

// ── Notifications (Phase 4) ─────────────────────────────────────────────────
/**
 * In-app notification — generated lazily by the backend (`GET
 * /api/notifications`) from existing breedings/tasks/healthAssessments, never
 * stored pre-translated. `data` carries only plain values for the UI to
 * interpolate into the translation for `type` (e.g. `{sow}`, `{days}`) — the
 * sow number / task title inside it are user data and are never translated,
 * only inserted as-is.
 */
export type NotificationType =
  | 'farrowingReminder'
  | 'taskReminder'
  | 'taskOverdue'
  | 'sowAttention'
  // Phase 11 — Owner-notify-on-Caretaker-action (one-shot action events, not
  // regenerated on poll — see backend notificationController.js's Phase 11
  // section).
  | 'caretakerJoined'
  | 'invitationDeclined'
  | 'caretakerAccountDeleted'
  | 'caretakerLeaveRequested'
  | 'taskCompleted'
  | 'farrowingRecorded'
  | 'litterEndRecorded'
  // Requirement 17 — the rest of the Caretaker actions that materially
  // affect the Owner. Web is Owner-only, so only this Owner-facing half of
  // the two-way notification set is represented here — the Caretaker-facing
  // types (taskAssigned, taskCompletedByOwner, taskEditedByOwner,
  // taskDeletedByOwner, sowAssigned) only ever reach the mobile app.
  | 'taskReopened'
  // A caretaker added a note to a task they finished.
  | 'taskNoteAdded'
  | 'taskCreated'
  | 'taskEdited'
  | 'taskDeleted'
  | 'healthAssessmentCreated'
  | 'healthAssessmentUpdated'
  // A caretaker recorded / planned / changed / removed care (data.action).
  | 'careUpdatedByCaretaker'
  // Guided pregnancy check: Day 18 / Day 38 reminders, and a caretaker's check.
  | 'heatCheckDue'
  | 'secondHeatCheckDue'
  | 'heatCheckRecorded'
  // The window's last day, still not checked (data.round 1 / 2).
  | 'heatCheckLastDay'
  // A caretaker (with the Owner's switch on) decided a pregnancy.
  | 'pregnancyConfirmedByCaretaker'
  | 'breedingUnsuccessfulByCaretaker'
  // My own planned vaccine / medication / practice (not a caretaker's task):
  // due today / overdue (data.planId, name, category, sowNumber, dueDate).
  | 'careDue'
  | 'careOverdue'
  // A sow past her 2nd heat check window, still not decided (data.day).
  | 'pregnancyDecisionDue'

export interface AppNotification {
  id: string
  type: NotificationType
  sowId: string | null
  breedingId: string | null
  taskId: string | null
  healthAssessmentId: string | null
  data: {
    sowNumber?: string
    taskTitle?: string
    /** taskNoteAdded: the caretaker's note. */
    note?: string
    days?: number
    dueDate?: string
    /** Phase 11 — "high" | "medium", set on sowAttention notifications. */
    riskLevel?: string
    /** Phase 11 — set on all five Owner-notify-on-Caretaker-action types. */
    caretakerName?: string
    /** Set on caretakerJoined / invitationDeclined / caretakerLeaveRequested
     *  so the notification can open that caretaker. Absent on older rows. */
    caretakerId?: string | null
    assignedSowCount?: number
    /** Leave request: the pregnancies they were given to farrow. */
    farrowingCount?: number
    activeTaskCount?: number
    bornAlive?: number
    totalBorn?: number
    /** litterEndRecorded: how her litter ended, and whether "Sow died" was picked. */
    reason?: LitterEndReason
    sowDied?: boolean
    /** careUpdatedByCaretaker: what they did, to what, and how many. */
    action?: 'recorded' | 'planned' | 'changed' | 'deleted' | 'cleaned' | 'moved' | 'undone'
    /** Task reminders: its time ("09:00") — Overdue once it passes. */
    dueTime?: string | null
    /** sowAttention: who did the health check. */
    checkedBy?: string
    /** healthAssessmentUpdated: the caretaker wrote what was done. */
    actionTaken?: string
    /** Task notifications: which kind of task (its icon and title). */
    taskCategory?: string
    taskAction?: string
    /** A plan's task: vaccine / medication / practice. */
    careCategory?: string
    name?: string
    count?: number
    /** heatCheckDue / secondHeatCheckDue: the window. */
    from?: string
    to?: string
    /** heatCheckRecorded: what the caretaker saw, on which day. */
    method?: string
    result?: string
    day?: number
    /** heatCheckDue / secondHeatCheckDue / heatCheckLastDay: 1st or 2nd check. */
    round?: number
    /** careDue / careOverdue: the plan. */
    planId?: string
    category?: string
  }
  read: boolean
  /** Already dealt with (task done, decision made, sow archived…): no
   *  label, not in "To do". Set by the server. */
  settled?: boolean
  readAt: string | null
  createdAt: string | null
}

/** Schedule recheck — the sow's open Health Assessment task (the follow-up
 *  scheduled from View Assessment, or any other one already open). */
export interface AssessmentRecheck {
  taskId: string
  title: string
  dueDate: string
  dueTime: string
  assignedTo: string | null
  assigneeName: string | null
}

/** Why an assessment can't schedule a recheck (GET …/:id/recheck). */
export type RecheckBlockReason = 'normal' | 'notLatest' | 'notAssessable' | 'noCaretaker' | 'scheduled'

export interface AssessmentRecheckState {
  recheck: AssessmentRecheck | null
  canSchedule: boolean
  reason: RecheckBlockReason | null
  /** Last allowed due date (weaning day after farrowing), else null. */
  lastDay: string | null
  /** Today in Philippine time (`YYYY-MM-DD`). */
  today: string
  /** The sow's caretaker (who gets it by default), or null. */
  caretakerName: string | null
  /** The Owner may do the recheck themself ("Me"). */
  canAssignToMe: boolean
}

export interface AssessmentRecheckInput {
  /** 'me': the Owner does it (their own task); else the sow's caretaker. */
  assignTo?: 'me' | 'caretaker'
  dueDate: string
  dueTime: string
  title: string
  description: string
}

/** Why her litter ended: weaned (normal), all piglets died, all gone early
 *  (sold or moved), or fostered (older records, and archiving a nursing sow). */
export type LitterEndReason = 'weaned' | 'died' | 'gone' | 'fostered'
/** Taken from her: where the piglets went. */
export type LitterTakenTo = 'bottle' | 'sow' | 'farm' | 'with-her'
/** Why: taken from her (no-milk, sick, sow-died, crushing); all died
 *  (crushed, diarrhea, sick, weak, cold, other); gone early (sold, to-sow,
 *  bottle, other). "other" is typed in the note. */
export type LitterEndWhy =
  | 'no-milk'
  | 'sick'
  | 'sow-died'
  | 'crushing'
  | 'weak'
  | 'other'
  | 'crushed'
  | 'diarrhea'
  | 'cold'
  | 'sold'
  | 'to-sow'
  | 'bottle'
