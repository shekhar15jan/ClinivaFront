import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { QueueService } from './queue.service';
import { QueueToken } from '../models/queue.model';
import { environment } from '../../../environments/environment';

describe('QueueService', () => {
  let service: QueueService;
  let httpMock: HttpTestingController;
  const apiUrl = `${environment.apiUrl}/hms/queue`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [QueueService],
    });
    service = TestBed.inject(QueueService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('lists one doctor queue for the day, sending the doctor and the date', () => {
    service.list('d1', '2026-12-24').subscribe();
    const req = httpMock.expectOne((r) => r.url === apiUrl && r.method === 'GET');
    expect(req.request.params.get('doctorId')).toBe('d1');
    expect(req.request.params.get('date')).toBe('2026-12-24');
    req.flush({ success: true, data: [], message: '', timestamp: '', requestId: 'r' });
  });

  it('omits the date when today is wanted', () => {
    service.list('d1').subscribe();
    const req = httpMock.expectOne((r) => r.url === apiUrl && r.method === 'GET');
    expect(req.request.params.has('date')).toBe(false);
    req.flush({ success: true, data: [], message: '', timestamp: '', requestId: 'r' });
  });

  it('checks in an appointment or a walk-in with a POST', () => {
    service.checkIn({ appointmentId: 'a1' }).subscribe();
    const req = httpMock.expectOne(`${apiUrl}/check-in`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ appointmentId: 'a1' });
    req.flush({ success: true, data: {}, message: '', timestamp: '', requestId: 'r' });
  });

  it('moves a token with call, start, skip and done', () => {
    const token = { id: 't1' } as QueueToken;
    for (const action of ['call', 'start', 'skip', 'done'] as const) {
      service[action]('t1').subscribe();
      const req = httpMock.expectOne(`${apiUrl}/t1/${action}`);
      expect(req.request.method).toBe('POST');
      req.flush({ success: true, data: token, message: '', timestamp: '', requestId: 'r' });
    }
  });
});
