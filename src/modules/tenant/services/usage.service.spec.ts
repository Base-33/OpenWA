import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { UsageService } from './usage.service';
import { UsageRecord, UsageType } from '../entities/usage-record.entity';

const mockUsageRepository = {
  create: jest.fn(),
  save: jest.fn(),
  count: jest.fn(),
};

describe('UsageService', () => {
  let service: UsageService;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsageService,
        { provide: getRepositoryToken(UsageRecord, 'tenant'), useValue: mockUsageRepository },
      ],
    }).compile();

    service = module.get<UsageService>(UsageService);
  });

  describe('record', () => {
    it('should create and save a usage record', async () => {
      const record = { tenantId: 'tenant-1', type: UsageType.MESSAGE_SENT };
      mockUsageRepository.create.mockReturnValue(record);
      mockUsageRepository.save.mockResolvedValue(record);

      await service.record('tenant-1', UsageType.MESSAGE_SENT, 'session-1', { chatId: '123@c.us' });

      expect(mockUsageRepository.create).toHaveBeenCalledWith({
        tenantId: 'tenant-1',
        type: UsageType.MESSAGE_SENT,
        sessionId: 'session-1',
        metadata: { chatId: '123@c.us' },
      });
      expect(mockUsageRepository.save).toHaveBeenCalledWith(record);
    });

    it('should handle missing optional parameters', async () => {
      const record = { tenantId: 'tenant-1', type: UsageType.API_CALL };
      mockUsageRepository.create.mockReturnValue(record);
      mockUsageRepository.save.mockResolvedValue(record);

      await service.record('tenant-1', UsageType.API_CALL);

      expect(mockUsageRepository.create).toHaveBeenCalledWith({
        tenantId: 'tenant-1',
        type: UsageType.API_CALL,
        sessionId: null,
        metadata: null,
      });
    });
  });

  describe('getMessageCountToday', () => {
    it('should return count of messages sent today', async () => {
      mockUsageRepository.count.mockResolvedValue(42);

      const result = await service.getMessageCountToday('tenant-1');

      expect(result).toBe(42);
      expect(mockUsageRepository.count).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            tenantId: 'tenant-1',
            type: UsageType.MESSAGE_SENT,
          }),
        }),
      );
    });
  });

  describe('getStats', () => {
    it('should return aggregated usage statistics', async () => {
      mockUsageRepository.count
        .mockResolvedValueOnce(10) // messagesToday
        .mockResolvedValueOnce(50) // messagesThisWeek
        .mockResolvedValueOnce(200) // messagesThisMonth
        .mockResolvedValueOnce(30); // apiCallsToday

      const stats = await service.getStats('tenant-1');

      expect(stats).toEqual({
        messagesToday: 10,
        messagesThisWeek: 50,
        messagesThisMonth: 200,
        apiCallsToday: 30,
      });
      expect(mockUsageRepository.count).toHaveBeenCalledTimes(4);
    });

    it('should return zeros when no usage exists', async () => {
      mockUsageRepository.count.mockResolvedValue(0);

      const stats = await service.getStats('tenant-1');

      expect(stats).toEqual({
        messagesToday: 0,
        messagesThisWeek: 0,
        messagesThisMonth: 0,
        apiCallsToday: 0,
      });
    });
  });
});
