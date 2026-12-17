import { describe, expect, it } from 'vitest';
import { getEffectBadgeClasses, getEntryPointTag, getTypeRoleMeta } from './typeBadges';

describe('typeBadges', () => {
  it('identifies FeignClient role distinctly from generic interfaces', () => {
    const feign = getTypeRoleMeta('INTERFACE', ['FeignClient']);
    expect(feign.label).toBe('Feign Client');
    expect(feign.dotColor).toBe('#D08770');
  });

  it('returns TEST, SQS, GRAPHQL, and GRPC entry point tags', () => {
    expect(getEntryPointTag('TEST', null)).toEqual({ label: 'TEST', color: '#38BDF8' });
    expect(getEntryPointTag('SQS', null)).toEqual({ label: 'SQS', color: '#F59E0B' });
    expect(getEntryPointTag('GRAPHQL', null)).toEqual({ label: 'GQL', color: '#E10098' });
    expect(getEntryPointTag('GRPC', null)).toEqual({ label: 'gRPC', color: '#06B6D4' });
  });

  it('applies distinct badge styles for @Query, @FeignClient, HTTP clients, @Test, and distributed protocols', () => {
    expect(getEffectBadgeClasses('@Query')).toContain('#38BDF8');
    expect(getEffectBadgeClasses('@Query(native)')).toContain('#38BDF8');
    expect(getEffectBadgeClasses('@Modifying')).toContain('#38BDF8');
    expect(getEffectBadgeClasses('@FeignClient(billing)')).toContain('#D08770');
    expect(getEffectBadgeClasses('HTTP:RestClient')).toContain('#D08770');
    expect(getEffectBadgeClasses('@HttpExchange')).toContain('#D08770');
    expect(getEffectBadgeClasses('@Test')).toContain('#46A758');
    expect(getEffectBadgeClasses('@SqsListener')).toContain('#F59E0B');
    expect(getEffectBadgeClasses('@QueryMapping')).toContain('#E10098');
    expect(getEffectBadgeClasses('@gRPC')).toContain('#06B6D4');
  });
});
