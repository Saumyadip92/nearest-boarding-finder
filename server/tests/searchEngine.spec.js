import { vi, describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { buildCandidates, runNearestSearch } from '../src/lib/searchEngine.js';
import { initDb, getStationByCode } from '../src/db.js';
import * as provider from '../src/lib/provider.js';
import { getBoardingStationScore, isLikelyBoardingStation } from '../src/lib/majorStations.js';

vi.mock('../src/lib/provider.js', () => ({
  fetchStationTrains: vi.fn(),
}));

describe('Search Engine Algorithm', () => {
  beforeAll(async () => {
    await initDb();
  });

  beforeEach(() => {
    vi.resetAllMocks();
  });

  const userLocation = { lat: 28.5, lng: 77.2 };
  
  describe('buildCandidates', () => {
    it('sorts candidate stations nearest-first by distance to user', () => {
      const destination = getStationByCode('MAS'); 
      const candidates = buildCandidates({
        userLocation,
        destination,
        mode: 'strict',
        maxStations: 10,
      });

      for (let i = 1; i < candidates.length; i++) {
        expect(candidates[i].km).toBeGreaterThanOrEqual(candidates[i - 1].km);
      }
    });

    it('rejects major off-route stations via detour filter', () => {
      const destination = getStationByCode('MAS'); 
      const candidates = buildCandidates({
        userLocation,
        destination,
        mode: 'strict',
        maxStations: 150,
      });

      const hasNjp = candidates.some(s => s.code === 'NJP');
      expect(hasNjp).toBe(false); 
    });

    it('filters tiny local/operational stations before provider checks', () => {
      const destination = getStationByCode('MAS');
      const candidates = buildCandidates({
        userLocation: { lat: 28.6431, lng: 77.2194 },
        destination,
        mode: 'strict',
        maxStations: 30,
      });

      const codes = candidates.map((station) => station.code);
      expect(codes).not.toContain('CSB');
      expect(codes).not.toContain('TKEC');
      expect(codes).not.toContain('NSN');
      expect(codes).toContain('NZM');
      expect(codes).toContain('ANVT');
      expect(codes).toContain('GZB');
    });

    it('scores practical boarding stations above halts and cabins', () => {
      expect(isLikelyBoardingStation({ code: 'NZM', name: 'DELHI H NIZAMUDDIN' })).toBe(true);
      expect(getBoardingStationScore({ code: 'AGC', name: 'AGRA CANTT' })).toBeGreaterThan(40);
      expect(isLikelyBoardingStation({ code: 'NSN', name: 'NASIRPUR HALT' })).toBe(false);
      expect(isLikelyBoardingStation({ code: 'TKEC', name: 'TUGLAKABAD EAST CABIN' })).toBe(false);
    });
  });

  describe('runNearestSearch', () => {
    const destination = { code: 'MAS', name: 'Chennai Central', lat: 13.0827, lng: 80.2707 };

    const mockTrainResponse = (statusString, travelClass, stationCode) => {
      return {
        fromCache: false,
        trains: [
          {
            trainNumber: '12345',
            trainName: 'Test Express',
            fromStnCode: stationCode,
            toStnCode: 'MAS',
            availabilityCache: {
              [travelClass]: {
                availability: statusString,
                currentStatus: statusString,
                availabilityDisplayName: statusString,
                source: stationCode,
                destination: 'MAS',
                trainNo: '12345',
              }
            }
          }
        ]
      };
    };

    it('confirmed result beats RAC and WL and halts search immediately', async () => {
      let checks = 0;
      provider.fetchStationTrains.mockImplementation(async ({ source }) => {
        checks++;
        if (checks === 1) return mockTrainResponse('WL 15', '3A', source.code);
        if (checks === 2) return mockTrainResponse('RAC 5', '3A', source.code);
        if (checks === 3) return mockTrainResponse('AVAILABLE', '3A', source.code);
        return { trains: [] };
      });

      const events = [];
      const result = await runNearestSearch({
        destination,
        travelDate: '2026-10-10',
        travelClass: '3A',
        userLocation,
        provider: 'demo',
        maxStations: 10,
        lowWlLimit: 10,
        delayMs: 0,
        emit: (event) => events.push(event)
      });

      expect(checks).toBe(3); 
      expect(result.result.kind).toBe('confirmed');
      expect(result.result.status.raw).toContain('AVAILABLE');
      expect(result.result.checkedBefore).toBe(2); 
    });

    it('returns RAC fallback when confirmed is unavailable across all candidates', async () => {
      let checks = 0;
      provider.fetchStationTrains.mockImplementation(async ({ source }) => {
        checks++;
        if (checks === 2) return mockTrainResponse('RAC 12', '3A', source.code);
        return mockTrainResponse('WL 50', '3A', source.code); 
      });

      const result = await runNearestSearch({
        destination,
        travelDate: '2026-10-10',
        travelClass: '3A',
        userLocation,
        provider: 'demo',
        maxStations: 5,
        delayMs: 0,
        emit: () => {}
      });

      expect(result.result.kind).toBe('rac');
      expect(result.result.status.number).toBe(12);
    });

    it('returns low-WL fallback only after confirmed and RAC fail', async () => {
      let checks = 0;
      provider.fetchStationTrains.mockImplementation(async ({ source }) => {
        checks++;
        if (checks === 2) return mockTrainResponse('WL 5', '3A', source.code);
        return mockTrainResponse('WL 50', '3A', source.code); 
      });

      const result = await runNearestSearch({
        destination,
        travelDate: '2026-10-10',
        travelClass: '3A',
        userLocation,
        provider: 'demo',
        maxStations: 5,
        lowWlLimit: 10,
        delayMs: 0,
        emit: () => {}
      });

      expect(result.result.kind).toBe('low-wl');
      expect(result.result.status.number).toBe(5);
    });

    it('bypasses cluster-skipped stations and does not count them towards checked proof', async () => {
      let apiCalls = 0;
      provider.fetchStationTrains.mockImplementation(async () => {
        apiCalls++;
        return { trains: [] }; 
      });

      const events = [];
      const result = await runNearestSearch({
        destination,
        travelDate: '2026-10-10',
        travelClass: '3A',
        userLocation,
        provider: 'demo',
        maxStations: 10, 
        clusterSkipThreshold: 1, 
        delayMs: 0,
        emit: (event) => events.push(event)
      });

      const skippedEvents = events.filter(e => e.type === 'progress' && e.label.includes('Skipped'));
      expect(skippedEvents.length).toBeGreaterThan(0);
      
      const checkEvents = events.filter(e => e.type === 'log' && e.level === 'checking');
      expect(apiCalls).toBe(checkEvents.length);

      expect(result.result).toBeNull();
    });
  });
});
