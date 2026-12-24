import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { QueueService } from '../../../../core/services/queue.service';
import { AppointmentService } from '../../../../core/services/appointment.service';
import { DoctorService } from '../../../../core/services/doctor.service';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { QueueToken } from '../../../../core/models/queue.model';
import { QueueBoard, checkedInAppointmentIds, nextWaiting } from './queue-board';

const token = (id: string, tokenNumber: number, status: QueueToken['status'] = 'WAITING', appointmentId: string | null = null): QueueToken => ({
  id,
  tokenNumber,
  status,
  doctorId: 'd1',
  doctorName: 'Dr. Anita',
  patientId: `p-${id}`,
  patientName: `Patient ${id}`,
  appointmentId,
  queueDate: '2026-12-24',
  checkedInAt: '2026-12-24T09:00:00',
  calledAt: null,
  completedAt: null,
});

const ok = <T>(data: T) => of({ success: true, data, message: '', timestamp: '', requestId: 'r' });

describe('queue helpers', () => {
  it('picks the lowest-numbered waiting token as the next one', () => {
    const tokens = [token('a', 1, 'DONE'), token('b', 2, 'SKIPPED'), token('c', 3, 'WAITING'), token('d', 4, 'WAITING')];
    expect(nextWaiting(tokens)?.id).toBe('c');
  });

  it('returns nothing when nobody is waiting', () => {
    expect(nextWaiting([token('a', 1, 'CALLED')])).toBeUndefined();
  });

  it('marks appointments that already have a token today', () => {
    const ids = checkedInAppointmentIds([token('a', 1, 'WAITING', 'appt-1'), token('b', 2, 'WAITING', null)]);
    expect(ids.has('appt-1')).toBe(true);
    expect(ids.size).toBe(1);
  });
});

describe('QueueBoard', () => {
  let queue: Record<string, ReturnType<typeof vi.fn>>;
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  function create(tokens: QueueToken[], canManage = true) {
    queue = {
      list: vi.fn(() => ok(tokens)),
      checkIn: vi.fn(() => ok(token('new', 9))),
      call: vi.fn(() => ok(token('x', 1, 'CALLED'))),
      start: vi.fn(() => ok(token('x', 1, 'IN_CONSULTATION'))),
      skip: vi.fn(() => ok(token('x', 1, 'SKIPPED'))),
      done: vi.fn(() => ok(token('x', 1, 'DONE'))),
    };
    toast = { success: vi.fn(), error: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        { provide: QueueService, useValue: queue },
        {
          provide: AppointmentService,
          useValue: { getAppointments: vi.fn(() => ok({ content: [], pageNumber: 0, pageSize: 200, totalElements: 0, totalPages: 0, last: true })) },
        },
        { provide: DoctorService, useValue: { getDoctors: vi.fn(() => ok({ content: [{ id: 'd1', fullName: 'Dr. Anita' }], pageNumber: 0, pageSize: 100, totalElements: 1, totalPages: 1, last: true })) } },
        { provide: AuthService, useValue: { can: vi.fn((p: string) => canManage && p === 'APPOINTMENT_MANAGE') } },
        { provide: ToastService, useValue: toast },
      ],
    });
    const component = TestBed.runInInjectionContext(() => new QueueBoard());
    component.ngOnInit();
    return component;
  }

  it('loads the first doctor queue and calls the next waiting patient', () => {
    const cmp = create([token('a', 1, 'WAITING'), token('b', 2, 'WAITING')]);
    expect(queue['list']).toHaveBeenCalledWith('d1', cmp.today);
    cmp.callNext();
    expect(queue['call']).toHaveBeenCalledWith('a');
    expect(toast.success).toHaveBeenCalledWith('Called 1');
  });

  it('shows the error message from the server when an action is refused', () => {
    const cmp = create([token('a', 1, 'WAITING')]);
    queue['done'] = vi.fn(() => throwError(() => ({ error: { message: 'Token 1 is WAITING' } })));
    cmp.done(token('a', 1, 'WAITING'));
    expect(toast.error).toHaveBeenCalledWith('Token 1 is WAITING');
  });

  it('offers check-in only to people who can manage appointments', () => {
    const cmp = create([], false);
    expect(cmp.canCheckIn).toBe(false);
  });
});
