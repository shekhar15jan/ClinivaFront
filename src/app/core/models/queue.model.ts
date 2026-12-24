/** One patient's place in a doctor's queue for a clinic day (CLIN-96, A3). */
export type QueueStatus = 'WAITING' | 'CALLED' | 'IN_CONSULTATION' | 'DONE' | 'SKIPPED';

export interface QueueToken {
  id: string;
  tokenNumber: number;
  status: QueueStatus;
  doctorId: string;
  doctorName: string | null;
  patientId: string;
  patientName: string | null;
  appointmentId: string | null;
  queueDate: string;
  checkedInAt: string;
  calledAt: string | null;
  completedAt: string | null;
}

/** Check in an appointment of today, or a walk-in (patientId and doctorId). */
export interface CheckInRequest {
  appointmentId?: string;
  patientId?: string;
  doctorId?: string;
}
