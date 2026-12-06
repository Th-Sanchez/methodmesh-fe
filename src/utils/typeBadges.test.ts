import { describe, expect, it } from 'vitest';
import { getEffectBadgeClasses, getEntryPointTag, getTypeRoleMeta } from './typeBadges';

describe('typeBadges', () => {
  it('identifies FeignClient role distinctly from generic interfaces', () => {
    const feign = getTypeRoleMeta('INTERFACE', ['FeignClient']);
    expect(feign.label).toBe('Feign Client');
    expect(feign.dotColor).toBe('#D08770');
  });

  it('returns TEST entry point tag for test methods', () => {
    expect(getEntryPointTag('TEST', null)).toEqual({ label: 'TEST', color: '#38BDF8' });
  });

  it('applies distinct badge styles for @Query, @FeignClient, HTTP clients, and @Test', () => {
    expect(getEffectBadgeClasses('@Query')).toContain('#38BDF8');
    expect(getEffectBadgeClasses('@Query(native)')).toContain('#38BDF8');
    expect(getEffectBadgeClasses('@Modifying')).toContain('#38BDF8');
    expect(getEffectBadgeClasses('@FeignClient(billing)')).toContain('#D08770');
    expect(getEffectBadgeClasses('HTTP:RestClient')).toContain('#D08770');
    expect(getEffectBadgeClasses('@HttpExchange')).toContain('#D08770');
    expect(getEffectBadgeClasses('@Test')).toContain('#46A758');
  });
});
